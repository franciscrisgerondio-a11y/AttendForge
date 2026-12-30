import { validWindow, windowWarning } from '../src/windows.js'
import { rule } from '../src/policy.js'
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
} from './operations.js'
import { id, clock, check, keys, validRoles, email } from '../src/model.js'
export const schema = [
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
]
const str = (s, len = 100) => {
  check(
    typeof s === 'string' && s.trim() && s.length <= len && !s.includes('\0'),
    'Invalid text or missing field',
  )
  return s.trim()
}
const dayMs = 86400000
export function run(q, config, user, b, authorized = false, now = Date.now(), hosted = false) {
  config = { ...defaults(), ...config }
  migrate(q, config, now)
  let one = (...args) => q(...args)[0],
    get = (k) => JSON.parse(one('SELECT v FROM system WHERE k=?', k)?.v || 'null'),
    set = (k, v) => q('INSERT OR REPLACE INTO system VALUES(?,?)', k, JSON.stringify(v))
  const { uid } = user,
    addr = user.email.toLowerCase(),
    act = b.action,
    recent = () => check(user.fresh, 'Sign out and sign in again to confirm this change.')
  const log = (detail = '') =>
    q('INSERT INTO audit VALUES(?,?,?,?)', now, addr, act, String(detail).slice(0, 1000))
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
  const stamp = () => set('revision', id())
  if (
    ![
      'report',
      'revision',
      'state',
      'prepare',
      'backupPage',
      'restorePart',
      'restoreCancel',
      'backup',
      'usage',
    ].includes(act)
  )
    if (act !== 'scan') stamp()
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
  const daily = (key = config.groups[0]) => {
    const g = group(key)
    const open = one(
      "SELECT * FROM sessions WHERE g=? AND day=? AND name='Daily check-in'",
      g,
      today.date,
    )
    if (open) return open
    const sid = createSession(q, config, today.date, g, 'Daily check-in', config, true)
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
    case 'revision':
      return { revision: get('revision') }
    case 'state': {
      const scope = config.groups.filter(permitted)
      if (config.shared && has('scan')) for (const g of scope) daily(g)
      const out = {
        role: config.shared && has('scan') ? { ...role, home: 'Scanner' } : role,
        year,
        fields: has('attributes') || has('edit') ? config.fields : [],
        units: Object.fromEntries(scope.map((g) => [g, config.units[g] || ''])),
        groups: scope,
        email: addr,
        uid,
        roles: isOwner ? roles : has('invite') ? roles.filter((r) => permissible(role, r, roles)) : [],
        transfer: pending && (isOwner || pending.to === uid) && pending.until > now ? pending : null,
      }
      if (has('people')) {
        out.staff = q('SELECT * FROM staff')
        out.invites = q('SELECT email,role,expires FROM invites WHERE expires>?', now)
        out.labels = Object.fromEntries(roles.map((r) => [r.id, r.name]))
      }
      if (has('roster')) {
        out.students = q(
          'SELECT id,name,g,active' +
            (has('qr') ? ',qr' : '') +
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
      if (has('audit')) out.logs = q('SELECT * FROM audit ORDER BY rowid DESC LIMIT 150')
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
          'SELECT * FROM sessions WHERE ' + where + ' ORDER BY closed,day DESC,rowid DESC LIMIT 250',
          ...args,
        )
      if (config.shared && out.sessions)
        out.sessions = out.sessions.filter((x) => x.day === today.date || x.closed)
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
      return { ...rowsFor(q, where, args, b, config), revision: get('revision') }
    }
    case 'usage':
      need('health')
      return { usage: q('SELECT * FROM usage ORDER BY day DESC LIMIT 7') }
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
      check(st && !st.active, 'Archive the student first.')
      const replacement = 'Removed-' + id()
      q('UPDATE marks SET student=?,name=? WHERE student=?', replacement, 'Removed student', st.id)
      q('UPDATE visits SET student=? WHERE student=?', replacement, st.id)
      q('DELETE FROM enrollments WHERE student=?', st.id)
      q('DELETE FROM profiles WHERE student=?', st.id)
      q('DELETE FROM students WHERE id=?', st.id)
      q(
        "UPDATE audit SET detail='Removed student' WHERE (action IN ('edit','archive','rotate') AND detail=?) OR (action IN ('manual','correct','scan') AND substr(detail,37,length(?)+6)=' · '||?||' · ')",
        st.id,
        st.id,
        st.id,
      )
      log('Archived student de-identified')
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
      log(b.roles.map((x) => x.name).join(', '))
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
      if (act === 'remove') q('DELETE FROM staff WHERE uid=?', b.uid)
      else {
        check(findRole(b.role))
        let gs = findRole(b.role).scope === 'All' ? [] : b.groups.map(group)
        check(gs.length || findRole(b.role).scope === 'All', 'Assign at least one group')
        q('UPDATE staff SET role=?,groupset=? WHERE uid=?', b.role, JSON.stringify(gs), b.uid)
      }
      q('DELETE FROM invites WHERE issuer=?', b.uid)
      set('transfer', null)
      log(b.uid)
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
        q(
          'INSERT INTO profiles VALUES(?,?,?)',
          code,
          JSON.stringify(details(config.fields, s.extra)),
          expiry,
        )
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
          'Student changed on another device. Review the pending change.',
        )
        if (has('attributes') && prior.extra)
          check(
            JSON.stringify(prior.extra) ===
              (one('SELECT extra FROM profiles WHERE student=?', b.id)?.extra || '{}'),
            'Student details changed on another device.',
          )
      }
      if (act === 'edit') {
        if (has('attributes'))
          q(
            'UPDATE profiles SET extra=? WHERE student=?',
            JSON.stringify(details(config.fields, b.extra)),
            b.id,
          )
        q('INSERT OR REPLACE INTO enrollments VALUES(?,?,?)', year, b.id, group(b.g))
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
    case 'open': {
      need('sessions')
      const g = group(b.g),
        day = today.date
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
    case 'close': {
      need('sessions')
      let s = session()
      finish(q, s)
      log(s.id)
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
            ? daily(b.dailyGroup)
            : config.shared && act === 'scan' && !b.sid && b.device === undefined
              ? daily()
              : session(),
        correction = act === 'correct'
      check(s, 'Add participants before scanning.')
      const policy = getPolicy(q, config, s)
      if (b.event) {
        check(
          act === 'scan' && typeof b.event === 'string' && /^[a-z0-9-]{36}$/i.test(b.event),
          'Invalid event reference.',
        )
        const seen = one('SELECT * FROM receipts WHERE key=?', b.event)
        if (seen) {
          check(seen.uid === uid && seen.sid === s.id)
          return { message: 'Previously synchronized' }
        }
      }
      check(!s.closed || correction, 'Session closed. Ask for a correction.')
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
      check(m, 'Student outside the session roster.')
      let ts = now
      if (b.device !== undefined) {
        if (act === 'scan') need('offline')
        check(
          (act === 'scan' || (hosted && act === 'manual' && !!b.change)) &&
            Number.isSafeInteger(b.device) &&
            b.device <= now + 60000 &&
            now - b.device < dayMs,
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
        warning = windowWarning(policy.window, time, b.out)
        if (config.shared) time += ':' + String(new Date(ts).getUTCSeconds()).padStart(2, '0')
        ;({ arrival, departure, status } = recordVisit(q, s, st, m, policy, time, b))
        if (act === 'scan') stamp()
        if (b.event) q('INSERT INTO receipts VALUES(?,?,?,?)', b.event, uid, s.id, now)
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
    case 'backupPage': {
      onlyOwner()
      check(!b.revision || get('revision') === b.revision, 'Tracker changed. Start a fresh backup.')
      const page = archivePage(q, config, b)
      if (!page.next) {
        log()
        set('lastBackup', now)
      }
      return {
        ...page,
        meta: { version: 2, project: config.id, owner, roles, year, revision: get('revision') },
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
      const data = { version: 2, project: config.id, owner, roles, year }
      let next = {}
      do {
        const page = archivePage(q, config, next)
        ;(data[page.table] ??= []).push(...page.rows)
        next = page.next
      } while (next)
      return data
    }
    case 'restore': {
      onlyOwner()
      const d = b.batch
        ? JSON.parse(
            q('SELECT payload FROM stage WHERE batch=? ORDER BY part', b.batch)
              .map((x) => x.payload)
              .join(''),
          )
        : b.data
      restore(q, config, d, uid)
      q('DELETE FROM stage')
      log(d.students.length)
      return {}
    }
    default:
      throw Error('Unsupported action')
  }
}
