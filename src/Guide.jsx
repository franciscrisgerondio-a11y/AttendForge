import { CircleHelp } from 'lucide-react'
import React, { useState } from 'react'
const tips = {
  Overview: 'Check today’s totals and see who still needs to arrive.',
  Students: 'Add one person or import a roster. Open their QR card to print or share it.',
  Sessions: 'Create a check-in and choose optional time windows. Sync devices before closing.',
  Scanner: 'Select a session, open the camera and wait for a confirmation after each scan.',
  Reports: 'Choose dates, review missing scans and export your records.',
  Settings: 'Manage attendance rules, backups and recovery.',
  Team: 'Invite staff and check what their roles allow.',
  Activity: 'Review changes made by staff.',
  Health: 'Check storage and device health.',
}
export function Guide({ nav, identity, go }) {
  const [i, set] = useState(-1),
    key = 'tour:' + identity
  const steps = Object.keys(tips).filter((x) => nav.includes(x))
  if (!steps.length) return null
  const walk = (n) => {
    set(n)
    if (steps[n]) go(steps[n])
    else
      try {
        localStorage.setItem(key, 'done')
      } catch {}
  }
  let seen = false
  try {
    seen = !!localStorage.getItem(key)
  } catch {}
  return i < 0 ? (
    <button
      className="noprint toolTour"
      title={seen ? 'Tour' : 'New here? Take a tour'}
      aria-label={seen ? 'Tour' : 'New here? Take a tour'}
      onClick={() => walk(0)}
    >
      <CircleHelp aria-hidden="true" />
      <span>{seen ? 'Tour' : 'New here? Take a tour'}</span>
    </button>
  ) : (
    <section className="card noprint tourPanel" aria-live="polite">
      <b>
        {i + 1} / {steps.length} · {steps[i] === 'Students' ? 'Members' : steps[i]}
      </b>
      <p>{tips[steps[i]]}</p>
      <div className="row wrap">
        <button onClick={() => walk(-1)}>Exit tour</button>
        {i > 0 && <button onClick={() => walk(i - 1)}>Previous</button>}
        <button className="primary" onClick={() => walk(steps[i + 1] ? i + 1 : -1)}>
          {steps[i + 1] ? 'Next' : 'Finish'}
        </button>
      </div>
    </section>
  )
}
