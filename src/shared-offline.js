import { scanTiming } from './scan-feedback.js'
// Account-scoped device cache. The CryptoKey is non-exportable, but an unlocked
// browser profile is still a trusted device. Never persist OAuth tokens here.
import { get, set, update, keys, del } from 'idb-keyval'
import { id, clock, check } from './model.js'
const enc = new TextEncoder(),
  dec = new TextDecoder()
const prefix = (uid) => 'af-work:2:' + encodeURIComponent(uid) + ':'
const pendingKey = (uid, tid) => prefix(uid) + 'pending:' + tid
let chain = Promise.resolve()
function locked(key, fn) {
  if (navigator.locks) return navigator.locks.request(key, fn)
  const next = chain.then(fn, fn)
  chain = next.catch(() => {})
  return next
}
async function vault(uid) {
  const name = prefix(uid) + 'key'
  let key = await get(name)
  if (!key) {
    const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ])
    await update(name, (prior) => prior || fresh)
    key = await get(name)
  }
  return {
    async read(k) {
      const item = await get(k)
      if (!item) return null
      return JSON.parse(
        dec.decode(
          await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: item.iv, additionalData: enc.encode(k) },
            key,
            item.data,
          ),
        ),
      )
    },
    async write(k, value) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: enc.encode(k) },
        key,
        enc.encode(JSON.stringify(value)),
      )
      await set(k, { iv, data })
    },
  }
}
const perms = {
  import: 'edit',
  edit: 'edit',
  archive: 'archive',
  rotate: 'qr',
  open: 'sessions',
  close: 'sessions',
  manual: 'manual',
  correct: 'correct',
  scan: 'scan',
  addGroup: 'owner',
  setDefaultGroup: 'owner',
  bulkRoster: 'edit',
  renameGroup: 'owner',
  deleteGroup: 'owner',
  design: 'owner',
}
export function projectChange(s, p, b, at) {
  const can = (k) => s.role.id === 'owner' || s.role.perm.includes(k)
  const a = b.action,
    day = clock(p.zone, at).date
  check(can(perms[a]) && (a !== 'scan' || can('offline')), 'Your role cannot do that offline.')
  const students = s.students || [],
    sessions = s.sessions || [],
    student = students.find((x) => x.id === b.id)
  const group = (g) => check(s.groups.includes(g), 'Choose an available group.')
  const daily = (g) => {
    if (
      !p.shared ||
      !can('scan') ||
      sessions.some((x) => x.day === day && x.g === g && x.name === 'Daily check-in')
    )
      return
    sessions.unshift({
      id: 'daily:' + day + ':' + g,
      g,
      day,
      name: 'Daily check-in',
      closed: 0,
      start: p.start,
      finish: p.end,
      checkout: +!!p.checkout,
      grace: p.grace,
    })
  }
  if (s.offlineDays > 1 && p.shared && b.sid?.startsWith('daily:' + day + ':')) daily(b.sid.slice(17))
  if (a === 'import') {
    for (const row of b.rows) {
      group(row.g)
      const code = row.id.trim()
      check(code && row.name?.trim(), 'Enter a valid participant.')
      check(!students.some((x) => x.id === code), 'Duplicate ID ' + code)
      students.push({
        id: code,
        name: row.name.trim(),
        active: 1,
        g: row.g,
        extra: row.extra || {},
        qr: row.issued,
        ...(row.contactEmail !== undefined ? { contactEmail: row.contactEmail } : {}),
      })
      daily(row.g)
    }
  } else if (['edit', 'archive', 'rotate'].includes(a)) {
    check(student, 'Member is no longer available.')
    if (a === 'edit') {
      group(b.g)
      check(b.name?.trim(), 'Enter a name.')
      if (b.contactEmail !== undefined) student.contactEmail = b.contactEmail
      Object.assign(student, { name: b.name.trim(), g: b.g, extra: b.extra ?? student.extra })
      daily(b.g)
    } else {
      if (a === 'archive') student.active = 1 - student.active
      student.qr = b.issued
    }
  } else if (a === 'open') {
    group(b.g)
    check(b.name?.trim(), 'Enter a session name.')
    check(
      !sessions.some((x) => x.day === day && x.g === b.g && x.name === b.name.trim()),
      'Name this session differently.',
    )
    if (s.students)
      check(
        students.some((x) => x.g === b.g && x.active),
        'Add active members to this group first.',
      )
    sessions.unshift({
      id: b.change.key,
      g: b.g,
      day,
      name: b.name.trim(),
      closed: 0,
      start: p.start,
      finish: p.end,
      checkout: +!!(b.window?.checkout ?? p.checkout),
      grace: p.grace,
    })
  } else if (['close', 'scan', 'manual', 'correct'].includes(a)) {
    const session = sessions.find((x) => x.id === b.sid)
    check(session && (!session.closed || a === 'correct'), 'Choose an open session.')
    if (a === 'close') session.closed = 1
    else if (a !== 'correct') {
      check(session.day === day, 'Session date has passed.')
      if (a === 'manual' && s.students)
        check(
          s.students.some((x) => x.active && x.g === session.g && x.id === b.value),
          'Unknown or inactive member ID for this session.',
        )
      if (a === 'scan' && can('qr') && s.students)
        check(
          students.some((x) => x.active && x.g === session.g && x.qr === b.value),
          'Unknown or inactive QR code.',
        )
    }
  } else if (a === 'bulkRoster') {
    check(
      b.kind === 'edit' && b.items?.length && b.items.length <= 100,
      'Select up to 100 members to edit offline.',
    )
    for (const item of b.items) {
      const person = students.find((x) => x.id === item.id)
      check(
        person && person.g === item.g && person.active === item.active && person.name === item.name,
        'Member changed. Refresh selection.',
      )
      group(b.group || item.g)
      person.g = b.group || item.g
      person.name = item.next || item.name
      if (person.active) daily(person.g)
    }
  } else if (a === 'setDefaultGroup') {
    group(b.g)
    s.defaultGroup = b.g
  } else if (a.endsWith('Group')) {
    const name = a === 'deleteGroup' ? 'Everyone' : b.name?.trim()
    if (a !== 'deleteGroup')
      check(
        name && !s.groups.some((g) => g !== b.previous && g.toLowerCase() === name.toLowerCase()),
        'Choose a new group name.',
      )
    if (a !== 'addGroup') {
      group(b.previous)
      check(b.previous !== 'Everyone')
      s.groups = s.groups.filter((x) => x !== b.previous)
      if (s.defaultGroup === b.previous) s.defaultGroup = name
      if (a === 'deleteGroup' && !s.groups.includes('Everyone')) s.groups.unshift('Everyone')
      for (const x of students) if (x.g === b.previous) x.g = name
      for (const x of sessions)
        if (x.g === b.previous && !x.closed) {
          if (a === 'deleteGroup') x.closed = 1
          else x.g = name
        }
    }
    if (a !== 'deleteGroup') s.groups.push(name)
  } else if (a === 'design') {
    Object.assign(p, b.theme)
    p.designVersion = s.designVersion = b.change.key
  }
  return {
    sid: a === 'open' ? b.change.key : undefined,
    version: a === 'design' ? b.change.key : undefined,
    pending: true,
    message: 'Saved on this device · pending sync',
  }
}
// Reports are a partial local view. Never label a queued mark as confirmed.
export function pendingRows(doc, q, range) {
  const { s, p } = structuredClone(doc)
  const rows = structuredClone(doc.reports?.rows || []).filter(
    (r) => r.day >= range.from && r.day <= range.to,
  )
  for (const { body: b, at } of q) {
    try {
      projectChange(s, p, b, at)
    } catch {
      break
    }
    if (!['scan', 'manual', 'correct'].includes(b.action)) continue
    const session = s.sessions?.find((x) => x.id === b.sid)
    if (!session || session.day < range.from || session.day > range.to) continue
    const person = s.students?.find((x) => (b.action === 'scan' ? x.qr === b.value : x.id === b.value))
    if (!person) continue
    let row = rows.find((r) => r.sid === session.id && r.student === person.id)
    if (!row) {
      row = {
        sid: session.id,
        session: session.name,
        name: person.name,
        student: person.id,
        day: session.day,
        g: session.g,
        year: s.year,
        closed: 0,
        start: session.start,
        finish: session.finish,
        visits: 0,
        choices: [],
        credit: null,
      }
      rows.push(row)
    }
    row.status = 'Pending sync'
    row.credit = null
    if (b.action !== 'correct')
      row[b.out ? 'departure' : 'arrival'] =
        clock(p.zone, at).time + ':' + String(new Date(at).getUTCSeconds()).padStart(2, '0')
    row.device = at
  }
  return rows
}
const explain = (b) =>
  [
    b.action,
    b.name || b.id || b.rows?.[0]?.name || b.previous || '',
    b.rows?.length > 1 ? '(' + b.rows.length + ' members)' : '',
    b.device ? new Date(b.device).toLocaleString() : '',
  ]
    .join(' ')
    .trim()
export function sharedStore(uid, route, network, active, notify) {
  const account = prefix(uid) + 'account'
  let tid = route && (localStorage.getItem('af-route/' + route) || route)
  let vaultPromise,
    offline = !navigator.onLine
  const db = () => (vaultPromise ??= vault(uid))
  const cache = () => prefix(uid) + 'cache:' + tid
  const queue = () => pendingKey(uid, tid)
  const verify = () => check(active(), 'Sign in again with the original account.')
  const remote = async (body, target = tid) => {
    verify()
    if (!navigator.onLine) throw Object.assign(Error('Offline'), { network: true })
    try {
      const data = await network(body, target)
      verify()
      offline = false
      return data
    } catch (e) {
      if (e.network) offline = true
      throw e
    }
  }
  function status(q = [], error = '') {
    notify({
      offline: offline || !navigator.onLine,
      count: q.length,
      error: error || q[0]?.error || '',
      first: q[0] && explain(q[0].body),
      key: q[0]?.body.change.key,
    })
  }
  async function readQueue() {
    return (await (await db()).read(queue())) || []
  }
  async function save(q) {
    verify()
    if (q.length) await (await db()).write(queue(), q)
    else await del(queue())
    status(q)
  }
  const historyKey = () => prefix(uid) + 'history:' + tid
  async function record(item, result) {
    const d = await db(),
      k = historyKey(),
      log = (await d.read(k)) || []
    await d.write(k, [{ at: Date.now(), action: item.body.action, result }, ...log].slice(0, 50))
  }
  async function inspect() {
    verify()
    return locked(queue(), async () => {
      const pending = (await readQueue()).map((x) => ({
        at: x.at,
        label: explain(x.body),
        error: x.error,
        key: x.body.change.key,
      }))
      const history = (await (await db()).read(historyKey())) || []
      verify()
      return { pending, history }
    })
  }
  async function flush(discard, retry) {
    const q = await readQueue()
    if (discard) {
      check(q[0]?.body.change.key === discard, 'Pending changes have moved.')
      await record(q[0], 'Discarded')
      q.shift()
      await save(q)
    }
    if (q[0]?.error && !retry) {
      status(q)
      return false
    }
    let changed = !!discard
    while (q.length && navigator.onLine) {
      const item = q[0],
        b = { ...item.body }
      if (item.wait > Date.now() && !retry) {
        status(q)
        return changed
      }
      if (b.sid?.startsWith('daily:')) {
        if (/^daily:\d{4}-\d{2}-\d{2}:/.test(b.sid)) {
          b.dailyGroup = b.sid.slice(17)
          b.change.day = b.sid.slice(6, 16)
        } else b.dailyGroup = b.sid.slice(6)
        delete b.sid
      }
      try {
        if (Date.now() - item.at > 29 * 86400000)
          throw Error('Change is older than 29 days. Review it manually.')
        const result = await remote(b)
        item.review = !!result.review
      } catch (e) {
        if (!e.network || /Too many requests|write budget|shared capacity/i.test(e.message)) {
          if (/Too many requests|write budget|shared capacity/i.test(e.message)) {
            item.wait = Date.now() + 61000 + Math.floor(Math.random() * 5000)
            delete item.error
          } else item.error = e.message
          await save(q)
        }
        status(q)
        return changed
      }
      await record(item, item.review ? 'Awaiting owner review' : 'Synced').catch(() => {})
      q.shift()
      changed = true
      await save(q)
    }
    status(q)
    return changed
  }
  async function call(body) {
    verify()
    const a = body.action
    if (a === 'account') {
      try {
        const list = await remote(body)
        await (await db()).write(account, list)
        return list
      } catch (e) {
        if (e.network) {
          const saved = await (await db()).read(account)
          if (saved) return saved
        }
        throw e
      }
    }
    if (['watch', 'revision', 'qrMail'].includes(a) || !tid) {
      try {
        return await remote(body)
      } catch (e) {
        if (tid && /unpublished|unavailable|revoked|no active assignment/i.test(e.message))
          await del(cache())
        throw e
      }
    }
    const store = await db()
    if (a === 'profile' || a === 'accept') {
      try {
        const data = await remote(body)
        tid = data.id
        if (data.slug) localStorage.setItem('af-route/' + data.slug, tid)
        await locked(queue(), async () => {
          const old = await store.read(cache())
          await store.write(cache(), { ...old, p: data })
        })
        return data
      } catch (e) {
        if (a === 'profile' && e.network) {
          const doc = await store.read(cache())
          if (doc?.s && !doc.p.paused) {
            const q = await readQueue()
            status(q)
            for (const x of q) {
              try {
                projectChange(doc.s, doc.p, x.body, x.at)
              } catch {
                break
              }
            }
            return doc.p
          }
        }
        if (e.rejected) await del(cache())
        throw e
      }
    }
    if (['restore', 'restorePart'].includes(a)) {
      return locked(queue(), async () => {
        verify()
        check(!(await readQueue()).length, 'Sync pending changes before recovery.')
        check(navigator.onLine, 'Reconnect before recovery.')
        return remote(body)
      })
    }
    if (
      (a === 'bulkRoster' && body.kind !== 'edit') ||
      (!['state', 'report'].includes(a) && !Object.hasOwn(perms, a))
    ) {
      if (!navigator.onLine)
        throw Error('This action needs a connection. Your pending changes are kept.')
      return remote(body)
    }
    return locked(queue(), async () => {
      verify()
      const doc = await store.read(cache())
      if (!doc) return remote(body)
      let q = await readQueue()
      if (a === 'state') {
        try {
          const s = await remote(body)
          doc.s = s
          if (q.length) {
            const changed = await flush()
            q = await readQueue()
            if (changed) doc.s = await remote(body)
          }
          if (doc.s.uid !== uid) throw Error('Sign in again.')
          if (doc.reports?.revision !== doc.s.revision) delete doc.reports
          await store.write(cache(), doc)
        } catch (e) {
          if (!e.network || !doc.s) {
            if (e.rejected) await del(cache())
            throw e
          }
        }
        status(q)
        const copy = structuredClone(doc)
        for (const x of q) {
          try {
            projectChange(copy.s, copy.p, x.body, x.at)
          } catch {
            break
          }
        }
        if (
          (offline || !navigator.onLine) &&
          copy.s.offlineDays > 1 &&
          doc.p.shared &&
          copy.s.role.perm.includes('scan')
        ) {
          const date = clock(doc.p.zone).date
          copy.s.sessions = copy.s.sessions.filter((x) => x.closed || x.day === date)
          for (const g of copy.s.groups)
            if (
              !copy.s.sessions.some((x) => x.g === g && x.day === date && x.name === 'Daily check-in') &&
              (!copy.s.students || copy.s.students.some((x) => x.active && x.g === g))
            )
              copy.s.sessions.push({
                id: 'daily:' + date + ':' + g,
                name: 'Daily check-in',
                g,
                day: date,
                closed: 0,
                checkout: +!!doc.p.checkout,
              })
        }
        return copy.s
      }
      if (a === 'report') {
        try {
          const result = await remote(body)
          if (!body.cursor && !result.cursor) {
            doc.reports = { from: body.from, to: body.to, ...result }
            await store.write(cache(), doc)
          }
          return result
        } catch (e) {
          if (!e.network || body.export || !doc.s?.role.perm.includes('records')) throw e
          const rows = pendingRows(doc, q, body)
          return { rows, cursor: null, revision: doc.s.revision }
        }
      }
      if (!doc.s || body.device !== undefined) return remote(body)
      const at = Date.now()
      const b = structuredClone(body)
      b.change = { key: id() }

      const { p, s } = doc
      for (const x of q) projectChange(s, p, x.body, x.at)
      const qr = s.role.perm.includes('qr')
      if (a === 'import' && qr) for (const row of b.rows) row.issued = 'AF1-' + id()
      if (['edit', 'rotate', 'archive'].includes(a)) {
        const prior = s.students?.find((x) => x.id === b.id)
        if (prior) {
          const { name, g, active, qr, extra } = prior
          b.change.student = {
            name,
            g,
            active,
            qr,
            ...(prior.contactEmail !== undefined ? { contactEmail: prior.contactEmail } : {}),
            extra: s.role.perm.includes('attributes') ? extra : undefined,
          }
        }
        if (qr && a !== 'edit') b.issued = 'AF1-' + id()
      }
      // Persist before transmission. If the tab closes or the reply is lost, replay
      // with the same identifiers and original clock, never a second registration.
      if (!q.length && navigator.onLine) {
        const canBuffer = a !== 'scan' || s.role.perm.includes('offline')
        if (!canBuffer) return remote(b)
        const saved = structuredClone(b)
        if (a === 'open') saved.change.day = clock(p.zone, at).date
        if (['scan', 'manual'].includes(a)) saved.device = at
        if (['close', 'correct', 'deleteGroup'].includes(a)) saved.change.base = s.revision
        const start = performance.now()
        await store.write(queue(), [{ body: saved, at }])
        if (['scan', 'manual'].includes(a)) scanTiming('localWrite', start)
        try {
          const online = { ...b, change: { ...b.change } }
          if (/^daily:\d{4}-\d{2}-\d{2}:/.test(online.sid)) {
            online.dailyGroup = online.sid.slice(17)
            online.change.day = online.sid.slice(6, 16)
            delete online.sid
          }
          const sent = performance.now()
          const result = await remote(online)
          if (['scan', 'manual'].includes(a)) scanTiming('ack', sent)
          const updated = appendMember(doc.s, result.added)
          if (updated) {
            doc.s = updated
            delete doc.reports
            await store.write(cache(), doc).catch(() => {
              delete result.added
            })
          }
          await del(queue())
          return result
        } catch (e) {
          if (!e.network) {
            await del(queue())
            throw e
          }
        }
      }
      b.change.base = q[0]?.body.change.base || s.revision
      b.change.after = q.at(-1)?.body.change.key
      if (a === 'open') b.change.day = clock(p.zone, at).date
      if (['scan', 'manual'].includes(a)) {
        b.device = at
        if (!p.repeat)
          check(
            !q.some(
              (x) =>
                x.body.action === a &&
                x.body.sid === b.sid &&
                x.body.value === b.value &&
                !!x.body.out === !!b.out,
            ),
            'Already pending on this device.',
          )
      }
      let result
      try {
        result = projectChange(s, p, b, at)
      } catch (e) {
        if (!q.length) await del(queue())
        throw e
      }
      q.push({ body: b, at })
      await save(q)
      return result
    })
  }
  async function resume(discard, retry = false) {
    verify()
    if (!tid) return others()
    return locked(queue(), async () => {
      const q = await readQueue()
      if (!q.length) {
        status()
        return false
      }
      return flush(discard, retry)
    })
  }
  async function others() {
    for (const k of await keys()) {
      if (typeof k !== 'string' || !k.startsWith(prefix(uid) + 'pending:')) continue
      const target = k.slice((prefix(uid) + 'pending:').length)
      if (target !== tid) await sharedStore(uid, target, network, active, () => {}).resume()
    }
  }
  return {
    call,
    resume,
    others,
    inspect,
    clear: async () => {
      await del(account)
      for (const k of await keys())
        if (typeof k === 'string' && k.startsWith(prefix(uid) + 'cache:')) await del(k)
    },
  }
}

// A stale base always falls back to the authenticated state endpoint.
export function appendMember(s, added) {
  if (
    !added ||
    !s?.students ||
    s.role.id !== 'owner' ||
    s.revision !== added.base ||
    s.students.some((x) => x.id === added.member.id)
  )
    return null
  const { member, revision, year, log } = added
  const enrollments = (s.enrollments || []).map((x) => ({ ...x }))
  const group = enrollments.find((x) => x.year === year && x.g === member.g)
  if (group) group.size++
  else enrollments.push({ year, g: member.g, size: 1 })
  return {
    ...s,
    revision,
    enrollments,
    students: [...s.students, member].sort((x, y) => x.name.localeCompare(y.name)),
    logs: [log, ...(s.logs || [])].slice(0, 150),
  }
}
