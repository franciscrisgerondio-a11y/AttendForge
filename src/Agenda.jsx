import React, { useState } from 'react'
export function eventLink(s, zone) {
  const day = s.day.replaceAll('-', '')
  const timed = s.start && s.finish && s.start < s.finish
  const at = (t) => day + 'T' + t.slice(0, 5).replace(':', '') + '00'
  const tomorrow = new Date(Date.parse(s.day) + 86400000).toISOString().slice(0, 10).replaceAll('-', '')
  const dates = timed ? at(s.start) + '/' + at(s.finish) : day + '/' + tomorrow
  const query = new URLSearchParams({ action: 'TEMPLATE', text: s.name, dates })
  if (timed && zone) query.set('ctz', zone)
  return 'https://calendar.google.com/calendar/render?' + query
}
export function Agenda({ sessions, zone }) {
  const [selected, set] = useState('')
  const session = sessions.find((x) => x.id === selected) || sessions[0]
  if (!session) return null
  return (
    <details>
      <summary>Google Calendar</summary>
      <div className="stack">
        <select aria-label="Calendar session" value={session.id} onChange={(e) => set(e.target.value)}>
          {sessions.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · {x.day}
            </option>
          ))}
        </select>
        <small>
          Review the session name and date in Google Calendar, then save the event. Later changes won’t
          sync.
        </small>
        <a className="btn" href={eventLink(session, zone)} target="_blank" rel="noopener noreferrer">
          Open in Google Calendar ↗
        </a>
      </div>
    </details>
  )
}
