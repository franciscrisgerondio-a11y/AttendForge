import { mailbox } from '../src/recipient.js'
import { validWindow, windowWarning } from '../src/windows.js'
import { verifyPolicy, rule } from '../src/policy.js'
import { defaults, details, permissible, blocked } from '../src/policy.js'
import {
  migrate,
  extensions,
  createSession,
  finish,
  recordVisit,
  getPolicy,
  rowsFor,
  restore,
  archivePage,
  tables,
} from './operations.js'
import { id, clock, check, keys, validRoles, email } from '../src/model.js'
export const schema = [
  'CREATE TABLE IF NOT EXISTS qr_contacts(student TEXT PRIMARY KEY,email TEXT,normalized TEXT,stamp TEXT)',
  'CREATE INDEX IF NOT EXISTS qr_mailbox ON qr_contacts(normalized)',
  'CREATE TABLE IF NOT EXISTS system(k TEXT PRIMARY KEY,v TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS staff(uid TEXT PRIMARY KEY,email TEXT UNIQUE,role TEXT,groupset TEXT)',
  'CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,email TEXT,role TEXT,groupset TEXT,expires INTEGER,issuer TEXT)',
  'CREATE TABLE IF NOT EXISTS students(id TEXT PRIMARY KEY,name TEXT,g TEXT,qr TEXT UNIQUE,active INTEGER)',
  'CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,name TEXT,g TEXT,day TEXT,closed INTEGER,start TEXT,grace INTEGER,checkout INTEGER,finish TEXT)',
  'CREATE INDEX IF NOT EXISTS days ON sessions(day)',
  'CREATE TABLE IF NOT EXISTS marks(sid TEXT,student TEXT,name TEXT,status TEXT,arrival TEXT,departure TEXT,device INTEGER,received INTEGER,PRIMARY KEY(sid,student))',
  'CREATE TABLE IF NOT EXISTS audit(t INTEGER,actor TEXT,action TEXT,detail TEXT)',
  'CREATE TABLE IF NOT EXISTS monitor(t INTEGER,kind TEXT,status TEXT)',
  ...extensions,
  'CREATE TRIGGER IF NOT EXISTS mail_changed AFTER UPDATE OF qr,name,g,active ON students WHEN OLD.qr<>NEW.qr OR OLD.name<>NEW.name OR OLD.g<>NEW.g OR OLD.active<>NEW.active BEGIN UPDATE qr_contacts SET stamp=hex(randomblob(16)) WHERE student=OLD.id; END',
  'CREATE TRIGGER IF NOT EXISTS mail_removed AFTER DELETE ON students BEGIN DELETE FROM qr_contacts WHERE student=OLD.id; END',
]
const str = (s, len = 100) => {
  check(
    typeof s === 'string' && s.trim() && s.length <= len && !s.includes('\0'),
    'Invalid text or missing field',
  )
  return s.trim()
}
const coords = (x) =>
  x &&
  Number.isFinite(x.lat) &&
  Math.abs(x.lat) <= 90 &&
  Number.isFinite(x.lon) &&
  Math.abs(x.lon) <= 180
function inside(x, y) {
  if (!coords(y) || !coords(x)) return false
  const h = Math.PI / 360
  return (
    12742000 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin((x.lat - y.lat) * h) ** 2 +
              Math.cos(2 * h * x.lat) * Math.cos(2 * h * y.lat) * Math.sin((x.lon - y.lon) * h) ** 2,
          ),
        ),
      ) <=
    x.radius
  )
}
const dayMs = 86400000
export function run(q, config, user, b, authorized = false, now = Date.now(), hosted = false, changes) {
  config = { ...defaults(), ...config }
  migrate(q, config, now)
  let one = (...args) => q(...args)[0],
    get = (k) =>
      k === 'revision' && q.revision
        ? q.revision()
        : JSON.parse(one('SELECT v FROM system WHERE k=?', k)?.v || 'null'),
    set = (k, v) =>
      q('INSERT INTO system VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v))
  if (!hosted) config = { ...config, ...(get('groupConfig') || {}) }
  const { uid } = user,
    addr = user.email.toLowerCase(),
    act = b.action,
    recent = () => check(user.fresh, 'Sign out and sign in again to confirm this change.')
  const bundled = changes?.journal && ['import', 'scan', 'manual'].includes(act)
  const log = (detail = '') =>
    bundled
      ? (changes.log = { t: now, actor: addr, action: act, detail: String(detail).slice(0, 1000) })
      : q('INSERT INTO audit VALUES(?,?,?,?)', now, addr, act, String(detail).slice(0, 1000))
  const year = get('year') ?? config.year,
    expiry = config.qrDays ? now + config.qrDays * dayMs : 0
  const owner = get('owner'),
    roles = get('roles') || config.roles,
    pending = get('transfer')
  if (!owner) {
    if (act === 'state') return { locked: true }
    check(
      act === 'activate' && authorized && addr === config.owner.toLowerCase(),
      'Check the designated account and activation code.',
    )
    recent()
    set('owner', uid)
    set('year', year)
    set('revision', id())
    set('roles', config.roles)
    q('INSERT INTO staff VALUES(?,?,?,?)', uid, addr, 'owner', '[]')
    log()
    return {}
  }
  const member = one('SELECT * FROM staff WHERE uid=?', uid)
  const findRole = (rid) => roles.find((r) => r.id === rid && r.enabled)
  const isOwner = owner === uid
  function contact(code, value) {
    if (value === undefined) return
    check(
      hosted && isOwner && typeof value === 'string' && value.length <= 254 && !/[\r\n]/.test(value),
      'Check the owner-only QR email field.',
    )
    const address = value.trim()
    if (!address) q('DELETE FROM qr_contacts WHERE student=?', code)
    else
      q(
        'INSERT INTO qr_contacts VALUES(?,?,?,hex(randomblob(16))) ON CONFLICT(student) DO UPDATE SET email=excluded.email,normalized=excluded.normalized,stamp=excluded.stamp WHERE email<>excluded.email',
        code,
        address,
        mailbox(address),
      )
  }
  function backupPage(cursor) {
    const page = archivePage(q, config, cursor)
    if (hosted && isOwner && page.table === 'students' && page.rows.length) {
      const addresses = new Map(
        q(
          'SELECT student,email FROM qr_contacts WHERE student IN (SELECT value FROM json_each(?))',
          JSON.stringify(page.rows.map((x) => x.id)),
        ).map((x) => [x.student, x.email]),
      )
      for (const x of page.rows) if (addresses.has(x.id)) x.contactEmail = addresses.get(x.id)
    }
    return page
  }
  const role = isOwner
    ? { name: config.ownerLabel, id: 'owner', perm: keys, scope: 'All', home: 'Overview' }
    : findRole(member?.role)
  const groups = member ? JSON.parse(member.groupset) : []
  const has = (k) => role?.perm.includes(k),
    need = (k) => check(has(k), 'This action is restricted.')
  const permitted = (g) => role?.scope === 'All' || groups.includes(g)
  const group = (g) => {
    check(config.groups.includes(g) && permitted(g), 'Group outside your assignment.')
    return g
  }
  const onlyOwner = () => {
    check(isOwner, 'Only the owner can do that.')
    recent()
  }
  const inviteRole = (person, rid) => {
    const role = findRole(rid),
      authority = findRole(person?.role)
    check(
      role && person && (person.uid === owner || permissible(authority, role, roles)),
      'Role exceeds invitation authority.',
    )
  }
  if (act === 'accept') {
    const inv = one('SELECT * FROM invites WHERE code=?', b.code)
    check(
      !member && inv && inv.email === addr && inv.expires > now,
      'Invitation expired, already used or for another account.',
    )
    inviteRole(one('SELECT * FROM staff WHERE uid=?', inv.issuer), inv.role)
    q('INSERT INTO staff VALUES(?,?,?,?)', uid, addr, inv.role, inv.groupset)
    q('DELETE FROM invites WHERE email=?', addr)
    q('DELETE FROM recovery')
    set('revision', id())
    log(inv.role)
    return {}
  }
  if (act === 'participant' && hosted) {
    if (b.registration) {
      const form = get('registration')
      check(form && form.token === b.token, 'Registration is closed.')
      if (!b.submit) return { questions: form.questions, title: config.title }
      check(one('SELECT count(*) n FROM applicants').n < 250, 'Registration full.')
      const answers = form.questions.map((question, i) => [
        question,
        b.answers?.[i] ? str(b.answers[i], 120) : '',
      ])
      q(
        'INSERT OR REPLACE INTO applicants VALUES(?,?,?,?)',
        addr,
        str(b.name),
        JSON.stringify(answers),
        now,
      )
      set('revision', id())
      return { message: 'Application sent for approval.' }
    }
    if (b.portal) {
      const rows = q(
        `SELECT m.student,m.name,s.name AS session,s.id AS sid,s.day,m.status,m.arrival,m.departure,f.relation
        FROM family f JOIN students st ON st.id=f.student AND st.active=1 JOIN marks m ON m.student=f.student JOIN sessions s ON s.id=m.sid
        WHERE f.account=? AND NOT EXISTS (SELECT 1 FROM recycle r WHERE r.sid=m.sid AND r.student IN ('',m.student)) ORDER BY s.day DESC,s.rowid DESC,m.student DESC LIMIT 200`,
        addr,
      )
      if (b.excuse) {
        const x = rows.find((x) => x.student === b.student && x.sid === b.sid)
        check(x && x.status === 'Absent', 'Only linked absences may be excused.')
        check(
          !one('SELECT 1 FROM excuses WHERE sid=? AND student=?', x.sid, x.student),
          'Already submitted.',
        )
        q('INSERT INTO excuses VALUES(?,?,?,?,?)', x.sid, x.student, addr, str(b.excuse, 300), 'Pending')
        log(x.sid + ' · ' + x.student + ' · excuse')
        set('revision', id())
        return {}
      }
      const results = q('SELECT sid,student,result FROM excuses WHERE account=?', addr)
      for (const r of rows)
        r.excuse = results.find((v) => v.sid === r.sid && v.student === r.student)?.result
      return { rows }
    }
    const gate = get('gate'),
      today = clock(config.zone, now)
    check(
      gate && gate.token === b.token && now < gate.until,
      'This code has expired. Scan the current code.',
    )
    if (gate.fence)
      check(inside(gate.fence, b.position), 'Location unavailable or outside the allowed area.')
    const s = one('SELECT * FROM sessions WHERE id=?', gate.sid)
    check(s && !s.closed && s.day === today.date && today.time <= s.finish, 'Session unavailable.')
    const st = b.linked
      ? one(
          "SELECT students.* FROM students JOIN family ON family.student=students.id WHERE family.relation='Student' AND family.account=? AND students.id=? AND students.active=1 AND students.g=?",
          addr,
          str(b.linked, 50),
          s.g,
        )
      : one('SELECT * FROM students WHERE qr=? AND active=1 AND g=?', str(b.value, 512), s.g)
    const m =
      st &&
      one(
        "SELECT * FROM marks WHERE sid=? AND student=? AND NOT EXISTS (SELECT 1 FROM recycle WHERE sid=? AND student IN ('',?))",
        s.id,
        st.id,
        s.id,
        st.id,
      )
    const exp = st && one('SELECT expires FROM profiles WHERE student=?', st.id)?.expires
    check(m && (!exp || exp > now), 'Check your credential and session.')
    const time = today.time + ':' + String(new Date(now).getUTCSeconds()).padStart(2, '0')
    const r = recordVisit(q, s, st, m, getPolicy(q, config, s), time, { out: gate.out }, hosted)
    q(
      'UPDATE marks SET status=?,arrival=?,departure=?,received=?,device=NULL WHERE sid=? AND student=?',
      r.status,
      r.arrival,
      r.departure,
      now,
      s.id,
      st.id,
    )
    log(s.id + ' · ' + st.id + ' · ' + r.status)
    set('revision', id())
    return { message: 'Recorded at ' + time }
  }
  check(member && role, 'No active staff assignment for this Google account.')
  const today = clock(config.zone, now)
  const session = () => {
    const s = one('SELECT * FROM sessions WHERE id=?', b.sid)
    check(s, 'Choose a session first.')
    group(s.g)
    return s
  }
  const where = role.scope === 'All' ? '1' : 'g IN (SELECT value FROM json_each(?))'
  const args =
    role.scope === 'All' ? [] : [JSON.stringify(groups.filter((g) => config.groups.includes(g)))]
  const stamp = () => {
    if (!bundled) set('revision', id())
  }
  if (act === 'restore' && b.targetRevision !== undefined)
    check(
      b.targetRevision === get('revision'),
      'Target changed. Verify the backup against this tracker again.',
    )
  if (
    ![
      'report',
      'revision',
      'state',
      'prepare',
      'backupPage',
      'recoveryInfo',
      'restorePart',
      'restoreCancel',
      'backup',
      'usage',
    ].includes(act)
  )
    if (act !== 'scan' && act !== 'edit') stamp()
  if (
    [
      'roles',
      'assign',
      'remove',
      'transfer',
      'cancelTransfer',
      'takeOwnership',
      'invite',
      'cancelInvite',
      'anonymize',
      'restore',
      'rotate',
      'archive',
    ].includes(act)
  )
    q('DELETE FROM recovery')
  // Shared trackers have one open roster for the local calendar day.
  const offlineDays = get('offlineDays') || 1
  const delayedDay = b.change?.day
  const earlier = hosted && delayedDay && delayedDay !== today.date
  if (earlier)
    check(
      offlineDays > 1 &&
        /^\d{4}-\d{2}-\d{2}$/.test(delayedDay) &&
        delayedDay < today.date &&
        Date.parse(today.date) - Date.parse(delayedDay) <= offlineDays * dayMs,
      'The session date has passed. Review the offline session.',
    )
  const daily = (key = config.groups[0], date = today.date) => {
    const g = group(key)
    const open = one("SELECT * FROM sessions WHERE g=? AND day=? AND name='Daily check-in'", g, date)
    if (open) return open
    const sid = createSession(q, config, date, g, 'Daily check-in', config, true)
    if (!sid) return
    stamp()
    return one('SELECT * FROM sessions WHERE id=?', sid)
  }
  const credential = (value) => {
    if (!hosted || !b.change || !value) return 'AF1-' + id()
    need('qr')
    check(
      typeof value === 'string' &&
        /^AF1-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value),
      'Invalid offline credential.',
    )
    return value
  }
  switch (act) {
    case 'addGroup':
    case 'renameGroup':
    case 'deleteGroup': {
      check(!hosted && isOwner, 'Owner access required.')
      const { next, editing, old, name } = changeGroups(q, config, b, year)
      if (editing && get('defaultGroup') === old) set('defaultGroup', name)
      set('groupConfig', {
        groups: next.groups,
        units: next.units,
        schedules: next.schedules,
        defaultGroup: next.defaultGroup,
      })
      log(name)
      return { message: 'Groups updated' }
    }
    case 'setDefaultGroup': {
      check(isOwner, 'Owner access required.')
      set('defaultGroup', group(b.g))
      log(b.g)
      return { message: 'Default group saved' }
    }
    case 'revision':
      return { revision: get('revision') }
    case 'state': {
      const scope = config.groups.filter(permitted)
      if (config.shared && has('scan')) for (const g of scope) daily(g)
      const out = {
        role: config.shared && has('scan') ? { ...role, home: 'Scanner' } : role,
        year,
        retentionDays: get('retentionDays') ?? config.retain,
        offlineDays,
        statuses: get('liveStatuses') || config.statuses,
        fields: has('attributes') || has('edit') ? config.fields : [],
        units: Object.fromEntries(scope.map((g) => [g, config.units[g] || ''])),
        groups: scope,
        defaultGroup:
          [get('defaultGroup'), config.defaultGroup].find((g) => scope.includes(g)) ?? scope[0],
        email: addr,
        uid,
        roles: isOwner ? roles : has('invite') ? roles.filter((r) => permissible(role, r, roles)) : [],
        transfer: pending && (isOwner || pending.to === uid) && pending.until > now ? pending : null,
      }
      if (isOwner && hosted) {
        out.registration = get('registration')
        out.applicants = q('SELECT * FROM applicants ORDER BY created')
      }
      if (isOwner && hosted)
        out.excuses = q(
          "SELECT e.*,s.day,s.name FROM excuses e JOIN sessions s ON s.id=e.sid WHERE result='Pending'",
        )
      if (isOwner && hosted) out.family = q('SELECT * FROM family ORDER BY student')
      if (isOwner)
        out.delayed = q(
          'SELECT d.*,s.name AS session,m.name FROM delayed d JOIN sessions s ON d.sid=s.id JOIN marks m ON d.sid=m.sid AND d.student=m.student ORDER BY stamp LIMIT 250',
        )
      if (isOwner)
        out.bin = q(
          'SELECT r.*,s.name AS session,s.day,m.name FROM recycle r JOIN sessions s ON s.id=r.sid LEFT JOIN marks m ON m.sid=r.sid AND m.student=r.student ORDER BY r.t DESC LIMIT 250',
        )
      if (has('people')) {
        out.staff = q('SELECT * FROM staff')
        out.invites = q('SELECT email,role,expires FROM invites WHERE expires>?', now)
        out.labels = Object.fromEntries(roles.map((r) => [r.id, r.name]))
      }
      if (has('roster')) {
        out.students = q(
          'SELECT id,name,g,active' +
            (has('qr') ? ',qr' : '') +
            (isOwner && hosted
              ? ",coalesce((select email from qr_contacts where student=students.id),'') as contactEmail,(select stamp from qr_contacts where student=students.id) as mailStamp"
              : '') +
            ',profiles.expires' +
            (has('attributes') ? ',profiles.extra' : '') +
            ' FROM students LEFT JOIN profiles ON students.id=profiles.student WHERE ' +
            where +
            ' ORDER BY name',
          ...args,
        )
        if (has('attributes')) for (const st of out.students) st.extra = JSON.parse(st.extra || '{}')
      }
      if (isOwner)
        out.enrollments = q(
          'SELECT year,g,COUNT(*) AS size FROM enrollments GROUP BY year,g ORDER BY year DESC',
        )
      if (has('audit')) {
        out.logs = q('SELECT * FROM audit ORDER BY rowid DESC LIMIT 150')
        if (q.recentLogs)
          out.logs = [...q.recentLogs(), ...out.logs].sort((a, b) => b.t - a.t).slice(0, 150)
      }
      if (has('health')) {
        out.health = q(
          'SELECT * FROM monitor WHERE rowid IN (SELECT rowid FROM monitor ORDER BY rowid DESC LIMIT 60) OR rowid IN (SELECT max(rowid) FROM monitor GROUP BY kind) ORDER BY rowid DESC',
        )
        out.heartbeat = get('heartbeat')
        out.lastBackup = get('lastBackup')
        out.recovery = q('SELECT t FROM recovery ORDER BY t DESC')
        out.version = get('schemaVersion')
      }
      if (has('scan') || has('sessions') || has('records'))
        out.sessions = q(
          "SELECT * FROM sessions WHERE id NOT IN (SELECT sid FROM recycle WHERE student='') AND " +
            where +
            ' ORDER BY closed,day DESC,rowid DESC LIMIT 250',
          ...args,
        )
      if (config.shared && out.sessions)
        out.sessions = out.sessions.filter((x) => x.day === today.date || x.closed)
      // Never expose attendance history, even as a flag, to restricted roles.
      if (isOwner && !out.sessions?.some((x) => x.closed))
        out.hasAttendance = !!one(
          'SELECT 1 FROM marks WHERE arrival IS NOT NULL OR departure IS NOT NULL LIMIT 1',
        )
      out.revision = get('revision')
      return out
    }
    case 'report': {
      need('records')
      if (b.export) {
        need('csv')
        log('CSV / print')
      }
      check(
        !b.revision || b.revision === get('revision'),
        'Attendance changed during export. Refresh and try again.',
      )
      if (changes?.ids)
        return {
          ...rowsFor(
            q,
            '(' +
              where +
              ") AND (marks.sid,marks.student) IN (SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?))",
            [...args, JSON.stringify(changes.ids)],
            b,
            config,
          ),
          revision: get('revision'),
        }
      return { ...rowsFor(q, where, args, b, config), revision: get('revision') }
    }
    case 'usage':
      need('health')
      return {
        usage: b.summary
          ? q('SELECT * FROM usage WHERE day=?', new Date(now).toISOString().slice(0, 10))
          : q('SELECT * FROM usage ORDER BY day DESC LIMIT 7'),
      }
    case 'rollover': {
      onlyOwner()
      const next = str(b.year, 59)
      check(
        next !== year && !one('SELECT 1 FROM enrollments WHERE year=?', next),
        'Choose a new academic year.',
      )
      check(!one('SELECT 1 FROM sessions WHERE closed=0'), 'Close current sessions first.')
      const mapping = new Map(b.mapping)
      check(
        config.groups.every((g) => mapping.has(g)),
        'Complete every group assignment.',
      )
      for (const g of config.groups) if (mapping.get(g) !== null) group(mapping.get(g))
      check(
        !q(
          'SELECT 1 FROM students WHERE active=1 AND g NOT IN (SELECT value FROM json_each(?)) LIMIT 1',
          JSON.stringify(config.groups),
        ).length,
        'Restore missing groups before rollover.',
      )
      const moves = JSON.stringify(Object.fromEntries(mapping))
      q(
        'INSERT INTO enrollments SELECT ?,s.id,m.value FROM students s JOIN json_each(?) m ON m.key=s.g WHERE s.active=1 AND m.value IS NOT NULL',
        next,
        moves,
      )
      q(
        "UPDATE students SET active=0,qr='retired-'||lower(hex(randomblob(16))) WHERE active=1 AND g IN (SELECT key FROM json_each(?) WHERE value IS NULL)",
        moves,
      )
      q(
        'UPDATE students SET g=(SELECT g FROM enrollments WHERE year=? AND student=students.id) WHERE active=1',
        next,
      )
      set('year', next)
      log(year + ' → ' + next)
      return {}
    }
    case 'anonymize': {
      onlyOwner()
      const st = one('SELECT * FROM students WHERE id=?', b.id)
      check(st && !st.active, 'Archive the member first.')
      const replacement = 'Removed-' + id()
      q('UPDATE marks SET student=?,name=? WHERE student=?', replacement, 'Removed student', st.id)
      q('UPDATE visits SET student=? WHERE student=?', replacement, st.id)
      q('DELETE FROM enrollments WHERE student=?', st.id)
      for (const table of ['family', 'delayed', 'excuses'])
        q('DELETE FROM ' + table + ' WHERE student=?', st.id)
      q('UPDATE recycle SET student=? WHERE student=?', replacement, st.id)
      q('DELETE FROM profiles WHERE student=?', st.id)
      q('DELETE FROM students WHERE id=?', st.id)
      q(
        "UPDATE audit SET detail='Removed student' WHERE (action IN ('edit','archive','rotate') AND detail=?) OR (action IN ('manual','correct','scan') AND substr(detail,37,length(?)+6)=' · '||?||' · ')",
        st.id,
        st.id,
        st.id,
      )
      q.redact?.(st.id)
      log('Archived member de-identified')
      return {}
    }
    case 'roles':
      onlyOwner()
      validRoles(b.roles, config.ownerLabel)
      for (const row of q("SELECT role FROM staff WHERE role!='owner'"))
        check(
          b.roles.some((r) => r.id === row.role),
          'Reassign staff before deleting their role.',
        )
      set('roles', b.roles)
      q('DELETE FROM invites')
      set('transfer', null)
      log(
        'Before ' +
          roles.map((x) => x.name).join(', ') +
          ' → After ' +
          b.roles.map((x) => x.name).join(', '),
      )
      return {}
    case 'invite': {
      need('invite')
      recent()
      inviteRole(member, b.role)
      const mail = str(b.email, 254).toLowerCase()
      check(
        email(mail) && !one('SELECT uid FROM staff WHERE email=?', mail),
        'Check email or existing membership.',
      )
      const assigned = findRole(b.role).scope === 'Assigned' ? [...new Set(b.groups.map(group))] : []
      check(assigned.length || findRole(b.role).scope === 'All', 'Choose assigned groups.')
      const code = id() + id()
      q('DELETE FROM invites WHERE email=? OR expires<?', mail, now)
      q(
        'INSERT INTO invites VALUES(?,?,?,?,?,?)',
        code,
        mail,
        b.role,
        JSON.stringify(assigned),
        now + 2 * dayMs,
        uid,
      )
      log(mail)
      return { code }
    }
    case 'cancelInvite':
      onlyOwner()
      q('DELETE FROM invites WHERE email=?', b.email)
      log(b.email)
      return {}
    case 'remove':
    case 'assign': {
      onlyOwner()
      check(b.uid !== owner && one('SELECT uid FROM staff WHERE uid=?', b.uid))
      const describe = () => {
        const x = one('SELECT * FROM staff WHERE uid=?', b.uid)
        return x ? x.email + ' · ' + x.role + ' · ' + x.groupset : 'Removed'
      }
      const before = describe()
      if (act === 'remove') q('DELETE FROM staff WHERE uid=?', b.uid)
      else {
        check(findRole(b.role))
        let gs = findRole(b.role).scope === 'All' ? [] : b.groups.map(group)
        check(gs.length || findRole(b.role).scope === 'All', 'Assign at least one group')
        q('UPDATE staff SET role=?,groupset=? WHERE uid=?', b.role, JSON.stringify(gs), b.uid)
      }
      q('DELETE FROM invites WHERE issuer=?', b.uid)
      set('transfer', null)
      log('Before ' + before + ' → After ' + describe())
      return {}
    }
    case 'transfer': {
      onlyOwner()
      let target = one('SELECT * FROM staff WHERE uid=?', b.uid)
      check(b.uid !== owner && target && findRole(target.role), 'Choose another active staff member.')
      set('transfer', { to: b.uid, until: now + 2 * dayMs })
      log(target.email)
      return {}
    }
    case 'cancelTransfer':
      onlyOwner()
      set('transfer', null)
      log()
      return {}
    case 'takeOwnership':
      recent()
      check(!isOwner && pending?.to === uid && pending.until > now, 'Transfer expired or cancelled.')
      q('DELETE FROM staff WHERE uid=?', owner)
      q("UPDATE staff SET role='owner',groupset='[]' WHERE uid=?", uid)
      set('owner', uid)
      set('transfer', null)
      q('DELETE FROM invites')
      log(owner)
      return {}
    case 'quickMigration': {
      onlyOwner()
      check(
        config.shared &&
          !one('SELECT 1 FROM students LIMIT 1') &&
          !one('SELECT 1 FROM sessions LIMIT 1'),
        'Start with an empty shared tracker.',
      )
      check(
        Array.isArray(b.people) &&
          b.people.length > 0 &&
          b.people.length <= 1000 &&
          Array.isArray(b.rows) &&
          b.rows.length <= 3000,
        'For shared migration use 1–1,000 participants and up to 3,000 scans.',
      )
      const membership = new Map(),
        people = new Map(),
        codes = new Set()
      for (const person of b.people) {
        const code = str(person.id, 50),
          token = str(person.qr, 512),
          name = str(person.name || code)
        check(!people.has(code) && !codes.has(token), 'Duplicate participant or QR code.')
        const g = group(person.group || config.groups[0])
        membership.set(code, g)
        people.set(code, name)
        codes.add(token)
        q('INSERT INTO students VALUES(?,?,?,?,1)', code, name, g, token)
        q(
          'INSERT INTO profiles VALUES(?,?,?)',
          code,
          JSON.stringify(details(config.fields, person.extra)),
          expiry,
        )
        q('INSERT INTO enrollments VALUES(?,?,?)', year, code, g)
      }
      const sessions = new Map(),
        counts = new Map()
      for (const row of b.rows.slice().sort((a, b) => a.at - b.at)) {
        check(
          people.has(row.id) &&
            Number.isSafeInteger(row.at) &&
            row.at > 0 &&
            row.at <= now + 60000 &&
            ['In', 'Out'].includes(row.action),
          'Check the participant or date on a saved scan.',
        )
        const { date, time } = clock(config.zone, row.at)
        const key = JSON.stringify([date, row.id]),
          n = 1 + (counts.get(key) || 0)
        counts.set(key, n)
        const current = date === today.date && n === 1 && row.action === 'In'
        const g = membership.get(row.id),
          slot = JSON.stringify([g, current ? 'daily' : date + '-' + n])
        if (current && !sessions.has(slot)) sessions.set(slot, daily(g).id)
        if (!sessions.has(slot)) {
          const sid = id()
          q(
            'INSERT INTO sessions VALUES(?,?,?,?,1,?,?,?,?)',
            sid,
            'Imported scans ' + n,
            g,
            date,
            '00:00',
            1439,
            0,
            '23:59',
          )
          q('INSERT INTO policy VALUES(?,?)', sid, JSON.stringify(rule(config, date)))
          sessions.set(slot, sid)
        }
        const sid = sessions.get(slot)
        const markTime = time + ':' + String(new Date(row.at).getUTCSeconds()).padStart(2, '0')
        if (current) q('DELETE FROM marks WHERE sid=? AND student=?', sid, row.id)
        q(
          'INSERT INTO marks VALUES(?,?,?,?,?,?,?,?)',
          sid,
          row.id,
          people.get(row.id),
          row.status === 'Late' ? 'Late' : 'Present',
          row.action === 'In' ? markTime : null,
          row.action === 'Out' ? markTime : null,
          row.at,
          now,
        )
        if (row.action === 'In')
          q('INSERT INTO visits VALUES(?,?,?,NULL,?)', sid, row.id, markTime, id())
      }
      log(b.people.length + ' people, ' + b.rows.length + ' historical scans')
      return {
        message:
          'Imported ' + b.people.length + ' participants and ' + b.rows.length + ' historical scans',
      }
    }
    case 'setStatuses': {
      onlyOwner()
      check(Array.isArray(b.statuses))
      const statuses = b.statuses.map(({ name, credit, exclude, icon, color }) => ({
        name,
        credit,
        exclude: !!exclude,
        icon: icon || '●',
        color: color || '#2563eb',
      }))
      check(
        statuses.every(
          (x) =>
            typeof x.color === 'string' &&
            /^#[a-f0-9]{6}$/i.test(x.color) &&
            typeof x.icon === 'string' &&
            x.icon.length <= 8 &&
            x.name !== 'Pending sync',
        ),
        'Invalid status style.',
      )
      verifyPolicy({ ...config, statuses })
      set('liveStatuses', statuses)
      log('Updated attendance options')
      return { message: 'Saved for new sessions' }
    }
    case 'historyImport': {
      onlyOwner()
      check(Array.isArray(b.rows) && b.rows.length && b.rows.length <= 500, 'Choose 1–500 rows.')
      const map = new Map()
      for (const x of b.rows) {
        const who = one('SELECT * FROM students WHERE id=?', str(x.id, 50))
        check(who, 'Import the roster first. Missing ID ' + x.id)
        const day = str(x.day, 10),
          name = str(x.session || 'Imported attendance')
        check(
          /^\d{4}-\d{2}-\d{2}$/.test(day) &&
            Number.isFinite(Date.parse(day)) &&
            new Date(day).toISOString().slice(0, 10) === day &&
            day <= today.date,
          'Use YYYY-MM-DD dates through today.',
        )
        const sign = (t) =>
          !t ? null : /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(t) ? t : undefined
        const arrival = sign(x.arrival),
          departure = sign(x.departure)
        check(
          arrival !== undefined &&
            departure !== undefined &&
            (!departure || (arrival && arrival <= departure)),
          'Review arrival and departure times.',
        )
        const key = JSON.stringify([day, name, who.g])
        if (!map.has(key)) {
          check(
            !one('SELECT 1 FROM sessions WHERE day=? AND name=? AND g=?', day, name, who.g),
            'Session already exists. No changes made.',
          )
          const sid = id(),
            policy = rule({ ...config, statuses: get('liveStatuses') || config.statuses }, day, config)
          policy.year = year
          q(
            'INSERT INTO sessions VALUES(?,?,?,?,1,?,?,?,?)',
            sid,
            name,
            who.g,
            day,
            '00:00',
            0,
            1,
            '23:59',
          )
          q('INSERT INTO policy VALUES(?,?)', sid, JSON.stringify(policy))
          map.set(key, { sid, policy })
        }
        const { sid, policy } = map.get(key)
        const status = x.status || (arrival ? 'Present' : 'Absent')
        check(
          Object.hasOwn(policy.credits, status) &&
            status !== 'Pending' &&
            !(arrival && ['Absent', 'Excused'].includes(status)),
          'Review attendance status.',
        )
        check(!one('SELECT 1 FROM marks WHERE sid=? AND student=?', sid, who.id), 'Duplicate entry.')
        q(
          'INSERT INTO marks VALUES(?,?,?,?,?,?,NULL,?)',
          sid,
          who.id,
          who.name,
          status,
          arrival,
          departure,
          now,
        )
        if (arrival) q('INSERT INTO visits VALUES(?,?,?,?,?)', sid, who.id, arrival, departure, id())
      }
      log(b.rows.length)
      return { message: b.rows.length + ' historical records imported' }
    }
    case 'bulkRoster': {
      check(Array.isArray(b.items) && b.items.length && b.items.length <= 100, 'Select 1–100 members.')
      check(new Set(b.items.map((x) => x.id)).size === b.items.length, 'Duplicate selection.')
      for (const x of b.items) {
        const target = one('SELECT * FROM students WHERE id=?', x.id)
        check(
          target &&
            permitted(target.g) &&
            x.name === target.name &&
            x.g === target.g &&
            x.active === target.active,
          'Roster changed. Refresh selection.',
        )
        if (b.kind === 'edit') {
          need('edit')
          const extra = JSON.parse(
            one('SELECT extra FROM profiles WHERE student=?', x.id)?.extra || '{}',
          )
          run(
            q,
            config,
            user,
            { action: 'edit', id: x.id, g: b.group || x.g, name: x.next || x.name, extra },
            false,
            now,
            hosted,
          )
        } else {
          need('archive')
          check(['archive', 'restore'].includes(b.kind))
          if (!!x.active === (b.kind === 'archive'))
            run(q, config, user, { action: 'archive', id: x.id }, false, now, hosted)
        }
      }
      return { message: b.items.length + ' members processed' }
    }
    case 'import': {
      need('edit')
      check(
        Array.isArray(b.rows) && b.rows.length > 0 && b.rows.length <= 200,
        'Import 1–200 rows at a time.',
      )
      for (const s of b.rows) {
        const code = str(s.id, 50)
        check(!one('SELECT id FROM students WHERE id=?', code), 'Duplicate ID ' + code)
        q('INSERT INTO students VALUES(?,?,?,?,1)', code, str(s.name), group(s.g), credential(s.issued))
        const extra = JSON.stringify(details(config.fields, s.extra))
        if (!hosted || expiry || extra !== '{}')
          q('INSERT INTO profiles VALUES(?,?,?)', code, extra, expiry)
        contact(code, s.contactEmail)
        q('INSERT INTO enrollments VALUES(?,?,?)', year, code, s.g)
        if (config.shared)
          q(
            "INSERT OR IGNORE INTO marks(sid,student,name,status) SELECT id,?,?,'Pending' FROM sessions WHERE day=? AND g=? AND closed=0",
            code,
            str(s.name),
            today.date,
            s.g,
          )
      }
      log(b.rows.length)
      return {}
    }
    case 'edit':
    case 'rotate':
    case 'archive': {
      need(act === 'rotate' ? 'qr' : act)
      const s = one('SELECT * FROM students WHERE id=?', b.id)
      check(s)
      group(s.g)
      const prior = hosted && b.change?.student
      if (prior) {
        check(
          ['name', 'g', 'active', ...(has('qr') ? ['qr'] : [])].every(
            (k) => !(k in prior) || prior[k] === s[k],
          ),
          'Member changed on another device. Review the pending change.',
        )
        if (isOwner && b.contactEmail !== undefined && prior.contactEmail !== undefined)
          check(
            prior.contactEmail ===
              (one('SELECT email FROM qr_contacts WHERE student=?', b.id)?.email || ''),
            'QR email changed on another device. Review before editing.',
          )
        if (has('attributes') && prior.extra)
          check(
            JSON.stringify(prior.extra) ===
              (one('SELECT extra FROM profiles WHERE student=?', b.id)?.extra || '{}'),
            'Member details changed on another device.',
          )
      }
      if (act === 'edit') {
        const name = str(b.name)
        group(b.g)
        if (
          s.name === name &&
          s.g === b.g &&
          (b.contactEmail === undefined ||
            (hosted &&
              isOwner &&
              typeof b.contactEmail === 'string' &&
              b.contactEmail ===
                (one('SELECT email FROM qr_contacts WHERE student=?', b.id)?.email || ''))) &&
          (!has('attributes') ||
            JSON.stringify(details(config.fields, b.extra)) ===
              (one('SELECT extra FROM profiles WHERE student=?', b.id)?.extra || '{}'))
        )
          return { unchanged: true }
        stamp()
        contact(b.id, b.contactEmail)
        if (has('attributes'))
          q(
            'INSERT INTO profiles(extra,student,expires) VALUES(?,?,0) ON CONFLICT(student) DO UPDATE SET extra=excluded.extra WHERE extra<>excluded.extra',
            JSON.stringify(details(config.fields, b.extra)),
            b.id,
          )
        q(
          'INSERT INTO enrollments VALUES(?,?,?) ON CONFLICT(year,student) DO UPDATE SET g=excluded.g WHERE g<>excluded.g',
          year,
          b.id,
          group(b.g),
        )
      } else
        q(
          'INSERT INTO profiles VALUES(?,?,?) ON CONFLICT(student) DO UPDATE SET expires=excluded.expires',
          b.id,
          '{}',
          expiry,
        )
      if (act === 'edit') {
        if (config.shared && s.g !== b.g) {
          q(
            "DELETE FROM marks WHERE student=? AND status='Pending' AND arrival IS NULL AND departure IS NULL AND sid IN (SELECT id FROM sessions WHERE closed=0 AND g=? AND day=?)",
            b.id,
            s.g,
            today.date,
          )
          q(
            "INSERT OR IGNORE INTO marks(sid,student,name,status) SELECT id,?,?,'Pending' FROM sessions WHERE day=? AND g=? AND closed=0",
            b.id,
            str(b.name),
            today.date,
            b.g,
          )
        }
        q('UPDATE students SET name=?,g=? WHERE id=?', str(b.name), group(b.g), b.id)
        q(
          'UPDATE marks SET name=? WHERE student=? AND sid IN (SELECT id FROM sessions WHERE closed=0 AND g=?)',
          str(b.name),
          b.id,
          b.g,
        )
      } else if (act === 'archive')
        q('UPDATE students SET active=1-active,qr=? WHERE id=?', credential(b.issued), b.id)
      else q('UPDATE students SET qr=? WHERE id=?', credential(b.issued), b.id)
      log(b.id)
      return {}
    }
    case 'retentionDays': {
      onlyOwner()
      check(
        Number.isInteger(b.days) && (b.days === 0 || (b.days >= 30 && b.days <= 7300)),
        'Choose 0 or 30–7300 days.',
      )
      log('Before ' + (get('retentionDays') ?? config.retain) + ' → After ' + b.days)
      set('retentionDays', b.days)
      return {}
    }
    case 'offlineDays':
      onlyOwner()
      check([1, 3, 7].includes(b.days))
      set('offlineDays', b.days)
      log('Before ' + offlineDays + ' → After ' + b.days)
      return {}
    case 'reviewDelayed': {
      onlyOwner()
      const x = one('SELECT * FROM delayed WHERE k=?', b.key)
      check(x, 'Already reviewed.')
      if (b.approve) {
        const s = one('SELECT * FROM sessions WHERE id=?', x.sid),
          st = one('SELECT * FROM students WHERE id=?', x.student)
        check(
          s &&
            st?.active &&
            s.g === st.g &&
            !one("SELECT 1 FROM recycle WHERE sid=? AND (student='' OR student=?)", x.sid, x.student),
          'Check session and member.',
        )
        const m = one('SELECT * FROM marks WHERE sid=? AND student=?', x.sid, x.student)
        check(m && (!m.received || !!x.departure), 'Existing mark needs manual review.')
        if (m.status === 'Absent' && !m.received) m.status = 'Pending'
        const time = clock(config.zone, x.stamp).time
        const res = recordVisit(q, s, st, m, getPolicy(q, config, s), time, { out: !!x.departure })
        q(
          'UPDATE marks SET arrival=?,departure=?,status=?,device=?,received=? WHERE sid=? AND student=?',
          res.arrival,
          res.departure,
          res.status,
          x.stamp,
          now,
          x.sid,
          x.student,
        )
      }
      q('DELETE FROM delayed WHERE k=?', x.k)
      log((b.approve ? 'Approved ' : 'Rejected ') + x.k)
      return {}
    }
    case 'registration': {
      onlyOwner()
      check(hosted)
      if (b.account) {
        const x = one('SELECT * FROM applicants WHERE account=?', b.account)
        check(x, 'Already reviewed.')
        if (b.approve) {
          const student = str(b.student, 50)
          run(
            q,
            config,
            user,
            { action: 'import', rows: [{ id: student, name: x.name, g: b.g }] },
            false,
            now,
            hosted,
          )
          q('INSERT INTO family VALUES(?,?,?)', student, x.account, 'Student')
        }
        q('DELETE FROM applicants WHERE account=?', x.account)
        log(b.approve ? 'Approved' : 'Declined')
        return {}
      }
      check(Array.isArray(b.questions) && b.questions.length <= 6, 'Use up to six questions.')
      set('registration', b.stop ? null : { token: id(), questions: b.questions.map((x) => str(x, 60)) })
      log(b.stop ? 'Closed' : 'Opened')
      return {}
    }
    case 'reviewExcuse': {
      onlyOwner()
      const x = one(
        "SELECT * FROM excuses WHERE sid=? AND student=? AND result='Pending'",
        b.sid,
        b.student,
      )
      check(x, 'Request already resolved.')
      if (b.approve) {
        check(
          one("SELECT 1 FROM marks WHERE sid=? AND student=? AND status='Absent'", x.sid, x.student),
          'The record changed. Review again.',
        )
        run(
          q,
          config,
          user,
          {
            action: 'correct',
            sid: x.sid,
            value: x.student,
            status: 'Excused',
            reason: 'Approved excuse',
          },
          false,
          now,
          hosted,
        )
      }
      q(
        'UPDATE excuses SET result=?,reason=? WHERE sid=? AND student=?',
        b.approve ? 'Approved' : 'Denied',
        '',
        x.sid,
        x.student,
      )
      log(x.sid + ' · ' + x.student + ' · ' + (b.approve ? 'Approved' : 'Denied'))
      return {}
    }
    case 'family': {
      onlyOwner()
      check(hosted && one('SELECT 1 FROM students WHERE id=?', b.student))
      const account = str(b.account, 200).toLowerCase()
      check(email(account) && ['Student', 'Parent'].includes(b.relation), 'Enter a valid Google email.')
      if (b.remove) q('DELETE FROM family WHERE student=? AND account=?', b.student, account)
      else q('INSERT OR REPLACE INTO family VALUES(?,?,?)', b.student, account, b.relation)
      log(b.student + ' · ' + (b.remove ? 'Removed' : b.relation))
      return {}
    }
    case 'gate': {
      check(isOwner && hosted)
      if (b.stop) {
        set('gate', null)
        return {}
      }
      const s = session()
      check(!s.closed && s.day === today.date && (!b.out || s.checkout), 'Select an open session today.')
      if (b.previous) check(get('gate')?.token === b.previous, 'Another display replaced this code.')
      const gate = { token: id(), sid: s.id, until: now + (b.rotate ? 90000 : 600000), out: !!b.out }
      if (b.fence) {
        check(
          coords(b.fence) && [50, 100, 250, 500].includes(b.fence.radius),
          'Choose a location and radius.',
        )
        const { lat, lon, radius } = b.fence
        gate.fence = { lat, lon, radius }
      }
      set('gate', gate)
      if (!b.previous) log(s.id)
      return gate
    }
    case 'checkpoints': {
      need('sessions')
      check(
        Array.isArray(b.stops) && b.stops.length >= 2 && b.stops.length <= 10,
        'Choose 2–10 checkpoints.',
      )
      const name = str(b.name, 50),
        stops = b.stops.map((x) => str(x, 40))
      check(new Set(stops.map((x) => x.toLowerCase())).size === stops.length, 'Use unique checkpoints.')
      const list = stops.map(
        (stop) =>
          run(q, config, user, { action: 'open', name: name + ' · ' + stop, g: b.g }, false, now, hosted)
            .sid,
      )
      return {
        sid: list[0],
        list,
        message: list.length + ' checkpoints opened. Choose a checkpoint in Scanner.',
      }
    }
    case 'open': {
      need('sessions')
      const g = group(b.g),
        day = earlier ? delayedDay : today.date
      check(
        config.days.includes(new Date(day + 'T12:00Z').getUTCDay()) && !blocked(config, day),
        'No attendance scheduled today.',
      )
      const w = b.window ? validWindow(b.window) : null
      const sid = createSession(
        q,
        config,
        day,
        g,
        str(b.name),
        w ? { ...config, checkout: w.checkout } : config,
        false,
        hosted && b.change ? b.change.key : undefined,
      )
      if (w) {
        const settings = getPolicy(q, config, { id: sid, day })
        check(
          (w.checkout ? w.outEnd : w.inEnd) <= settings.finish,
          'Time range exceeds the daily cutoff.',
        )
        q('UPDATE policy SET rules=? WHERE sid=?', JSON.stringify({ ...settings, window: w }), sid)
      }
      log(sid)
      return { sid }
    }
    case 'recycle':
    case 'undoRemoval': {
      onlyOwner()
      const s = one('SELECT * FROM sessions WHERE id=?', b.sid)
      const key = b.student || ''
      check(s?.closed, 'Finalize the session first.')
      if (key) check(one('SELECT 1 FROM marks WHERE sid=? AND student=?', b.sid, key), 'Unknown record.')
      if (act === 'recycle') q('INSERT OR IGNORE INTO recycle VALUES(?,?,?)', b.sid, key, now)
      else q('DELETE FROM recycle WHERE sid=? AND student=?', b.sid, key)
      log(b.sid)
      return { message: act === 'recycle' ? 'Moved to Recycle Bin' : 'Restored' }
    }
    case 'close': {
      need('sessions')
      let s = session()
      finish(q, s)
      log(s.id + ' · Before open → After closed')
      return {}
    }
    case 'prepare': {
      need('offline')
      let s = session()
      check(!s.closed)
      return {
        repeat: getPolicy(q, config, s).repeat,
        tokens: q(
          'SELECT qr FROM students JOIN marks ON marks.student=students.id LEFT JOIN profiles ON profiles.student=students.id WHERE (profiles.expires IS NULL OR profiles.expires=0 OR profiles.expires>?) AND marks.sid=? AND active=1 AND g=?',
          now,
          s.id,
          s.g,
        ).map((x) => x.qr),
      }
    }
    case 'scan':
    case 'manual':
    case 'correct': {
      need(act)
      const s =
          config.shared && !b.sid && b.change && b.dailyGroup && ['scan', 'manual'].includes(act)
            ? daily(b.dailyGroup, earlier ? delayedDay : today.date)
            : config.shared && act === 'scan' && !b.sid && b.device === undefined
              ? daily()
              : session(),
        correction = act === 'correct'
      check(s, 'Add participants before scanning.')
      check(
        !one("SELECT 1 FROM recycle WHERE sid=? AND (student='' OR student=?)", s.id, b.value),
        'Restore from the Recycle Bin first.',
      )
      const policy = getPolicy(q, config, s)
      if (b.event) {
        check(
          act === 'scan' && typeof b.event === 'string' && /^[a-z0-9-]{36}$/i.test(b.event),
          'Invalid event reference.',
        )
        const seen = changes?.replay?.(b.event) || one('SELECT * FROM receipts WHERE key=?', b.event)
        if (seen) {
          check(
            seen.uid === uid && seen.sid === s.id && (seen.out === undefined || seen.out === !!b.out),
          )
          return { message: 'Previously synchronized' }
        }
      }
      const hold =
        hosted &&
        offlineDays > 1 &&
        b.device !== undefined &&
        b.change &&
        (s.closed || s.day !== today.date || now - b.device >= dayMs)
      check(!s.closed || hold || correction, 'Session closed. Ask for a correction.')
      const st = one(
        'SELECT * FROM students WHERE ' + (act === 'scan' ? 'qr' : 'id') + '=?',
        str(b.value, config.shared ? 512 : 80),
      )
      check(
        st && (correction || (st.active && st.g === s.g)),
        'Unknown, revoked or ineligible credential.',
      )
      const exp = st && one('SELECT expires FROM profiles WHERE student=?', st.id)?.expires
      if (act === 'scan') check(!exp || exp > now, 'Expired QR. Request a replacement.')
      const m = one('SELECT * FROM marks WHERE sid=? AND student=?', s.id, st.id)
      if (changes && m && act === 'scan' && b.sid) changes.seq = JSON.stringify([s.id, st.id])
      check(m, 'Member outside the session roster.')
      let ts = now
      if (b.device !== undefined) {
        if (act === 'scan') need('offline')
        check(
          (act === 'scan' || (hosted && act === 'manual' && !!b.change)) &&
            Number.isSafeInteger(b.device) &&
            b.device <= now + 60000 &&
            now - b.device < (hosted && b.change ? offlineDays : 1) * dayMs,
          'Review device clock or expired scan.',
        )
        ts = b.device
      }
      let { date, time } = clock(config.zone, ts),
        arrival = m.arrival,
        departure = m.departure,
        status = m.status
      let warning = ''
      if (correction) {
        check(
          Object.hasOwn(policy.credits, b.status) && b.status !== 'Pending',
          'Invalid status for this session.',
        )
        status = b.status
        if (['Absent', 'Excused'].includes(status)) {
          arrival = departure = null
          q('DELETE FROM visits WHERE sid=? AND student=?', s.id, st.id)
        }
        log([s.id, st.id, m.status, status, str(b.reason, 300)].join(' · '))
      } else {
        check(date === s.day && time <= s.finish, 'Outside session date or cutoff.')
        if (hold) {
          q(
            'INSERT OR IGNORE INTO delayed VALUES(?,?,?,?,?,?)',
            b.change.key,
            s.id,
            st.id,
            ts,
            addr,
            +!!b.out,
          )
          if (b.event && bundled)
            changes.receipt = { key: b.event, uid, sid: s.id, stamp: now, out: !!b.out }
          else if (b.event) q('INSERT INTO receipts VALUES(?,?,?,?)', b.event, uid, s.id, now)
          stamp()
          log('Pending review ' + b.change.key)
          return { message: 'Awaiting owner review', review: true }
        }
        warning = windowWarning(policy.window, time, b.out)
        if (config.shared) time += ':' + String(new Date(ts).getUTCSeconds()).padStart(2, '0')
        ;({ arrival, departure, status } = recordVisit(q, s, st, m, policy, time, b, hosted))
        if (act === 'scan') stamp()
        if (b.event && bundled)
          changes.receipt = { key: b.event, uid, sid: s.id, stamp: now, out: !!b.out }
        else if (b.event) q('INSERT INTO receipts VALUES(?,?,?,?)', b.event, uid, s.id, now)
        log([s.id, st.id, status, b.device ? 'offline' : 'online', b.out ? 'out' : 'in'].join(' · '))
      }
      q(
        'UPDATE marks SET status=?,arrival=?,departure=?,device=?,received=? WHERE sid=? AND student=?',
        status,
        arrival,
        departure,
        b.device ?? null,
        now,
        s.id,
        st.id,
      )
      return {
        message:
          st.name +
          ' · ' +
          (b.out ? 'Checked out' : status) +
          ' · ' +
          date +
          ' ' +
          time +
          (warning ? ' · ' + warning : ''),
        warning,
      }
    }
    case 'recoveryInfo': {
      onlyOwner()
      const fields = Object.fromEntries(
        tables.map((t) => [t, q('PRAGMA table_info(' + t + ')').map((x) => x.name)]),
      )
      const counts = Object.fromEntries(
        ['students', 'sessions', 'marks'].map((t) => [t, one('SELECT COUNT(*) n FROM ' + t).n]),
      )
      return {
        fields,
        counts,
        ownerLabel: config.ownerLabel,
        groups: config.groups,
        project: config.id,
        owner: uid,
        revision: get('revision'),
        lastRestore: get('lastRestore'),
      }
    }
    case 'backupPage': {
      onlyOwner()
      check(!b.revision || get('revision') === b.revision, 'Tracker changed. Start a fresh backup.')
      const page = backupPage(b)
      if (!page.next) {
        log()
        set('lastBackup', now)
      }
      return {
        ...page,
        meta: {
          version: 2,
          project: config.id,
          owner,
          roles,
          year,
          offlineDays,
          liveStatuses: get('liveStatuses'),
          revision: get('revision'),
        },
      }
    }
    case 'restorePart': {
      onlyOwner()
      check(
        typeof b.batch === 'string' &&
          b.batch.length === 36 &&
          Number.isInteger(b.part) &&
          b.part >= 0 &&
          b.part < 256 &&
          typeof b.chunk === 'string' &&
          b.chunk.length <= 180000,
        'Invalid recovery chunk',
      )
      q('INSERT OR REPLACE INTO stage VALUES(?,?,?,?)', b.batch, b.part, b.chunk, now)
      return {}
    }
    case 'restoreCancel':
      onlyOwner()
      q('DELETE FROM stage WHERE batch=?', b.batch)
      return {}
    case 'backup': {
      onlyOwner()
      log()
      set('lastBackup', now)
      const data = {
        version: 2,
        project: config.id,
        owner,
        roles,
        year,
        offlineDays,
        liveStatuses: get('liveStatuses'),
      }
      let next = {}
      do {
        const page = backupPage(next)
        ;(data[page.table] ??= []).push(...page.rows)
        next = page.next
      } while (next)
      return data
    }
    case 'restore': {
      onlyOwner()
      let d = b.data
      if (b.batch) {
        const parts = q('SELECT part,payload FROM stage WHERE batch=? ORDER BY part', b.batch)
        check(
          parts.length &&
            (b.parts === undefined || b.parts === parts.length) &&
            parts.every((row, i) => row.part === i),
          'Incomplete recovery upload. Start again.',
        )
        d = JSON.parse(parts.map((x) => x.payload).join(''))
      }
      restore(q, config, d, uid)
      if (hosted && d.version === 2) for (const x of d.students) contact(x.id, x.contactEmail)
      if (d.version === 2) {
        if (d.liveStatuses)
          run(q, config, user, { action: 'setStatuses', statuses: d.liveStatuses }, false, now, hosted)
        if ([1, 3, 7].includes(d.offlineDays)) set('offlineDays', d.offlineDays)
      }
      // Check the stored data inside the transaction, before marking the batch complete.
      for (const t of ['students', 'sessions', 'marks']) {
        check(
          one('SELECT COUNT(*) n FROM ' + t).n === d[t].length,
          'Restored counts differ. Restore cancelled.',
        )
        const sample = d[t][0]
        if (!sample) continue
        const row =
          t === 'marks'
            ? one('SELECT * FROM marks WHERE sid=? AND student=?', sample.sid, sample.student)
            : one('SELECT * FROM ' + t + ' WHERE id=?', sample.id)
        const cols =
          t === 'students'
            ? ['qr', 'name']
            : t === 'sessions'
              ? ['day', 'name']
              : ['status', 'arrival', 'departure']
        check(
          row && cols.every((k) => row[k] === sample[k]),
          'Restored sample differs. Restore cancelled.',
        )
      }
      if (d.version === 2)
        check(
          JSON.stringify(get('roles')) === JSON.stringify(d.roles) &&
            one("SELECT uid FROM staff WHERE role='owner'")?.uid === uid,
          'Staff verification failed.',
        )
      if (b.batch) q('DELETE FROM stage WHERE batch=?', b.batch)
      set('lastRestore', b.batch || null)
      log(d.students.length)
      return { verified: true }
    }
    default:
      throw Error('Unsupported action')
  }
}

// Shared SQL updates for the hosted worker, standalone worker and local preview.
// The caller owns the transaction and checks owner access.
export function changeGroups(q, p, b, year) {
  const one = (...args) => q(...args)[0],
    a = b.action
  const removing = a === 'deleteGroup',
    editing = a !== 'addGroup',
    old = b.previous
  if (editing) check(old !== 'Everyone' && p.groups.includes(old), 'Select an existing group first.')
  const name = removing ? 'Everyone' : typeof b.name === 'string' ? b.name.trim() : ''
  if (!removing)
    check(
      name &&
        name.length <= 80 &&
        !/[<>\x00-\x1f]/.test(name) &&
        !Object.hasOwn(Object.prototype, name) &&
        name.toLowerCase() !== 'everyone' &&
        !p.groups.some((v) => v !== old && v.toLowerCase() === name.toLowerCase()) &&
        !one('SELECT 1 FROM sessions WHERE g=? AND g<>? LIMIT 1', name, editing ? old : ''),
      'Choose a new group name. Previous sessions reserve their historical group names.',
    )
  const next = {
    ...p,
    groups: !editing
      ? [...p.groups, name]
      : removing
        ? [...new Set(['Everyone', ...p.groups.filter((g) => g !== old)])]
        : p.groups.map((g) => (g === old ? name : g)),
  }
  if (editing) {
    next.units = { ...p.units }
    if (!removing && Object.hasOwn(next.units, old)) next.units[name] = next.units[old]
    delete next.units[old]
    next.schedules = (p.schedules || [])
      .filter((x) => !removing || x.g !== old)
      .map((x) => (x.g === old ? { ...x, g: name } : x))
    for (const table of ['staff', 'invites']) {
      for (const row of q('SELECT rowid AS rid,groupset FROM ' + table)) {
        const list = JSON.parse(row.groupset)
        if (!list.includes(old)) continue
        const updated = list.filter((g) => !removing || g !== old).map((g) => (g === old ? name : g))
        if (!updated.length && table === 'invites') q('DELETE FROM invites WHERE rowid=?', row.rid)
        else q('UPDATE ' + table + ' SET groupset=? WHERE rowid=?', JSON.stringify(updated), row.rid)
      }
    }
    if (removing) {
      q('UPDATE sessions SET closed=1 WHERE g=? AND closed=0', old)
      q('UPDATE enrollments SET g=? WHERE g=? AND year=?', name, old, year)
      if (p.shared)
        q(
          "INSERT OR IGNORE INTO marks(sid,student,name,status) SELECT s.id,t.id,t.name,'Pending' FROM sessions s JOIN students t ON t.g=? AND t.active=1 WHERE s.g=? AND s.closed=0 AND s.name='Daily check-in'",
          old,
          name,
        )
    } else {
      q('UPDATE sessions SET g=? WHERE g=?', name, old)
      q('UPDATE enrollments SET g=? WHERE g=?', name, old)
    }
    q('UPDATE students SET g=? WHERE g=?', name, old)
  }

  if (editing && next.defaultGroup === old) next.defaultGroup = name
  check(next.groups.length <= 120, 'Use at most 120 groups.')
  return { next, removing, editing, old, name }
}
