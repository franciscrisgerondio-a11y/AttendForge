import React from 'react'
import { normalized, validate } from './model.js'
import { applyPreset, checkTheme } from './theme-engine.js'
import { snapshot, byId } from './themes.js'
import { CheckCircle2, AlertTriangle } from 'lucide-react'

const presets = [
  ['Classroom', 'clay', 'Daily attendance'],
  ['University', 'swiss', 'Subject attendance'],
  ['Workplace', 'material', 'Time in / out'],
  ['Event', 'aurora', 'Event check-in'],
  ['Community', 'paper', 'Organization'],
  ['Club', 'bento', 'Organization'],
]
export function Starter({ p, update, shared = false }) {
  return (
    <details className="starter">
      <summary>Choose a starting point</summary>
      <p>
        {shared
          ? 'Choose a look for all-day check-in. Your groups and staff stay the same.'
          : 'Choose a theme and attendance defaults. This replaces current style and schedule settings.'}
      </p>
      <div className="presetGrid">
        {presets.map(([name, id, type]) => (
          <button
            key={id}
            aria-pressed={p.studio.id === id}
            onClick={() => {
              const design = snapshot(applyPreset(p, id))
              const allDay = ['Organization', 'Event check-in'].includes(type)
              update(
                shared
                  ? design
                  : {
                      ...design,
                      type,
                      checkout: type === 'Time in / out',
                      scheduleEnabled: !allDay,
                      start: '07:30',
                      end: '16:30',
                      grace: 15,
                      days: allDay ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5],
                    },
              )
            }}
          >
            <i style={{ background: byId(id).brand }} />
            {name}
          </button>
        ))}
      </div>
    </details>
  )
}
export function Hours({ p }) {
  const { start, end, grace, scheduleEnabled, days } = normalized(p)
  const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  const duration = minutes(end) - minutes(start),
    cutoff = minutes(start) + grace
  if (!start || !end || duration <= 0 || !Number.isInteger(grace) || grace < 0 || grace > duration)
    return <small role="alert">Choose a later end time and a grace period within the session.</small>
  const clock = (n) =>
    String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
  return (
    <section className="hours" aria-label="Attendance timeline">
      <div>
        <b>{scheduleEnabled === false ? 'All-day check-in' : 'Scheduled hours'}</b>
        <small>{days.length} days per week</small>
      </div>
      <div className="hoursLine">
        <span style={{ width: (grace / duration) * 100 + '%' }} />
      </div>
      <div>
        <span>{start}</span>
        <b>{grace === duration ? 'No late cutoff' : 'Grace until ' + clock(cutoff)}</b>
        <span>{end}</span>
      </div>
    </section>
  )
}
export function Checklist({ p, doc }) {
  let error = ''
  try {
    validate({ ...p, owner: 'sample@example.org' })
    checkTheme(p)
  } catch (e) {
    error = e.message
  }
  return (
    <section className="launchSummary">
      <h3>
        {error ? <AlertTriangle /> : <CheckCircle2 />} {error ? 'Review settings' : 'Ready to review'}
      </h3>
      {error && <p role="alert">{error}</p>}
      <dl>
        {[
          ['Tracker', p.title],
          ['Design', byId(p.studio.id)?.name || 'Original'],
          ['Roster', doc ? doc.people.length + ' members' : 'Add or import in Members after publishing'],
          ['Groups', normalized(p).groups.join(', ')],
          ['Staff', p.roles.filter((r) => r.enabled).length + ' roles enabled'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
