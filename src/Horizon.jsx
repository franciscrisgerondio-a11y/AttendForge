import React, { useRef, useState, useEffect } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sunrise,
  Moon,
  Sun,
  Sunset,
  Settings2,
  Bell,
} from 'lucide-react'
import { Modal } from './ui.jsx'

const colors = ['#006856', '#4f458e', '#a03e26', '#155584', '#8f364f', '#256345']
const designs = [
  // A stack of folded pages
  <g>
    <path fill="#ffce70" d="m6 33 22-10 22 10-22 12Z" />
    <path fill="#91d5ce" d="m6 26 22-10 22 10-22 12Z" />
    <path fill="ivory" d="M7 14q10-3 20 5v14Q17 25 7 28ZM49 14q-10-3-20 5v14q10-8 20-5Z" />
    <path fill="#ffad46" d="m34 16 6-2v11l-3-1-3 4Z" />
  </g>,
  <g>
    <circle cx="36" cy="19" r="10" fill="#ffcf6e" />
    <path fill="#fff7e6" d="M6 42 22 12 39 42Z" />
    <path fill="#99dece" d="M15 42 34 25 50 42Z" />
    <path fill="#35a69a" d="M6 42 18 22 29 42Z" />
  </g>,
  <g>
    <path fill="#ffe29b" d="M28 4 34 22 52 28 34 34 28 52 22 34 4 28 22 22Z" />
    <path fill="#fff" d="m11 11 17 9 17-9-9 17 9 17-17-9-17 9 9-17Z" />
    <circle cx="28" cy="28" r="7" fill="#ed963c" />
  </g>,
  <g>
    <circle cx="17" cy="18" r="7" fill="#ffcf6e" />
    <path fill="#fff" d="M28 6 9 34H28Z" />
    <path fill="#ffcc75" d="M31 13 46 34H31Z" />
    <path fill="#87ddce" d="M6 37H50L40 45H15Z" />
  </g>,
  <g>
    <circle cx="28" cy="28" r="11" fill="#ffd36b" />
    {[35, -35].map((a) => (
      <ellipse
        key={a}
        cx="28"
        cy="28"
        rx="24"
        ry="10"
        fill="none"
        stroke="ivory"
        strokeWidth="2"
        transform={'rotate(' + a + ' 28 28)'}
      />
    ))}
    <circle cx="43" cy="14" r="4" fill="#78dfc4" />
  </g>,
  <g>
    {[0, 60, 120, 180, 240, 300].map((a, i) => (
      <path
        key={a}
        fill={['#ffe4a0', '#8ae3ce', '#fff'][i % 3]}
        transform={'rotate(' + a + ' 28 28)'}
        d="M28 27Q13 16 28 5Q38 18 28 27"
      />
    ))}
  </g>,
  <g>
    <path fill="#ffe19c" d="M9 14h10v29H9zm13-6h10v35H22z" />
    <path fill="#b6e8d8" d="M32 15l9-3 9 28-9 3z" />
    <path stroke="#683823" strokeWidth="2" d="M11 33h6m7-18h6m8 6 4-1" />
  </g>,
  <g>
    <path fill="#ffcd69" d="m19 15 25-6v24h-4V19l-17 4v14h-4z" />
    <ellipse fill="ivory" cx="15" cy="38" rx="8" ry="6" />
    <ellipse fill="#7ee0cd" cx="36" cy="33" rx="8" ry="6" />
  </g>,
  <g>
    <path fill="#ffe4a0" d="M9 12h38v34H9Z" />
    <path fill="#f29657" d="M9 12h38v11H9Z" />
    <path stroke="white" strokeWidth="4" strokeLinecap="round" d="M18 8v8M38 8v8" />
    <path fill="none" stroke="#0c6157" strokeWidth="4" d="m19 33 6 5 12-12" />
  </g>,
]
function index(item) {
  const title = item.title.toLowerCase()
  const n = [
    /class|grade|school|academ|book|educat/,
    /hike|camp(?!us)|outdoor|sport/,
    /faculty|meet|staff/,
    /sail|swim|ocean/,
    /stem|scien|robot|tech/,
    /garden|volunteer|nature/,
    /library|research|reading/,
    /music|choir|band|theatre/,
    /event|seminar|conference|workshop/,
  ].findIndex((r) => r.test(title))
  return n >= 0
    ? n
    : Array.from(item.tid).reduce((a, c) => (31 * a + c.charCodeAt(0)) % 997, 0) % designs.length
}
function brand(item) {
  return /^#[0-9a-f]{6}$/i.test(item.brand) ? item.brand : colors[index(item) % colors.length]
}
export function Crest({ item }) {
  const [broken, fail] = useState(null)
  return (
    <span className="afIcon crest" aria-hidden="true" style={{ '--tint': brand(item) }}>
      {item.logo && item.logo !== broken ? (
        <img alt="" src={item.logo} onError={() => fail(item.logo)} />
      ) : (
        <svg viewBox="0 0 56 56">
          <path d="M0 0H56L0 48Z" fill="#ffffff19" />
          {designs[index(item)]}
        </svg>
      )}
    </span>
  )
}
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const wave = (i) => Math.abs(Math.sin(i * 17.86 + 5.2))
const scenes = ['Morning', 'Afternoon', 'Sunset', 'Night']
const Scenery = React.memo(function Scenery({ scene }) {
  const n = scene === 'Night'
  return (
    <svg
      aria-hidden="true"
      className="afScenery"
      viewBox="0 0 1200 400"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id="afSky" x2="0" y2="1">
          <stop stopColor="var(--sky)" />
          <stop offset=".65" stopColor="var(--haze)" />
        </linearGradient>
        <linearGradient id="afLake" x2="0" y2="1">
          <stop stopColor="var(--haze)" />
          <stop offset="1" stopColor="var(--water)" />
        </linearGradient>
      </defs>
      <path fill="url(#afSky)" d="M0 0H1200V400H0Z" />
      <g className="afSky">
        {[106, 84, 63].map((r, i) => (
          <circle key={r} cx="880" cy="132" r={r} fill="#fff9dd" opacity={i === 2 ? 1 : 0.15} />
        ))}
        {n ? (
          repeat(43, (i) => (
            <circle
              key={i}
              fill="white"
              cx={400 + wave(i) * 790}
              cy={wave(i + 4) * 154}
              r={1 + (i % 2)}
            />
          ))
        ) : (
          <g className="afClouds">
            {repeat(22, (i) => (
              <ellipse
                key={i}
                cx={350 + wave(i) * 800}
                cy={30 + wave(i + 7) * 137}
                rx={30 + i * 3}
                ry={1 + (i % 3)}
                fill="#fff8cf"
                opacity=".47"
              />
            ))}
          </g>
        )}
      </g>
      <g className="afRange">
        {['#bd795a', '#648684', '#216861'].map((color, j) => (
          <path
            key={j}
            fill={color}
            opacity={0.42 + j * 0.19}
            d={
              'M0 320 ' +
              repeat(
                121,
                (i) =>
                  'L' +
                  i * 10 +
                  ' ' +
                  (220 +
                    j * 25 -
                    Math.abs(i - 87) * 2.15 +
                    Math.sin(i / 4 + j * 3) * 18 +
                    Math.cos(i / 1.8) * 9 -
                    wave(i) * 9),
              ).join('') +
              'V350H0Z'
            }
          />
        ))}
      </g>
      <path d="M0 273H1200V415H0Z" fill="url(#afLake)" />
      <g className="afRipple">
        {repeat(94, (i) => (
          <rect
            key={i}
            x={i < 30 ? 810 + wave(i) * 100 : 200 + wave(i) * 960}
            y={275 + wave(i + 5) * 124}
            width={12 + (i % 30)}
            height={1 + (i % 2)}
            fill="#fffcdb"
            opacity={i < 30 ? 0.68 : 0.36}
          />
        ))}
      </g>
      <path fill="#174f48" d="M1200 145Q1100 214 1010 227L913 284H1200Z" />
      <g transform="translate(1021 231)">
        <path d="M-19 0L-10 -100H10L19 0" fill="#fffde1" />
        <path d="M-7 -100H10L19 0H-6Z" fill="#f5bd6a" />
        <path d="M-14 -55H14L16 -35H-16Z" fill="#c65a32" />
        <path
          fill="#133b38"
          d="M-18 -97H18V-104H13V-122H18L2 -132V-140H-2V-132L-18 -122H-13V-104H-18ZM-4 -3V-21H4V-3ZM-3 -75V-84H3V-75Z"
        />
        <path fill="#fff1a5" d="M-10 -118H10V-105H-10Z" />
        {n && <circle className="afRipple" cy="-110" r="22" fill="#ffdf81" opacity=".4" />}
      </g>
      {repeat(49, (i) => (
        <path
          key={i}
          transform={
            'translate(' +
            (1060 + i * 3) +
            ' ' +
            (230 - i * 0.48) +
            ') scale(' +
            (0.18 + (wave(i) * i) / 32) +
            ')'
          }
          fill="#174f48"
          d="M-24 0L-9 -38H-18L-7 -72H-13L0 -132L13 -72H7L18 -38H9L24 0Z"
        />
      ))}
      <path d="M1200 233Q1135 250 1105 293L981 328H1200Z M0 196L404 256L615 305L0 325Z" fill="#0c403a" />
      {repeat(26, (i) => (
        <path
          key={i}
          transform={'translate(' + (1020 + i * 8) + ' 425) scale(' + (0.25 + (wave(i) * i) / 14) + ')'}
          fill="#092f2c"
          d="M-38 0L-18 -40H-30L-12 -70H-20L-8 -102H-13L0 -160L13 -102H8L20 -70H12L30 -40H18L42 0Z"
        />
      ))}
      {!n && (
        <g className="afFlock" stroke="#214944" strokeWidth="2.6" fill="none">
          {repeat(5, (i) => (
            <path
              key={i}
              transform={
                'translate(' +
                (694 + 49 * i) +
                ' ' +
                (53 + Math.sin(i * 2) * 26) +
                ') scale(' +
                (0.55 + i * 0.1) +
                ')'
              }
              d="M-15 -6Q-6 -6 0 0Q5 -9 15 -10"
            />
          ))}
        </g>
      )}
    </svg>
  )
})
function Deck({ pinned, items, open, tr, prefs, update }) {
  const start = useRef(null),
    swiped = useRef(false)
  const pos = Math.max(
      0,
      items.findIndex((i) => i.tid === prefs.front),
    ),
    item = items[pos]
  function move(d) {
    update({ front: items[(pos + d + items.length) % items.length].tid })
  }
  return (
    <div
      className="afDeck"
      role="group"
      aria-label={tr(pinned ? 'Pinned trackers' : 'Quick access')}
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          move(e.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <div
        className="afFan"
        data-size={Math.min(items.length, 3)}
        onTouchStart={(e) => {
          swiped.current = false
          start.current = e.touches[0]
        }}
        onTouchEnd={(e) => {
          const a = start.current,
            b = e.changedTouches[0]
          start.current = null
          if (
            a &&
            items.length > 1 &&
            Math.abs(a.clientX - b.clientX) > Math.max(38, Math.abs(a.clientY - b.clientY))
          ) {
            swiped.current = true
            move(a.clientX > b.clientX ? 1 : -1)
          }
        }}
      >
        <button
          type="button"
          className="afTicket"
          aria-label={tr(pinned ? 'Open pinned tracker' : 'Open tracker') + ' ' + item.title}
          onPointerDown={() => {
            swiped.current = false
          }}
          onClick={(e) => {
            if (!e.detail || !swiped.current) open(item)
          }}
          style={{ '--tint': brand(item) }}
        >
          <span key={item.tid} className="afTicketFace">
            <svg className="afEngraving" viewBox="0 0 350 210" aria-hidden="true">
              {repeat(28, (i) => (
                <ellipse
                  key={i}
                  cx="321"
                  cy="184"
                  rx={35 + 3 * i}
                  ry={98 + i * 1.4}
                  transform={'rotate(' + i * 3 + ' 321 184)'}
                  stroke="currentColor"
                  strokeWidth=".8"
                  fill="none"
                />
              ))}
            </svg>
            <span>
              <Crest item={item} />
              <b>
                {tr(pinned ? 'Pinned' : 'Quick access')} · {pos + 1}/{items.length}
              </b>
            </span>
            <strong aria-live="polite">{item.title}</strong>
            <span>
              <small>{tr(item.owner ? 'Owner' : 'Joined')}</small>
              <ArrowRight />
            </span>
          </span>
        </button>
      </div>
      {items.length > 1 && (
        <div className="afFlip">
          <button aria-label={tr('Previous pin')} onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label={tr('Next pin')} onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  )
}
function Personalize({ tr, prefs, update, close, user, name }) {
  const [photo, setPhoto] = useState(prefs.photo),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false)
  async function pick(f) {
    if (!f) return
    setLoading(true)
    setError('')
    try {
      if (f.size > 5000000 || !/^image\/(jpeg|webp|png)$/.test(f.type)) throw Error()
      const img = await createImageBitmap(f),
        c = document.createElement('canvas'),
        s = Math.min(img.width, img.height)
      c.width = c.height = 96
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 96, 96)
      img.close()
      setPhoto(c.toDataURL('image/jpeg', 0.85))
    } catch {
      setError('Choose a PNG, JPEG or WebP under 5 MB.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modal title={tr('Personalize workspace')} close={close}>
      <form
        className="stack afPref"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          update({
            nickname: f.get('nickname').trim(),
            scene: f.get('scene'),
            compact: f.has('compact'),
            still: f.has('still'),
            photo,
          })
          close()
        }}
      >
        <p>
          {user.email} · {tr('Saved on this device')}
        </p>
        <label>
          {tr('Preferred name')}
          <input name="nickname" maxLength={28} placeholder={name} defaultValue={prefs.nickname || ''} />
        </label>
        <label>
          {tr('Profile picture')}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => pick(e.target.files[0])}
          />
        </label>
        {error && <small role="alert">{error}</small>}
        {photo && (
          <div className="row">
            <img width="44" height="44" alt="" src={photo} />
            <button type="button" onClick={() => setPhoto('')}>
              {tr('Remove picture')}
            </button>
          </div>
        )}
        <label>
          {tr('Landscape')}
          <select name="scene" defaultValue={prefs.scene || 'Auto'}>
            {['Auto', ...scenes].map((x) => (
              <option key={x} value={x}>
                {tr(x)}
              </option>
            ))}
          </select>
        </label>
        <label className="row">
          <input type="checkbox" name="compact" defaultChecked={prefs.compact} />
          {tr('Compact workspace')}
        </label>
        <label className="row">
          <input type="checkbox" name="still" defaultChecked={prefs.still} />
          {tr('Pause motion')}
        </label>
        <button className="primary" disabled={loading}>
          {tr('Save preferences')}
        </button>
      </form>
    </Modal>
  )
}
export function Horizon({
  user,
  account,
  projects,
  prefs,
  pins,
  recent,
  update,
  open,
  tr,
  online,
  starter,
  create,
  busy,
}) {
  const [now, setNow] = useState(() => new Date()),
    [panel, setPanel] = useState(''),
    ref = useRef()
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)'),
      el = ref.current
    let frame
    function apply() {
      const y =
        prefs.still || media.matches ? 0 : Math.min(500, Math.max(0, -el.getBoundingClientRect().top))
      el.style.setProperty('--skyY', y * 0.21 + 'px')
      el.style.setProperty('--ridgeY', y * 0.08 + 'px')
      el.style.setProperty('--spread', Math.min(8, y / 30) + 'deg')
    }
    function scroll() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(apply)
    }
    apply()
    window.addEventListener('scroll', scroll, { passive: true })
    media.addEventListener('change', scroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', scroll)
      media.removeEventListener('change', scroll)
    }
  }, [prefs.still, prefs.compact])
  const h = now.getHours(),
    period = h < 5 || h >= 19 ? 3 : h < 12 ? 0 : h < 17 ? 1 : 2
  const scene = scenes.includes(prefs.scene) ? prefs.scene : scenes[period]
  const Icon = [Sunrise, Sun, Sunset, Moon][scenes.indexOf(scene)]
  const name = prefs.nickname || user.displayName?.trim().split(/\s+/)[0] || ''
  const map = new Map(projects.map((i) => [i.tid, i]))
  const eligible = (ids) => ids.map((id) => map.get(id)).filter((x) => x && !x.paused)
  const pinned = eligible(pins),
    last = eligible(recent)[0]
  const deck = pinned.length ? pinned : projects.filter((p) => !p.paused).slice(0, 5)
  const issues = []
  if (!online) issues.push(tr('You are offline.'))
  if (account?.full || (account?.allowed && account.used >= account.limit))
    issues.push(tr('Publishing slots are full.'))
  for (const i of projects) if (i.paused) issues.push(i.title + ' · ' + tr('Unpublished'))
  const close = () => setPanel('')
  return (
    <section
      className={
        'afHorizon ' + scene + (prefs.compact ? ' condensed' : '') + (deck.length ? ' hasPins' : '')
      }
      ref={ref}
      data-still={!!prefs.still}
    >
      {!prefs.compact && <Scenery scene={scene} />}
      <div className="afPersonal">
        <button
          className="afProfile"
          aria-label={tr('Personalize workspace')}
          title={tr('Personalize workspace')}
          onClick={() => setPanel('settings')}
        >
          {prefs.photo ? (
            <img alt="" src={prefs.photo} />
          ) : (
            <b>{(name || user.email || 'A').slice(0, 1).toUpperCase()}</b>
          )}
          <Settings2 />
        </button>
        <button
          aria-label={tr('Workspace notifications') + ' (' + issues.length + ')'}
          title={tr('Workspace notifications')}
          onClick={() => setPanel('alerts')}
        >
          <Bell />
          {!!issues.length && <i />}
        </button>
        {!prefs.compact && (
          <button
            className="afMotion"
            aria-label={tr(prefs.still ? 'Play motion' : 'Pause motion')}
            title={tr(prefs.still ? 'Play motion' : 'Pause motion')}
            onClick={() => update({ still: !prefs.still })}
          >
            {prefs.still ? <Play /> : <Pause />}
          </button>
        )}
      </div>
      <div className="afGreeting">
        <div className="afDate">
          <Icon />
          {now.toLocaleDateString(tr('My trackers') === 'My trackers' ? 'en-US' : 'fil-PH', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
        </div>
        <h1>
          {tr(['Good morning', 'Good afternoon', 'Good evening', 'Good evening'][period])}
          {name ? (
            <>
              , <span>{name}.</span>
            </>
          ) : (
            '.'
          )}
        </h1>
        {starter ? (
          <button className="afResume" disabled={busy || !online} onClick={create}>
            {tr('Create tracker')}
            <ArrowRight />
          </button>
        ) : last ? (
          <button className="afResume" onClick={() => open(last)} title={last.title}>
            <span>
              {tr('Resume')} {last.title}
            </span>
            <ArrowRight />
          </button>
        ) : (
          <p>
            {tr(
              projects.length
                ? 'Pin your favorite trackers for quick access.'
                : !account
                  ? 'Waiting for your trackers'
                  : 'Your shared trackers will appear here.',
            )}
          </p>
        )}
      </div>
      {!!deck.length && !prefs.compact && (
        <Deck pinned={!!pinned.length} items={deck} open={open} prefs={prefs} update={update} tr={tr} />
      )}
      {panel === 'settings' && <Personalize {...{ user, tr, prefs, update, close, name }} />}
      {panel === 'alerts' && (
        <Modal title={tr('Workspace notifications')} close={close}>
          <div className="stack">
            {issues.length ? (
              issues.map((m, i) => <p key={i}>{m}</p>)
            ) : (
              <p>{tr('No workspace alerts.')}</p>
            )}
          </div>
        </Modal>
      )}
    </section>
  )
}
