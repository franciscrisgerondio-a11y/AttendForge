import React, { useState, useEffect } from 'react'
import { summary } from './model.js'
export function Rankings({ rows, p }) {
  const lists = new Map()
  for (const x of rows) {
    if (!lists.has(x.student)) lists.set(x.student, [])
    lists.get(x.student).push(x)
  }
  const ranked = [...lists]
    .map(([id, list]) => {
      let best = 0,
        current = 0
      list.sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start))
      for (const x of list) {
        if (x.credit === null || x.status === 'Pending' || (x.status === 'Excused' && p.excused))
          continue
        current =
          (x.credit ??
            (['Present', 'Late', 'Half day', 'Early departure'].includes(x.status) ? 100 : 0)) > 0
            ? current + 1
            : 0
        best = Math.max(best, current)
      }
      return { id, list, best, current, rate: summary(list, p.excused).rate }
    })
    .sort((a, b) => b.current - a.current || b.rate - a.rate)
  return (
    <details>
      <summary>Streaks & participant profiles</summary>
      <p>Ranked by consecutive credited sessions in this report. Select a name to see their history.</p>
      {ranked.map(({ id, list, best, current, rate }, i) => (
        <details key={id}>
          <summary>
            {i + 1}. {list.at(-1).name} · {id} · {current} in a row
          </summary>
          <p>
            Best streak {best} · {rate == null ? 'Unscored' : rate + '% credit'} · {list.length} sessions
          </p>
          {list.map((x, j) => (
            <p key={j}>
              {x.day} · {x.session} · {x.status} {x.arrival} {x.departure}
            </p>
          ))}
        </details>
      ))}
    </details>
  )
}
