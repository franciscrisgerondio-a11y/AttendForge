import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { schema, run } from '../cloud/engine.js'
import { initial, normalized, validate, id } from '../src/model.js'
import {
  parseRoster,
  planImport,
  participant,
  mark,
  stamp,
  attendanceCsv,
  mergePeople,
  validateLog,
} from '../src/quick-data.js'
const now = Date.parse('2026-12-20T15:59:59Z')
const p = participant({ name: 'Zoe', id: '0007' }),
  d = {
    format: 'AttendForge-Quick-1',
    options: {
      policy: 'Once a day',
      label: 'Guests',
      late: '',
      title: '',
      unknown: 'Ask',
      event: '',
      zone: 'Asia/Manila',
      columns: [],
    },
    records: [],
    people: [p],
  }
test('One-column CSV, Unicode, quoted names and unique credentials', () => {
  const f = parseRoster('\uFEFFName\nManuel José\n"Cruz, Ana"\nCruz')
  const { changes } = planImport(f, [])
  assert.equal(changes[1].name, 'Cruz, Ana')
  assert.equal(new Set(changes.map((x) => x.qr)).size, 3)
  assert.ok(changes.every((x) => x.id && !x.group))
})
test('Column mapping, skip, update, preserved leading zeros, duplicate QR and extra fields', () => {
  const f = parseRoster('Number;Member;Card;Town\n0007;A;J1;Q\n001;B;J1;Z\n001;C;J2;X')
  Object.assign(f.mapping, { id: 'Number', qr: 'Card' })
  const skip = planImport(f, [p])
  assert.equal(skip.issues.length, 2)
  const edit = planImport(f, [p], 'Update')
  assert.equal(edit.issues.length, 1)
  assert.equal(edit.changes[0].id, '0007')
  assert.equal(edit.changes[0].extra[0][1], 'Q')
  assert.equal(mergePeople([p], edit.changes).length, 2)
  assert.throws(() => parseRoster('ID,ID\n1,2'))
})
test('Daily duplicates roll over at local midnight and preserve seconds', () => {
  const x = mark(d, p, now)
  assert.deepEqual(stamp('Asia/Manila', now), { date: '2026-12-20', time: '23:59:59' })
  assert.throws(() => mark(x, p, now), /Already/)
  assert.equal(mark(x, p, now + 1000).records.length, 2)
  assert.match(attendanceCsv(x), /"0007","Zoe","2026-12-20","23:59:59"/)
  assert.equal(validateLog(x).records[0].at, now)
  assert.throws(() => validateLog({ ...d, records: [{}] }))
})
test('Per-event, unlimited, in and out, formula-safe CSV and extra columns', () => {
  const x = mark({ ...d, options: { ...d.options, policy: 'Once per event' } }, p, now)
  assert.throws(() => mark(x, p, now + 1000))
  const y = mark({ ...x, options: { ...x.options, event: 'two' } }, p, now + 1000)
  const multi = mark({ ...y, options: { ...y.options, policy: 'Every scan' } }, p, now + 1000)
  assert.equal(multi.records.length, 3)
  const pair = mark(
    {
      ...d,
      options: { ...d.options, policy: 'Check in and out', columns: ['Action', 'Duration (minutes)'] },
    },
    p,
    now - 120000,
  )
  assert.equal(mark(pair, p, now).records[0].duration, 2)
  assert.match(attendanceCsv(mark(d, { ...p, name: '=12+3' }, now)), /"'=12\+3"/)
})
test('Optional institutional fields, disabled schedules and owner enforcement', () => {
  const x = {
    ...initial(),
    owner: 'someone@gmail.com',
    school: '',
    ownerName: '',
    title: '',
    groups: [],
    scheduleEnabled: false,
    start: '',
    end: '',
    days: [],
    grace: -20,
    threshold: 101,
    holidays: 'no',
  }
  validate(x)
  assert.equal(normalized(x).start, '00:00')
  assert.throws(() => validate({ ...x, scheduleEnabled: true }))
  assert.throws(() => validate({ ...x, owner: '' }), /Google/)
})
function server() {
  const db = new DatabaseSync(':memory:')
  const q = (s, ...args) => db.prepare(s).all(...args)
  schema.forEach((sql) => q(sql))
  const config = normalized({
    ...initial(),
    owner: 'self@gmail.com',
    shared: true,
    scheduleEnabled: false,
  })
  const user = { uid: 'uid', fresh: true, email: config.owner }
  const call = (action, params = {}, when = now, actor = user) =>
    run(q, config, actor, { action, ...params }, true, when)
  call('activate')
  return { q, call, user }
}
test('Shared daily roster includes new participants and rolls over without manual setup', () => {
  const { call } = server()
  assert.equal(call('state').sessions.length, 0)
  for (const v of ['01', '02']) {
    call('import', { rows: [{ id: v, name: v, g: 'Everyone' }] })
    const { sessions, students } = call('state')
    assert.equal(sessions.length, 1)
    const params = { value: students.find((x) => x.id === v).qr, sid: sessions[0].id, event: id() }
    assert.match(call('scan', params).message, /Present/)
    assert.throws(() => call('scan', { ...params, event: id() }), /Already/)
  }
  const day = call('state', {}, now + 1000)
  assert.equal(day.sessions[0].day, '2026-12-21')
  assert.equal(day.role.home, 'Scanner')
})
test('Owner-only import preserves local credentials and check-in timestamps', () => {
  const { q, call, user } = server()
  const b = { people: [p], rows: mark(d, p, now).records }
  assert.throws(() => call('quickMigration', b, now, { ...user, fresh: false }))
  assert.throws(() => call('quickMigration', b, now, { ...user, uid: 'other' }))
  call('quickMigration', b)
  assert.equal(q('SELECT * FROM students')[0].qr, p.qr)
  assert.equal(q('SELECT * FROM marks')[0].device, now)
  assert.throws(() => call('scan', { value: p.qr, event: id() }), /Already/)
  assert.throws(() => call('quickMigration', b))
})
test('member CSV defaults fill missing groups, keeping explicit and existing assignments', () => {
  const previous = participant({ name: 'Alex', id: '001', group: 'Gold' })
  const roster = parseRoster('Member ID,Member Name\n001,Alex\n002,Jo')
  const { changes } = planImport(roster, [previous], 'Update', 'Blue')
  assert.deepEqual(
    changes.map((x) => x.group),
    ['Gold', 'Blue'],
  )
  assert.equal(changes[0].qr, previous.qr)
  assert.equal(planImport(roster, []).changes[0].group, '')
  assert.equal(
    planImport(parseRoster('Name,Group\nAlex,Gold'), [], 'Skip', 'Blue').changes[0].group,
    'Gold',
  )
})
test('self-hosted optional groups persist through edits without replacing member IDs or passes', () => {
  const { call } = server()
  call('import', { rows: [{ id: '001', name: 'Alex', g: 'Everyone' }] })
  const old = call('state').students[0]
  for (const name of ['Gold', 'Blue']) call('addGroup', { name })
  call('setDefaultGroup', { g: 'Blue' })
  assert.equal(call('state').defaultGroup, 'Blue')
  assert.equal(call('state').students[0].g, 'Everyone')
  const move = { kind: 'edit', group: 'Gold', items: [old] }
  call('bulkRoster', move)
  assert.throws(() => call('bulkRoster', move), /Roster changed/)
  call('renameGroup', { previous: 'Blue', name: 'Green' })
  assert.equal(call('state').defaultGroup, 'Green')
  call('deleteGroup', { previous: 'Green' })
  const state = call('state')
  assert.equal(state.defaultGroup, 'Everyone')
  assert.equal(state.students[0].g, 'Gold')
  assert.equal(state.students[0].qr, old.qr)
})
