import React, { useState, useEffect } from 'react'
import { Play, Pause, RotateCcw, Check, CloudOff, Users, ChartColumn } from 'lucide-react'

// Decorative finder patterns only. Never encode a member credential in the demo.
const ink = Array.from({ length: 441 }, (_, i) => {
  const x = i % 21,
    y = Math.floor(i / 21)
  if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) return ''
  return Math.sin(i * 87.21) > 0 ? 'M' + x + ' ' + y + 'h1v1h-1z' : ''
}).join('')
const looks = [
  ['Summit', '#075348', '#b5eee1', '#ffcf6e'],
  ['Cobalt', '#163875', '#d1e3ff', '#ffbf7b'],
  ['Plum', '#59234e', '#f6d7ea', '#f6bb93'],
]
export function Showcase() {
  const [look, setLook] = useState(0),
    [time, setTime] = useState(0),
    [run, setRun] = useState(false)
  const [name, deep, mist, sun] = looks[look]
  useEffect(() => {
    if (!run) return
    const id = setInterval(() => setTime((t) => Math.min(60, t + 1)), 100)
    return () => clearInterval(id)
  }, [run])
  useEffect(() => {
    if (time === 60) setRun(false)
  }, [time])
  const click = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTime(time === 60 ? 0 : 60)
      return
    }
    if (time === 60 || time === 0) setTime(1)
    setRun(!run)
  }
  return (
    <aside
      className="passDemo"
      aria-label="Example check-ins"
      style={{ '--deep': deep, '--mist': mist, '--sun': sun }}
    >
      <div
        className="passStage"
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
          const r = e.currentTarget.getBoundingClientRect()
          e.currentTarget.style.setProperty(
            '--turn',
            ((e.clientX - r.left) / r.width - 0.5) * 30 + 'deg',
          )
        }}
        onPointerLeave={(e) => e.currentTarget.style.removeProperty('--turn')}
      >
        <div className="passFace">
          <svg viewBox="0 0 230 107" width="230" height="107" aria-hidden="true">
            <rect width="230" height="107" fill="var(--mist)" />
            <circle cx="169" cy="46" r="28" fill="var(--sun)" />
            <path fill="var(--deep)" opacity=".34" d="M0 44L48 21L124 77L213 34L230 44V107H0Z" />
            <path fill="var(--deep)" opacity=".72" d="M0 74L92 29L181 87L230 65V107H0Z" />
            <path fill="var(--deep)" d="M0 56L123 99L230 54V107H0Z" />
            <rect x="88" y="9" width="54" height="8" rx="4" fill="#0e312b" />
          </svg>
          <div className="passName">
            Mia Santos<small>SUMMIT CLUB / 018</small>
          </div>
          <svg viewBox="-2 -2 25 25" width="98" height="98" aria-hidden="true" fill="currentColor">
            <path d={ink} />
            {[
              [0, 0],
              [14, 0],
              [0, 14],
            ].map(([x, y]) => (
              <g key={x + '-' + y} transform={'translate(' + x + ' ' + y + ')'}>
                <path fillRule="evenodd" d="M0 0h7v7H0zM1 1v5h5V1zM2 2h3v3H2z" />
              </g>
            ))}
          </svg>
          {time >= 15 && time < 30 && <i style={{ top: 56 + (time - 15) * 2.6 + '%' }} />}
        </div>
        <div className="passCount" role="status">
          {time >= 30 ? (
            <>
              <Check /> Mia checked in
            </>
          ) : (
            'Morning session'
          )}{' '}
          <b>{time >= 45 ? 48 : 47} / 50</b>
        </div>
      </div>
      <button className="playPass" onClick={click}>
        {time === 60 ? <RotateCcw /> : run ? <Pause /> : <Play />}
        {time === 60 ? 'Reset demo' : run ? 'Pause demo' : time ? 'Resume demo' : 'Play demo'}
      </button>
      <div className="passLooks" role="group" aria-label="Sample styles">
        {looks.map(([title], i) => (
          <button key={title} onClick={() => setLook(i)} aria-pressed={title === name}>
            {title}
          </button>
        ))}
      </div>
    </aside>
  )
}
export function Highlights() {
  return (
    <section className="afBenefits" aria-label="Features">
      {[
        [Users, 'Start a roster', 'Import members or invite them to register. Assign staff by role.'],
        [
          CloudOff,
          'Scan offline',
          'Open your tracker online first. Queue check-ins offline and sync when reconnected.',
        ],
        [
          ChartColumn,
          'See who’s missing',
          'Review attendance by session and group, then export the records.',
        ],
      ].map(([Icon, title, copy]) => (
        <div key={title}>
          <Icon aria-hidden="true" />
          <h2>{title}</h2>
          <p>{copy}</p>
        </div>
      ))}
    </section>
  )
}
