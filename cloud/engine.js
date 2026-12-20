import { id, clock, check, keys, validRoles, email, minutes } from '../src/model.js'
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
]
const str = (s, len = 100) => {
  check(
    typeof s === 'string' && s.trim() && s.length <= len && !s.includes('\0'),
    'Invalid text or missing field',
  )
  return s.trim()
}
const statuses = ['Present', 'Late', 'Absent', 'Excused', 'Pending']
const hours = 86400000
export function run(q, config, user, b, authorized = false, now = Date.now()) {
  let one = (...args) => q(...args)[0],
    get = (k) => JSON.parse(one('SELECT v FROM system WHERE k=?', k)?.v || 'null'),
    set = (k, v) => q('INSERT OR REPLACE INTO system VALUES(?,?)', k, JSON.stringify(v))
  const { uid } = user,
    addr = user.email.toLowerCase(),
    act = b.action,
    recent = () => check(user.fresh, 'Sign out and sign in again to confirm this change.')
  const log = (detail = '') =>
    q('INSERT INTO audit VALUES(?,?,?,?)', now, addr, act, String(detail).slice(0, 1000))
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
      role &&
        person &&
        (person.uid === owner ||
          (authority?.perm.includes('invite') &&
            authority.scope === 'All' &&
            role.perm.every((k) => authority.perm.includes(k)) &&
            !role.perm.includes('invite'))),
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
  const where = role.scope === 'All' ? '1' : 'g IN (' + groups.map(() => '?').join(',') + ')'
  const args = role.scope === 'All' ? [] : groups
  switch (act) {
    case 'state': {
      const scope = config.groups.filter(permitted)
      const out = {
        role,
        groups: scope,
        email: addr,
        uid,
        roles: isOwner
          ? roles
          : has('invite')
            ? roles.filter((r) => r.enabled && r.perm.every(has) && !r.perm.includes('invite'))
            : [],
        transfer: pending && (isOwner || pending.to === uid) && pending.until > now ? pending : null,
      }
      if (has('people')) {
        out.staff = q('SELECT * FROM staff')
        out.invites = q('SELECT email,role,expires FROM invites WHERE expires>?', now)
        out.labels = Object.fromEntries(roles.map((r) => [r.id, r.name]))
      }
      if (has('roster'))
        out.students = q(
          'SELECT id,name,g,active' +
            (has('qr') ? ',qr' : '') +
            ' FROM students WHERE ' +
            where +
            ' ORDER BY name',
          ...args,
        )
      if (has('audit')) out.logs = q('SELECT * FROM audit ORDER BY rowid DESC LIMIT 150')
      if (has('health')) {
        out.health = q(
          "SELECT * FROM monitor WHERE rowid IN (SELECT rowid FROM monitor ORDER BY rowid DESC LIMIT 60) OR kind!='Hosting' ORDER BY rowid DESC",
        )
        out.lastBackup = get('lastBackup')
      }
      if (has('scan') || has('sessions') || has('records'))
        out.sessions = q(
          'SELECT * FROM sessions WHERE ' + where + ' ORDER BY day DESC,rowid DESC LIMIT 250',
          ...args,
        )
      return out
    }
    case 'report': {
      need('records')
      if (b.export) {
        need('csv')
        log('CSV / print')
      }
      const rows = q(
        'SELECT sid,student,marks.name,day,g,sessions.name session,status,arrival,departure,device,received,closed FROM sessions JOIN marks ON sessions.id=marks.sid WHERE ' +
          where +
          ' AND day BETWEEN ? AND ? ORDER BY day DESC,marks.name LIMIT 5001',
        ...args,
        str(b.from, 10),
        str(b.to, 10),
      )
      check(rows.length <= 5000, 'More than 5,000 rows. Narrow the date range.')
      return { rows }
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
      const assigned = findRole(b.role).scope === 'Assigned' ? b.groups.map(group) : []
      check(assigned.length || findRole(b.role).scope === 'All', 'Choose assigned groups.')
      const code = id() + id()
      q('DELETE FROM invites WHERE email=? OR expires<?', mail, now)
      q(
        'INSERT INTO invites VALUES(?,?,?,?,?,?)',
        code,
        mail,
        b.role,
        JSON.stringify(assigned),
        now + 2 * hours,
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
      set('transfer', { to: b.uid, until: now + 2 * hours })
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
    case 'import': {
      need('edit')
      check(
        Array.isArray(b.rows) && b.rows.length > 0 && b.rows.length <= 200,
        'Import 1–200 rows at a time.',
      )
      for (const s of b.rows) {
        const code = str(s.id, 50)
        check(!one('SELECT id FROM students WHERE id=?', code), 'Duplicate ID ' + code)
        q('INSERT INTO students VALUES(?,?,?,?,1)', code, str(s.name), group(s.g), 'AF1-' + id())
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
      if (act === 'edit') q('UPDATE students SET name=?,g=? WHERE id=?', str(b.name), group(b.g), b.id)
      else if (act === 'archive')
        q('UPDATE students SET active=1-active,qr=? WHERE id=?', 'AF1-' + id(), b.id)
      else q('UPDATE students SET qr=? WHERE id=?', 'AF1-' + id(), b.id)
      log(b.id)
      return {}
    }
    case 'open': {
      need('sessions')
      const g = group(b.g),
        sid = id(),
        day = today.date
      check(
        config.days.includes(new Date(day + 'T12:00Z').getUTCDay()) &&
          !config.holidays.split(/[\s,]+/).includes(day),
        'No attendance scheduled today.',
      )
      check(
        one('SELECT 1 FROM students WHERE g=? AND active=1', g),
        'Add active students to this group first.',
      )
      check(
        !one('SELECT id FROM sessions WHERE g=? AND day=? AND name=?', g, day, str(b.name)),
        'Name this session differently.',
      )
      q(
        'INSERT INTO sessions VALUES(?,?,?,?,0,?,?,?,?)',
        sid,
        str(b.name),
        g,
        day,
        config.start,
        config.grace,
        +config.checkout,
        config.end,
      )
      q(
        "INSERT INTO marks(sid,student,name,status) SELECT ?,id,name,'Pending' FROM students WHERE g=? AND active=1",
        sid,
        g,
      )
      log(sid)
      return { sid }
    }
    case 'close': {
      need('sessions')
      let s = session()
      check(!s.closed)
      q("UPDATE marks SET status='Absent' WHERE sid=? AND status='Pending'", s.id)
      q('UPDATE sessions SET closed=1 WHERE id=?', s.id)
      log(s.id)
      return {}
    }
    case 'prepare': {
      need('offline')
      let s = session()
      check(!s.closed)
      return {
        tokens: q(
          'SELECT qr FROM students JOIN marks ON marks.student=students.id WHERE marks.sid=? AND active=1 AND g=?',
          s.id,
          s.g,
        ).map((x) => x.qr),
      }
    }
    case 'scan':
    case 'manual':
    case 'correct': {
      need(act)
      const s = session(),
        correction = act === 'correct'
      check(!s.closed || correction, 'Session closed. Ask for a correction.')
      const st = one(
        'SELECT * FROM students WHERE ' + (act === 'scan' ? 'qr' : 'id') + '=?',
        str(b.value, 80),
      )
      check(
        st && (correction || (st.active && st.g === s.g)),
        'Unknown, revoked or ineligible credential.',
      )
      const m = one('SELECT * FROM marks WHERE sid=? AND student=?', s.id, st.id)
      check(m, 'Student outside the session roster.')
      let ts = now
      if (b.device !== undefined) {
        need('offline')
        check(
          act === 'scan' &&
            Number.isSafeInteger(b.device) &&
            b.device <= now + 60000 &&
            now - b.device < hours,
          'Review device clock or expired scan.',
        )
        ts = b.device
      }
      let { date, time } = clock(config.zone, ts),
        arrival = m.arrival,
        departure = m.departure,
        status = m.status
      if (correction) {
        check(statuses.slice(0, 4).includes(b.status))
        status = b.status
        if (['Absent', 'Excused'].includes(status)) arrival = departure = null
        log([s.id, st.id, m.status, status, str(b.reason, 300)].join(' · '))
      } else {
        check(date === s.day && time <= s.finish, 'Outside session date or cutoff.')
        if (b.out) {
          check(
            s.checkout && arrival && !departure && time >= arrival,
            'Check-in required or departure already recorded.',
          )
          departure = time
        } else {
          check(status === 'Pending', 'Already recorded · ' + status + (arrival ? ' at ' + arrival : ''))
          arrival = time
          status = minutes(time) > minutes(s.start) + s.grace ? 'Late' : 'Present'
        }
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
      return { message: st.name + ' · ' + (b.out ? 'Checked out' : status) + ' · ' + time }
    }
    case 'backup': {
      onlyOwner()
      log()
      set('lastBackup', now)
      const data = { project: config.id, version: 1 }
      for (let table of ['students', 'sessions', 'marks']) data[table] = q('SELECT * FROM ' + table)
      return data
    }
    case 'restore': {
      onlyOwner()
      check(
        !one('SELECT 1 FROM students') && !one('SELECT 1 FROM sessions'),
        'Restore requires an empty roster and session history.',
      )
      let d = b.data
      check(d.project === config.id && d.version === 1, 'Backup belongs to another project.')
      for (let t of ['students', 'sessions', 'marks']) {
        const fields = q('PRAGMA table_info(' + t + ')').map((x) => x.name)
        for (let row of d[t])
          q(
            'INSERT INTO ' + t + ' VALUES(' + fields.map(() => '?').join(',') + ')',
            ...fields.map((k) => row[k]),
          )
      }
      log(d.students.length)
      return {}
    }
    default:
      throw Error('Unsupported action')
  }
}
