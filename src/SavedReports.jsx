import React, { useState, useEffect } from 'react'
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
      <summary>My report layouts</summary>
      <p>Choose filters and columns, then name this layout. Saved on this device.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const name = e.target.elements.namedItem('title').value.trim()
          if (name) update([{ name, op }, ...items.filter((x) => x.name !== name)].slice(0, 30))
        }}
      >
        <input aria-label="Layout name" required name="title" placeholder="Layout name" maxLength="48" />
        <button>Save layout</button>
      </form>
      {items.map((x) => (
        <div className="row wrap" key={x.name}>
          <button onClick={() => apply(x.op)}>{x.name}</button>
          <button aria-label={'Remove ' + x.name} onClick={() => update(items.filter((v) => x !== v))}>
            Remove
          </button>
        </div>
      ))}
      <span role="status">{msg}</span>
    </details>
  )
}
