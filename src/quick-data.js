import Papa from 'papaparse'
import { check, id, clock, csvSafe } from './model.js'

export const policies = ['Once a day', 'Once per event', 'Every scan', 'Check in and out']
export const columns = [
  'Group',
  'Email',
  'Event',
  'Action',
  'Duration (minutes)',
  'Time zone',
  'UTC timestamp',
  'Source',
  'Status',
  'Notes',
]
export function stamp(zone, at = Date.now()) {
  const { date, time } = clock(zone, at)
  return { date, time: time + ':' + String(new Date(at).getUTCSeconds()).padStart(2, '0') }
}
const text = (x, n = 100) => typeof x === 'string' && x.length <= n && !x.includes('\0')
export function participant(data = {}) {
  const person = {
    id: data.id?.trim() || id().slice(0, 12),
    name: data.name?.trim() || '',
    group: data.group?.trim() || '',
    email: data.email?.trim() || '',
    qr: data.qr?.trim() || 'AF1-' + id(),
    extra: data.extra || [],
  }
  check(
    text(person.id, 50) &&
      text(person.name) &&
      text(person.group, 80) &&
      text(person.email, 254) &&
      text(person.qr, 512) &&
      Array.isArray(person.extra) &&
      person.extra.every(
        (pair) => Array.isArray(pair) && pair.length === 2 && pair.every((x) => text(x, 500)),
      ),
    'Invalid or oversized field. Use up to 50 characters for IDs and 100 for names.',
  )
  return person
}
export function parseRoster(source) {
  const clean = source.replace(/^\uFEFF/, '')
  check(clean.trim(), 'Choose a CSV with a header and at least one row.')
  const { data, errors } = Papa.parse(clean, {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t'],
    transform: (x) => x.trim(),
  })
  const error = errors.find((e) => e.type !== 'Delimiter')
  check(!error, 'Check the CSV quoting near row ' + ((error?.row || 0) + 1) + '.')
  const headers = data.shift() || []
  check(
    headers.length &&
      headers.every((x) => x && text(x, 100)) &&
      new Set(headers.map((h) => h.toLowerCase())).size === headers.length,
    'Use a different, nonempty header for each column.',
  )
  check(data.length > 0, 'Add at least one row below the column names.')
  const mapping = {}
  for (const [k, re] of Object.entries({
    name: /^(full ?name|name|participant( name)?|member( name)?|student( name)?|attendee|guest|employee( name)?)$/i,
    id: /^(id|(?:employee|student|member|participant)[ _-]?(?:id|number|no\.?)|identifier)$/i,
    group: /^(group|class|team|section|department)$/i,
    email: /^e-?mail( address)?$/i,
  })) {
    mapping[k] = headers.find((h) => re.test(h)) || ''
  }
  mapping.qr = ''
  return { data, headers, mapping }
}
export function planImport(file, people, duplicates = 'Skip', defaultGroup = '') {
  const { data, headers, mapping } = file
  const lookup = new Map(people.map((p) => [p.id, p])),
    tokens = new Set(people.map((p) => p.qr)),
    changes = [],
    issues = [],
    seen = new Set()
  const fields = Object.values(mapping).filter(Boolean)
  const failure =
    !mapping.name && !mapping.id && !mapping.qr
      ? 'Choose a name, ID or QR column.'
      : new Set(fields).size !== fields.length
        ? 'Assign each column once.'
        : ''
  if (failure) return { failure, changes, issues }
  data.forEach((line, i) => {
    try {
      check(line.length === headers.length, 'Wrong column count')
      const val = (k) => line[headers.indexOf(mapping[k])] || ''
      check(val('name') || val('id') || val('qr'), 'Missing name, ID or code')
      const old = lookup.get(val('id'))
      check(!seen.has(val('id')), 'Duplicate ID in file')
      check(!old || duplicates === 'Update', 'ID already exists')
      const extra = headers.flatMap((key, j) =>
        fields.includes(key) || /^(?:qr|qr[ _-]?code|code|credential)$/i.test(key)
          ? []
          : [[key, line[j]]],
      )
      const row = participant({
        id: val('id'),
        name: val('name') || old?.name,
        group: val('group') || (old ? old.group : defaultGroup),
        email: val('email') || old?.email,
        qr: val('qr') || old?.qr,
        extra: extra.length ? extra : old?.extra,
      })
      check(!tokens.has(row.qr) || old?.qr === row.qr, 'Duplicate QR code')
      seen.add(row.id)
      tokens.add(row.qr)
      changes.push(row)
    } catch (e) {
      issues.push('Row ' + (i + 2) + ' · ' + e.message)
    }
  })
  return { changes, issues }
}
export function mergePeople(people, changes) {
  const map = new Map(people.map((x) => [x.id, x]))
  for (const row of changes) map.set(row.id, row)
  const result = [...map.values()]
  check(new Set(result.map((x) => x.qr)).size === result.length, 'QR code already assigned.')
  return result
}
export function mark(doc, person, at = Date.now(), source = 'QR') {
  const { zone, policy, event } = doc.options
  const { date, time } = stamp(zone, at)
  const last = doc.records.find(
    (r) => r.id === person.id && (policy === 'Once per event' ? r.event === event : r.date === date),
  )
  if (last && ['Once a day', 'Once per event'].includes(policy))
    throw Error('Already recorded · ' + (person.name || person.id) + ' · ' + last.date + ' ' + last.time)
  const out =
    policy === 'Check in and out' &&
    last?.action === 'In' &&
    last.policy === policy &&
    last.event === event
  const record = {
    key: id(),
    at,
    zone,
    id: person.id,
    name: person.name,
    group: person.group,
    date,
    time,
    event,
    source,
    policy,
    action: out ? 'Out' : 'In',
    duration: out ? Math.max(0, Math.floor((at - last.at) / 60000)) : '',
    status: !out && doc.options.late && time.slice(0, 5) > doc.options.late ? 'Late' : 'Present',
    notes: '',
  }
  return { ...doc, records: [record, ...doc.records] }
}
export function csv(rows) {
  return (
    '\uFEFF' +
    Papa.unparse(
      rows.map((row) => row.map(csvSafe)),
      { quotes: true, newline: '\r\n' },
    )
  )
}
export const extras = (people) => [...new Set(people.flatMap((p) => p.extra.map(([k]) => k)))]
export function rosterCsv(people) {
  const fields = extras(people),
    withGroups = people.some((p) => p.group)
  return csv([
    ['ID', 'Name', ...(withGroups ? ['Group'] : []), 'Email', ...fields],
    ...people.map((p) => [
      p.id,
      p.name,
      ...(withGroups ? [p.group] : []),
      p.email,
      ...fields.map((k) => new Map(p.extra).get(k) || ''),
    ]),
  ])
}
export function attendanceCsv(doc, rows = doc.records) {
  return csv(attendanceMatrix(doc, rows))
}
export function attendanceMatrix(doc, rows = doc.records) {
  const lookup = new Map(doc.people.map((x) => [x.id, x]))
  return [
    ['ID', 'Name', 'Date', 'Time', ...doc.options.columns],
    ...rows.map((r) => {
      const p = lookup.get(r.id)
      const v = [
        r.group,
        p?.email,
        r.event,
        r.action,
        r.duration,
        r.zone,
        new Date(r.at).toISOString(),
        r.source,
        r.status,
        r.notes,
      ]
      return [
        r.id,
        r.name,
        r.date,
        r.time,
        ...doc.options.columns.map((k) =>
          columns.includes(k)
            ? v[columns.indexOf(k)] || (v[columns.indexOf(k)] === 0 ? 0 : '')
            : new Map(p?.extra).get(k.slice(7)) || '',
        ),
      ]
    }),
  ]
}
export function validateLog(doc) {
  check(
    doc?.format === 'AttendForge-Quick-1' && Array.isArray(doc.people) && Array.isArray(doc.records),
    'Choose an AttendForge Quick backup.',
  )
  check(
    doc.groups === undefined ||
      (Array.isArray(doc.groups) &&
        doc.groups.every((g) => typeof g === 'string' && g.trim() && g.length <= 80)),
    'Invalid group names.',
  )
  check(doc.defaultGroup === undefined || text(doc.defaultGroup, 80), 'Invalid default group.')
  const opts = doc.options
  check(
    opts &&
      policies.includes(opts.policy) &&
      text(opts.event) &&
      text(opts.label, 30) &&
      text(opts.title, 70) &&
      text(opts.zone) &&
      Array.isArray(opts.columns) &&
      opts.columns.every((k) => text(k, 150)) &&
      ['Ask', 'Register', 'Anonymous'].includes(opts.unknown) &&
      text(opts.late, 5),
    'Invalid attendance settings.',
  )
  stamp(opts.zone)
  const people = doc.people.map((p) => {
    check(p.id && p.qr, 'Incomplete participant.')
    return participant(p)
  })
  check(mergePeople([], people).length === people.length, 'Repeated ID.')
  const ids = new Set(people.map((p) => p.id))
  check(
    doc.records.every(
      (r) =>
        Number.isSafeInteger(r.at) &&
        Number.isFinite(new Date(r.at).getTime()) &&
        ids.has(r.id) &&
        [
          r.date,
          r.time,
          r.zone,
          r.name,
          r.group,
          r.key,
          r.source,
          r.action,
          r.status,
          r.event,
          r.notes,
        ].every((x) => text(x, 500)) &&
        (r.duration === '' || Number.isFinite(r.duration)),
    ),
    'Invalid attendance record.',
  )
  return { ...doc, people }
}
