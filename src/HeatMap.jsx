import React, { useState, useEffect } from 'react'
import { summary } from './model.js'
export function HeatMap({ rows, p }) {
  const days = new Map()
  for (const x of rows) {
    if (!days.has(x.day)) days.set(x.day, [])
    days.get(x.day).push(x)
  }
  return (
    <details>
      <summary>Daily attendance heatmap</summary>
      <p>Each day shows credited attendance. Darker bars indicate higher rates.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(92px,1fr))', gap: 8 }}>
        {[...days.keys()].sort().map((d) => {
          const list = days.get(d),
            r = summary(list, p.excused).rate
          return (
            <div key={d} className="stack">
              <small>{d}</small>
              <b>
                {list.every((x) => x.status === 'Pending')
                  ? 'Pending'
                  : r == null
                    ? 'Unscored'
                    : r + '%'}
              </b>
              <div style={{ height: 16, background: 'currentColor', opacity: 0.1 + 0.009 * r }} />
            </div>
          )
        })}
      </div>
    </details>
  )
}
