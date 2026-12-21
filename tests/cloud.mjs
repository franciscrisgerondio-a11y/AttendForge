import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import JSZip from 'jszip'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const zip = await JSZip.loadAsync(fs.readFileSync(process.env.AF_ZIP || 'smoke.zip'))
const original = JSON.parse(await zip.file('private/settings.json').async('text'))
const settings = JSON.stringify({
  ...original,
  zone: 'UTC',
  days: [0, 1, 2, 3, 4, 5, 6],
  start: '00:00',
  end: '23:59',
  schedules: [
    {
      name: 'Scheduled',
      g: original.groups[0],
      days: [0, 1, 2, 3, 4, 5, 6],
      start: '00:00',
      end: '23:59',
      lead: 0,
      grace: 10,
      checkout: false,
    },
  ],
})
const parts = Buffer.from(settings)
  .toString('base64')
  .match(/.{1,4000}/g)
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
        script: await zip.file('worker.mjs').async('text'),
        compatibilityDate: '2026-06-01',
        bindings: {
          PROJECT: project,
          ORIGIN: origin,
          SETTINGS_COUNT: String(parts.length),
          ...Object.fromEntries(parts.map((v, i) => ['PART_' + i, v])),
          ACTIVATION: 'local-only',
          MAINT_EMAIL: 'service@example.org',
        },
        durableObjects: { TRACKER: { className: 'Tracker', useSQLite: true } },
        outboundService: async (r) =>
          r.url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')
            ? Response.json({ keys: [jwk] })
            : new Response('No network', { status: 500 }),
      },
    ],
  }),
)
async function request(body, email = 'owner@example.org', aud = project) {
  const now = Math.floor(Date.now() / 1000)
  const jwt = await new SignJWT({
    firebase: { sign_in_provider: 'google.com' },
    email,
    email_verified: true,
    auth_time: now,
  })
    .setIssuedAt()
    .setProtectedHeader({ alg: 'RS256', kid: 'local' })
    .setIssuer('https://securetoken.google.com/' + project)
    .setAudience(aud)
    .setSubject(email)
    .setExpirationTime('10m')
    .sign(privateKey)
  const r = await mf.dispatchFetch('https://example.org/api', {
    method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return r.json()
}
try {
  assert.ok((await request({ action: 'state' }, 'owner@example.org', 'other')).error)
  assert.ok((await request({ action: 'state' })).data.locked)
  assert.ok((await request({ action: 'activate', code: 'unknown' })).error)
  assert.deepEqual((await request({ action: 'activate', code: 'local-only' })).data, {})
  assert.equal((await request({ action: 'state' })).data.role.id, 'owner')
  assert.ok((await request({ action: 'state' }, 'service@example.org')).error)
  const g = JSON.parse(settings).groups[0]
  assert.ok(
    (
      await request({
        action: 'import',
        rows: [
          { id: '1', name: 'One', g },
          { id: '1', name: 'Two', g },
        ],
      })
    ).error,
  )
  assert.equal((await request({ action: 'state' })).data.students.length, 0)
  const result = await Promise.all(
    [1, 2].map(() => request({ action: 'import', rows: [{ id: '1', name: 'One', g }] })),
  )
  assert.equal(result.filter((x) => x.data).length, 1)
  assert.equal((await request({ action: 'state' })).data.students.length, 1)
  const worker = await mf.getWorker('demo')
  for (let i = 0; i < 2; i++) await worker.scheduled({ scheduledTime: Date.now(), cron: '*/15 * * * *' })
  const current = (await request({ action: 'state' })).data
  assert.equal(current.sessions.length, 1, 'Repeated cron should create one session')
  const sid = current.sessions[0].id,
    value = current.students[0].qr
  const burst = await Promise.all(
    Array.from({ length: 32 }, () =>
      request({ action: 'scan', value, sid, event: crypto.randomUUID() }),
    ),
  )
  assert.equal(burst.filter((x) => x.data).length, 1)
  assert.equal(burst.filter((x) => x.error?.includes('Already recorded')).length, 31)
  const stats = (await request({ action: 'usage' })).data.current
  assert.ok(stats.writes > 0 && stats.bytes > 0 && stats.reads > 0 && stats.requests > 0)
  const report = (await request({ action: 'report', from: '2020-01-01', to: '2099-01-01' })).data
  assert.equal(report.rows[0].visits, 1)
  console.log(
    'SQL usage counters, repeated scheduled invocations, 32 simultaneous scans and one saved visit passed.',
  )
  console.log(
    'Worker on local workerd passed mocked Google JWT, activation, rollback and concurrent write tests.',
  )
} finally {
  await mf.dispose()
}
