export const defaults = () => ({
  year: '',
  fields: [],
  units: {},
  schedules: [],
  statuses: [],
  annual: '',
  halfDates: '',
  halfEnd: '12:00',
  autoClose: false,
  closeDelay: 60,
  early: 0,
  minDuration: 0,
  lateHalf: 0,
  repeat: false,
  retain: 0,
  qrDays: 0,
  formula: 'Status credit',
  creditLate: 100,
  creditHalf: 50,
  creditEarly: 100,
  card: {
    landscape: false,
    qr: 145,
    align: 'center',
    number: true,
    group: true,
    top: false,
    caption: '',
    paper: 'A4',
    frame: 'Accent',
  },
  density: 'Medium',
  inputStyle: 'Box',
  feedback: 'Quiet',
  autoBackup: true,
  warning: 75,
  sessionsPerDay: 1,
})
export const baseStatus = ['Present', 'Late', 'Absent', 'Excused', 'Half day', 'Early departure']
export const dateOk = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d
export const list = (s) =>
  s
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
export const timeOk = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
export const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(-2))
export function verifyPolicy(c) {
  function ensure(ok, m) {
    if (!ok) throw Error(m)
  }
  const num = (x, n = 100) => Number.isInteger(x) && x >= 0 && x <= n
  ensure(
    ['Status credit', 'Time present', 'Lower of time and status'].includes(c.formula),
    'Choose an attendance formula.',
  )
  ensure(
    ['autoBackup', 'autoClose', 'repeat', 'checkout', 'excused', 'maintenance'].every(
      (k) => typeof c[k] === 'boolean',
    ),
    'Review schedule settings.',
  )
  ensure(
    c.fields.length <= 16 && c.statuses.length <= 12 && c.schedules.length <= 40,
    'Maximum 16 fields, 12 statuses and 40 recurring sessions.',
  )
  const used = new Set(
    [
      'constructor',
      'prototype',
      'toString',
      'valueOf',
      'hasOwnProperty',
      ...baseStatus,
      'Pending',
      'id',
      'name',
      'group',
    ].map((x) => x.toLowerCase()),
  )
  for (const item of [...c.fields, ...c.statuses]) {
    ensure(
      typeof item.name === 'string' &&
        item.name === item.name.trim() &&
        item.name.length > 0 &&
        item.name.length <= 45 &&
        !used.has(item.name.toLowerCase()) &&
        /^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(item.name),
      'Give each field and status a distinct name starting with a letter or number.',
    )
    used.add(item.name.toLowerCase())
  }
  for (const field of c.fields)
    ensure(
      ['Text', 'Number', 'Date', 'Email'].includes(field.type) && typeof field.required === 'boolean',
      'Check student field type.',
    )
  for (const s of c.statuses) ensure(num(s.credit), 'Credit must be a whole percentage.')
  ensure(
    [c.creditLate, c.creditHalf, c.creditEarly, c.warning].every((x) => num(x)) && c.warning >= 25,
    'Check credit percentage and quota warnings.',
  )
  ensure(
    [c.minDuration, c.lateHalf, c.early, c.closeDelay].every((x) => num(x, 1440)) &&
      num(c.qrDays, 3660) &&
      num(c.retain, 7300) &&
      (!c.retain || c.retain >= 30),
    'Review duration, retention (30 days minimum) and QR expiry.',
  )
  ensure(
    timeOk(c.start) &&
      timeOk(c.end) &&
      timeOk(c.halfEnd) &&
      list(c.halfDates).every(dateOk) &&
      list(c.annual).every((x) => dateOk('2024-' + x)),
    'Use valid dates and times. Annual holidays use MM-DD.',
  )
  ensure(typeof c.year === 'string' && c.year.length < 60, 'Check academic year.')
  const seen = new Set()
  for (const s of c.schedules) {
    ensure(
      c.groups.includes(s.g) &&
        s.name.trim() &&
        s.name.length <= 80 &&
        s.days.length &&
        s.days.every((n) => num(n, 6)) &&
        timeOk(s.start) &&
        timeOk(s.end) &&
        s.start < s.end &&
        num(s.lead, 720) &&
        mins(s.start) >= s.lead &&
        num(s.grace, mins(s.end) - mins(s.start)) &&
        (!s.from || dateOk(s.from)) &&
        (!s.to || dateOk(s.to)) &&
        (!s.from || !s.to || s.from <= s.to),
      'Review recurring session groups, times, days and dates.',
    )
    const k = JSON.stringify([s.g, s.name.trim()])
    ensure(!seen.has(k), 'Use unique recurring session names in each group.')
    seen.add(k)
  }
  ensure(
    c.card &&
      num(c.card.qr, 200) &&
      c.card.qr >= 110 &&
      typeof c.card.caption === 'string' &&
      c.card.caption.length <= 60 &&
      ['A4', 'Letter'].includes(c.card.paper) &&
      ['left', 'center', 'right'].includes(c.card.align),
    'Review card presentation.',
  )
  for (const unit of Object.values(c.units))
    ensure(typeof unit === 'string' && unit.length <= 100, 'Shorten the group path to 100 characters.')
}
export function details(fields, input = {}) {
  const output = {}
  for (const f of fields) {
    const v = String(input && Object.hasOwn(input, f.name) ? input[f.name] : '').trim()
    if (
      (f.required && !v) ||
      v.length > 150 ||
      (v &&
        ((f.type === 'Email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) ||
          (f.type === 'Date' && !dateOk(v)) ||
          (f.type === 'Number' && !Number.isFinite(Number(v)))))
    )
      throw Error('Check student field ' + f.name)
    output[f.name] = v
  }
  return output
}
export function scoring(c) {
  return Object.fromEntries([
    ['Present', 100],
    ['Late', c.creditLate],
    ['Half day', c.creditHalf],
    ['Early departure', c.creditEarly],
    ['Absent', 0],
    ['Excused', c.excused ? null : 0],
    ['Pending', null],
    ...c.statuses.map((x) => [x.name, x.exclude ? null : x.credit]),
  ])
}
export function blocked(c, date) {
  return list(c.holidays).includes(date) || list(c.annual).includes(date.slice(5))
}
export function rule(c, day, custom = c) {
  const half = list(c.halfDates).includes(day)
  return {
    year: c.year,
    formula: custom.checkout ? c.formula : 'Status credit',
    credits: scoring(c),
    repeat: c.repeat && !!custom.checkout,
    early: c.early,
    minDuration: half ? Math.floor(c.minDuration / 2) : c.minDuration,
    lateHalf: c.lateHalf,
    autoClose: c.autoClose,
    delay: c.closeDelay,
    finish: half && c.halfEnd < custom.end ? c.halfEnd : custom.end,
    half,
  }
}
export function grade(s, policy, arrival, departure, total) {
  const overdue = mins(arrival) - mins(s.start)
  if (
    (policy.lateHalf && overdue >= policy.lateHalf) ||
    (departure && policy.minDuration && total < policy.minDuration)
  )
    return 'Half day'
  if (departure && policy.early && mins(s.finish) - mins(departure) >= policy.early)
    return 'Early departure'
  return overdue > s.grace ? 'Late' : 'Present'
}
export function expandUnit(p, path) {
  return p.groups.filter((g) => p.units[g] === path || p.units[g]?.startsWith(path + '/'))
}
export const unitPaths = (p) => [
  ...new Set(
    Object.values(p.units ?? {}).flatMap((path) =>
      path
        .split('/')
        .map((_, i, a) => a.slice(0, i + 1).join('/'))
        .filter(Boolean),
    ),
  ),
]
export const quota = { requests: 100000, reads: 5000000, writes: 100000, bytes: 1000000000 }
export function permissible(parent, child, roles) {
  if (
    !parent ||
    !child ||
    parent.id === child.id ||
    !parent.perm.includes('invite') ||
    parent.scope !== 'All' ||
    !child.enabled ||
    child.perm.some((k) => !parent.perm.includes(k))
  )
    return false
  let next = child
  const seen = new Set()
  while (next?.parent) {
    if (seen.has(next.id)) return false
    seen.add(next.id)
    if (next.parent === parent.id) return true
    next = roles.find((r) => r.id === next.parent)
  }
  return !child.parent && !child.perm.includes('invite')
}
export function validateHierarchy(roles) {
  for (const r of roles) {
    const seen = new Set([r.id])
    let next = r
    while (next.parent) {
      const parent = roles.find((x) => x.id === next.parent)
      if (
        !parent ||
        seen.has(parent.id) ||
        !parent.perm.includes('invite') ||
        next.perm.some((p) => !parent.perm.includes(p))
      )
        throw Error(
          'Delegation needs a manager with the same or broader permissions and no circular reporting lines.',
        )
      seen.add(parent.id)
      next = parent
    }
  }
}

export function creditFor(policy, row) {
  const status = Object.hasOwn(policy.credits, row.status) ? policy.credits[row.status] : null
  if (
    status === null ||
    !policy.formula ||
    policy.formula === 'Status credit' ||
    !['Present', 'Late', 'Half day', 'Early departure'].includes(row.status)
  )
    return status
  if (!row.departure && !row.closed) return null
  const duration = mins(row.finish) - mins(row.start)
  if (duration <= 0) return null
  const time = Math.round(Math.min(1, (row.minutes ?? 0) / duration) * 1000) / 10
  return policy.formula === 'Time present' ? time : Math.min(status, time)
}

// Planning heuristic. The 1,200-person fixture measured 26,473 writes for 2,400 scans.
// Actual billing and non-scan overhead must be checked in the provider consoles.
export function estimateUsage(p) {
  const sessions = p.sessionsPerDay ?? 1
  if (
    !Number.isSafeInteger(sessions) ||
    sessions < 1 ||
    sessions > 1440 ||
    !Number.isSafeInteger(p.attendance) ||
    p.attendance < 1 ||
    p.attendance > 1000000000
  )
    return null
  const checkout = p.checkout || p.schedules?.some((s) => s.checkout)
  const scans = p.attendance * sessions * (checkout ? 2 : 1)
  const writes = scans * 12
  const percent = Math.max(scans / quota.requests, writes / quota.writes) * 100
  return { scans, writes, high: percent >= (p.warning ?? 75), exceeded: percent >= 100 }
}
