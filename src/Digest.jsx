import React, { useState, useEffect } from 'react'
import { summary } from './model.js'
export function Digest({ rows, p }) {
  const days = new Map()
  for (const x of rows) {
    if (!days.has(x.day)) days.set(x.day, [])
    days.get(x.day).push(x)
  }
  return (
    <details>
      <summary>Automatic daily summaries</summary>
      {[...days.keys()]
        .sort()
        .reverse()
        .map((d) => {
          const list = days.get(d),
            s = summary(list, p.excused)
          return (
            <p key={d}>
              <strong>
                {d} · {s.rate == null ? 'Unscored' : s.rate + '%'}
              </strong>{' '}
              · {s.present} present · {s.late} late · {s.absent} absent · {s.exc} excused ·{' '}
              {list.filter((x) => x.status === 'Pending').length} pending · {list.length} entries
            </p>
          )
        })}
    </details>
  )
}
