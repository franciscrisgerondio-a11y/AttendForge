import React from 'react'
export function review(people, rows) {
  const seen = new Map(),
    warnings = []
  for (const p of people.filter((x) => x.active)) {
    const k = p.name
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[\p{M}\p{P}\s]+/gu, '')
    if (!k) continue
    if (seen.has(k)) warnings.push('Similar names · ' + seen.get(k) + ' / ' + p.id + ' · ' + p.name)
    else seen.set(k, p.id)
  }
  const times = new Map()
  for (const r of rows.filter((x) => x.arrival)) {
    const k = JSON.stringify([r.student, r.day, r.arrival])
    if (times.has(k) && times.get(k) !== r.sid)
      warnings.push('Simultaneous arrivals · ' + r.name + ' · ' + r.day + ' ' + r.arrival)
    times.set(k, r.sid)
    if (r.device && r.received && r.received - r.device > 3600000)
      warnings.push('Delayed submission · ' + r.name + ' · ' + r.day)
  }
  return warnings
}
export function Checks({ people = [], rows = [] }) {
  const list = review(people, rows)
  return (
    <details>
      <summary>Review possible duplicates · {list.length}</summary>
      <small>Suggestions only. Verify before editing records.</small>
      {list.map((m, i) => (
        <p key={i}>{m}</p>
      ))}
    </details>
  )
}
