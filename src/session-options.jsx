import React from 'react'
import { Field, Toggle } from './ui.jsx'
import { sampleWindow } from './windows.js'
export function SessionOptions({ form, fields }) {
  const w = form.window
  const set = (v) => fields({ window: { ...w, ...v } })
  return (
    <div className="stack">
      <div className="row wrap">
        {['Morning', 'Afternoon'].map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => fields({ name, window: sampleWindow(name === 'Afternoon') })}
          >
            {name}
          </button>
        ))}
      </div>
      <Toggle value={!!w} onChange={(on) => fields({ window: on ? sampleWindow() : null })}>
        Limit scan hours
      </Toggle>
      {w && (
        <>
          {['inStart', 'inEnd', ...(w.checkout ? ['outStart', 'outEnd'] : [])].map((k, i) => (
            <Field
              key={k}
              type="time"
              label={['Sign in from', 'Sign in until', 'Sign out from', 'Sign out until'][i]}
              value={w[k]}
              onChange={(v) => set({ [k]: v })}
            />
          ))}
          <Toggle value={w.checkout} onChange={(v) => set({ checkout: v })}>
            Include sign-out
          </Toggle>
          <Field
            label="Outside these hours"
            options={['Block', 'Warn']}
            value={w.mode}
            onChange={(mode) => set({ mode })}
          />
          <small>
            Times use the tracker’s local date. Warn accepts and flags the scan. Open each session
            separately.
          </small>
        </>
      )}
    </div>
  )
}
