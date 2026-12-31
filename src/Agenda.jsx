import React, { useState, useEffect } from 'react'
import { googleCall } from './Sheets.jsx'
export function Agenda({ sessions, zone }) {
  const [msg, M] = useState(''),
    [busy, B] = useState(false)
  if (!window.afHosted?.grant || !sessions.length) return null
  async function save(e) {
    e.preventDefault()
    B(true)
    try {
      const s = sessions.find((x) => x.id === e.target.slot.value)
      const token = await window.afHosted.grant('calendar.events.owned')
      const timed = s.start && s.finish && s.start < s.finish
      const when = (time) => ({ timeZone: zone, dateTime: s.day + 'T' + time.slice(0, 5) + ':00' })
      const event = {
        id: 'af' + s.id.replaceAll('-', '').toLowerCase(),
        summary: s.name,
        start: timed ? when(s.start) : { date: s.day },
        end: timed
          ? when(s.finish)
          : { date: new Date(Date.parse(s.day) + 86400000).toISOString().slice(0, 10) },
      }
      await googleCall('https://www.googleapis.com/calendar/v3/calendars/primary/events', token, event)
      M('Added to Google Calendar.')
    } catch (e) {
      M(e.message.includes('409') ? 'Already added.' : e.message)
    } finally {
      B(false)
    }
  }
  return (
    <details>
      <summary>Google Calendar</summary>
      <form onSubmit={save}>
        <select name="slot" aria-label="Calendar session">
          {sessions.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · {x.day}
            </option>
          ))}
        </select>
        <button disabled={busy}>Add to my calendar</button>
      </form>
      <p role="status">{msg}</p>
    </details>
  )
}
