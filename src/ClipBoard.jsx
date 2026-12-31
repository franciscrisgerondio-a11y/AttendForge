import React, { useState } from 'react'
import { choices } from './motion-presets.js'
export function ClipBoard({ group, t, apply }) {
  const [copy, C] = useState(null)
  return (
    <div className="row wrap">
      <button onClick={() => C({ group, style: { ...t } })}>Copy {group} style</button>
      {copy && (
        <button
          onClick={() => {
            const allowed = choices(group)
            apply(
              Object.fromEntries(
                Object.entries(copy.style).filter(([k, v]) => !allowed[k] || allowed[k].includes(v)),
              ),
            )
          }}
        >
          Paste compatible settings from {copy.group}
        </button>
      )}
    </div>
  )
}
