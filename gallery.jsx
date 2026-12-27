import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  GraduationCap,
  Play,
  MoveRight,
  ChevronsUpDown,
  ScanLine,
  PanelTop,
  ArrowRight,
  Users,
  LayoutGrid,
  BookOpen,
  Calendar,
  Check,
} from 'lucide-react'
import { initial } from './src/model.js'
import { applyPreset, compile } from './src/theme-engine.js'
import { presets, defaultStudio } from './src/themes.js'
import { emptyDesign } from './src/palette-engine.js'
import { effects, channels, collections, recommended } from './src/motion-presets.js'
import { play } from './src/motion-engine.js'
import { useAppearance } from './src/appearance.js'
const seed = { ...initial(), studio: defaultStudio() }
const designs = presets.map((t) => applyPreset(seed, t.id))
const looks = designs.map((p) => compile(p).base.vars)
function Select({ label, value, options, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}
function Stage({ p, kind, replay }) {
  const sample = useRef(null),
    skin = p.appearance.base,
    vis = useAppearance({ ...p, demoOnly: true }, 'Overview', {})
  const fx = skin.fx[kind]
  useEffect(() => {
    const el = sample.current
    const sel = {
      Charts: '.chart b',
      Scanner: '.scanWindow',
      Error: '.note',
      Success: '.note',
      Notifications: '.note',
      Loading: '.note',
      Forms: 'input',
      Navigation: '.current',
      Buttons: '.primary',
      Logo: '.org',
      Cards: '.card',
      Tables: 'tr',
    }[kind]
    if (['Charts', 'Tables'].includes(kind)) {
      const stops = Array.from(el.querySelectorAll(sel)).map((n, i) => play(n, kind, fx, i))
      return () => stops.forEach((fn) => fn())
    }
    const target =
      kind === 'Page'
        ? el
        : sel
          ? el.querySelector(sel)
          : kind === 'Background'
            ? el.parentElement
            : el.querySelector('.scene')
    return play(target, kind, fx)
  }, [replay, kind, fx])
  return (
    <div {...vis} className={'track Top ' + p.mode + (skin.shell.motion ? '' : ' still')}>
      <main ref={sample}>
        <div className="row between trackerHeading">
          <div>
            <div className="org row">
              <GraduationCap />
              Westbridge Academy
            </div>
            <h1>{presets.find((t) => t.id === skin.id).name}</h1>
          </div>
        </div>
        <div className="row wrap" style={{ marginBottom: '12px' }}>
          <button className="current">
            <LayoutGrid />
            Overview
          </button>
          <button>
            <Users />
            Students
          </button>
          <button>
            <ScanLine />
            Scanner
          </button>
        </div>
        <div className="scene card stack">
          <div className="row between">
            <h2>{kind}</h2>
            <small>{fx?.name || 'No animation'}</small>
          </div>
          {kind === 'Forms' ? (
            <label className="field">
              <span>Student name</span>
              <input placeholder="Mia Santos" />
            </label>
          ) : kind === 'Tables' ? (
            <table>
              <tbody>
                {['Mia Santos', 'Aiden Yu', 'Ana Reyes'].map((x) => (
                  <tr key={x}>
                    <td>{x}</td>
                    <td>Present</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : kind === 'Scanner' ? (
            <div className="scanWindow">
              <ScanLine size={86} />
            </div>
          ) : ['Notifications', 'Success', 'Error', 'Loading'].includes(kind) ? (
            <div className="note">
              {kind === 'Error'
                ? 'This pass has expired.'
                : kind === 'Loading'
                  ? 'Loading attendance…'
                  : 'Mia Santos · Attendance saved'}
            </div>
          ) : (
            <>
              <small>Attendance this week</small>
              <div className="chart">
                {[83, 76, 87, 96, 92].map((v, i) => (
                  <div key={i}>
                    <small>{v}%</small>
                    <b style={{ height: v }} />
                    <small>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i]}</small>
                  </div>
                ))}
              </div>
            </>
          )}
          <button className="primary">
            Start session <ArrowRight />
          </button>
        </div>
      </main>
    </div>
  )
}
function Gallery() {
  const [index, choose] = useState(2),
    [preset, set] = useState('Recommended'),
    [kind, pick] = useState('Page'),
    [effect, change] = useState('Preset default'),
    [tick, replay] = useState(0),
    [theme, mode] = useState('Design default'),
    [reduced, reduce] = useState(matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)'),
      f = () => reduce(q.matches)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [])
  const p = {
    ...designs[index],
    mode: theme === 'Design default' ? designs[index].mode : theme,
    studio: {
      ...designs[index].studio,
      quality: 'Full quality',
      advanced: {
        ...emptyDesign(),
        preset,
        motion: effect === 'Preset default' ? {} : { [kind]: { effect } },
      },
    },
  }
  p.appearance = compile(p)
  return (
    <div className="exhibit">
      <header>
        <div className="row">
          <span className="seal">
            <Play />
          </span>
          AttendForge <small>1.0.0</small>
        </div>
        <small>OFFLINE GALLERY</small>
      </header>
      <div className="exhibitGrid">
        <section>
          <small>DESIGN STUDIO</small>
          <h1>Explore motion</h1>
          <p>
            Try 34 designs and 78 animation choices. This is a sample. Use Brand & layout in AttendForge
            to save your selections.
          </p>
          <Select
            label="Design"
            value={presets[index].name}
            options={presets.map((t) => t.name)}
            onChange={(v) => choose(presets.findIndex((t) => t.name === v))}
          />
          <div className="pair">
            <Select
              label="Appearance"
              value={theme}
              options={['Design default', 'Light', 'Dark']}
              onChange={mode}
            />
            <Select
              label="Motion preset"
              options={['Recommended', ...collections]}
              value={preset}
              onChange={set}
            />
          </div>
          <div className="pair">
            <Select
              label="Category"
              value={kind}
              options={channels}
              onChange={(v) => {
                pick(v)
                change('Preset default')
              }}
            />
            <Select
              label="Effect"
              options={['Preset default', 'None', ...effects[kind]]}
              value={effect}
              onChange={change}
            />
          </div>
          <button
            className="primary"
            disabled={reduced || !p.appearance.base.fx[kind]}
            onClick={() => {
              replay(tick + 1)
              if (innerWidth <= 850)
                document.querySelector('.artbox').scrollIntoView({ block: 'nearest' })
            }}
          >
            <Play /> Replay animation
          </button>
          <small role="status">
            {reduced
              ? 'Your device has reduced motion enabled.'
              : !p.appearance.base.fx[kind]
                ? 'This selection is static.'
                : 'Recommended for this design · ' + recommended(p.studio.id)}
          </small>
        </section>
        <div className="artbox" inert>
          <Stage
            key={index + '-' + tick + '-' + kind + '-' + effect + '-' + preset}
            p={p}
            kind={kind}
            replay={tick}
          />
        </div>
      </div>
      <h2>Browse designs</h2>
      <div className="catalog">
        {presets.map((t, i) => (
          <button
            key={t.id}
            aria-pressed={index === i}
            onClick={() => {
              choose(i)
              window.scrollTo(0, 0)
            }}
          >
            <span
              style={{
                ...looks[i],
                background: 'var(--af-art) center/contain no-repeat var(--paper)',
                borderBottom: '4px solid var(--accent)',
              }}
            />
            {t.name}
          </button>
        ))}
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')).render(<Gallery />)
