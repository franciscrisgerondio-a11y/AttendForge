import { check, id, clock, minutes, validRoles } from '../src/model.js'
import { defaults, rule, blocked, scoring, mins, grade, creditFor } from '../src/policy.js'
export const DAY = 86400000
export const extensions = [
  'CREATE TABLE IF NOT EXISTS applicants(account TEXT PRIMARY KEY, name TEXT, answers TEXT, created INTEGER)',
  'CREATE TABLE IF NOT EXISTS excuses(sid TEXT,student TEXT,account TEXT,reason TEXT,result TEXT,PRIMARY KEY(sid,student))',
  'CREATE TABLE IF NOT EXISTS family(student TEXT,account TEXT,relation TEXT,PRIMARY KEY(student,account))',
  'CREATE INDEX IF NOT EXISTS familyAccess ON family(account)',
  'CREATE TABLE IF NOT EXISTS delayed(k TEXT PRIMARY KEY,sid TEXT,student TEXT,stamp INTEGER,actor TEXT,departure INTEGER)',
  'CREATE TABLE IF NOT EXISTS recycle(sid TEXT,student TEXT,t INTEGER,PRIMARY KEY(sid,student))',
  'CREATE TABLE IF NOT EXISTS profiles(student TEXT PRIMARY KEY,extra TEXT,expires INTEGER)',
  'CREATE TABLE IF NOT EXISTS policy(sid TEXT PRIMARY KEY,rules TEXT)',
  'CREATE TABLE IF NOT EXISTS visits(sid TEXT,student TEXT,arrived TEXT,leftAt TEXT,event TEXT UNIQUE)',
  'CREATE INDEX IF NOT EXISTS studentVisits ON visits(sid,student)',
  'CREATE TABLE IF NOT EXISTS receipts(key TEXT PRIMARY KEY,uid TEXT,sid TEXT,stamp INTEGER)',
  'CREATE TABLE IF NOT EXISTS enrollments(year TEXT,student TEXT,g TEXT,PRIMARY KEY(year,student))',
  'CREATE TABLE IF NOT EXISTS usage(day TEXT PRIMARY KEY,requests INTEGER,reads INTEGER,writes INTEGER)',
  'CREATE TABLE IF NOT EXISTS recovery(t INTEGER PRIMARY KEY,bookmark TEXT)',
  'CREATE TABLE IF NOT EXISTS stage(batch TEXT,part INTEGER,payload TEXT,stamp INTEGER,PRIMARY KEY(batch,part))',
  'CREATE INDEX IF NOT EXISTS sessionSearch ON sessions(g,day,name)',
  'CREATE INDEX IF NOT EXISTS openSessions ON sessions(closed)',
  'CREATE INDEX IF NOT EXISTS studentGroup ON students(g,active)',
  'CREATE INDEX IF NOT EXISTS monitorKinds ON monitor(kind,status)',
  'CREATE INDEX IF NOT EXISTS auditDate ON audit(t)',
  'CREATE INDEX IF NOT EXISTS receiptTime ON receipts(stamp)',
  'CREATE INDEX IF NOT EXISTS stageTime ON stage(stamp)',
]
export function migrate(q, config, now = Date.now()) {
  // Additive companion tables preserve the v1 layout and its existing rows.
  const version = q("SELECT v FROM system WHERE k='schemaVersion'")[0]?.v || '1'
  check(['1', '2'].includes(version), 'Newer database. Upgrade this package.')
  if (version === '1') {
    q("INSERT OR IGNORE INTO profiles SELECT id,'{}',0 FROM students")
    q('INSERT OR IGNORE INTO enrollments SELECT ?,id,g FROM students', config.year || '')
    q(
      'INSERT OR IGNORE INTO visits SELECT sid,student,arrival,departure,lower(hex(randomblob(16))) FROM marks WHERE arrival IS NOT NULL',
    )
    q(
      'INSERT OR IGNORE INTO policy SELECT id,? FROM sessions',
      JSON.stringify(
        rule({ ...config, ...defaults(), year: config.year || '', checkout: false }, '1970-01-01'),
      ),
    )
    q("INSERT INTO system(k,v) VALUES('schemaVersion','2') ON CONFLICT(k) DO UPDATE SET v='2'")
    q('INSERT INTO audit VALUES(?,?,?,?)', now, 'system', 'migration', 'Schema 2')
  }
}
export const getValue = (q, k, fallback) =>
  JSON.parse(q('SELECT v FROM system WHERE k=?', k)[0]?.v || 'null') ?? fallback
export const putValue = (q, k, v) =>
  q('INSERT INTO system VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v))
export const getPolicy = (q, c, s) =>
  JSON.parse(q('SELECT rules FROM policy WHERE sid=?', s.id)[0]?.rules || 'null') || rule(c, s.day, s)
export function createSession(q, c, day, g, name, slot = c, auto = false, reservedId) {
  const policy = rule({ ...c, statuses: getValue(q, 'liveStatuses', c.statuses) }, day, slot)
  policy.year = getValue(q, 'year', c.year)
  if (slot.start >= policy.finish || !q('SELECT 1 FROM students WHERE g=? AND active=1 LIMIT 1', g)[0]) {
    if (auto) return
    throw Error('Check the cutoff and add active students to this group first.')
  }
  if (q('SELECT 1 FROM sessions WHERE g=? AND day=? AND name=?', g, day, name)[0]) {
    if (auto) return
    throw Error('Name this session differently.')
  }
  const sid = reservedId || id()
  q(
    'INSERT INTO sessions VALUES(?,?,?,?,0,?,?,?,?)',
    sid,
    name,
    g,
    day,
    slot.start,
    slot.grace,
    +slot.checkout,
    policy.finish,
  )
  q('INSERT INTO policy VALUES(?,?)', sid, JSON.stringify(policy))
  q(
    "INSERT INTO marks(sid,student,name,status) SELECT ?,id,name,'Pending' FROM students WHERE g=? AND active=1",
    sid,
    g,
  )
  return sid
}
export function finish(q, s) {
  check(!s.closed, 'Session already closed.')
  q("UPDATE marks SET status='Absent' WHERE sid=? AND status='Pending'", s.id)
  q('UPDATE sessions SET closed=1 WHERE id=?', s.id)
}
export function tick(q, config, now) {
  if (!getValue(q, 'owner')) return
  const c = { ...defaults(), ...config },
    { date, time } = clock(c.zone, now),
    weekday = new Date(date + 'T12:00Z').getUTCDay()
  const log = (a, d) => {
    putValue(q, 'revision', id())
    q('INSERT INTO audit VALUES(?,?,?,?)', now, 'scheduler', a, d)
  }
  if (!blocked(c, date))
    for (const s of c.schedules) {
      if (
        !c.groups.includes(s.g) ||
        !s.days.includes(weekday) ||
        (s.from && s.from > date) ||
        (s.to && s.to < date) ||
        mins(time) < mins(s.start) - s.lead ||
        time > rule(c, date, s).finish
      )
        continue
      const sid = createSession(q, c, date, s.g, s.name.trim(), s, true)
      if (sid) log('auto-open', sid)
    }
  for (const s of q('SELECT * FROM sessions WHERE closed=0')) {
    const r = getPolicy(q, c, s)
    const elapsed = (Date.parse(date) - Date.parse(s.day)) / 60000 + minutes(time) - minutes(s.finish)
    if (r.autoClose && elapsed > r.delay) {
      finish(q, s)
      log('auto-close', s.id)
    }
  }
  if (getValue(q, 'daily') !== date) {
    q('DELETE FROM receipts WHERE stamp<?', now - 8 * DAY)
    q('DELETE FROM stage WHERE stamp<?', now - DAY)
    q('DELETE FROM invites WHERE expires<?', now)
    q('DELETE FROM usage WHERE day<?', new Date(now - 90 * DAY).toISOString().slice(0, 10))
    q('DELETE FROM recovery WHERE t<?', now - 28 * DAY)
    c.retain = getValue(q, 'retentionDays') ?? c.retain
    q('DELETE FROM applicants WHERE created<?', now - 30 * DAY)
    if (c.retain) {
      const before = new Date(Date.parse(date) - c.retain * DAY).toISOString().slice(0, 10)
      const list = q('SELECT id FROM sessions WHERE day<? AND closed=1 LIMIT 4', before)
      for (const { id } of list) {
        for (const t of ['marks', 'policy', 'visits', 'receipts', 'delayed', 'recycle', 'excuses'])
          q('DELETE FROM ' + t + ' WHERE sid=?', id)
        q('DELETE FROM sessions WHERE id=?', id)
      }
      if (list.length) {
        q('DELETE FROM recovery')
        log('retention', list.length + ' closed sessions before ' + before)
      }
      q('DELETE FROM audit WHERE t<?', now - c.retain * DAY)
      q.expireLog?.(now - c.retain * DAY)
    }
    putValue(q, 'daily', date)
  }
}
export function recordVisit(q, s, st, m, p, time, body, compact = false) {
  const events = q('SELECT * FROM visits WHERE sid=? AND student=? ORDER BY rowid', s.id, st.id)
  // A single hosted visit already lives in marks. Materialize it only when
  // another arrival makes the first departure impossible to derive.
  if (!events.length && m.arrival) events.push({ arrived: m.arrival, leftAt: m.departure })
  const last = events.at(-1),
    open = last && !last.leftAt
  if (body.out) {
    check(s.checkout && open && time >= last.arrived, 'Check-in required or departure already recorded.')
    if (last.event) q('UPDATE visits SET leftAt=? WHERE event=?', time, last.event)
    last.leftAt = time
  } else {
    check(
      m.status === 'Pending' || (p.repeat && last?.leftAt && last.leftAt <= time),
      'Already recorded · ' + m.status + (m.arrival ? ' at ' + m.arrival : ''),
    )
    check(!open, 'Already checked in.')
    if (last && !last.event)
      q('INSERT INTO visits VALUES(?,?,?,?,?)', s.id, st.id, last.arrived, last.leftAt, id())
    if (!compact || last) q('INSERT INTO visits VALUES(?,?,?,NULL,?)', s.id, st.id, time, id())
  }
  const total = events.reduce((n, x) => n + (x.leftAt ? minutes(x.leftAt) - minutes(x.arrived) : 0), 0)
  const arrival = m.arrival || time,
    departure = body.out ? time : null
  return { arrival, departure, status: grade(s, p, arrival, departure, total) }
}
export function rowsFor(q, where, args, b, c) {
  const after = Number(b.cursor || 0)
  check(
    Number.isSafeInteger(after) &&
      after >= 0 &&
      typeof b.from === 'string' &&
      typeof b.to === 'string' &&
      b.from <= b.to,
    'Check date range.',
  )
  const rows = q(
    'SELECT sid,student,marks.name,day,g,sessions.name session,status,arrival,departure,device,received,closed,sessions.start,sessions.finish,(SELECT SUM((CAST(substr(leftAt,1,2) AS INTEGER)-CAST(substr(arrived,1,2) AS INTEGER))*60+CAST(substr(leftAt,4,2) AS INTEGER)-CAST(substr(arrived,4,2) AS INTEGER)) FROM visits WHERE visits.sid=marks.sid AND visits.student=marks.student AND leftAt IS NOT NULL) AS minutes,(SELECT count(*) FROM visits WHERE visits.sid=marks.sid AND visits.student=marks.student) AS visits FROM marks JOIN sessions ON sessions.id=marks.sid WHERE ' +
      where +
      " AND NOT EXISTS(SELECT 1 FROM recycle r WHERE r.sid=marks.sid AND (r.student=marks.student OR r.student='')) AND day BETWEEN ? AND ? ORDER BY marks.sid,marks.student LIMIT 501 OFFSET ?",
    ...args,
    b.from,
    b.to,
    after,
  )
  const more = rows.length > 500
  if (more) rows.pop()
  const policies = new Map()
  for (const r of rows) {
    if (!policies.has(r.sid))
      policies.set(
        r.sid,
        JSON.parse(q('SELECT rules FROM policy WHERE sid=?', r.sid)[0]?.rules || 'null') || {
          year: c.year,
          credits: scoring(c),
        },
      )
    const policy = policies.get(r.sid)
    if (!r.visits && r.arrival) {
      r.visits = 1
      if (r.departure) r.minutes = minutes(r.departure) - minutes(r.arrival)
    }
    r.year = policy.year
    r.choices = Object.keys(policy.credits).filter((k) => k !== 'Pending')
    r.credit = creditFor(policy, r)
  }
  const cursor = more ? after + rows.length : null
  for (const r of rows) delete r.cursor
  return { rows, cursor }
}
export const tables = [
  'students',
  'sessions',
  'marks',
  'profiles',
  'visits',
  'policy',
  'enrollments',
  'staff',
  'audit',
  'recycle',
  'family',
  'delayed',
  'excuses',
  'applicants',
]
export function archivePage(q, config, b) {
  const i = b.table || 0,
    table = tables[i]
  check(Number.isInteger(i) && table && Number.isInteger(b.cursor || 0), 'Invalid backup page')
  // Keep the version-2 backup portable to readers that expect explicit visits.
  if (table === 'visits' && b.compactVisits) {
    const rows = q(
      `SELECT m.sid,m.student,m.arrival AS arrived,m.departure AS leftAt
      FROM marks m WHERE m.arrival IS NOT NULL AND NOT EXISTS
      (SELECT 1 FROM visits v WHERE v.sid=m.sid AND v.student=m.student)
      ORDER BY m.sid,m.student LIMIT 251 OFFSET ?`,
      b.cursor || 0,
    )
    const more = rows.length > 250
    if (more) rows.pop()
    const next = more
      ? { table: i, compactVisits: true, cursor: (b.cursor || 0) + rows.length }
      : { table: i + 1 }
    for (const [j, row] of rows.entries()) {
      row.event = 'single-' + ((b.cursor || 0) + j + 1)
      delete row.seq
    }
    return { table, rows, next }
  }
  if (table === 'audit' && q.archiveLog && b.journal) return q.archiveLog(b, i)
  const order = {
    students: 'id',
    enrollments: 'year,student',
    profiles: 'student',
    marks: 'sid,student',
  }[table]
  const rows = order
    ? q('SELECT * FROM ' + table + ' ORDER BY ' + order + ' LIMIT 251 OFFSET ?', b.cursor || 0)
    : q('SELECT rowid AS seq,* FROM ' + table + ' WHERE rowid>? ORDER BY rowid LIMIT 251', b.cursor || 0)
  const more = rows.length > 250
  if (more) rows.pop()
  const next = more
    ? { table: i, cursor: order ? (b.cursor || 0) + rows.length : rows.at(-1).seq }
    : table === 'audit' && q.archiveLog
      ? { table: i, journal: true }
      : table === 'visits'
        ? { table: i, compactVisits: true }
        : i + 1 < tables.length
          ? { table: i + 1 }
          : null
  for (const row of rows) delete row.seq
  return { table, rows, next }
}
export function restore(q, config, d, uid) {
  check(
    !q('SELECT 1 FROM students LIMIT 1')[0] && !q('SELECT 1 FROM sessions LIMIT 1')[0],
    'Restore requires an empty roster and session history.',
  )
  check(d.project === config.id && [1, 2].includes(d.version), 'Backup belongs to another project.')
  if (d.version === 2) {
    check(
      d.owner === uid &&
        d.staff.filter((x) => x.role === 'owner').length === 1 &&
        d.staff.find((x) => x.role === 'owner').uid === uid,
      'Restore with the original verified owner in the same Firebase project.',
    )
    validRoles(d.roles, config.ownerLabel)
    check(
      d.staff.every((x) => x.role === 'owner' || d.roles.some((r) => r.id === x.role)),
      'Missing role definition',
    )
    check(
      d.students.every((x) => config.groups.includes(x.g)),
      'Restore the original group list first.',
    )
    q('DELETE FROM staff')
    q('DELETE FROM invites')
    q('DELETE FROM receipts')
    putValue(q, 'roles', d.roles)
    putValue(q, 'year', d.year)
    putValue(q, 'transfer', null)
  }
  for (const t of d.version === 1 ? tables.slice(0, 3) : tables) {
    if (t === 'enrollments' || t === 'profiles') q('DELETE FROM ' + t)
    const fields = q('PRAGMA table_info(' + t + ')').map((x) => x.name)
    if (['recycle', 'family', 'delayed', 'excuses', 'applicants'].includes(t) && d[t] === undefined)
      continue
    check(Array.isArray(d[t]), 'Incomplete backup')
    for (let i = 0; i < d[t].length; i += 100) {
      const rows = d[t].slice(i, i + 100)
      check(
        rows.every((row) => fields.every((field) => Object.hasOwn(row, field))),
        'Invalid table data',
      )
      const cols = fields.map((field) => "json_extract(value,'$." + field + "')").join(',')
      q('INSERT INTO ' + t + ' SELECT ' + cols + ' FROM json_each(?)', JSON.stringify(rows))
    }
  }
  if (d.version === 1) {
    q("DELETE FROM system WHERE k='schemaVersion'")
    migrate(q, config)
  }
  check(
    !q(
      "SELECT 1 FROM marks m LEFT JOIN sessions s ON s.id=m.sid LEFT JOIN students t ON t.id=m.student WHERE s.id IS NULL OR (t.id IS NULL AND NOT(m.name='Removed student' AND m.student LIKE 'Removed-%')) LIMIT 1",
    )[0],
    'Backup contains unmatched records.',
  )
}

export function recoveryTarget(q, config, user, b, secret, now) {
  check(user.fresh === true && getValue(q, 'owner') === user.uid, 'Sign in again as the current owner.')
  const grant = JSON.parse(secret || 'null')
  check(
    config.autoBackup &&
      grant?.id === config.id &&
      grant.until > now &&
      grant.until <= now + 15 * 60000 &&
      grant.t === b.t &&
      typeof b.code === 'string' &&
      b.code.length >= 32 &&
      grant.code === b.code,
    'Request a temporary permit for this recovery point.',
  )
  const point = q('SELECT bookmark FROM recovery WHERE t=?', b.t)[0]
  check(point && b.t <= now && b.t > now - 28 * DAY, 'Recovery point unavailable.')
  check(
    !q('SELECT 1 FROM sessions WHERE closed=0 LIMIT 1').length,
    'Close all sessions before recovery.',
  )
  check(getValue(q, 'lastBackup', 0) > now - 15 * 60000, 'Download a fresh encrypted backup first.')
  return point.bookmark
}
