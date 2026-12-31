import React, { useState, useEffect } from 'react'
export function Absences({ rows }) {
  const [limit, L] = useState(10)
  const people = new Map()
  for (const x of rows) {
    if (x.status === 'Pending' || x.credit === null || x.status === 'Excused') continue
    if (!people.has(x.student)) people.set(x.student, { ...x, n: 0, a: 0 })
    const v = people.get(x.student)
    v.n++
    if (x.status === 'Absent') v.a++
  }
  const matches = [...people.values()]
    .filter((x) => x.a * 100 >= limit * x.n)
    .sort((a, b) => b.a / b.n - a.a / a.n)
  return (
    <details>
      <summary>Chronic absence review · {matches.length}</summary>
      <label>
        Minimum absence rate · {limit}%
        <input type="range" min="1" max="100" value={limit} onChange={(e) => L(+e.target.value)} />
      </label>
      <p>Within the filtered dates. Excludes pending, excused and unscored records.</p>
      {matches.map((x) => (
        <p key={x.student}>
          {x.name} · {x.student} · {x.a} of {x.n} absent
        </p>
      ))}
    </details>
  )
}
