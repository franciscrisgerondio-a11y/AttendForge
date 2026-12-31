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
    } catch {
      M('Cannot save. Check device storage.')
    }
  }
  return (
    <details className="noprint">
      <summary>My report layouts</summary>
      <p>Choose filters and columns below, then name this layout. Saved on this device.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const name = e.target.elements.namedItem('title').value.trim()
          if (name) update([{ name, op }, ...items.filter((x) => x.name !== name)].slice(0, 30))
        }}
      >
        <input required name="title" placeholder="Layout name" maxLength="48" />
        <button>Save layout</button>
      </form>
      {items.map((x) => (
        <div key={x.name}>
          <button onClick={() => apply(x.op)}>{x.name}</button>
          <button onClick={() => update(items.filter((v) => x !== v))}>Remove</button>
        </div>
      ))}
      {msg}
    </details>
  )
}
