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
export function Showcase({ look, setLook }) {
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
    const update = () => show(inView && !document.hidden && !document.querySelector('.afTheater[open]'))
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      update()
    })
    observer.observe(stage.current)
    media.addEventListener('change', change)
    document.addEventListener('afFilmState', update)
    document.addEventListener('visibilitychange', update)
    update()
    return () => {
      observer.disconnect()
      media.removeEventListener('change', change)
      document.removeEventListener('afFilmState', update)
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
      const t = (elapsed.current = Math.max(0, now - start) % 13500)
      const next = t < 2830 ? 0 : t < 5100 ? 1 : t < 6080 ? 2 : t < 12600 ? 3 : 0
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
        <div className="filmReport" aria-hidden="true">
          <small>SUMMIT CLUB</small>
          <strong>96%</strong>
          <span>Morning attendance</span>
          <div>
            {[42, 65, 49, 73, 68, 96].map((h, i) => (
              <b key={i} style={{ height: h + '%', '--bar': i }} />
            ))}
          </div>
          <span>
            <Check /> All devices synced
          </span>
        </div>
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
            <svg
              className="passCode"
              viewBox="-2 -2 25 25"
              width="98"
              height="98"
              aria-hidden="true"
              fill="currentColor"
            >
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
            <svg aria-hidden="true" className="scanCorners" viewBox="0 0 118 118">
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                d="M2 22V2H22 M96 2H116V22 M116 96V116H96 M22 116H2V96"
              />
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
const chapters = [
  [
    Users,
    'Start a roster',
    'Import members or invite them to register. Give each staff member just the access they need.',
  ],
  [
    CloudOff,
    'Scan offline',
    'Open your tracker online first. If the signal drops, the next check-in stays on this device until it can sync.',
  ],
  [
    ChartColumn,
    'See who’s missing',
    'Reconnect to sync the queue. Check the session totals, find absences and export the report.',
  ],
  [
    ChartColumn,
    'Make it yours',
    'Choose a template, add your badge and preview the same session on a phone. Try the studio colors below.',
  ],
]
function Proof({ index }) {
  return (
    <div className="proofSheet" aria-hidden="true">
      <div className="proofHead">
        <b>Summit Club</b>
        <span>Sample</span>
      </div>
      <div className="proofBody" key={index}>
        {index === 0 ? (
          <>
            <strong>50 members</strong>
            {['Mia Santos', 'Leo Reyes', 'Ana Cruz'].map((name, i) => (
              <div className="proofRow" key={name}>
                <b>
                  {name
                    .split(' ')
                    .map((a) => a[0])
                    .join('')}
                </b>
                {name}
                <small>0{18 + i}</small>
              </div>
            ))}
          </>
        ) : index === 1 ? (
          <>
            <strong>1 pending</strong>
            <div className="proofQueue">
              <CloudOff />
              <div>
                <b>Mia Santos</b>
                <br />
                Saved on this device
              </div>
            </div>
            <div className="proofRow">
              Morning session<small>08:15</small>
            </div>
          </>
        ) : index === 3 ? (
          <>
            <strong>Design Studio</strong>
            <div className="filmBrand">Summit Club</div>
            <div className="proofRow">
              Brand colors <b style={{ background: 'var(--deep)' }} />
              <b style={{ background: 'var(--sun)' }} />
            </div>
          </>
        ) : (
          <>
            <strong>48 of 50</strong>
            <div className="proofGraph">
              {[72, 87, 81, 91, 96].map((rate, i) => (
                <i key={i} style={{ height: rate + '%', '--delay': i * 55 + 'ms' }} />
              ))}
            </div>
            <div className="proofRow">
              <Check />
              Synced<small>2 absent</small>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
export function Highlights({ look, setLook }) {
  const [, deep, mist, sun] = looks[look]
  function jump(i) {
    const el = root.current.querySelectorAll('article')[i]
    const simple = matchMedia('(prefers-reduced-motion: reduce), (max-height:580px)').matches
    const box = el.getBoundingClientRect()
    el.focus({ preventScroll: true })
    window.scrollBy({
      top: simple
        ? box.top - 18
        : box.top + box.height / 2 - innerHeight * (innerWidth <= 760 ? 0.69 : 0.5),
      behavior: simple ? 'instant' : 'smooth',
    })
  }
  const root = React.useRef(null)
  const [index, select] = useState(0)
  useEffect(() => {
    const el = root.current
    const chapters = Array.from(el.querySelectorAll('article'))
    const simple = matchMedia('(prefers-reduced-motion: reduce), (max-height: 580px)')
    let frame = 0,
      current = -1
    function draw() {
      frame = 0
      if (simple.matches) {
        el.style.removeProperty('--journey')
        return
      }
      const narrow = innerWidth <= 760
      const y = innerHeight * (narrow ? 0.69 : 0.5)
      const first = chapters[0].getBoundingClientRect()
      const last = chapters[3].getBoundingClientRect()
      const progress = Math.max(
        0,
        Math.min(1, (y - first.top - first.height / 2) / Math.max(1, last.top - first.top)),
      )
      const next = Math.round(3 * progress)
      if (next !== current) {
        select(next)
        current = next
      }
      el.style.setProperty('--journey', progress.toFixed(4))
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const resize = new ResizeObserver(queue)
    resize.observe(el)
    document.addEventListener('scroll', queue, { passive: true, capture: true })
    window.addEventListener('resize', queue)
    simple.addEventListener('change', queue)
    draw()
    return () => {
      resize.disconnect()
      document.removeEventListener('scroll', queue, true)
      window.removeEventListener('resize', queue)
      simple.removeEventListener('change', queue)
      cancelAnimationFrame(frame)
    }
  }, [])
  return (
    <section
      className="sessionStory"
      style={{ '--deep': deep, '--mist': mist, '--sun': sun }}
      aria-label="Features"
    >
      <div className="storyHeading">
        <small>HOW IT WORKS</small>
        <h2>One morning at Summit Club</h2>
        <div className="storyLinks" role="group" aria-label="Jump to a sample step">
          {['Roster', 'Offline scan', 'Report', 'Studio'].map((title, i) => (
            <button key={title} onClick={() => jump(i)}>
              <span>0{i + 1}</span> {title}
            </button>
          ))}
        </div>
      </div>
      <div ref={root} className="storyTrack">
        <div className="storyStage" aria-hidden="true">
          <svg viewBox="0 0 480 480" preserveAspectRatio="xMidYMid slice">
            <circle cx="366" cy="178" r="103" fill="var(--sun)" className="journeySun" />
            <path fill="var(--deep)" opacity=".34" d="M0 240L125 109L353 337L480 205V480H0Z" />
            <path fill="var(--deep)" opacity=".74" d="M0 335L270 245L480 116V480H0Z" />
            <path fill="var(--deep)" d="M0 223L342 395L480 322V480H0Z" />
            <path
              stroke="white"
              opacity=".7"
              strokeWidth="3"
              strokeDasharray="6 8"
              fill="none"
              d="M-10 301Q94 465 265 408T490 174"
            />
          </svg>
          <Proof index={index} />
          <div className="storyRail">
            <i />
          </div>
        </div>
        <div className="storyText">
          {chapters.map(([Icon, title, copy], i) => (
            <article tabIndex={-1} key={title} data-active={index === i}>
              <div>
                <div className="storyStep">
                  <Icon aria-hidden="true" />0{i + 1} / 04
                </div>
                <h3>{title}</h3>
                <p>{copy}</p>
                {i === 3 && (
                  <div className="storyLinks">
                    {looks.map(([label], n) => (
                      <button
                        key={label}
                        aria-label={'Preview ' + label}
                        aria-pressed={look === n}
                        onClick={() => setLook(n)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="inlineProof">
                <Proof index={i} />
              </div>
            </article>
          ))}
        </div>
      </div>
      <div className="storyEnd">
        <h2>Ready for your first session?</h2>
        <button
          onClick={() => {
            const first = document.querySelector('.afWelcome .afActions button:enabled')
            first?.focus({ preventScroll: true })
            first?.scrollIntoView({
              block: 'center',
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            })
          }}
        >
          Back to sign-in ↑
        </button>
      </div>
    </section>
  )
}
