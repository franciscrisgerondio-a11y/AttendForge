import { defaults, verifyPolicy, validateHierarchy } from './policy.js'
export const rights = {
  Students: {
    attributes: 'Read custom member fields',
    roster: 'View member directory',
    edit: 'Add, edit and import',
    archive: 'Archive or restore members',
    qr: 'Print and replace QR cards',
  },
  Attendance: {
    scan: 'Scan QR codes',
    manual: 'Record manually',
    offline: 'Prepare offline scanner',
    sessions: 'Open and close sessions',
    correct: 'Correct attendance',
    records: 'Read attendance history',
  },
  Reporting: { analytics: 'View analytics', csv: 'Export reports and print' },
  Administration: {
    people: 'View staff directory',
    invite: 'Invite staff within authority',
    audit: 'Read administrative history',
    health: 'Read maintenance status',
  },
}
export const keys = Object.keys(Object.assign({}, ...Object.values(rights)))
export const deps = {
  attributes: ['roster'],
  edit: ['roster'],
  archive: ['roster'],
  qr: ['roster'],
  manual: ['roster', 'records'],
  offline: ['scan'],
  correct: ['records'],
  analytics: ['records'],
  csv: ['records'],
  invite: ['people'],
}
export const colors = ['#214fd4', '#007762', '#763bbe', '#ae3b18', '#9f2964', '#12648c']
export const types = [
  'Daily attendance',
  'Subject attendance',
  'Time in / out',
  'Event check-in',
  'Organization',
  'Multiple sessions',
  'Laboratory',
  'Custom',
]
export const layouts = [
  'Academy',
  'Campus',
  'Minimal',
  'Executive',
  'Material',
  'Command center',
  'Mobile first',
  'Kiosk',
  'Classic',
  'Event',
]
export const sections = [
  'Overview',
  'Scanner',
  'Students',
  'Sessions',
  'Reports',
  'Team',
  'Activity',
  'Health',
  'Settings',
]
export async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
}
export const id = () =>
  crypto.randomUUID?.() ||
  Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (b, i) =>
      ([4, 6, 8, 10].includes(i) ? '-' : '') +
      (i === 6 ? 64 + (b & 15) : i === 8 ? 128 + (b & 63) : b).toString(16).padStart(2, '0'),
  ).join('')
export const role = (
  name = 'New role',
  perm = [],
  scope = 'Assigned',
  color = colors[0],
  home = 'Overview',
) => ({
  name,
  id: id(),
  perm,
  scope,
  color,
  home,
  enabled: true,
  icon: 'User',
  description: '',
  widgets: ['trend', 'groups', 'students'],
})
export function initial() {
  return {
    ...defaults(),
    version: 1,
    id: id(),
    title: 'My attendance tracker',
    school: '',
    owner: '',
    ownerName: '',
    ownerLabel: 'Owner',
    type: types[0],
    zone: 'Asia/Manila',
    groups: ['Everyone'],
    start: '07:30',
    end: '16:30',
    grace: 15,
    threshold: 80,
    days: [1, 2, 3, 4, 5],
    holidays: '',
    checkout: false,
    excused: true,
    maintenance: true,
    interval: 30,
    attendance: 500,
    logo: '',
    banner: '',
    brand: colors[0],
    layout: layouts[0],
    radius: 12,
    buttons: 'Solid',
    shape: 'Rounded',
    border: 'Thin',
    shadow: 'Subtle',
    font: 'Inter',
    spacing: 'Comfortable',
    nav: 'Automatic',
    table: 'Striped',
    mode: 'Light',
    motion: true,
    privacy: '',
    roles: [
      role(
        'Administrator',
        keys.filter((k) => k !== 'audit'),
        'All',
        colors[2],
      ),
      role(
        'Teacher',
        ['scan', 'offline', 'roster', 'manual', 'sessions', 'records', 'analytics', 'csv'],
        'Assigned',
        colors[0],
      ),
      role('Scanner', ['scan', 'offline'], 'Assigned', colors[1], 'Scanner'),
      role('Viewer', ['records', 'analytics'], 'Assigned', colors[3]),
    ],
  }
}
export function check(ok, msg = 'Access denied') {
  if (!ok) throw Error(msg)
}
export const email = (s) =>
  typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
export function validRoles(roles, label) {
  check(Array.isArray(roles) && roles.length <= 60, 'Maximum 60 roles')
  validateHierarchy(roles)
  let names = new Set([label.trim().toLowerCase(), 'owner']),
    ids = new Set(['owner'])
  for (let r of roles) {
    check(
      r.name?.trim() &&
        r.name.length <= 48 &&
        !names.has(r.name.trim().toLowerCase()) &&
        !ids.has(r.id) &&
        /^[\w-]{1,64}$/.test(r.id),
      'Give each role a unique name and ID. Owner is reserved.',
    )
    names.add(r.name.trim().toLowerCase())
    ids.add(r.id)
    check(
      typeof r.description === 'string' &&
        r.description.length <= 200 &&
        Array.isArray(r.widgets) &&
        r.widgets.every((w) => ['trend', 'groups', 'students'].includes(w)) &&
        ['User', 'Shield', 'ScanLine', 'GraduationCap', 'BookOpen', 'UserRoundCheck'].includes(r.icon),
      'Invalid role presentation',
    )
    check(
      typeof r.enabled === 'boolean' &&
        ['Assigned', 'All'].includes(r.scope) &&
        sections.includes(r.home) &&
        /^#[a-f0-9]{6}$/i.test(r.color),
      'Review role details',
    )
    check(
      Array.isArray(r.perm) &&
        r.perm.every((p) => keys.includes(p) && (deps[p] || []).every((x) => r.perm.includes(x))),
      'Missing or invalid permission',
    )
    check(
      r.scope === 'All' || !r.perm.some((x) => ['people', 'audit', 'invite', 'health'].includes(x)),
      'Administration needs institution-wide access',
    )
  }
  return true
}
export function themeRatio(hex) {
  const lum = hex
    .slice(1)
    .match(/../g)
    .map((a) => parseInt(a, 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 1.05 / (0.05 + lum[0] * 0.2126 + lum[1] * 0.7152 + lum[2] * 0.0722)
}
export function normalized(p) {
  const title = p.title.trim() || 'My attendance'
  return {
    ...p,
    title,
    school: p.school.trim() || title.slice(0, 100),
    ownerName: p.ownerName.trim() || 'Owner',
    owner: p.owner.trim(),
    ownerLabel: p.ownerLabel.trim() || 'Owner',
    groups: p.groups.some((x) => x.trim())
      ? p.groups.map((g) => g.trim()).filter(Boolean)
      : ['Everyone'],
    ...(p.scheduleEnabled === false
      ? {
          days: [0, 1, 2, 3, 4, 5, 6],
          start: '00:00',
          end: '23:59',
          grace: 1439,
          threshold: 0,
          holidays: '',
          annual: '',
          halfDates: '',
          halfEnd: '12:00',
          schedules: [],
          lateHalf: 0,
        }
      : {}),
    ...(p.shared
      ? {
          groups: ['Everyone', ...p.groups.map((g) => g.trim()).filter((g) => g && g !== 'Everyone')],
          autoClose: true,
          closeDelay: 0,
        }
      : {}),
  }
}
export function validate(p) {
  p = normalized(p)
  check(email(p.owner), 'Enter the owner’s Google email for shared access. Personal Gmail is supported.')
  check(
    /^[-a-z0-9]{36}$/i.test(p.id) && [14, 30, 60].includes(p.interval),
    'Review project ID and check interval.',
  )
  check(
    p.holidays
      .split(/[\s,]+/)
      .filter(Boolean)
      .every(
        (x) =>
          /^\d{4}-\d{2}-\d{2}$/.test(x) &&
          Number.isFinite(Date.parse(x)) &&
          new Date(x).toISOString().startsWith(x),
      ),
    'Enter valid excluded dates using YYYY-MM-DD.',
  )
  check(
    p.version === 1 &&
      typeof p.privacy === 'string' &&
      p.privacy.length <= 2000 &&
      p.title.trim() &&
      p.title.length <= 70 &&
      p.school.trim() &&
      p.school.length <= 100 &&
      p.ownerName.trim() &&
      email(p.owner) &&
      p.ownerLabel.trim(),
    'Enter tracker, institution and owner details',
  )
  check(
    [...p.groups].length &&
      p.groups.length <= 120 &&
      p.groups.every((g) => g.trim() && g === g.trim() && g.length <= 80) &&
      new Set(p.groups).size === p.groups.length,
    'Enter distinct class or group names',
  )
  check(p.days.length, 'Choose an attendance day or turn off scheduling.')
  check(
    p.start && p.end && p.start < p.end,
    'Set the last scan after the start time or turn off scheduling.',
  )
  check(
    Number.isInteger(p.grace) && p.grace >= 0 && minutes(p.start) + p.grace <= minutes(p.end),
    'Grace must fit between the start and last scan.',
  )
  check(p.threshold >= 0 && p.threshold <= 100, 'Enter a target from 0 to 100.')
  check(
    Array.isArray(p.days) &&
      p.days.every((x) => Number.isInteger(x) && x >= 0 && x <= 6) &&
      Number.isInteger(p.grace) &&
      p.days.length &&
      p.start < p.end &&
      minutes(p.start) + p.grace <= minutes(p.end) &&
      p.end <= '23:59' &&
      p.start >= '00:00' &&
      p.grace >= 0 &&
      p.grace < 1440 &&
      p.threshold >= 0 &&
      p.threshold <= 100,
    'Review hours, weekdays, grace period and target',
  )
  new Intl.DateTimeFormat('en', { timeZone: p.zone })
  check(
    types.includes(p.type) &&
      layouts.includes(p.layout) &&
      /^#[a-f0-9]{6}$/i.test(p.brand) &&
      themeRatio(p.brand) >= 4.5,
    'Use a darker brand color with white-text contrast of at least 4.5 to 1',
  )
  for (let im of [p.logo, p.banner])
    check(
      !im || (/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(im) && im.length < 1500000),
      'Invalid brand image',
    )
  verifyPolicy({ ...defaults(), ...p })
  validRoles(p.roles, p.ownerLabel)
}
export function clock(zone, ms = Date.now()) {
  let parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(ms)
      .map((x) => [x.type, x.value]),
  )
  return {
    date: parts.year + '-' + parts.month + '-' + parts.day,
    time: parts.hour + ':' + parts.minute,
  }
}
export function minutes(s) {
  let [h, m] = s.split(':')
  return +h * 60 + Number(m)
}
export function available(r) {
  const can = (p) => r.perm.includes(p)
  return sections.filter(
    (s, i) =>
      [
        can('analytics'),
        can('scan'),
        can('roster'),
        can('sessions') || can('manual') || can('scan') || can('records'),
        can('records'),
        can('people'),
        can('audit'),
        can('health'),
        r.id === 'owner',
      ][i],
  )
}
export function summary(rows, excused = true) {
  let count = (s) => rows.filter((x) => x.status === s).length,
    present = count('Present'),
    late = count('Late'),
    absent = count('Absent'),
    exc = count('Excused'),
    extra = rows.filter((x) => ['Early departure', 'Half day'].includes(x.status)).length,
    credit = rows
      .map((x) =>
        x.credit !== undefined
          ? x.credit
          : x.status === 'Pending' || (x.status === 'Excused' && excused)
            ? null
            : ['Present', 'Late', 'Early departure'].includes(x.status)
              ? 100
              : x.status === 'Half day'
                ? 50
                : 0,
      )
      .filter((x) => x !== null),
    base = credit.length
  return {
    present,
    late,
    absent,
    exc,
    extra,
    total: base,
    rate: base ? Math.round((credit.reduce((a, b) => a + b, 0) * 10) / base) / 10 : null,
  }
}
export const csvSafe = (x) =>
  typeof x === 'string' && /^[\s\0]*[=+\-@＝＋－＠\t\r\n\0]/u.test(x) ? "'" + x : x
