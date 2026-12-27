import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { build } from 'esbuild'
import { initial, id } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
import assert from 'node:assert/strict'
const code = (
  await build({
    entryPoints: ['hub/worker.js'],
    external: ['cloudflare:workers'],
    bundle: true,
    write: false,
    format: 'esm',
    minify: true,
  })
).outputFiles[0].text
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
        bindings: { PROJECT: project, CREATORS: 'owner@example.org,other@example.org' },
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
if (process.env.UI9) {
  const { test } = await import('./test-ui.mjs')
  try {
    await test(mf, origin, async (email) => request({}, email, project, 0, true))
  } finally {
    await mf.dispose()
  }
} else {
  const owner = 'owner@example.org',
    guest = 'guest@example.org',
    other = 'other@example.org'
  const projectData = { ...initial(), studio: defaultStudio(), shared: true, scheduleEnabled: false }
  const payload = {
    action: 'publish',
    project: projectData,
    seed: { people: [{ id: '007', name: 'Kai', qr: 'MYCODE' }], rows: [] },
  }
  const call = async (...args) => {
    const res = await request(...args)
    assert.ok(res.data, res.error)
    return res.data
  }
  const deny = async (...args) => {
    const res = await request(...args)
    assert.ok(res.error, JSON.stringify(args[0]).slice(0, 80))
  }
  try {
    await deny(payload, guest)
    await deny(payload, owner, 'bad')
    await deny(payload, owner, project, 3600)
    await deny({ ...payload, project: { ...projectData, owner: guest } })
    const { tid } = await call(payload)
    assert.equal((await call(payload)).tid, tid)
    const tid2 = (await call(payload, other)).tid
    assert.notEqual(tid, tid2)
    await deny({ tid: tid2, action: 'state' })
    const a = (action, more = {}, as) => call({ action, tid, ...more }, as)
    const state = await a('state')
    assert.equal(state.students.length, 1)
    assert.equal((await call({ action: 'list' })).length, 1)
    assert.equal((await call({ action: 'list' }, guest)).length, 0)
    const evt = { action: 'scan', tid, event: id(), value: 'MYCODE', sid: state.sessions[0].id }
    const replies = await Promise.all([call(evt), call(evt)])
    assert.equal(replies.filter((x) => /synchronized/.test(x.message)).length, 1)
    await deny({ ...evt, event: id() })
    assert.equal((await call({ ...evt, tid: tid2, event: id() }, other)).message.includes('Kai'), true)
    const inv = await a('invite', { email: guest, role: projectData.roles[2].id, groups: ['Everyone'] })
    await deny({ tid, action: 'accept', code: inv.code }, other)
    await a('accept', { code: inv.code }, guest)
    await deny({ tid, action: 'accept', code: inv.code }, guest)
    await deny({ tid, action: 'report' }, guest)
    const guest2 = id()
    await a('profile', { device: guest2 }, guest)
    const board = await a('dashboard')
    assert.ok(board.usage.requests > 0)
    const target = board.devices.find((x) => x.email === guest)
    await a('revoke', { ref: target.ref })
    const active = (await request({ tid, action: 'state' }, guest)).error ? guest2 : device
    await deny({ tid, action: 'state', device: active === device ? guest2 : device }, guest)
    await deny({ tid, action: 'state', device: id() }, guest, project, 350)
    await a('restoreDevice', { ref: target.ref })
    await a('state', {}, guest)
    await a('pause')
    await deny({ tid, action: 'state' }, guest)
    await deny({ tid, action: 'resume' }, guest)
    await a('resume')
    const worker = await mf.getWorker('demo')
    await worker.scheduled({ scheduledTime: Date.now(), cron: '*/15 * * * *' })
    assert.ok((await a('dashboard')).last.at)
    await a('transfer', { uid: guest })
    await a('takeOwnership', {}, guest)
    await deny({ tid, action: 'dashboard' })
    await deny(payload)
    await a('pause', {}, guest)
    await deny({ tid, action: 'deleteTracker', confirm: 'wrong' }, guest)
    await a('deleteTracker', { confirm: projectData.title }, guest)
    await deny({ tid, action: 'profile' }, guest)
    assert.equal((await call({ action: 'list' }, guest)).length, 0)
    assert.equal((await call({ action: 'state', tid: tid2 }, other)).students.length, 1)
    console.log(
      'Local Worker passed verified identity fixtures, creator allowlist, isolation, publishing, retry, device controls, usage, maintenance, invitations, pause, transfer and deletion.',
    )
  } finally {
    await mf.dispose()
  }
}
