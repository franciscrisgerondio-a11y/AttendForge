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
// One clock drives the scene, the badge and the receipt. Only phase changes render React.
function Panorama() {
  return (
    <svg
      className="summitSky"
      viewBox="0 0 1080 580"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="morning" x2="0" y2="1">
          <stop stopColor="var(--deep)" />
          <stop offset=".59" stopColor="var(--mist)" />
          <stop offset="1" stopColor="var(--sun)" />
        </linearGradient>
        <radialGradient id="haze">
          <stop stopColor="var(--sun)" stopOpacity=".9" />
          <stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="shade">
          <stop stopColor="#072d29" />
          <stop offset=".36" stopColor="#072d29" stopOpacity=".96" />
          <stop offset=".72" stopColor="#072d29" stopOpacity="0" />
        </linearGradient>
        <path id="fir" d="M0 0l-7 20h3l-7 15h5l-9 18h13v8h4v-8h13l-9-18h5L4 20h3Z" />
      </defs>
      <path fill="url(#morning)" d="M0 0H1080V580H0Z" />
      <g className="sunrise">
        <circle cx="952" cy="160" r="248" fill="url(#haze)" />
        <circle cx="952" cy="160" r="64" fill="var(--sun)" />
      </g>
      <g fill="#fff" opacity=".42" className="cloudBank">
        <path d="M455 134q69-13 97-9q39-20 86 1l81 8ZM831 188l87-10q35-17 77 0l143 10ZM755 72l50-6q20-9 50 2l51 4Z" />
      </g>
      <g className="flight" stroke="#153c39" fill="none" strokeWidth="2.6" strokeLinecap="round">
        <path d="M537 100q10-1 15 6q3-9 15-11m12 24q7 0 11 5q4-7 11-7m-82 14q8-2 13 4q2-6 10-9" />
      </g>
      <path
        fill="var(--deep)"
        opacity=".38"
        d="M0 224L332 141L469 260L675 129L891 294L1015 196L1080 235V580H0Z"
      />
      <path
        fill="var(--deep)"
        opacity=".76"
        d="M0 274L363 137L566 292L692 231L858 348L1080 201V580H0Z"
      />
      <path fill="var(--deep)" d="M0 277L454 218L681 370L881 343L1080 273V580H0Z" />
      <path fill="#092d2b" d="M0 301L373 262L664 408L863 421L1080 346V580H0Z" />
      <g fill="#052321" className="treeLine">
        {Array.from({ length: 84 }, (_, i) => {
          const x = 325 + i * 10,
            scale = 0.21 + Math.sin(i * 24) ** 2 * (0.4 + Math.abs(817 - x) / 420)
          return (
            <use
              key={i}
              href="#fir"
              transform={`translate(${x} ${465 - Math.abs(817 - x) * 0.29 - 54 * scale}) scale(${scale})`}
            />
          )
        })}
        <path d="M310 313L817 460L1190 351V640H310Z" />
      </g>
      <path fill="url(#shade)" d="M0 0H1080V580H0Z" />
    </svg>
  )
}
export function Showcase() {
  const [look, setLook] = useState(0)
  const [phase, setPhase] = useState(0)
  const [still, setStill] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData,
  )
  const [playing, play] = useState(!still && navigator.onLine)
  const [visible, show] = useState(true)
  const stage = React.useRef(null)
  const elapsed = React.useRef(0)
  const [name, deep, mist, sun] = looks[look]
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => {
      setStill(media.matches || !!navigator.connection?.saveData)
      play(false)
      elapsed.current = 0
      setPhase(0)
    }
    let inView = true
    const update = () => show(inView && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      update()
    })
    observer.observe(stage.current)
    media.addEventListener('change', change)
    document.addEventListener('visibilitychange', update)
    update()
    return () => {
      observer.disconnect()
      media.removeEventListener('change', change)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  useEffect(() => {
    if (!playing || !visible || still) return
    const start = performance.now() - elapsed.current
    const frame = stage.current
    let previous = -1,
      id
    const tick = (now) => {
      const t = (elapsed.current = Math.max(0, now - start) % 9000)
      const next = t < 1900 ? 0 : t < 3470 ? 1 : t < 4400 ? 2 : t < 8370 ? 3 : 0
      if (previous !== next) {
        setPhase(next)
        previous = next
      }
      id = requestAnimationFrame(tick)
    }
    for (const animation of frame.getAnimations({ subtree: true })) {
      if (animation.animationName?.startsWith('summit')) animation.currentTime = elapsed.current
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, visible, still])
  const click = () => {
    if (still) {
      setPhase(phase ? 0 : 3)
      return
    }
    play(!playing)
  }
  return (
    <aside
      ref={stage}
      className="passDemo"
      data-phase={phase}
      data-running={playing && visible && !still}
      data-still={still}
      aria-label="Example check-ins"
      style={{ '--deep': deep, '--mist': mist, '--sun': sun }}
    >
      <Panorama />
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
        <div className="passFlight">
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
            <i aria-hidden="true" />
          </div>
        </div>
        <div className="passCount" aria-hidden="true">
          {phase >= 2 ? (
            <>
              <Check /> Mia checked in
            </>
          ) : phase === 1 ? (
            'Scanning pass…'
          ) : (
            'Morning session'
          )}
          <b key={phase === 3 ? 1 : 0}>{phase === 3 ? 48 : 47} / 50</b>
        </div>
      </div>
      <span className="visuallyHidden">
        Sample session. Scanning Mia’s pass takes attendance from 47 to 48 of 50.
      </span>
      <button className="playPass" onClick={click}>
        {still && phase ? <RotateCcw /> : playing ? <Pause /> : <Play />}
        {still && phase
          ? 'Reset demo'
          : playing
            ? 'Pause demo'
            : elapsed.current
              ? 'Resume demo'
              : 'Play demo'}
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
