import React from 'react'
import { normalized, validate } from './model.js'
import { catalog, buildLook } from './catalog.js'
import { checkTheme } from './theme-engine.js'
import { snapshot, byId } from './themes.js'
import { CheckCircle2, AlertTriangle } from 'lucide-react'

export const starters = [
  ['Classroom', 'Classroom', 'Daily attendance'],
  ['University', 'University', 'Subject attendance'],
  ['Workplace', 'Summit', 'Time in / out'],
  ['Event', 'Conference', 'Event check-in'],
  ['Community', 'Guestbook', 'Organization'],
  ['Club', 'Club', 'Organization'],
].map(([name, template, type]) => [name, catalog.find((t) => t.name === template), type])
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
        {starters.map(([name, template, type]) => (
          <button
            key={template.id}
            aria-pressed={
              p.studio.id === template.base && p.layout === template.layout && p.nav === template.nav
            }
            onClick={() => {
              const design = snapshot(buildLook(p, template))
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
            <i style={{ background: byId(template.base).brand }} />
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
          ['Design', p.layout + ' · ' + p.mode],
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
