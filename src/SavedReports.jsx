import React, { useState } from 'react'
import { columns } from './management.jsx'
export function SavedReports({ scope, op, apply }) {
  const key = 'report:' + scope
  const [items, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) || []
    } catch {
      return []
    }
  })
  const [msg, M] = useState('')
  function update(next) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      set(next)
      M(next.length < items.length ? 'Layout removed.' : 'Layout saved.')
    } catch {
      M('Cannot save. Check device storage.')
    }
  }
  return (
    <details className="noprint">
      <summary>My report layouts · Save and reuse columns and filters</summary>
      <div className="stack">
        <p>
          Choose columns, year, session and status in Report filters &amp; columns, then
          save this view on this device. Applying it keeps your current dates, group and search.
        </p>
        <small>
          Current view · {op.cols.map((k) => columns[k]).join(', ')} ·{' '}
          {[op.year, op.session, op.status].filter(Boolean).join(' · ') ||
            'All years, sessions and statuses'}
        </small>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const name = e.target.elements.namedItem('title').value.trim()
            if (name) update([{ name, op }, ...items.filter((x) => x.name !== name)].slice(0, 30))
          }}
        >
          <input
            aria-label="Layout name"
            required
            name="title"
            placeholder="e.g. Late arrivals"
            maxLength="48"
          />
          <button>Save layout</button>
        </form>
        {!items.length && <small>No saved layouts yet. Save one above to reuse it here.</small>}
        {items.map((x) => (
          <div className="row wrap" key={x.name}>
            <button
              onClick={() => {
                apply(x.op)
                M('Applied “' + x.name + '”.')
              }}
            >
              Apply {x.name}
            </button>
            <button aria-label={'Remove ' + x.name} onClick={() => update(items.filter((v) => x !== v))}>
              Remove
            </button>
          </div>
        ))}
        <span role="status">{msg}</span>
      </div>
    </details>
  )
}
