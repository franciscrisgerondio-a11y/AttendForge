import React from 'react'
export function Forecast({ stats, caps, recent, samples = [] }) {
  if (!stats) return null
  const oldest = samples[0]
  const days = oldest
    ? (Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(oldest.day)) / 86400000
    : 0
  const delta = days > 0 ? (stats.bytes - oldest.bytes) / days : 0
  const left = delta > 0 ? Math.max(0, Math.floor((caps.bytes - stats.bytes) / delta)) : null
  return (
    <details>
      <summary>Capacity forecast</summary>
      <p>
        {left === null
          ? 'Waiting for measured storage growth.'
          : left + ' days of space at the recent growth rate.'}
      </p>
      {recent.length > 0 &&
        ['reads', 'writes', 'requests'].map((k) => {
          const avg = recent.reduce((a, x) => a + x[k], 0) / recent.length
          return (
            <p key={k}>
              {k === 'requests' ? 'Tracker requests' : k} · {Math.round(avg).toLocaleString()} per active
              day · {((avg * 100) / caps[k]).toFixed(1)}% of daily allowance
            </p>
          )
        })}
      <small>
        {recent.some((r) => r.legacy) && 'Includes older reservation estimates. '}Estimate from up to
        seven usage days and 30 days of storage samples. Other trackers and providers may use shared
        limits.
      </small>
    </details>
  )
}
