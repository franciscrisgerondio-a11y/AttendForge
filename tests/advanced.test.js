import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { initial, validate, summary, role, id, validRoles } from '../src/model.js'
import { expandUnit, permissible, unitPaths } from '../src/policy.js'
import { run, schema } from '../cloud/engine.js'
import { migrate, tick, DAY, recoveryTarget } from '../cloud/operations.js'

const now = Date.parse('2026-12-21T08:00:00Z'),
  owner = { uid: 'owner1', email: 'a@example.org', fresh: true }
const student = { id: '1', name: 'One', g: 'A' },
  range = { from: '2026-01-01', to: '2027-12-31' }
function fixture(settings = {}) {
  const p = {
    ...initial(),
    year: '2026',
    owner: owner.email,
    ownerName: 'Director',
    school: 'School',
    groups: ['A', 'B'],
    zone: 'UTC',
    start: '08:00',
    days: [0, 1, 2, 3, 4, 5, 6],
    ...settings,
  }
  validate(p)
  const db = new DatabaseSync(':memory:')
  const q = (sql, ...args) => db.prepare(sql).all(...args)
  schema.forEach((s) => q(s))
  function call(action, b = {}, at = now, user = owner) {
    db.exec('BEGIN')
    try {
      const data = run(q, p, user, { action, ...b }, action === 'activate', at)
      db.exec('COMMIT')
      return data
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  call('activate')
  const add = (rows = [student]) => call('import', { rows })
  const session = () => call('open', { g: 'A', name: 'Class' })
  const get = () => call('report', range).rows
  return { p, q, call, add, session, get }
}
test('non-destructive legacy migration builds exactly one visit and keeps the owner', () => {
  const { q, p, call, add, session, get } = fixture()
  add()
  const { sid } = session()
  call('manual', { sid, value: '1' })
  for (const t of ['profiles', 'policy', 'visits', 'enrollments']) q('DELETE FROM ' + t)
  q("DELETE FROM system WHERE k='schemaVersion'")
  migrate(q, p)
  migrate(q, p)
  assert.equal(get()[0].visits, 1)
  assert.equal(call('state').role.id, 'owner')
  assert.equal(get()[0].credit, 100)
  q("UPDATE system SET v='3' WHERE k='schemaVersion'")
  assert.throws(() => call('state'), /Newer database/)
})
test('recurring sessions respect yearly holidays, half days, local times, replay and sync window', () => {
  const { p, q, add, call, get } = fixture({
    autoClose: true,
    closeDelay: 60,
    annual: '12-28',
    halfDates: '2026-12-21',
    schedules: [
      {
        name: 'Math',
        g: 'A',
        start: '08:15',
        end: '15:00',
        lead: 15,
        days: [1],
        grace: 10,
        checkout: true,
      },
    ],
  })
  add()
  const cron = (t) => tick(q, p, t)
  cron(now - 60000)
  assert.equal(get().length, 0)
  cron(now)
  cron(now)
  assert.equal(call('state').sessions[0].finish, '12:00')
  cron(now + 5 * 3600000)
  assert.equal(get()[0].status, 'Pending')
  cron(now + 5 * 3600000 + 900000)
  assert.equal(get()[0].status, 'Absent')
  cron(now + 7 * DAY)
  assert.equal(get().length, 1)
  assert.throws(() => call('open', { g: 'A', name: 'Manual' }, now + 7 * DAY))
  cron(now + 14 * DAY)
  assert.equal(get().length, 2)
})
test('replayed offline event, multiple visits and weighted grading stay consistent', () => {
  const { call, session, get, add } = fixture({
    repeat: true,
    checkout: true,
    minDuration: 40,
    early: 30,
    creditEarly: 85,
    creditHalf: 45,
  })
  add()
  const data = { ...session(), value: call('state').students[0].qr }
  const scan = (n, out, event = id()) =>
    call('scan', { ...data, out, event, device: now + n * 60000 }, now + n * 60000 + 5)
  const event = id()
  scan(0, false, event)
  assert.match(scan(1, false, event).message, /Previously/)
  scan(10, true)
  assert.equal(get()[0].credit, 45)
  scan(12, false)
  scan(62, true)
  const r = get()[0]
  assert.equal(r.minutes, 60)
  assert.equal(r.visits, 2)
  assert.equal(r.status, 'Early departure')
  assert.equal(summary([r]).rate, 85)
  assert.throws(() => scan(63, true))
})
test('custom credits and exclusions are frozen when the session opens', () => {
  const { p, session, add, call, get } = fixture({
    statuses: [
      { name: 'Field trip', credit: 75 },
      { name: 'Exempt', credit: 0, exclude: true },
    ],
  })
  add([student, { ...student, id: '2' }])
  const s = session()
  p.statuses = []
  for (const [value, status] of [
    ['1', 'Field trip'],
    ['2', 'Exempt'],
  ])
    call('correct', { ...s, value, status, reason: 'Approved' })
  assert.equal(summary(get()).rate, 75)
  assert.throws(() => call('correct', { ...s, value: '1', status: 'Invalid', reason: 'Mistake' }))
})
test('typed fields, delegated roles, nested branches and restricted directory', () => {
  const manager = role('Manager', ['invite', 'people', 'roster'], 'All'),
    assistant = role('Attendant', ['roster'])
  assistant.parent = manager.id
  const { call, p, add } = fixture({
    roles: [manager, assistant],
    units: { A: 'East/Upper', B: 'West' },
    fields: [{ name: 'Contact', type: 'Email', required: true }],
  })
  assert.deepEqual(expandUnit(p, 'East'), ['A'])
  assert.ok(unitPaths(p).includes('East/Upper'))
  assert.throws(() => add())
  assert.throws(() => add([{ ...student, extra: { Contact: 'bad' } }]))
  add(
    ['A', 'B'].map((g, i) => ({
      ...student,
      g,
      id: String(i + 1),
      extra: { Contact: 'x@example.org' },
    })),
  )
  assert.equal(call('state').students[0].extra.Contact, 'x@example.org')
  const u = { email: 'm@example.org', uid: 'm', fresh: true },
    v = { email: 'v@example.org', uid: 'v' }
  call('accept', call('invite', { role: manager.id, email: u.email }), now, u)
  call('accept', call('invite', { role: assistant.id, email: v.email, groups: ['A'] }, now, u), now, v)
  const result = call('state', {}, now, v)
  assert.equal(result.students.length, 1)
  assert.equal(result.students[0].extra, undefined)
  assert.throws(() => call('usage', {}, now, v))
  assert.throws(() => call('invite', { role: manager.id, email: 's@example.org' }, now, u))
  const other = role('Other', ['invite', 'people', 'roster'], 'All')
  assert.equal(permissible(other, assistant, p.roles), false)
  manager.parent = assistant.id
  assert.throws(() => validRoles(p.roles, 'Owner'))
})
test('expired passes cannot scan or prepare, replacement invalidates prior pass', () => {
  const { call, session, add } = fixture({ qrDays: 1 })
  add()
  const value = call('state').students[0].qr
  const s = call('open', { g: 'A', name: 'Day 2' }, now + DAY)
  assert.deepEqual(call('prepare', s, now + DAY).tokens, [])
  assert.throws(() => call('scan', { ...s, value }, now + DAY), /Expired/)
  call('rotate', { id: '1' }, now + DAY)
  const fresh = call('state').students[0].qr
  assert.notEqual(value, fresh)
  call('scan', { ...s, value: fresh }, now + DAY)
})
test('year change preserves history, archives graduates and separates enrollment', () => {
  const { call, add, get, session } = fixture()
  add([student, { ...student, g: 'B', id: '2' }])
  const s = session(),
    change = {
      year: '2027',
      mapping: [
        ['A', 'B'],
        ['B', null],
      ],
    }
  assert.throws(() => call('rollover', change))
  call('close', s)
  call('rollover', change)
  assert.equal(get()[0].year, '2026')
  const people = call('state').students
  assert.equal(people.find((x) => x.id === '1').g, 'B')
  assert.equal(people.find((x) => x.id === '2').active, 0)
  assert.throws(() => call('rollover', change))
})
test('privacy removes only the selected identity and purges expired closed sessions', () => {
  const { q, p, session, add, call, get } = fixture({ retain: 30 })
  add()
  const s = session()
  call('manual', { ...s, value: '1' })
  assert.throws(() => call('anonymize', { id: '1' }))
  call('archive', { id: '1' })
  call('anonymize', { id: '1' })
  assert.equal(get()[0].name, 'Removed student')
  assert.equal(call('state').students.length, 0)
  assert.ok(q("SELECT 1 FROM audit WHERE action='import'").length)
  tick(q, p, now + 31 * DAY)
  assert.equal(get().length, 1)
  call('close', s)
  tick(q, p, now + 32 * DAY)
  assert.equal(get().length, 0)
  assert.equal(q('SELECT * FROM visits').length, 0)
})
test('backup pages and staged restore capture visits, fields, roles and year atomically', () => {
  const { p, call, add, get, session } = fixture({
    fields: [{ name: 'Grade', type: 'Number', required: false }],
  })
  add([{ ...student, extra: { Grade: '10' } }])
  const s = session()
  call('manual', { ...s, value: '1' })
  let next = {},
    d = {}
  do {
    const a = call('backupPage', { ...next, revision: d.revision })
    Object.assign(d, a.meta)
    ;(d[a.table] ??= []).push(...a.rows)
    next = a.next
  } while (next)
  call('close', s)
  assert.throws(() => call('backupPage', { revision: d.revision }))
  const target = fixture({ id: p.id, fields: p.fields }),
    batch = id(),
    payload = JSON.stringify(d)
  assert.throws(() => target.call('restore', { data: { ...d, owner: 'other' } }))
  assert.throws(() => target.call('restore', { data: { ...d, marks: [...d.marks, ...d.marks] } }))
  assert.equal(target.call('state').students.length, 0)
  for (let i = 0; i < payload.length; i += 800)
    target.call('restorePart', { batch, part: i / 800, chunk: payload.slice(i, i + 800) })
  target.call('restore', { batch })
  assert.equal(target.get()[0].visits, 1)
  assert.equal(target.call('state').students[0].extra.Grade, '10')
  assert.equal(target.q('SELECT * FROM stage').length, 0)
})
test('1,200 students, 1,200 individual scans and 7,200 paged attendance records', () => {
  const { call, add } = fixture()
  for (let n = 0; n < 1200; n += 200)
    add(
      Array.from({ length: 200 }, (_, i) => ({ id: String(i + n), name: 'Student ' + (i + n), g: 'A' })),
    )
  const roster = call('state').students
  assert.equal(roster.length, 1200)
  for (let i = 0; i < 6; i++) {
    const s = call('open', { g: 'A', name: 'Attendance' }, now + DAY * i)
    if (!i) for (const student of roster) call('scan', { ...s, event: id(), value: student.qr })
    call('close', s, now + DAY * i)
  }
  let cursor,
    revision,
    pages = 0,
    rows = []
  do {
    const result = call('report', { ...range, cursor, revision })
    assert.ok(result.rows.length <= 500)
    cursor = result.cursor
    revision = result.revision
    pages++
    rows.push(...result.rows)
  } while (cursor)
  assert.equal(pages, 15)
  assert.equal(rows.length, 7200)
  assert.equal(new Set(rows.map((x) => x.sid + '/' + x.student)).size, 7200)
  assert.equal(rows.filter((x) => x.status === 'Present').length, 1200)
  assert.equal(summary(rows).rate, 16.7)
  call('rotate', { id: '1' })
  assert.throws(() => call('report', { ...range, revision, cursor: 500 }))
})

test('point-in-time rollback needs owner, fresh backup, permit and unchanged access', () => {
  const { p, q, call } = fixture()
  const b = { t: now - 5000, code: id() },
    secret = JSON.stringify({ ...b, id: p.id, until: now + 600000 })
  q('INSERT INTO recovery VALUES(?,?)', b.t, 'simulated bookmark')
  const target = (overrides = {}, ts = now) =>
    recoveryTarget(q, p, { ...owner, ...overrides }, b, secret, ts)
  assert.throws(() => target(), /backup/)
  call('backup')
  assert.throws(() => target({ uid: 'non-owner' }))
  assert.throws(() => target({ fresh: false }))
  assert.throws(() => target({}, now + 600001))
  assert.equal(target(), 'simulated bookmark')
  call('invite', { email: 'member@example.org', role: p.roles[0].id })
  assert.throws(() => target(), /unavailable/)
})

test('optional time formula uses planned duration and never awards an incomplete stay', () => {
  const { add, session, call, get } = fixture({
    checkout: true,
    end: '10:00',
    formula: 'Lower of time and status',
    creditLate: 45,
  })
  add()
  const s = session()
  call('manual', { ...s, value: '1' }, now + 20 * 60000)
  assert.equal(get()[0].credit, null)
  call('manual', { ...s, value: '1', out: true }, now + 80 * 60000)
  assert.equal(get()[0].credit, 45)
  const other = fixture({ checkout: true, end: '10:00', formula: 'Time present', creditLate: 45 })
  other.add()
  const r = other.session()
  other.call('manual', { ...r, value: '1' }, now + 20 * 60000)
  other.call('manual', { ...r, value: '1', out: true }, now + 80 * 60000)
  assert.equal(other.get()[0].credit, 50)
})

test('version 1 archive can be recovered without changing the new owner', () => {
  const { call, p, session, add } = fixture()
  add()
  call('manual', { ...session(), value: '1' })
  const { students, marks, sessions, project } = call('backup')
  const target = fixture({ id: p.id })
  target.call('restore', { data: { version: 1, project, students, marks, sessions } })
  assert.equal(target.get()[0].visits, 1)
  assert.equal(target.call('state').role.id, 'owner')
})
test('legacy sessions retain original full late credit after policy changes', () => {
  const { call, p, add, q, session, get } = fixture({
    creditLate: 15,
    repeat: true,
    checkout: true,
    formula: 'Time present',
  })
  add()
  const s = session()
  call('manual', { ...s, value: '1' }, now + 30 * 60000)
  q('DELETE FROM policy')
  q("DELETE FROM system WHERE k='schemaVersion'")
  q('DELETE FROM visits')
  migrate(q, p)
  assert.equal(get()[0].credit, 100)
})
test('invalid policies fail validation before generation', () => {
  for (const bad of [
    { annual: '02-30' },
    { halfDates: '2026-02-29' },
    { retain: 1 },
    { creditLate: 101 },
    { formula: 'Unknown' },
    { statuses: [{ name: 'Present', credit: 20 }] },
    { days: [7] },
    { early: -1 },
  ]) {
    assert.throws(() => fixture(bad))
  }
})
test('simultaneous year mapping moves each original group once', () => {
  const { call, add } = fixture()
  add([student, { id: '2', name: 'Two', g: 'B' }])
  call('rollover', {
    year: '2027',
    mapping: [
      ['A', 'B'],
      ['B', 'A'],
    ],
  })
  assert.deepEqual(
    call('state').students.map((x) => x.g),
    ['B', 'A'],
  )
})
test('hosted QR contacts are separate from access and ordinary custom fields', () => {
  const { p, q, call } = fixture()
  const api = (b) => run(q, p, owner, b, false, now, true)
  api({ action: 'import', rows: [{ ...student, contactEmail: ' x@example.org ' }] })
  assert.equal(api({ action: 'state', ...range }).students[0].contactEmail, 'x@example.org')
  assert.equal(call('state', range).students[0].contactEmail, undefined)
  assert.equal(q('select * from staff').length, 1)
  api({ action: 'edit', ...student, contactEmail: '' })
  assert.equal(q('select * from qr_contacts').length, 0)
})
test('hosted owner backups carry addresses without reusing delivery stamps and restore legacy rows', () => {
  const source = fixture()
  const api = ({ q, p }, b) => run(q, p, owner, b, false, now, true)
  api(source, {
    action: 'import',
    rows: [
      { ...student, contactEmail: 'member@example.org' },
      { ...student, id: '2' },
    ],
  })
  const data = api(source, { action: 'backup' })
  assert.equal(data.students[0].contactEmail, 'member@example.org')
  assert.equal(data.students[1].contactEmail, undefined)
  assert.ok(!JSON.stringify(data).includes('mailStamp'))
  const dest = fixture({ id: source.p.id })
  api(dest, { action: 'restore', data })
  const contacts = (x) => x.q('SELECT * FROM qr_contacts')
  assert.equal(contacts(dest)[0].email, 'member@example.org')
  assert.notEqual(contacts(dest)[0].stamp, contacts(source)[0].stamp)
})

test('recovery is read-only before commit and refuses stale authorization, gaps and target changes', () => {
  const src = fixture()
  src.add()
  const session = src.session()
  src.call('manual', { ...session, value: '1' })
  const data = src.call('backup'),
    dst = fixture({ id: src.p.id })
  const info = dst.call('recoveryInfo')
  assert.deepEqual(info.counts, { students: 0, sessions: 0, marks: 0 })
  assert.equal(info.revision, dst.call('revision').revision)
  assert.throws(() => dst.call('recoveryInfo', {}, now, { ...owner, fresh: false }), /sign in again/i)
  const batch = id(),
    payload = JSON.stringify(data)
  dst.call('restorePart', { batch, part: 1, chunk: payload })
  assert.throws(
    () => dst.call('restore', { batch, parts: 2, targetRevision: info.revision }),
    /Incomplete/,
  )
  dst.call('restoreCancel', { batch })
  assert.equal(dst.q('SELECT * FROM stage').length, 0)
  dst.call('restorePart', { batch, part: 0, chunk: payload })
  assert.throws(
    () => dst.call('restore', { batch, parts: 1, targetRevision: 'changed' }),
    /Target changed/,
  )
  assert.throws(
    () => dst.call('restore', { batch, parts: 1 }, now, { ...owner, fresh: false }),
    /sign in again/i,
  )
  assert.deepEqual(dst.call('recoveryInfo').counts, info.counts)
  dst.call('restore', { batch, parts: 1, targetRevision: info.revision })
  const after = dst.call('recoveryInfo')
  assert.equal(after.lastRestore, batch)
  assert.deepEqual(after.counts, { students: 1, sessions: 1, marks: 1 })
  assert.equal(dst.call('state').students[0].qr, data.students[0].qr)
  assert.equal(dst.get()[0].status, data.marks[0].status)
  assert.throws(() => dst.call('restore', { batch, parts: 1 }), /Incomplete/)
  assert.equal(dst.get().length, 1)
})

test('hosted compact visits survive replay, checkout, old-format backup, re-entry and correction', () => {
  const f = fixture({ repeat: true, checkout: true })
  const api = (action, b = {}, n = 0) =>
    run(f.q, f.p, owner, { action, ...b }, false, now + n * 60000, true)
  api('import', { rows: [student] })
  const { sid } = f.session()
  const value = api('state').students[0].qr
  const first = { sid, value, event: id() }
  api('scan', first)
  assert.match(api('scan', first).message, /Previously/)
  assert.equal(f.q('SELECT * FROM visits').length, 0)
  assert.equal(f.get()[0].visits, 1)
  const backup = api('backup')
  assert.equal(backup.visits.length, 1)
  const restored = fixture({ ...f.p })
  restored.call('restore', { data: backup })
  restored.call('scan', { sid, value, out: true, event: id() }, now + 600000)
  api('scan', { sid, value, out: true, event: id() }, 10)
  assert.deepEqual(restored.get(), f.get())
  api('scan', { sid, value, event: id() }, 12)
  api('scan', { sid, value, event: id(), out: true }, 32)
  assert.equal(f.get()[0].minutes, 30)
  assert.equal(f.get()[0].visits, 2)
  assert.equal(api('backup').visits.length, 2)
  api('correct', { sid, value: student.id, status: 'Absent', reason: 'Duplicate badge' }, 33)
  assert.equal(f.get()[0].visits, 0)
})

test('hosted single visits export in pages without missing a last page', () => {
  const f = fixture()
  const use = (action, more = {}) => run(f.q, f.p, owner, { action, ...more }, false, now, true)
  for (let n = 0; n < 3; n++)
    use('import', {
      rows: Array.from({ length: 100 }, (_, i) => ({ ...student, id: String(n * 100 + i) })),
    })
  const { sid } = f.session()
  for (const member of use('state').students) use('scan', { event: id(), sid, value: member.qr })
  const d = use('backup')
  assert.equal(d.visits.length, 300)
  assert.equal(new Set(d.visits.map((x) => x.event)).size, 300)
  const target = fixture({ ...f.p })
  target.call('restore', { data: d })
  assert.deepEqual(target.get(), f.get())
})
