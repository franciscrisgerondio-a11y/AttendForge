import React, { useState, useEffect, useRef } from 'react'
import { effects, channels, timeline } from './motion-presets.js'
import { MotionSample, samplePlay } from './motion-sample.jsx'
import { emptyDesign, slots } from './palette-engine.js'
import { applyPreset, readable } from './theme-engine.js'
import { byId } from './themes.js'
import { id } from './model.js'
import { BrandImport } from './brand-import.jsx'
import { Receipt } from './visuals.jsx'
const templates = [
  ['Classroom', 'clay'],
  ['University', 'swiss'],
  ['Office', 'material'],
  ['Event', 'aurora'],
  ['Community', 'paper'],
  ['Club', 'bento'],
  ['Sports', 'neo'],
  ['Creative', 'pop'],
  ['Gaming', 'cyber'],
  ['Simple', 'minimal'],
]
export function Artwork({ p, patch, choices, image, director }) {
  const e = p.studio.easy || {},
    set = (v) => patch({ easy: { ...e, ...v } }, { screen: director.view })
  const toggle = (key, text) => (
    <label className="toggle2">
      <input type="checkbox" checked={!!e[key]} onChange={(ev) => set({ [key]: ev.target.checked })} />
      {text}
    </label>
  )
  const slider = (k, label, def, min, max) => (
    <label>
      {label} · {e[k] ?? def}
      <input
        type="range"
        min={min}
        max={max}
        value={e[k] ?? def}
        onChange={(ev) => set({ [k]: +ev.target.value })}
      />
    </label>
  )
  const [sample, test] = useState(0)
  return (
    <div className="kit2">
      <strong>Page headers</strong>
      {toggle('header', 'Use banner behind page titles')}
      {e.header && (
        <>
          {!p.banner && <small>Add a banner above to see the header.</small>}
          {slider('height', 'Height', 126, 60, 300)}
          {slider('shade', 'Shade %', 60, 20, 95)}
          {slider('position', 'Image position', 50, 0, 100)}
          <small>All pages by default. Pick pages to limit the banner.</small>
          <div className="pick2">
            {choices.map((k) => (
              <button
                key={k}
                aria-pressed={!!e.pages?.includes(k)}
                onClick={() => {
                  set({
                    pages: e.pages?.includes(k)
                      ? e.pages.filter((x) => x !== k)
                      : [...(e.pages || []), k],
                  })
                  director.show(k)
                }}
              >
                {k === 'Students' ? 'Members' : k}
              </button>
            ))}
          </div>
        </>
      )}
      <strong>Whole tracker background</strong>
      {image('image', 'Choose background photo')}
      {p.studio.image && (
        <>
          {toggle('wall', 'Cover the whole tracker')}
          {slider('dim', 'Shade %', 25, 0, 90)}
          {toggle('fixed', 'Keep photo still while scrolling')}
          <select
            aria-label="Photo fit"
            value={e.fit || 'cover'}
            onChange={(v) => set({ fit: v.target.value })}
          >
            <option value="cover">Fill screen</option>
            <option value="contain">Fit photo</option>
            <option value="repeat">Tile</option>
          </select>
        </>
      )}
      <strong>Scan confirmations</strong>
      {toggle('private', 'Hide names in pop-ups')}
      {toggle('quiet', 'Show inline messages only')}
      {slider('seconds', 'Visible seconds', 3, 1, 10)}
      <button onClick={() => test(Date.now())}>Try a successful scan</button>
      {sample > 0 && (
        <Receipt key={sample} p={{ ...p, appearance: null }} msg="Mia Santos · Checked in · 08:15" />
      )}
    </div>
  )
}
const links = {
  Page: 'Page',
  Buttons: 'Action',
  Navigation: 'Current',
  Cards: 'Card',
  Forms: 'Field',
  Tables: 'Table header',
  Charts: 'Bars',
  Success: 'Present',
  Error: 'Absent',
  Background: 'Page',
}
export function Easy({
  p,
  patch,
  record,
  director,
  choices,
  selectTab,
  Mini,
  browse,
  selected,
  onSelect,
}) {
  const [scope, S] = useState(false),
    [test, T] = useState(''),
    [cycle, C] = useState(false)
  const [mode, M] = useState(selected ? 'Decorate' : 'Templates')
  const kind = selected || 'Buttons',
    view = choices.includes(director.view) ? director.view : choices[0]
  const a = p.studio.advanced || emptyDesign(),
    local = scope ? a.pages[view] || {} : a
  const e = p.studio.easy || {},
    fx = local.motion?.[kind]?.effect || '',
    stage = useRef(null)
  const clip = (name) => timeline(p.studio.id, { motion: { [kind]: { effect: name } } })[kind]
  function replay(name) {
    const t = clip(name)
    if (t && !matchMedia('(prefers-reduced-motion:reduce)').matches)
      return samplePlay(stage.current, kind, { ...t, duration: (t.duration * 100) / (e.speed || 100) })
  }
  useEffect(() => {
    if (test && mode === 'Decorate') return replay(test)
  }, [test, kind, e.speed, mode])
  useEffect(() => {
    if (!cycle) return
    const i = choices.indexOf(view)
    const timer = setTimeout(() => director.show(choices[(i + 1) % choices.length]), 3000)
    return () => clearTimeout(timer)
  }, [cycle, view])
  const apply = (value, colors = a.colors, enable = false) => {
    const data = {
      ...a,
      colors,
      ...(scope ? { pages: { ...a.pages, [view]: { ...local, ...value } } } : value),
    }
    patch({ advanced: data, ...(enable ? { motion: true } : {}) }, { screen: view })
    director.move({ view, replayKind: kind, replay: Date.now() })
  }
  const paint = (hex) => {
    const entry = a.colors.find((c) => c.hex === hex) || {
      hex,
      name: kind + ' color',
      locked: false,
      id: id(),
      alpha: 100,
    }
    apply(
      { links: { ...local.links, Both: { ...local.links?.Both, [links[kind]]: entry.id } } },
      a.colors.includes(entry) ? a.colors : [...a.colors, entry],
    )
  }

  useEffect(() => {
    if (selected) M('Decorate')
  }, [selected])
  return (
    <div className="ease2">
      <div className="steps2">
        {['Templates', 'Decorate', 'Tour'].map((label) => (
          <button
            key={label}
            aria-pressed={mode === label}
            onClick={() => {
              M(label)
              C(false)
              if (label === 'Decorate' && !selected) onSelect('Buttons')
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'Templates' ? (
        <>
          <div className="hero2">
            <b>Pick a look</b>
            <small>Try a design, add your colors, then tap Apply design. You can undo every step.</small>
          </div>
          <div className="templates2">
            {templates.map(([name, key]) => (
              <button
                key={key}
                aria-pressed={p.studio.id === key}
                onClick={() => {
                  record(applyPreset(p, key))
                  director.show(view)
                }}
              >
                <span>
                  <Mini p={applyPreset(p, key)} />
                </span>
                <b>{name}</b>
                <small>{byId(key).name}</small>
              </button>
            ))}
          </div>
          <button className="primary" onClick={() => browse('all')}>
            Explore all 34 designs
          </button>
          <BrandImport p={p} patch={patch} />
          <button onClick={() => selectTab('Brand')}>Edit logo, banner & background</button>
        </>
      ) : mode === 'Tour' ? (
        <>
          <h3>Try every screen</h3>
          <button className="primary" onClick={() => C(!cycle)}>
            {cycle ? 'Stop tour' : 'Play page tour'}
          </button>
          <div className="pick2">
            {choices.map((v) => (
              <button
                key={v}
                aria-pressed={v === view}
                onClick={() => {
                  C(false)
                  director.show(v)
                }}
              >
                {v === 'Students' ? 'Members' : v}
              </button>
            ))}
          </div>
          <button onClick={() => selectTab('QR cards')}>Preview printed cards</button>
          <MotionTour
            p={p}
            speed={e.speed || 100}
            choose={(part, name) => {
              C(false)
              onSelect(part)
              T(name)
              M('Decorate')
            }}
          />
          <button onClick={() => selectTab('Motion')}>Show all animation controls</button>
          <button onClick={() => selectTab('Brand')}>Try scan confirmations</button>
        </>
      ) : (
        <>
          <small>Choose a part here or tap Pick on the preview.</small>
          <select
            aria-label="Choose a part"
            value={kind}
            onChange={(v) => {
              T('')
              onSelect(v.target.value)
            }}
          >
            {channels.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <div className="steps2">
            <button aria-pressed={!scope} onClick={() => S(false)}>
              All pages
            </button>
            <button aria-pressed={scope} onClick={() => S(true)}>
              Only {view === 'Students' ? 'Members' : view}
            </button>
          </div>
          {links[kind] && (
            <>
              <strong>Paint {kind.toLowerCase()}</strong>
              <div className="sw2">
                {[
                  ...new Set(
                    [
                      p.brand,
                      p.studio.secondary,
                      ...a.colors.map((c) => c.hex),
                      '#15806d',
                      '#2955c9',
                      '#7e3fb9',
                      '#bf3856',
                      '#d97b23',
                      '#162337',
                      '#ffffff',
                    ].filter(Boolean),
                  ),
                ]
                  .slice(0, 18)
                  .map((hex) => (
                    <button
                      key={hex}
                      title={hex}
                      style={{ background: hex }}
                      onClick={() => paint(hex)}
                    />
                  ))}
                <input
                  aria-label="Choose another paint color"
                  type="color"
                  defaultValue={p.brand}
                  onChange={(v) => paint(v.target.value)}
                />
              </div>
            </>
          )}
          <label>
            Speed · {(e.speed || 100) / 100}×
            <input
              aria-label="Motion speed"
              type="range"
              min="25"
              max="200"
              step="5"
              value={e.speed || 100}
              onChange={(v) => patch({ easy: { ...e, speed: +v.target.value } }, { screen: view })}
            />
          </label>
          <div className="stage2" ref={stage}>
            <MotionSample kind={kind} />
          </div>
          <b>How should it move?</b>
          <div className="pick2">
            {[...effects[kind], 'None'].map((name) => (
              <button
                key={name}
                aria-pressed={fx === name}
                data-example={test === name ? 'yes' : undefined}
                onMouseEnter={() => T(name)}
                onFocus={() => T(name)}
                onClick={() => {
                  T(name)
                  replay(name)
                  apply(
                    {
                      preset:
                        local.preset === 'Static' || a.preset === 'Static'
                          ? 'Recommended'
                          : local.preset,
                      motion: { ...local.motion, [kind]: { ...local.motion?.[kind], effect: name } },
                    },
                    a.colors,
                    true,
                  )
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              const motion = { ...local.motion }
              delete motion[kind]
              const both = { ...local.links?.Both }
              delete both[links[kind]]
              apply({ motion, links: { ...local.links, Both: both } })
            }}
          >
            Reset this part
          </button>
          <button onClick={() => selectTab('Layout')}>Shapes, borders & spacing</button>
        </>
      )}
    </div>
  )
}

const showcase = channels.flatMap((part) => effects[part].map((name) => ({ part, name })))
function MotionTour({ p, speed, choose }) {
  const [index, setIndex] = useState(0),
    [playing, run] = useState(false),
    [again, restart] = useState(0)
  const ref = useRef(null)
  const { part, name } = showcase[index]
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
  function jump(n) {
    setIndex((n + showcase.length) % showcase.length)
    restart((v) => v + 1)
  }
  useEffect(() => {
    if (reduced) return
    const cut = timeline(p.studio.id, { motion: { [part]: { effect: name } } })[part]
    if (!cut) return
    const duration = (cut.duration * 100) / speed
    const stop = samplePlay(ref.current, part, { ...cut, duration })
    const timer = playing ? setTimeout(() => jump(index + 1), Math.max(2200, duration + 900)) : null
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [index, playing, again, speed, reduced])
  return (
    <div className="kit2">
      <h3>Animation tour</h3>
      <select
        aria-label="Animation example"
        value={index}
        onChange={(e) => {
          run(false)
          jump(Number(e.target.value))
        }}
      >
        {showcase.map(({ part, name }, i) => (
          <option key={i} value={i}>
            {i + 1}. {part} · {name}
          </option>
        ))}
      </select>
      <div className="stage2" ref={ref}>
        <MotionSample key={part} kind={part} />
      </div>
      {reduced && <small>Motion is reduced on this device.</small>}
      <div className="steps2">
        <button onClick={() => jump(index - 1)}>Previous</button>
        <button disabled={reduced} onClick={() => run(!playing)}>
          {playing ? 'Pause' : 'Play all'}
        </button>
        <button onClick={() => jump(index + 1)}>Next</button>
      </div>
      <button onClick={() => choose(part, name)}>
        Customize {name} for {part}
      </button>
      <small>Preview only. Pick an effect in Decorate to save it.</small>
    </div>
  )
}
