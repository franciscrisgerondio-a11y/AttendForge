import React from 'react'
export function Timeline({ clips, list, select }) {
  const items = list.filter((k) => clips[k])
  const end = (t) => t.delay + t.duration * t.repeat
  const max = Math.max(1, ...items.map((x) => end(clips[x])))
  return (
    <details>
      <summary>Animation timeline · {items.length} tracks</summary>
      <small>Times are relative to each trigger. Tap a bar to edit its timing.</small>
      {items.map((k) => {
        const t = clips[k]
        return (
          <button
            key={k}
            onClick={() => select(k)}
            style={{ width: '100%', display: 'block', textAlign: 'left' }}
          >
            {k} · {t.name} · {Math.round(t.delay)}–{Math.round(end(t))} ms
            <span
              style={{
                display: 'block',
                height: 6,
                borderRadius: 6,
                background: 'currentColor',
                marginLeft: (t.delay / max) * 100 + '%',
                width: ((end(t) - t.delay) / max) * 100 + '%',
              }}
            />
          </button>
        )
      })}
    </details>
  )
}
