import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { initial, validate, summary, csvSafe, validRoles } from '../src/model.js'
import { schema, run } from '../cloud/engine.js'
import { maintenance } from '../cloud/maintenance.js'
const now = Date.parse('2026-12-21T00:00:00Z'),
  o = { uid: 'abc', email: 'boss@example.org', fresh: true },
  t = { uid: 'teach', email: 't@example.org', fresh: true },
  a = { uid: 'admin', email: 'a@example.org', fresh: true }
function fixture(activate = true) {
  const p = {
      ...initial(),
      owner: o.email,
      ownerName: 'Boss',
      school: 'Example',
      checkout: true,
      groups: ['G1', 'G2'],
    },
    db = new DatabaseSync(':memory:')
  validate(p)
  const q = (s, ...args) => db.prepare(s).all(...args)
  schema.forEach((sql) => q(sql))
  const call = (u, action, body = {}, at = now, authorized = false) => {
    db.exec('BEGIN')
    try {
      const x = run(q, p, u, { action, ...body }, authorized, at)
      db.exec('COMMIT')
      return x
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  if (activate) call(o, 'activate', {}, now, true)
  const invite = (who, i = 1) =>
    call(o, 'invite', { role: p.roles[i].id, groups: ['G1'], email: who.email })
  const add = (who, i) => call(who, 'accept', invite(who, i))
  const setup = () => {
    call(o, 'import', {
      rows: [
        { id: '1', name: 'A', g: 'G1' },
        { id: '2', name: 'B', g: 'G2' },
        { id: '3', name: 'C', g: 'G1' },
      ],
    })
    const { sid } = call(o, 'open', { g: 'G1', name: 'Morning' }),
      value = call(o, 'state').students[0].qr
    return { sid, value }
  }
  return {
    p,
    call,
    invite,
    add,
    setup,
    report: () => call(o, 'report', { from: '2026-12-01', to: '2026-12-31' }).rows,
  }
}
test('owner activation requires designated identity and one-time code', () => {
  const { call } = fixture(false)
  assert.throws(() => call(o, 'activate'))
  assert.throws(() => call(t, 'activate', {}, now, true))
  call(o, 'activate', {}, now, true)
  assert.throws(() => call(o, 'activate', {}, now, true))
  assert.throws(() => call(t, 'state'))
})
test('invitation binds email, expires, consumes once and respects scopes', () => {
  const { call, invite, setup } = fixture()
  setup()
  const inv = invite(t)
  assert.throws(() => call(a, 'accept', inv))
  assert.throws(() => call(t, 'accept', inv, now + 3 * 86400000))
  call(t, 'accept', inv)
  assert.throws(() => call(t, 'accept', inv))
  assert.deepEqual(
    call(t, 'state').students.map((s) => s.id),
    ['1', '3'],
  )
  assert.throws(() => call(t, 'open', { name: 'Other', g: 'G2' }))
  assert.throws(() => call(t, 'roles', { roles: [] }))
  assert.throws(() => call(t, 'assign', { uid: t.uid, role: 'owner' }))
})
test('scanner receives no directory and cannot export, edit or read reports', () => {
  const { call, add, setup } = fixture()
  let data = setup()
  add(t, 2)
  assert.equal(call(t, 'state').students, undefined)
  assert.throws(() => call(t, 'report', { export: true }))
  assert.throws(() => call(t, 'manual', data))
  assert.match(call(t, 'scan', data).message, /Late/)
})
test('protected single owner, fresh reauthentication and outgoing owner removed', () => {
  const { call, add } = fixture()
  add(a, 0)
  assert.throws(() => call(o, 'remove', { uid: o.uid }))
  call(o, 'transfer', { uid: a.uid })
  assert.throws(() => call({ ...a, fresh: false }, 'takeOwnership'))
  call(a, 'takeOwnership')
  assert.throws(() => call(o, 'state'))
  assert.equal(call(a, 'state').role.id, 'owner')
})
test('duplicate scan rejection, time-out and roster snapshot survive transfers', () => {
  const { call, setup, report } = fixture()
  let data = setup()
  call(o, 'scan', data)
  assert.throws(() => call(o, 'scan', data))
  call(o, 'scan', { ...data, out: true }, now + 60000)
  call(o, 'edit', { id: '1', name: 'Moved', g: 'G2' })
  call(o, 'close', data)
  const rows = report()
  assert.equal(rows[0].name, 'A')
  assert.equal(rows[0].departure, '08:01')
  assert.equal(rows[1].status, 'Absent')
  assert.equal(summary(rows).rate, 50)
  call(o, 'correct', { ...data, value: '3', reason: 'Medical', status: 'Excused' })
  assert.equal(summary(report()).rate, 100)
})
test('offline scans recheck staff, time, revoked QR and session status', () => {
  const { call, setup, add } = fixture()
  const data = { ...setup(), device: now }
  add(t, 2)
  assert.throws(() => call(t, 'scan', data, now + 86400001))
  call(o, 'rotate', { id: '1' })
  assert.throws(() => call(t, 'scan', data))
  data.value = call(o, 'state').students[0].qr
  call(o, 'remove', { uid: t.uid })
  assert.throws(() => call(t, 'scan', data))
  call(o, 'close', data)
  assert.throws(() => call(o, 'scan', data))
})
test('reject unsafe role configuration and atomic import rollback', () => {
  const { p, call } = fixture()
  assert.throws(() => validRoles([{ ...p.roles[0], id: 'owner' }], 'Owner'))
  assert.throws(() => validRoles([{ ...p.roles[1], perm: ['audit'] }], 'Owner'))
  assert.throws(() =>
    call(o, 'import', {
      rows: [
        { id: '1', name: 'A', g: 'G1' },
        { id: '1', name: 'B', g: 'G1' },
      ],
    }),
  )
  assert.equal(call(o, 'state').students.length, 0)
  for (const s of ['=1', ' -1', '@A', '\tX', '＋1']) assert.equal(csvSafe(s), "'" + s)
})
test('role edits propagate and cancel stale invitations', () => {
  const { p, call, add, invite } = fixture()
  add(t)
  const inv = invite(a)
  p.roles[1].enabled = false
  call(o, 'roles', { roles: p.roles })
  assert.throws(() => call(t, 'state'))
  assert.throws(() => call(a, 'accept', inv))
})
test('backup restores only to an empty tracker with matching identity', () => {
  const { p, call, setup } = fixture()
  setup()
  const data = call(o, 'backup')
  assert.throws(() => call(o, 'restore', { data }))
  let fresh = fixture()
  assert.throws(() => fresh.call(o, 'restore', { data }))
  fresh.p.id = p.id
  fresh.call(o, 'restore', { data })
  assert.equal(fresh.call(o, 'state').students.length, 3)
})
test('scheduled OAuth test uses the same client, confirms subject and observes interval', async () => {
  const obs = [],
    requests = [],
    env = {
      PROJECT: 'af-test',
      ORIGIN: 'https://example.org',
      CLIENT_ID: 'client',
      MAINT_REFRESH: 'sample',
      MAINT_SUB: 'expected',
      OAUTH_SECRET: 'private',
    }
  const db = {
    observe: (k, s, t) => obs.push({ k, s, t }),
    lastAttempt: (k) => obs.filter((x) => x.k === k).at(-1)?.t || 0,
    latest: (k) => obs.filter((x) => x.k === k && x.s === 'OK').at(-1)?.t || 0,
  }
  const http = async (url, opts) => {
    requests.push(url)
    if (url.endsWith('token')) assert.equal(opts.body.get('client_id'), 'client')
    return Response.json({
      project: env.PROJECT,
      issuer: 'https://accounts.google.com',
      access_token: 'fixture',
      sub: 'expected',
    })
  }
  assert.deepEqual(await maintenance(env, db, now, http), [])
  await maintenance(env, db, now + 1000, http)
  assert.equal(requests.filter((x) => x.endsWith('token')).length, 1)
  assert.deepEqual(await maintenance({ ...env, MAINT_SUB: 'other' }, db, now + 31 * 86400000, http), [
    'Google token exchange',
  ])
  assert.ok(!JSON.stringify(obs).includes('private'))
})

test('revocation alerts omit secrets and the scheduler respects the webhook cooldown', async () => {
  const env = {
    PROJECT: 'school',
    ORIGIN: 'https://example.org',
    CLIENT_ID: 'client',
    MAINT_REFRESH: 'private-refresh',
    MAINT_SUB: 'expected',
    OAUTH_SECRET: 'secret-key',
    ALERT_URL: 'https://alert.example.org',
  }
  const sent = [],
    saved = {},
    attempts = {}
  const db = {
    lastAttempt: (k) => attempts[k] || 0,
    observe: (k, s, t) => {
      attempts[k] = t
      if (s === 'OK') saved[k] = t
    },
    latest: (k) => saved[k] || 0,
  }
  const http = async (url, options) => {
    if (url === env.ALERT_URL) sent.push(options.body)
    if (url.endsWith('/token')) return new Response('invalid_grant', { status: 400 })
    return Response.json({ project: env.PROJECT, issuer: 'https://accounts.google.com' })
  }
  await maintenance(env, db, now, http)
  await maintenance(env, db, now + 60000, http)
  assert.equal(sent.length, 1)
  assert.ok(!sent[0].includes('private-refresh') && !sent[0].includes('secret-key'))
  assert.ok(sent[0].includes('Google token exchange'))
})
test('scope changes, disabled roles and audit access remain enforced', () => {
  const { call, setup, p, add } = fixture()
  setup()
  add(t)
  assert.equal(call(t, 'state').logs, undefined)
  call(o, 'assign', { uid: t.uid, groups: ['G2'], role: p.roles[1].id })
  assert.deepEqual(
    call(t, 'state').students.map((x) => x.g),
    ['G2'],
  )
  assert.equal(call(t, 'report', { from: '2026-12-01', to: '2026-12-31' }).rows.length, 0)
  assert.throws(() => call(t, 'roles', { roles: p.roles }))
})
test('computation excludes pending, suspended and excused sessions correctly', () => {
  const { call, p } = fixture()
  p.holidays = '2026-12-21'
  assert.throws(() => call(o, 'open', { g: 'G1', name: 'Morning' }), /scheduled/)
  const marks = ['Present', 'Late', 'Pending', 'Excused', 'Absent'].map((status) => ({ status }))
  assert.equal(summary(marks).rate, 66.7)
  assert.equal(summary(marks, false).rate, 50)
  assert.equal(summary([]).rate, null)
})
