import React, { useState } from 'react'
import { compose, collections } from './collections.js'
import { Toggle } from './ui.jsx'

export function Collections({ p, record, Mini, director }) {
  const [index, setIndex] = useState(0)
  const [identity, keep] = useState(true)
  const [open, show] = useState(false)
  const row = collections[index]
  const sample = open ? compose(p, row, identity) : null
  return (
    <details className="collectionShelf" onToggle={(e) => show(e.currentTarget.open)}>
      <summary>12 theme collections</summary>
      {open && (
        <div className="stack">
          <small>
            Choose a family to preview its layout, type and chart style. Locked and manually edited
            settings stay in place.
          </small>
          <div className="familyGrid" role="group" aria-label="Theme family">
            {collections.map(([family, title, , , brand, secondary], i) => (
              <button key={family} aria-pressed={index === i} onClick={() => setIndex(i)}>
                <i
                  aria-hidden="true"
                  style={{
                    background: 'linear-gradient(135deg,' + brand + ' 50%,' + secondary + ' 50%)',
                  }}
                />
                {family}
              </button>
            ))}
          </div>
          <Toggle value={identity} onChange={keep}>
            Keep my brand colors
          </Toggle>
          <div className="familySample">
            <Mini p={sample} />
            <strong>{row[1]}</strong>
            <small>
              {sample.layout} · {sample.font} · {sample.mode}
            </small>
          </div>
          <button
            className="primary"
            onClick={() => {
              record(sample)
              director.show(director.view)
            }}
          >
            Try {row[1]}
          </button>
        </div>
      )}
    </details>
  )
}
