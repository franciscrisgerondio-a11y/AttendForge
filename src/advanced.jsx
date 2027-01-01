import { Timeline } from './Timeline.jsx'
import { ClipBoard } from './ClipBoard.jsx'
import { askUser } from './ask.js'
import React, { useState, useRef, useEffect } from 'react'
import { id } from './model.js'
import { screens, byId } from './themes.js'
import { Toggle, Field, save } from './ui.jsx'
import { get, set as put } from 'idb-keyval'
import {
  slots,
  emptyDesign,
  validateDesign,
  unlink,
  styleRanges,
  pageStyles,
  allowedStyle,
  hsl,
  fromHsl,
  rgb,
  hex,
  methods,
  harmony,
  sampleImage,
  mergeStyle,
} from './palette-engine.js'
import {
  effects,
  choices,
  collections,
  channels,
  rangesFX,
  recommended,
  recipe,
  timeline,
} from './motion-presets.js'
import { MotionSample, samplePlay } from './motion-sample.jsx'
import { frames } from './motion-presets.js'
import { compile, contrast } from './theme-engine.js'
import { uses, sampleFor, slotGroup } from './screen-registry.js'
import {
  Palette,
  Activity,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Play,
  Lock,
  Unlock,
  Smartphone,
} from 'lucide-react'
const opt = (value, label) => ({ value, label })
const title = (k) => k[0].toUpperCase() + k.slice(1).replace(/[A-Z]/g, (v) => ' ' + v.toLowerCase())
function Slider({ label, range, value, set }) {
  return (
    <label className="slider7">
      <span>
        {label} <b>{value}</b>
      </span>
      <input
        type="range"
        aria-label={label}
        min={range[0]}
        max={range[1]}
        step={range[2]}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  )
}
function omit(obj, key) {
  const out = { ...obj }
  delete out[key]
  return out
}
function shared({ p, patch, screen = '' }) {
  const c = p.studio.advanced || emptyDesign(),
    pg = c.pages[screen] || {}
  const update = (diff, hint = {}) => patch({ advanced: { ...c, ...diff } }, hint)
  const local = (diff, hint = {}) =>
    screen
      ? update({ pages: { ...c.pages, [screen]: { ...pg, ...diff } } }, { ...hint, screen })
      : update(diff, hint)
  return { c, pg, update, local, info: screen ? pg : c }
}
function ColorInput({ v, set }) {
  const [val, write] = useState(v.hex),
    [format, change] = useState('HEX')
  useEffect(() => write(v.hex), [v.hex])
  const triple = format === 'RGB' ? rgb(v.hex) : hsl(v.hex)
  return (
    <div className="stack slim">
      <div className="swatchEdit">
        <input
          type="color"
          aria-label="Swatch color"
          value={v.hex}
          onChange={(e) => set({ hex: e.target.value })}
        />
        <input
          aria-label="Swatch name"
          value={v.name}
          maxLength={50}
          onChange={(e) => set({ name: e.target.value })}
        />
        <select aria-label="Color format" value={format} onChange={(e) => change(e.target.value)}>
          {['HEX', 'RGB', 'HSL'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      {format === 'HEX' ? (
        <input
          aria-label="Hex value"
          value={val}
          maxLength={7}
          onBlur={() => write(v.hex)}
          onChange={(e) => {
            const x = e.target.value
            write(x)
            if (/^#?[a-f0-9]{6}$/i.test(x)) set({ hex: '#' + x.replace('#', '') })
          }}
        />
      ) : (
        <div className="triple7">
          {triple.map((x, i) => (
            <Field
              key={i}
              type="number"
              label={format[i]}
              value={x}
              min={0}
              max={format === 'RGB' ? 255 : i ? 100 : 360}
              onChange={(n) => {
                const a = triple.slice()
                a[i] = Math.min(format === 'RGB' ? 255 : i ? 100 : 360, Math.max(0, n))
                set({ hex: format === 'RGB' ? hex(a) : fromHsl(a) })
              }}
            />
          ))}
        </div>
      )}
      <Slider
        label="Color opacity %"
        value={v.alpha}
        set={(alpha) => set({ alpha })}
        range={[0, 100, 1]}
      />
    </div>
  )
}
function Assignments(props) {
  const { c, local, info } = shared(props),
    [mode, change] = useState('Both'),
    [group, pick] = useState('Buttons')
  const links = info.links || {},
    keys = {
      ...slots,
      Attendance: [...slots.Attendance, ...props.p.statuses.map((s) => 'Status/' + s.name)],
    }
  const options = [
    opt('', 'Inherit'),
    ...c.colors.map((x, i) => opt(x.id, (x.name || 'Color ' + (i + 1)) + ' · ' + x.hex)),
  ]
  const groups = Object.keys(keys).filter(
    (k) => !props.screen || !uses[k] || uses[k].includes(props.screen),
  )
  const selected = groups.includes(group) ? group : groups[0]
  if (!c.colors.length) return <small>Add a named color to assign it to components.</small>
  return (
    <div className="stack assignment7">
      <div className="pair">
        <Field label="Color group" options={groups} value={selected} onChange={pick} />
        <Field label="Apply in" options={['Both', 'Light', 'Dark']} value={mode} onChange={change} />
      </div>
      {mode !== 'Both' && mode !== props.p.mode && (
        <small>Switch the project to {mode} to preview these assignments.</small>
      )}
      {keys[selected].map((k) => {
        const val = links[mode]?.[k] || ''
        const actual = mergeStyle(c, props.screen, props.p.mode).links[k]
        return (
          <div className="pick7" key={k}>
            <span style={{ background: c.colors.find((x) => x.id === actual)?.hex }} />
            <Field
              label={k.replace('Status/', '')}
              value={val}
              options={options}
              onChange={(v) =>
                local(
                  { links: { ...links, [mode]: v ? { ...links[mode], [k]: v } : omit(links[mode], k) } },
                  { slot: k },
                )
              }
            />
          </div>
        )
      })}
      <small>
        Both applies to light and dark. A mode-specific choice takes priority within this scope. Text may
        adjust for contrast.
      </small>
    </div>
  )
}
const paletteKey = 'attendforge/palettes/1'
const swatch = (name, hex) => ({ id: id(), name, hex, alpha: 100, locked: false })
export function PaletteManager(props) {
  const { p, notify } = props,
    { c, update } = shared(props),
    colors = c.colors
  const [chosen, select] = useState(''),
    [method, choose] = useState('Shades'),
    [angle, rotate] = useState(45),
    [pending, offer] = useState(null),
    [library, load] = useState([]),
    [label, name] = useState(''),
    drag = useRef('')
  useEffect(() => {
    get(paletteKey)
      .then((v) => load(v || []))
      .catch(() => notify('Palette library unavailable.'))
  }, [])
  const v = colors.find((x) => x.id === chosen) || colors[0],
    idx = colors.indexOf(v)
  const change = (d) => update({ colors: colors.map((x) => (x === v ? { ...x, ...d } : x)) })
  const append = (rows) => {
    update({ colors: [...colors, ...rows] })
    select(rows[0].id)
  }
  const move = (from, to) => {
    if (from < 0 || to < 0 || to >= colors.length) return
    const a = colors.slice()
    a.splice(to, 0, ...a.splice(from, 1))
    update({ colors: a })
  }
  const subset = { colors, gradient: c.gradient, links: c.links }
  function review(data) {
    if (
      !data ||
      !Array.isArray(data.colors) ||
      Object.keys(data).some((k) => !['colors', 'links', 'gradient'].includes(k))
    )
      throw Error('Choose a saved palette.')
    const out = { ...emptyDesign(), ...data }
    validateDesign(out)
    if (!out.colors.length) throw Error('No colors found.')
    offer({ colors: out.colors, gradient: out.gradient, links: out.links })
  }
  const suggest = async () => {
    try {
      const source = method === 'Logo' ? p.logo : p.banner
      if (['Logo', 'Banner'].includes(method) && !source)
        throw Error('Upload a ' + method.toLowerCase() + ' first.')
      const values = ['Logo', 'Banner'].includes(method)
        ? await sampleImage(source)
        : harmony(v?.hex || p.brand, method, angle)
      review({ colors: values.map((x, i) => swatch(method + ' ' + (i + 1), x)) })
    } catch (e) {
      notify(e.message)
    }
  }
  function apply(replace) {
    const remap = new Map(pending.colors.map((x) => [x.id, id()]))
    const added = pending.colors.map((x) => ({ ...x, id: remap.get(x.id) }))
    if (!replace) append(added)
    else {
      let keep = c
      for (const x of colors) if (!x.locked) keep = unlink(keep, x.id)
      const links = { ...keep.links }
      for (const [m, dict] of Object.entries(pending.links))
        links[m] = {
          ...Object.fromEntries(Object.entries(dict).map(([k, v]) => [k, remap.get(v)])),
          ...links[m],
        }
      update({
        ...keep,
        colors: [...keep.colors, ...added],
        links,
        gradient: pending.gradient.map((k) => remap.get(k)),
      })
      select(added[0].id)
    }
    offer(null)
  }
  async function saveLocal(list) {
    try {
      await put(paletteKey, list)
      load(list)
      name('')
    } catch {
      notify('Unable to save locally. Export a palette file.')
    }
  }
  return (
    <details className="cardDesigner advanced7" id="palette7">
      <summary>
        <Palette /> Brand palette <small>{colors.length} colors</small>
      </summary>
      <div className="stack">
        <small>Create named colors, then link them to the parts of your tracker that use them.</small>
        <div className="swatches7">
          {colors.map((x, i) => (
            <button
              draggable
              key={x.id}
              aria-pressed={x === v}
              title={x.name + ' ' + x.hex}
              aria-label={'Edit ' + x.name + ' color ' + (i + 1)}
              onClick={() => select(x.id)}
              onDragStart={(e) => {
                drag.current = x.id
                e.dataTransfer.setData('text/plain', x.id)
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                move(
                  colors.findIndex((y) => y.id === drag.current),
                  i,
                )
              }}
              style={{ '--swatch': x.hex }}
            >
              {x.locked && <Lock />}
            </button>
          ))}
        </div>
        <div className="row wrap">
          <button
            className="primary"
            onClick={() => append([swatch('Color ' + (colors.length + 1), p.brand)])}
          >
            + Add color
          </button>
          {!colors.length && (
            <button
              onClick={() =>
                append([
                  swatch('Primary', p.brand),
                  swatch('Secondary', p.studio.secondary || byId(p.studio.id)?.secondary || '#2891a8'),
                ])
              }
            >
              Use brand pair
            </button>
          )}
        </div>
        {v && (
          <>
            <div className="row wrap compact7">
              <button
                aria-label="Lock swatch"
                aria-pressed={v.locked}
                onClick={() => change({ locked: !v.locked })}
              >
                {v.locked ? <Lock /> : <Unlock />}
                {v.locked ? 'Locked' : 'Lock'}
              </button>
              <button aria-label="Move color earlier" disabled={!idx} onClick={() => move(idx, idx - 1)}>
                <ArrowUp />
              </button>
              <button
                aria-label="Move color later"
                disabled={idx === colors.length - 1}
                onClick={() => move(idx, idx + 1)}
              >
                <ArrowDown />
              </button>
              <button
                aria-label="Duplicate color"
                onClick={() =>
                  append([{ ...v, id: id(), locked: false, name: (v.name + ' copy').slice(0, 50) }])
                }
              >
                <Copy />
              </button>
              <button
                aria-label="Delete color"
                disabled={v.locked}
                onClick={async () => {
                  if (
                    await askUser.confirm(
                      'Remove this swatch and reset its linked components to inherited colors?',
                    )
                  )
                    update(unlink(c, v.id))
                }}
              >
                <Trash2 />
              </button>
            </div>
            <fieldset className="reset7" disabled={v.locked}>
              <ColorInput v={v} set={change} />
            </fieldset>
            <small>
              Contrast with white {contrast(v.hex, '#ffffff').toFixed(2)} · black{' '}
              {contrast(v.hex, '#000000').toFixed(2)}
            </small>
            <Assignments {...props} />
            <details>
              <summary>Background gradient</summary>
              <div className="stack">
                <div
                  className="gradient7"
                  style={{
                    background:
                      c.gradient.length > 1
                        ? 'linear-gradient(125deg,' +
                          c.gradient.map((k) => colors.find((x) => x.id === k).hex).join(',') +
                          ')'
                        : v.hex,
                  }}
                />
                {c.gradient.map((k, i) => (
                  <div className="row" key={i}>
                    <select
                      aria-label={'Stop ' + (i + 1)}
                      value={k}
                      onChange={(e) =>
                        update({ gradient: c.gradient.map((x, j) => (i === j ? e.target.value : x)) })
                      }
                    >
                      {colors.map((x) => (
                        <option value={x.id} key={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                    <button onClick={() => update({ gradient: c.gradient.filter((_, j) => j !== i) })}>
                      Remove
                    </button>
                  </div>
                ))}
                <button onClick={() => update({ gradient: [...c.gradient, v.id] })}>
                  Add selected color as stop
                </button>
                <small>Use two or more stops. An explicit Page assignment takes priority.</small>
              </div>
            </details>
          </>
        )}
        <details>
          <summary>Generate or extract colors</summary>
          <div className="stack">
            <Field label="Palette method" options={methods} value={method} onChange={choose} />
            {method === 'Custom harmony' && (
              <Slider label="Hue angle" range={[1, 359, 1]} value={angle} set={rotate} />
            )}
            <button onClick={suggest}>Suggest colors</button>
          </div>
        </details>
        <details>
          <summary>Palette files & library</summary>
          <div className="stack">
            <Field label="Palette name" value={label} maxLength={50} onChange={name} />
            <button
              disabled={!colors.length || !label.trim()}
              onClick={() => saveLocal([...library, { name: label, data: subset }])}
            >
              Save palette locally
            </button>
            {library.map((item, i) => (
              <div className="row wrap" key={i}>
                <button onClick={() => review(item.data)}>{item.name}</button>
                <button onClick={() => saveLocal(library.filter((_, j) => j !== i))}>Remove</button>
              </div>
            ))}
            <button
              disabled={!colors.length}
              onClick={() => save('Palette.json', JSON.stringify(subset))}
            >
              Export palette
            </button>
            <label className="btn">
              Import palette
              <input
                hidden
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files[0]
                  e.target.value = ''
                  if (file)
                    try {
                      if (file.size > 5000000) throw Error('File too large.')
                      review(JSON.parse(await file.text()))
                    } catch {
                      notify('Choose a valid Palette.json.')
                    }
                }}
              />
            </label>
          </div>
        </details>
        {pending && (
          <div className="stack approval7">
            <strong>Review {pending.colors.length} colors</strong>
            <div className="swatches7">
              {pending.colors.map((x) => (
                <span key={x.id} style={{ background: x.hex }} title={x.hex} />
              ))}
            </div>
            <button onClick={() => apply(false)}>Append colors</button>
            <button onClick={() => apply(true)}>Replace unlocked colors and assignments</button>
            <button onClick={() => offer(null)}>Cancel</button>
          </div>
        )}
      </div>
    </details>
  )
}

export function MotionEditor(props) {
  const { p, screen, director } = props,
    { c, local, info } = shared(props)
  const [k, pick] = useState('Page'),
    [testing, test] = useState(''),
    stage = useRef(null),
    stop = useRef(null),
    timer = useRef(null)
  const skin = p.studio.screens[screen] || p.studio.id,
    fx = mergeStyle(c, screen, p.mode),
    preset = fx.preset
  const list = channels.filter((ch) => !screen || !uses[ch] || uses[ch].includes(screen))
  const group = list.includes(k) ? k : list[0]
  const t = recipe(skin, preset, group, fx.motion[group]),
    settings = info.motion?.[group] || {}
  const change = (diff) =>
    local({ motion: { ...info.motion, [group]: { ...settings, ...diff } } }, { key: 'fx/' + group })
  const enabled = p.motion && preset !== 'Static'
  const clips = timeline(skin, fx, p.motion)
  for (const item of Object.values(clips)) item.duration *= 100 / (p.studio.easy?.speed || 100)
  const theme = React.useMemo(() => compile(p), [p])
  const style = theme.screens[screen] || theme.base
  const selected = testing || group
  const clip = clips[selected]
  const [tick, replay] = useState(0)
  const [reduced, reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const pref = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => reduce(pref.matches)
    pref.addEventListener('change', change)
    return () => pref.removeEventListener('change', change)
  }, [])
  function cancel() {
    clearTimeout(timer.current)
    stop.current?.()
    test('')
  }
  useEffect(() => {
    if (reduced) {
      cancel()
      return
    }
    const stopDemo = samplePlay(stage.current, selected, clip)
    stop.current = stopDemo
    if (testing) {
      const keys = Object.keys(clips).filter((x) => list.includes(x))
      const next = keys[keys.indexOf(testing) + 1] || ''
      timer.current = setTimeout(
        () => test(next),
        clip
          ? clip.duration * clip.repeat + Math.min(1200, clip.delay + 3 * clip.stagger + 200) + 180
          : 0,
      )
    }
    return () => {
      clearTimeout(timer.current)
      stopDemo()
    }
  }, [testing, selected, tick, screen, skin, reduced, JSON.stringify(clips)])
  function run() {
    cancel()
    test(Object.keys(clips).find((x) => list.includes(x)) || '')
  }
  const usesOption = (key) => {
    if (key === 'stagger') return ['Cards', 'Charts', 'Tables'].includes(group) && t.trigger === 'Enter'
    if (!['direction', 'distance', 'rotation', 'scale', 'opacity', 'bounce'].includes(key)) return true
    if (t.effect === 'None') return false
    const base = recipe(skin, preset, group, { effect: t.effect })
    return (
      JSON.stringify(frames(base, group)) !==
      JSON.stringify(frames({ ...base, [key]: key === 'direction' ? 'Left' : 0 }, group))
    )
  }
  const choice = choices(group)
  return (
    <details className="cardDesigner advanced7" id={screen ? 'screenFx' : 'motion7'}>
      <summary>
        <Activity />
        {screen ? 'Screen animations' : 'Animations & motion'} <small>{enabled ? preset : 'Off'}</small>
      </summary>
      <div className="stack">
        <Field
          label={screen ? 'Screen motion preset' : 'Animation preset'}
          value={info.preset || ''}
          options={[
            ...(screen ? [opt('', 'Inherit')] : []),
            opt('Recommended', 'Recommended · ' + recommended(skin)),
            ...collections,
          ]}
          onChange={(v) => local(v ? { preset: v } : { preset: undefined }, { key: 'preset' })}
        />
        <Timeline
          clips={clips}
          list={list}
          select={(n) => {
            cancel()
            pick(n)
            replay((x) => x + 1)
          }}
        />
        <ClipBoard group={group} t={t} apply={change} />
        {!enabled && (
          <small>Enable interface transitions and choose a moving preset to play effects.</small>
        )}
        <Field
          label="Animation category"
          options={list}
          value={group}
          onChange={(v) => {
            cancel()
            pick(v)
            if (!['Pinned', 'Interactive'].includes(director.mode)) {
              const scenario = sampleFor[v] || 'Normal'
              director.move({
                view:
                  screen ||
                  {
                    Loading: 'Loading',
                    Error: 'Error',
                    Tables: 'Students',
                    Dialogs: 'Students',
                    Forms: 'Students',
                    Success: 'Reports',
                    Scanner: 'Scanner',
                  }[v] ||
                  'Overview',
                scenario,
                replayKind: v,
                replay: Date.now(),
              })
            }
          }}
        />
        {screen && <small>Global effects carry over unless you override this category.</small>}
        <Field
          label="Animation effect"
          value={settings.effect ?? ''}
          options={[
            opt('', 'Inherit · ' + recipe(skin, preset, group, screen ? c.motion[group] : {}).effect),
            ...choice.effect,
          ]}
          onChange={(v) =>
            local(
              {
                motion: {
                  ...info.motion,
                  [group]: v ? { ...settings, effect: v } : omit(settings, 'effect'),
                },
              },
              { key: 'fx/' + group },
            )
          }
        />
        <div
          className="motionDemo"
          ref={stage}
          inert
          {...style.attrs}
          data-quality="Balanced"
          style={{
            ...style.vars,
            color: 'var(--ink)',
            background: 'var(--page)',
            fontFamily: 'var(--af-body)',
          }}
        >
          <small>
            {selected} · {clip?.name || 'Off'}
          </small>
          <MotionSample key={selected} kind={selected} />
        </div>
        {reduced && <small>Reduced motion is on in your device settings.</small>}
        <div className="row wrap">
          <button
            disabled={!clips[group] || reduced}
            onClick={() => {
              cancel()
              replay((v) => v + 1)
              director.move({ replay: Date.now(), replayKind: group })
            }}
          >
            <Play /> Replay animation
          </button>
          <button disabled={!enabled || reduced} onClick={testing ? cancel : run}>
            {testing ? 'Stop test' : 'Test all interactions'}
          </button>
        </div>
        <small>
          This sample shows the full effect. The live preview follows screen, device and quality
          settings. The tracker respects reduced motion and limits camera effects. Custom effects stay in
          place when a preset changes.
        </small>
        <details>
          <summary>Timing, movement & triggers</summary>
          <div className="stack">
            {['trigger', 'direction', 'easing'].filter(usesOption).map((key) => (
              <Field
                key={key}
                label={title(key)}
                options={choice[key]}
                value={t[key]}
                onChange={(v) => change({ [key]: v })}
              />
            ))}
            {Object.entries(rangesFX)
              .filter(([k]) => usesOption(k))
              .map(([k, r]) => (
                <Slider
                  key={k}
                  label={title(k) + (['duration', 'delay', 'stagger'].includes(k) ? ' (ms)' : '')}
                  range={r}
                  value={t[k]}
                  set={(v) => change({ [k]: v })}
                />
              ))}
            <small>
              Distance and direction apply to travel effects. Stagger applies to groups. Repeat counts
              are limited to three.
            </small>
          </div>
        </details>
        <div className="row wrap">
          <button onClick={() => local({ motion: omit(info.motion, group) }, { key: 'fx/' + group })}>
            Reset category
          </button>
          <button onClick={() => local({ motion: {}, preset: screen ? undefined : 'Recommended' })}>
            Reset motion
          </button>
        </div>
      </div>
    </details>
  )
}
export function ScreenOverrides(props) {
  const { p, screen, patch } = props,
    { pg, c, local, update } = shared(props)
  const style = pg.style || {},
    [key, pick] = useState('font'),
    [targets, set] = useState([])
  const keys = [...Object.keys(pageStyles), ...Object.keys(styleRanges)].filter((k) =>
    allowedStyle(k, screen),
  )
  const k = keys.includes(key) ? key : 'font'
  const val = style[k],
    row = styleRanges[k],
    next = (value) =>
      local({ style: value === '' ? omit(style, k) : { ...style, [k]: value } }, { key: k })
  const copy = () => {
    const pages = { ...c.pages },
      main = { ...p.studio.screens }
    for (const n of targets) {
      if (n === screen) continue
      if (main[screen]) main[n] = main[screen]
      else delete main[n]
      pages[n] = {
        ...pg,
        style: Object.fromEntries(Object.entries(style).filter(([k]) => allowedStyle(k, n))),
      }
    }
    patch({ advanced: { ...c, pages }, screens: main }, { targets: targets.filter((n) => n !== screen) })
    set([])
  }
  return (
    <>
      <strong>Overrides · {screen}</strong>
      <Field
        label="Screen property"
        value={k}
        options={keys.map((x) => opt(x, title(x)))}
        onChange={pick}
      />
      {row ? (
        <Slider
          label={'Screen ' + title(k)}
          range={row}
          value={
            val ??
            p[k] ??
            p.studio.edits[k] ??
            byId(p.studio.screens[screen] || p.studio.id)?.detail[k] ??
            row[0]
          }
          set={next}
        />
      ) : (
        <Field
          label={'Screen ' + title(k)}
          options={[opt('', 'Inherit'), ...pageStyles[k].filter((v) => v !== 'Image' || p.studio.image)]}
          value={val ?? ''}
          onChange={next}
        />
      )}
      <div className="row wrap">
        {Object.keys(style).map((x) => (
          <button key={x} onClick={() => pick(x)}>
            {title(x)} · {style[x]}
          </button>
        ))}
        <button disabled={val == null} onClick={() => next('')}>
          Reset property
        </button>
      </div>
      <details>
        <summary>Screen colors</summary>
        <Assignments {...props} />
      </details>
      <MotionEditor {...props} />
      <details>
        <summary>Copy this style to other screens</summary>
        <div className="stack">
          {screens
            .filter((x) => x !== screen)
            .map((x) => (
              <Toggle
                key={x}
                value={targets.includes(x)}
                onChange={(b) => set(b ? [...targets, x] : targets.filter((n) => n !== x))}
              >
                {x}
              </Toggle>
            ))}
          <button disabled={!targets.length} onClick={copy}>
            Copy and replace selected styles
          </button>
        </div>
      </details>
      <button
        onClick={() =>
          patch(
            {
              screens: omit(p.studio.screens, screen),
              advanced: { ...c, pages: omit(c.pages, screen) },
            },
            { screen },
          )
        }
      >
        Reset {screen} to global style
      </button>
    </>
  )
}
export function DeviceTuning(props) {
  const { c, update } = shared(props),
    [device, select] = useState('Phone'),
    size = c.devices[device] || {}
  const change = (diff) =>
    update({
      devices: {
        ...c.devices,
        [device]: {
          ...Object.fromEntries(Object.entries({ ...size, ...diff }).filter(([, v]) => v !== undefined)),
        },
      },
    })
  return (
    <details className="cardDesigner advanced7">
      <summary>
        <Smartphone /> Device adjustments
      </summary>
      <div className="stack">
        <Field
          label="Device size"
          value={device}
          options={['Phone', 'Tablet', 'Desktop']}
          onChange={(v) => {
            select(v)
            props.director.device(v)
          }}
        />
        <button onClick={() => props.director.device(device)}>Show {device.toLowerCase()} size</button>
        <Slider
          label="Text scale"
          value={size.scale ?? 100}
          range={styleRanges.scale}
          set={(scale) => change({ scale })}
        />
        <Slider
          label="Corner radius"
          value={size.radius ?? props.p.radius}
          range={styleRanges.radius}
          set={(radius) => change({ radius })}
        />
        <Field
          label="Device spacing"
          value={size.spacing || ''}
          options={[opt('', 'Inherit'), ...pageStyles.spacing]}
          onChange={(v) => change({ spacing: v || undefined })}
        />
        <Toggle value={!!size.reduce} onChange={(reduce) => change({ reduce })}>
          Reduce motion on this device size
        </Toggle>
        <button onClick={() => update({ devices: omit(c.devices, device) })}>
          Reset device settings
        </button>
      </div>
    </details>
  )
}
export function Jump({ notify, reveal }) {
  const [q, search] = useState(''),
    [fav, setFav] = useState([]),
    ref = useRef(null)
  useEffect(() => {
    get('af-shortcuts')
      .then((a) => {
        if (Array.isArray(a)) setFav(a)
      })
      .catch(() => {})
  }, [])
  useEffect(() => {
    const key = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  const list = [
    'Browse 34 designs',
    'Your brand',
    'Page headers',
    'Whole tracker background',
    'Scan confirmations',
    'Import brand kit',
    'Upload banner',
    'Upload logo',
    'Use my branding',
    'Brand palette',
    'Layout templates',
    'Component styles',
    'Animations & motion',
    'Design QR identification cards',
    'Typography & icons',
    'Surfaces, charts',
    'Per-screen styles',
    'Device adjustments',
    'Design locks',
    'Design quality report',
  ]
  const find = () =>
    Array.from(
      ref.current
        ?.closest('.studioEditor')
        ?.querySelectorAll(
          'h3,summary,button,label.field>span:first-child,label.upload,.kit2 strong,.kit2 label,.file2',
        ) || [],
    ).filter((el) => !el.closest('.jump7'))
  const normalized = q.trim().toLowerCase()
  const aliases = {
    'Brand palette': 'colors colours swatches',
    'Whole tracker background': 'wallpaper image photo',
    'Page headers': 'banner heading',
    'Scan confirmations': 'alerts feedback notifications popups',
    'Animations & motion': 'effects speed transition',
    'Design QR identification cards': 'qr logo size badge barcode',
    'Device adjustments': 'phone mobile desktop tablet',
    'Import brand kit': 'pdf powerpoint pptx upload branding',
    'Per-screen styles': 'page overrides',
  }
  const labels = normalized ? find().map((el) => el.textContent.trim()) : []
  const names = normalized
    ? Array.from(new Set([...list, ...labels.filter((x) => x && x.length < 46)]))
        .filter((n) => (n.toLowerCase() + ' ' + (aliases[n] || '')).includes(normalized))
        .filter((n) => labels.some((label) => label.startsWith(n)))
        .slice(0, 12)
    : fav
  return (
    <div
      className="jump7"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        const results = [...e.currentTarget.querySelectorAll('.jumpItems .row > button:first-child')]
        if (e.key === 'Escape' && q) {
          e.preventDefault()
          e.stopPropagation()
          search('')
          ref.current.focus()
          return
        }
        if (!results.length) return
        if (e.key === 'Enter' && e.target === ref.current && normalized) {
          e.preventDefault()
          results[0].click()
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const targets = [ref.current, ...results]
          targets[
            (targets.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1) + targets.length) %
              targets.length
          ].focus()
        }
      }}
    >
      <input
        type="search"
        ref={ref}
        placeholder="Find settings   ·   Ctrl K"
        aria-label="Find settings"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {(names.length > 0 || q) && (
        <div className="jumpItems">
          {names.map((n) => (
            <div className="row" key={n}>
              <button
                onClick={() => {
                  const candidates = find().filter((x) => x.textContent.trim().startsWith(n))
                  const el = candidates.find((x) => x.closest('[data-group]')) || candidates[0]
                  if (!el) return notify('Open the relevant section and try again.')
                  const group = el.closest('[data-group]')
                  if (group) reveal?.(group.dataset.group)
                  else if (el.closest('.ease2')) reveal?.('Easy')
                  for (let node = el; node; node = node.parentElement)
                    if (node.tagName === 'DETAILS') node.open = true
                  search('')
                  requestAnimationFrame(() => {
                    const field = el
                      .closest('label')
                      ?.querySelector('input:not([type=file]),select,textarea')
                    const target = field || el
                    if (!target.matches('input,button,select,textarea,summary')) target.tabIndex = -1
                    target.focus({ preventScroll: true })
                    el.scrollIntoView({ block: 'center' })
                  })
                }}
              >
                {n}
              </button>
              <button
                aria-label={'Favorite ' + n}
                aria-pressed={fav.includes(n)}
                onClick={() => {
                  const a = fav.includes(n) ? fav.filter((x) => x !== n) : [...fav, n]
                  setFav(a)
                  put('af-shortcuts', a).catch(() => notify('Unable to save shortcut.'))
                }}
              >
                ★
              </button>
            </div>
          ))}
          {!names.length && (
            <small role="status">No matching setting. Try “logo”, “color” or “motion”.</small>
          )}
        </div>
      )}
    </div>
  )
}
