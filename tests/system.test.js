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
      const x = run(q, p, u, { action, ...body }, authorized, at, !!body.change)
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
test('Recycle bin', () => {
  const { call, setup, report, add } = fixture()
  const { sid } = setup()
  add(t)
  assert.throws(() => call(o, 'recycle', { sid }))
  call(o, 'close', { sid })
  assert.throws(() => call(t, 'recycle', { sid }))
  call(o, 'recycle', { sid, student: '1' })
  assert.equal(report().length, 1)
  call(o, 'recycle', { sid })
  assert.equal(report().length, 0)
  assert.equal(call(o, 'state').bin.length, 2)
  call(o, 'undoRemoval', { sid })
  call(o, 'undoRemoval', { sid, student: '1' })
  assert.equal(report().length, 2)
})
test('Bulk roster changes', () => {
  const { call, setup, add } = fixture()
  setup()
  add(t)
  const items = call(o, 'state').students.map(({ id, name, g, active }) => ({
    id,
    name,
    g,
    active,
    next: 'New ' + name,
  }))
  assert.throws(() => call(t, 'bulkRoster', { items, kind: 'edit' }))
  assert.throws(() =>
    call(o, 'bulkRoster', { items: [items[0], { ...items[1], name: 'stale' }], kind: 'edit' }),
  )
  assert.equal(call(o, 'state').students[0].name, 'A')
  call(o, 'bulkRoster', { items, kind: 'edit', group: 'G2' })
  const edited = call(o, 'state').students
  assert.ok(edited.every((x) => x.g === 'G2' && x.name.startsWith('New')))
  call(o, 'bulkRoster', { items: edited, kind: 'archive' })
  assert.ok(call(o, 'state').students.every((x) => !x.active))
})
test('Live status styles', () => {
  const { call, setup, report } = fixture()
  setup()
  const statuses = [{ name: 'Training', credit: 75, icon: '★', color: '#123456' }]
  call(o, 'setStatuses', { statuses })
  const { sid } = call(o, 'open', { name: 'Lab', g: 'G1' })
  call(o, 'correct', { sid, value: '1', status: 'Training', reason: 'Approved' })
  assert.equal(report().find((x) => x.sid === sid && x.student === '1').credit, 75)
  assert.equal(call(o, 'state').statuses[0].icon, '★')
  assert.throws(() => call(o, 'setStatuses', { statuses: [{ name: 'Present', credit: 500 }] }))
})
test('Delayed attendance review', () => {
  const { setup, call, report } = fixture()
  const { sid, value } = setup()
  call(o, 'close', { sid })
  const later = now + 2 * 86400000
  const body = {
    device: now,
    value,
    sid,
    change: { key: crypto.randomUUID() },
    event: crypto.randomUUID(),
  }
  assert.throws(() => call(o, 'scan', body, later))
  call(o, 'offlineDays', { days: 3 })
  assert.equal(call(o, 'scan', body, later).review, true)
  assert.equal(call(o, 'state').delayed.length, 1)
  call(o, 'reviewDelayed', { key: body.change.key, approve: true })
  assert.equal(call(o, 'state').delayed.length, 0)
  assert.equal(report().find((x) => x.student === '1').device, now)
  assert.throws(() => call(o, 'scan', { ...body, event: crypto.randomUUID() }, now + 8 * 86400000))
})
test('Participant check in', () => {
  const { setup, call } = fixture()
  const { sid, value } = setup()
  const change = {}
  const { token } = call(o, 'gate', { sid, change })
  const body = { value, token, change }
  assert.throws(() => call(t, 'gate', { sid, change }))
  assert.throws(() => call(t, 'participant', body, now + 600001))
  assert.throws(() => call(t, 'participant', { ...body, token: 'bad' }))
  assert.match(call(t, 'participant', body).message, /Recorded/)
  assert.throws(() => call(t, 'participant', body))
  assert.throws(() => call(t, 'state'))
})
test('Rotating check in', () => {
  const { setup, call } = fixture()
  const { sid, value } = setup()
  const params = { sid, change: {}, rotate: true }
  const first = call(o, 'gate', params)
  assert.equal(first.until, now + 90000)
  call(o, 'gate', { ...params, previous: first.token }, now + 60000)
  assert.throws(() => call(t, 'participant', { ...params, token: first.token, value }, now + 60000))
  assert.throws(() => call(o, 'gate', { ...params, previous: first.token }))
})
test('Optional geofence', () => {
  const { setup, call } = fixture()
  const { sid, value } = setup()
  const change = {},
    fence = { lat: 8, lon: 124, radius: 100 }
  const { token } = call(o, 'gate', { sid, change, fence })
  const b = { value, change, token }
  for (const position of [null, { lat: 8, lon: 125 }, { lat: NaN, lon: 124 }])
    assert.throws(() => call(t, 'participant', { ...b, position }))
  assert.match(call(t, 'participant', { ...b, position: { lat: 8.0001, lon: 124 } }).message, /Recorded/)
})
test('Private family portals', () => {
  const { call, setup } = fixture()
  setup()
  const change = {},
    b = { account: t.email, student: '1', relation: 'Parent', change },
    view = (u) => call(u, 'participant', { portal: true, change }).rows
  assert.throws(() => call(t, 'family', b))
  call(o, 'family', b)
  assert.deepEqual(
    view(t).map((x) => x.name),
    ['A'],
  )
  assert.equal(view(a).length, 0)
  call(o, 'family', { ...b, remove: true })
  assert.equal(view(t).length, 0)
})
test('Excuse review', () => {
  const { call, setup, report } = fixture()
  const { sid } = setup()
  call(o, 'close', { sid })
  const change = {},
    b = { account: t.email, student: '1', relation: 'Student', change }
  call(o, 'family', b)
  const req = { portal: true, student: '1', sid, excuse: 'Travel', change }
  assert.throws(() => call(a, 'participant', req))
  call(t, 'participant', req)
  assert.throws(() => call(t, 'participant', req))
  call(o, 'reviewExcuse', { sid, student: '1', approve: true })
  assert.equal(report().find((x) => x.student === '1').status, 'Excused')
})
test('Registration approval', () => {
  const { call, setup } = fixture()
  setup()
  const change = {}
  call(o, 'registration', { questions: ['Section'], change })
  const {
    registration: { token },
  } = call(o, 'state', { change })
  const req = { change, token, registration: true, submit: true, name: 'New', answers: ['A'] }
  assert.throws(() => call(t, 'participant', { ...req, token: '' }))
  call(t, 'participant', req)
  const approve = { change, account: t.email, approve: true, g: 'G1', student: '1' }
  assert.throws(() => call(o, 'registration', approve))
  call(o, 'registration', { ...approve, student: '100' })
  const x = call(o, 'state', { change })
  assert.equal(x.applicants.length, 0)
  assert.equal(x.family[0].student, '100')
  assert.equal(x.students.length, 4)
})
test('Event checkpoints', () => {
  const { call, setup, report } = fixture()
  const { value } = setup()
  const req = { name: 'Fair', g: 'G1', stops: ['Entry', 'Lunch'] }
  assert.throws(() => call(o, 'checkpoints', { ...req, stops: ['Entry', 'entry'] }))
  const { list } = call(o, 'checkpoints', req)
  for (const sid of list) call(o, 'scan', { sid, value })
  assert.equal(report().filter((x) => x.student === '1' && x.arrival).length, 2)
})
test('Account history records changes', () => {
  const { call, add } = fixture()
  add(t)
  call(o, 'remove', { uid: t.uid })
  const row = call(o, 'state').logs.find((x) => x.action === 'remove')
  assert.match(row.detail, /Before t@example.org.*After Removed/)
  assert.ok(!row.detail.includes('AF1-'))
})
test('Live retention controls', () => {
  const { call, setup } = fixture()
  setup()
  assert.throws(() => call(o, 'retentionDays', { days: 1 }))
  assert.throws(() => call(t, 'retentionDays', { days: 60 }))
  call(o, 'retentionDays', { days: 60 })
  assert.equal(call(o, 'state').retentionDays, 60)
  call(o, 'retentionDays', { days: 0 })
  assert.equal(call(o, 'state').retentionDays, 0)
})
test('Historical CSV migration', () => {
  const { setup, call, report } = fixture()
  setup()
  const row = { id: '1', day: '2026-12-20', arrival: '08:00', departure: '08:45' }
  assert.throws(() => call(o, 'historyImport', { rows: [row, row] }))
  assert.throws(() => call(o, 'historyImport', { rows: [{ ...row, day: '2026-02-30' }] }))
  call(o, 'historyImport', { rows: [row] })
  assert.equal(report().find((x) => x.day === row.day).minutes, 45)
  assert.throws(() => call(o, 'historyImport', { rows: [row] }))
})
test('Backup extensions preserve review and policy data', () => {
  const { setup, call, p } = fixture()
  setup()
  const change = {}
  call(o, 'family', { student: '1', relation: 'Parent', account: t.email, change })
  call(o, 'offlineDays', { days: 7 })
  call(o, 'setStatuses', { statuses: [{ name: 'Training', credit: 75 }] })
  const data = call(o, 'backup')
  const fresh = fixture()
  fresh.p.id = p.id
  fresh.call(o, 'restore', { data })
  const state = fresh.call(o, 'state', { change })
  assert.equal(state.offlineDays, 7)
  assert.equal(state.statuses[0].credit, 75)
  assert.equal(state.family[0].account, t.email)
  for (const key of [
    'family',
    'delayed',
    'excuses',
    'recycle',
    'applicants',
    'liveStatuses',
    'offlineDays',
  ])
    delete data[key]
  const legacy = fixture()
  legacy.p.id = p.id
  legacy.call(o, 'restore', { data })
  assert.equal(legacy.call(o, 'state').students.length, 3)
})
test('Linked student self check in', () => {
  const { call, setup } = fixture()
  const { sid } = setup()
  const change = {}
  const { token } = call(o, 'gate', { sid, change })
  const b = { linked: '1', change, token }
  call(o, 'family', { change, account: t.email, student: '1', relation: 'Parent' })
  assert.throws(() => call(t, 'participant', b))
  call(o, 'family', { change, account: t.email, student: '1', relation: 'Student' })
  assert.throws(() => call(t, 'participant', { ...b, linked: '3' }))
  assert.match(call(t, 'participant', b).message, /Recorded/)
})
