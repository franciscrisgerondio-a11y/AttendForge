import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { initial, id } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const code = readFileSync('operator/worker.mjs', 'utf8')
const { privateKey, publicKey } = await generateKeyPair('RS256')
const project = 'demo-attendforge',
  origin = 'https://demo-attendforge.firebaseapp.com'
const jwk = { ...(await exportJWK(publicKey)), kid: 'local', alg: 'RS256' }
const mf = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: 'demo',
        modules: true,
        script: code,
        compatibilityDate: '2026-06-01',
        bindings: {
          MAINT_EMAIL: 'reserved@example.org',
          PROJECT: project,
          CREATORS: '*',
        },
        durableObjects: { HUB: { className: 'Hub', useSQLite: true } },
        outboundService: async (r) =>
          r.url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')
            ? Response.json({ keys: [jwk] })
            : new Response('No network', { status: 500 }),
      },
    ],
  }),
)
const device = id()
async function request(body, email = 'owner@example.org', aud = project, age = 0) {
  const now = Math.floor(Date.now() / 1000)
  const jwt = await new SignJWT({
    firebase: { sign_in_provider: 'google.com' },
    email,
    email_verified: true,
    auth_time: now - age,
  })
    .setIssuedAt()
    .setProtectedHeader({ alg: 'RS256', kid: 'local' })
    .setIssuer('https://securetoken.google.com/' + project)
    .setAudience(aud)
    .setSubject(email)
    .setExpirationTime('10m')
    .sign(privateKey)
  if (arguments[4]) return jwt
  const r = await mf.dispatchFetch(origin + '/api', {
    method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' },
    body: JSON.stringify({ device, ...body }),
  })
  return r.json()
}
try {
  const drafts = Array.from({ length: 17 }, (_, n) => ({
    email: 'organizer' + n + '@example.org',
    payload: {
      action: 'publish',
      slug: 'team-' + n,
      project: {
        ...initial(),
        studio: defaultStudio(),
        shared: true,
        scheduleEnabled: false,
        title: 'Team ' + n,
      },
    },
  }))
  const results = await Promise.all(drafts.map(({ payload, email }) => request(payload, email)))
  const accepted = results.flatMap((r, i) => (r.data ? [{ ...drafts[i], tid: r.data.tid }] : []))
  assert.equal(accepted.length, 16)
  const last = results.findIndex((r) => r.error)
  assert.match(results[last].error, /service is full/)
  const newcomer = drafts[last]
  const state = await request({ action: 'account' }, newcomer.email)
  assert.equal(state.data.full, true)
  assert.deepEqual(state.data.items, [])
  const worker = await mf.getWorker('demo')
  await worker.scheduled({ scheduledTime: Date.now(), cron: '*/15 * * * *' })
  for (const { email, payload, tid } of accepted) {
    const account = (await request({ action: 'account' }, email)).data
    assert.equal(account.items.length, 1)
    assert.equal(account.items[0].tid, tid)
    assert.equal(account.items[0].slug, payload.slug)
    const dashboard = await request({ action: 'dashboard', tid }, email)
    assert.ok(dashboard.data?.last?.at, JSON.stringify(dashboard.error))
  }
  const used = accepted[0]
  assert.ok((await request({ action: 'pause', tid: used.tid }, used.email)).data)
  assert.ok(
    (
      await request(
        { action: 'deleteTracker', tid: used.tid, confirm: used.payload.project.title },
        used.email,
      )
    ).data.deleted,
  )
  const replacement = await request(newcomer.payload, newcomer.email)
  assert.ok(replacement.data.tid !== used.tid)
  assert.ok((await request({ action: 'profile', tid: used.tid }, used.email)).error)
  console.log(
    'Shipped Worker accepted exactly 16 of 17 simultaneous publishers. Membership isolation, scheduled checks on 16 trackers, capacity warning, deletion and safe slot reuse passed.',
  )
} finally {
  await mf.dispose()
}
