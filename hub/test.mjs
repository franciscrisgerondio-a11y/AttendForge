import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { build } from 'esbuild'
import { initial, id } from '../src/model.js'
import { defaultStudio, snapshot } from '../src/themes.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const code = process.env.AF_BUILT
  ? readFileSync((process.env.AF_OPERATOR || 'operator') + '/worker.mjs', 'utf8')
  : (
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
const options = (script) =>
  convertV4MiniflareOptions({
    workers: [
      {
        name: 'demo',
        modules: true,
        script,
        compatibilityDate: '2026-06-01',
        bindings: {
          MAINT_EMAIL: 'reserved@example.org',
          PROJECT: project,
          CREATORS: process.env.PUBLIC10 ? '*' : 'owner@example.org,other@example.org',
        },
        durableObjects: { HUB: { className: 'Hub', useSQLite: true } },
        outboundService: async (r) =>
          r.url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')
            ? Response.json({ keys: [jwk] })
            : new Response('No network', { status: 500 }),
      },
    ],
  })
const mf = new Miniflare(options(code))
if (process.env.AF_SWITCH)
  mf.upgrade = () => mf.setOptions(options(readFileSync('operator/worker.mjs', 'utf8')))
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
    await test(mf, origin, async (email) => request({}, email, project, 0, true), request)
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
    await deny({ action: 'account' }, 'reserved@example.org')
    if (process.env.PUBLIC10) {
      const ag = 'new-organizer@example.org'
      const draft = (slug, mod = {}) => ({
        ...payload,
        slug,
        project: { ...projectData, id: id(), ...mod },
      })
      for (const bad of ['admin', 'a', '1abc', 'team/abc', 'abc--club', 'a'.repeat(33)])
        await deny(draft(bad), 'bad-name@example.org')
      const x = draft('new-club', { logo: 'data:image/png;base64,iVBORw0KGgo=' })
      const created = await call(x, ag)
      assert.equal(created.slug, 'new-club')
      assert.equal((await call(x, ag)).tid, created.tid)
      await deny(draft('new-club'), owner)
      await deny({ tid: 'new-club', action: 'profile' }, owner)
      assert.equal((await call({ tid: 'new-club', action: 'profile' }, ag)).id, created.tid)
      const preview = (await call({ action: 'account' }, ag)).items[0]
      assert.equal(preview.slug, 'new-club')
      assert.equal(preview.brand, x.project.brand)
      assert.equal(preview.logo, x.project.logo)
      assert.equal((await call({ action: 'list' }, ag))[0].logo, undefined)
      assert.equal((await call({ action: 'account' }, owner)).items.length, 0)
      await call(draft('second-club'), ag)
      await call(draft('third-club'), ag)
      await deny(draft('fourth-club'), ag)
      assert.equal((await call({ action: 'account' }, ag)).used, 3)
      const racers = await Promise.all(
        ['first@example.org', 'second@example.org'].map((email) =>
          request(draft('same-address'), email),
        ),
      )
      assert.equal(racers.filter((r) => r.data).length, 1)
      const same = draft('one-address')
      const retries = await Promise.all([request(same, guest), request(same, guest)])
      assert.ok(retries[0].data && retries[1].data)
      assert.equal(retries[0].data.tid, retries[1].data.tid)
      await deny(draft('invalid-data', { roles: null }), other)
      await call(draft('invalid-data'), other)
      const burst = await Promise.all(
        Array.from({ length: 22 }, () => request({ action: 'account' }, 'burst@example.org')),
      )
      assert.ok(burst.some((r) => /Too many/.test(r.error)))
      console.log(
        'Public signup, private listing, custom URLs, concurrent reservations, retry, creation quotas, throttling and invalid data cleanup passed',
      )
    } else {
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
      await deny({ ...evt, tid: tid2, event: id() }, other)
      const otherSid = (await call({ action: 'state', tid: tid2 }, other)).sessions[0].id
      assert.equal(
        (await call({ ...evt, tid: tid2, sid: otherSid, event: id() }, other)).message.includes('Kai'),
        true,
      )
      const familyMember = 'family@example.org'
      const params = { student: '007', relation: 'Parent', account: familyMember }
      await a('family', params)
      assert.equal((await a('participant', { portal: true }, familyMember)).rows.length, 1)
      await deny({ action: 'state', tid }, familyMember)
      await a('family', { ...params, remove: true })
      assert.deepEqual((await a('participant', { portal: true }, familyMember)).rows, [])
      await a('registration', { questions: ['Grade'] })
      const token = (await a('state')).registration.token
      await a(
        'participant',
        { registration: true, submit: true, token, name: 'Applicant', answers: ['First'] },
        familyMember,
      )
      await a('registration', { account: familyMember, approve: false })
      await a('registration', { stop: true, questions: [] })
      await deny({ action: 'participant', tid, registration: true, token }, familyMember)
      const gate = await a('gate', { sid: evt.sid })
      await deny({ action: 'participant', tid, token: gate.token, value: 'unknown' }, familyMember)
      await a('gate', { stop: true })
      assert.ok((await a('usage')).samples.length > 0)
      const inv = await a('invite', {
        email: guest,
        role: projectData.roles[2].id,
        groups: ['Everyone'],
      })
      await deny({ tid, action: 'accept', code: inv.code }, other)
      await a('accept', { code: inv.code }, guest)
      await deny({ tid, action: 'accept', code: inv.code }, guest)
      await deny({ tid, action: 'report' }, guest)
      const base = (await a('state')).revision
      const firstChange = { key: id(), base }
      const issued = 'AF1-' + id()
      const registration = {
        change: firstChange,
        rows: [{ id: 'new-offline', name: 'Offline Example', g: 'Everyone', issued }],
      }
      await a('import', registration)
      await a('import', registration)
      await deny({ tid, action: 'import', ...registration }, guest)
      const newSession = {
        change: { key: id(), base, after: firstChange.key, day: state.sessions[0].day },
        name: 'Offline session',
        g: 'Everyone',
      }
      const { sid } = await a('open', newSession)
      assert.equal(sid, newSession.change.key)
      assert.equal((await a('open', newSession)).sid, sid)
      const mark = {
        sid,
        event: id(),
        value: issued,
        scannedAt: Date.now() - 1000,
        change: { key: id(), base, after: sid },
      }
      await a('scan', mark)
      assert.match((await a('scan', mark)).message, /synchronized/)
      await a('close', { sid, change: { key: id(), base, after: mark.change.key } })
      const snapshot23 = await a('state')
      assert.equal(
        snapshot23.students.filter((x) => x.id === 'new-offline' && x.qr === issued).length,
        1,
      )
      assert.equal(snapshot23.sessions.filter((x) => x.id === sid && x.closed).length, 1)
      await a('edit', { id: 'new-offline', g: 'Everyone', name: 'Changed online' })
      await deny({
        tid,
        action: 'edit',
        id: 'new-offline',
        g: 'Everyone',
        name: 'Stale',
        change: { key: id(), student: { name: 'Offline Example' } },
      })
      await deny({ tid, action: 'close', sid: state.sessions[0].id, change: { key: id(), base } })
      await deny({
        tid,
        action: 'open',
        name: 'Stale',
        g: 'Everyone',
        change: { key: id(), day: '1999-01-01' },
      })
      await deny(
        { tid, action: 'import', rows: [{ id: 'X', name: 'X', g: 'Everyone' }], change: { key: id() } },
        guest,
      )
      await deny({ tid, action: 'archive', id: 'new-offline', change: { key: firstChange.key } })
      assert.equal(
        (await a('state')).students.find((x) => x.id === 'new-offline').name,
        'Changed online',
      )
      console.log(
        'Offline receipts, operation order, QR identity, day boundaries, stale writes and role checks passed',
      )
      const theme = snapshot(projectData)
      theme.card = { ...theme.card, pattern: 'Rounded', ink: '#004242' }
      await deny({ tid, action: 'design', theme, version: 'initial' }, guest)
      await deny({
        tid,
        action: 'design',
        theme: { ...theme, card: { ...theme.card, ink: '#ffffff' } },
        version: 'initial',
      })
      await a('design', { theme, version: 'initial' })
      await deny({ tid, action: 'design', theme, version: 'initial' })
      assert.equal((await a('profile', {}, guest)).card.pattern, 'Rounded')
      await deny({ tid, action: 'deleteTracker', confirm: projectData.title, confirmId: tid }, guest)
      await deny({ tid, action: 'deleteTracker', confirm: 'wrong', confirmId: tid })
      await deny(
        { tid, action: 'deleteTracker', confirm: projectData.title, confirmId: tid },
        owner,
        project,
        350,
      )
      assert.ok((await a('usage')).current.requests > 0)
      const scannedAt = Date.now() - 1000
      await a('import', { rows: [{ id: 'Zed', name: 'Zed', g: 'Everyone' }] })
      const z = (await a('state')).students.find((x) => x.name === 'Zed')
      const scan = { value: z.qr, event: id(), sid: state.sessions[0].id }
      await deny({ tid, action: 'scan', ...scan, scannedAt: 0 })
      await a('scan', { ...scan, scannedAt })
      const stamp = (
        await a('report', { from: state.sessions[0].day, to: state.sessions[0].day })
      ).rows.find((x) => x.student === z.id)
      assert.equal(stamp.device, scannedAt)
      await deny({ tid: tid2, action: 'watch' })
      const ticket = (await a('watch')).ticket
      const subscribe = (which, from = origin) =>
        mf.dispatchFetch(origin + '/api?live=' + which, {
          headers: { Origin: from, Upgrade: 'websocket', 'Sec-WebSocket-Protocol': 'af1, ' + ticket },
        })
      assert.equal((await subscribe(tid2)).status, 403)
      assert.equal((await subscribe(tid, 'https://other.invalid')).status, 403)
      const sock = (await subscribe(tid)).webSocket
      sock.accept()
      assert.equal((await subscribe(tid)).status, 403)
      sock.close()
      console.log(
        'One-time subscriptions, tenant and origin checks, stale theme edits, offline times and owner safeguards passed',
      )
      const copy = await call({
        ...payload,
        project: { ...projectData, id: id() },
        seed: {
          groups: ['Empty'],
          people: [{ id: '100', name: 'Dee', group: 'Purple', qr: 'test100' }],
          rows: [{ id: '100', at: Date.now() - 86400000, status: 'Present', action: 'In' }],
        },
      })
      const migrated = await call({ tid: copy.tid, action: 'state' })
      assert.equal(migrated.students[0].g, 'Purple')
      assert.ok(migrated.groups.includes('Empty'))
      assert.ok(migrated.sessions.some((s) => s.closed && s.g === 'Purple'))
      await deny({ tid, action: 'addGroup', name: 'Science' }, guest)
      await a('addGroup', { name: 'Science' })
      await deny({ tid, action: 'setDefaultGroup', g: 'Science' }, guest)
      await a('setDefaultGroup', { g: 'Science' })
      assert.equal((await a('state')).defaultGroup, 'Science')
      await deny({ tid, action: 'addGroup', name: 'science' })
      assert.deepEqual((await a('state')).groups, ['Everyone', 'Science'])
      await a('import', { rows: [{ id: 'SCI', g: 'Science', name: 'Sam' }] })
      const roster = await a('state'),
        sam = roster.students.find((x) => x.id === 'SCI')
      assert.ok(roster.sessions.find((x) => x.g === 'Science'))
      const window = {
        inStart: '00:00',
        inEnd: '23:59',
        outStart: '23:59',
        outEnd: '23:59',
        checkout: true,
        mode: 'Warn',
      }
      await deny({
        tid,
        action: 'open',
        name: 'Bad',
        g: 'Science',
        window: { ...window, inEnd: '25:00' },
      })
      const morning = await a('open', { name: 'Morning', g: 'Science', window })
      const afternoon = await a('open', { name: 'Afternoon', g: 'Science', window })
      assert.notEqual(morning.sid, afternoon.sid)
      await a('import', { rows: [{ id: 'LATE', g: 'Science', name: 'Kim' }] })
      const newcomer = (await a('state')).students.find((x) => x.id === 'LATE')
      await a('scan', { sid: afternoon.sid, event: id(), value: newcomer.qr })
      for (const session of [morning, afternoon]) {
        await a('scan', { sid: session.sid, event: id(), value: sam.qr })
        await a('scan', { sid: session.sid, event: id(), value: sam.qr, out: true })
      }
      await deny({ tid, action: 'renameGroup', previous: 'Science', name: 'Arts' }, guest)
      await a('renameGroup', { previous: 'Science', name: 'Arts' })
      const renamed = await a('state')
      assert.equal(renamed.defaultGroup, 'Arts')
      assert.equal(renamed.students.find((x) => x.id === 'SCI').g, 'Arts')
      assert.equal(renamed.sessions.find((x) => x.id === morning.sid).g, 'Arts')
      await deny({ tid, action: 'deleteGroup', previous: 'Arts' }, guest)
      await deny({ tid, action: 'deleteGroup', previous: 'Everyone' })
      await a('deleteGroup', { previous: 'Arts' })
      const after = await a('state')
      assert.equal(after.defaultGroup, 'Everyone')
      assert.deepEqual(after.groups, ['Everyone'])
      assert.equal(after.students.find((x) => x.id === 'SCI').qr, sam.qr)
      assert.equal(after.students.find((x) => x.id === 'SCI').g, 'Everyone')
      assert.ok(after.sessions.find((x) => x.id === morning.sid).closed)
      const budget = await a('dashboard')
      assert.ok(budget.pool.reserved < budget.pool.pool && budget.caps.bytes >= 25000000)
      console.log('Group assignment, selected-session isolation, time rules and shared storage passed')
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
    }
  } finally {
    await mf.dispose()
  }
}
