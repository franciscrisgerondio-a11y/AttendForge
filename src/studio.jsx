import { Library } from './Library.jsx'
import { Parts } from './Parts.jsx'
import { MediaDesk } from './MediaDesk.jsx'
import { Atelier } from './Atelier.jsx'
import { MotionDesk } from './MotionDesk.jsx'
import { Collections } from './Collections.jsx'
import { Layers } from './Layers.jsx'
import { Easy, Artwork } from './easy.jsx'
import { BrandImport } from './brand-import.jsx'
import { PaletteManager, MotionEditor, ScreenOverrides, DeviceTuning, Jump } from './advanced.jsx'
import React, { useEffect, useState } from 'react'
import { get, set as put } from 'idb-keyval'
import {
  LayoutGrid,
  Palette,
  Sun,
  Moon,
  Shuffle,
  Heart,
  Check,
  Upload,
  ImagePlus,
  Undo2,
  Redo2,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Columns2,
  Wand2,
  Monitor,
  Smartphone,
  Tablet,
  LockKeyhole,
  Download,
  ScanLine,
  BarChart3,
  House,
  Search,
  ShieldCheck,
  Trash2,
  Bookmark,
} from 'lucide-react'
import { Field, Modal, Toggle, save } from './ui.jsx'
import { CardDesigner } from './design.jsx'
import { processImage } from './generate.js'
import { Welcome } from './welcome.jsx'
import { layouts, colors, themeRatio, id, initial } from './model.js'
import {
  options,
  extras,
  ranges,
  screens,
  byId,
  presets,
  qualityModes,
  keys,
  snapshot,
  families,
  institutions,
} from './themes.js'
import {
  checkTheme as checkThemeForEdit,
  applyPreset,
  compile,
  edit,
  institutionDesign,
  importDesign,
  palette,
  resetKey,
  resolved,
  shuffle,
  report,
  suggested,
} from './theme-engine.js'

const labels = {
  nav: 'Navigation',
  inputStyle: 'Input style',
  shape: 'Shape',
  font: 'Font',
  stroke: 'Border width',
  opacity: 'Panel opacity',
  blur: 'Panel blur',
  intensity: 'Backdrop strength',
  weight: 'Heading weight',
  scale: 'Text size',
  speed: 'Transition time',
  grid: 'Bento dashboard',
  tracking: 'Letter spacing',
  navIcons: 'Navigation labels',
  radius: 'Card radius',
  mode: 'Appearance',
  brand: 'Brand color',
  secondary: 'Secondary color',
  layout: 'Layout',
  motion: 'Motion',
  feedback: 'Scan feedback',
}
const name = (k) => labels[k] || k[0].toUpperCase() + k.slice(1)
const title = (p) => byId(p.studio.id)?.name || 'Original'
const display = (p) => ({ ...p, appearance: compile(p) })
const initialPrefs = { favorites: [], recent: [], saved: [] }
const prefKey = 'attendforge/studio/library-v1'

function Mini({ p }) {
  const v = resolved(p)
  return (
    <div className="mini" aria-hidden="true" style={v.vars} data-id={v.id}>
      <div className="miniRail">
        {p.logo ? <img alt="" src={p.logo} /> : <b>{(p.school || 'A')[0]}</b>}
        <House />
        <ScanLine />
        <BarChart3 />
        <i />
      </div>
      <div className="miniBody">
        <div className="miniHead">
          <div>{p.school || 'Westbridge Academy'}</div>
          <span>Check in</span>
        </div>
        <div className="miniTiles">
          {['93%', '246', '18'].map((n, i) => (
            <div key={n}>
              <i />
              {n}
              <em>{['Present', 'Members', 'Absent'][i]}</em>
            </div>
          ))}
        </div>
        <div className="miniPlot">
          <b>Attendance</b>
          <div>
            {[42, 66, 54, 77, 68, 90, 84, 97].map((h, i) => (
              <i key={i} style={{ height: h + '%' }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
function PaletteDots({ p }) {
  return (
    <div className="pigments" aria-hidden="true">
      {palette(p).map((v, i) => (
        <i key={i} style={{ background: v }} />
      ))}
    </div>
  )
}
const aliases = {
  soft: 'soft ui',
  pop: 'comic pop art',
  steam: 'steampunk',
  riso: 'grain noise',
  minimal: 'minimalism',
  swiss: 'editorial',
  neo: 'neo brutalism',
  wave: 'retro synthwave',
  luxe: 'dark mode',
  flat2: 'semi flat',
  bauhaus: 'bauhaus',
}
function Gallery({ p, onApply, prefs, change, Sample, close, startCompare = false }) {
  const [q, search] = useState(''),
    [tone, mood] = useState('All tones'),
    [cost, power] = useState('All costs'),
    [category, filter] = useState('All designs'),
    [mode, light] = useState(
      p.studio.locks.includes('mode') || p.studio.manual.includes('mode') ? p.mode : 'Preset',
    ),
    [appearance, prefer] = useState('Any appearance'),
    [device, size] = useState(1),
    [login, showLogin] = useState(false)
  const [view, choose] = useState(
    startCompare ? [p.studio.id, presets.find((t) => t.id !== p.studio.id).id] : [],
  )
  const ids = suggested(p).map((x) => x.id)
  const favorites = prefs.favorites
  const list = presets.filter(
    (t) =>
      [t.name, t.category, t.description, aliases[t.id]]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()) &&
      (tone === 'All tones' || t.tone === tone) &&
      (cost === 'All costs' || cost === t.cost) &&
      (appearance === 'Any appearance' || appearance === t.preferred) &&
      (category === 'All designs' ||
        category === t.category ||
        (category === 'Favorites' && favorites.includes(t.id)) ||
        (category === 'Recent' && prefs.recent.includes(t.id)) ||
        (category === 'Suggested' && ids.includes(t.id))),
  )
  if (category === 'Recent') list.sort((a, b) => prefs.recent.indexOf(a.id) - prefs.recent.indexOf(b.id))
  if (category === 'Suggested') list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  const candidate = (k) => {
    const next = k === 'original' || k === p.studio.id ? p : applyPreset(p, k)
    if (k === 'original' || p.studio.locks.includes('mode') || mode === 'Preset') return next
    return { ...next, mode }
  }
  const chooseMode = (next) => light(next)
  const apply = (k) => {
    if (k === 'original') return close()
    onApply(candidate(k))
    close()
  }
  const choices = [
    { value: 'original', label: 'Current design' },
    ...presets.map((t) => ({ value: t.id, label: t.name })),
  ]
  return (
    <Modal
      wide
      title={view.length === 2 ? 'Compare designs' : view.length ? 'Design preview' : 'Design gallery'}
      close={close}
    >
      <div className="designShelf">
        <div className="galleryHead">
          {view.length ? (
            <button onClick={() => choose([])}>
              <ArrowLeft /> Gallery
            </button>
          ) : (
            <label className="styleSearch">
              <Search />
              <input
                type="search"
                aria-label="Find designs"
                placeholder="Search 34 designs"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          )}
          <div className="row switchMode">
            {['Preset', 'Light', 'Dark'].map((v, i) => (
              <button
                key={v}
                aria-pressed={mode === v}
                disabled={p.studio.locks.includes('mode') && v !== p.mode}
                onClick={() => chooseMode(v)}
              >
                {i === 2 ? <Moon /> : i === 1 ? <Sun /> : null}
                {v}
              </button>
            ))}
          </div>
          <button
            onClick={() =>
              choose(
                view.length === 2
                  ? [view[1]]
                  : ['original', view[0] || ids.find((k) => k !== p.studio.id)],
              )
            }
          >
            <Columns2 />
            {view.length === 2 ? 'Single view' : 'Compare'}
          </button>
        </div>
        {view.length ? (
          <>
            <div className="row wrap compareControls">
              {[Monitor, Tablet, Smartphone].map((Icon, i) => (
                <button
                  key={i}
                  aria-label={['Desktop', 'Tablet', 'Phone'][i] + ' comparison'}
                  aria-pressed={device === i}
                  onClick={() => size(i)}
                >
                  <Icon />
                </button>
              ))}
              <button onClick={() => showLogin(!login)}>
                {login ? 'Show tracker' : 'Show sign-in'}
              </button>
              <small>Interactive sample · fictional records</small>
            </div>
            <div className={'compareGrid ' + (view.length === 1 ? 'one' : '')}>
              {view.map((k, i) => {
                const design = candidate(k)
                return (
                  <section key={i} className="comparePane">
                    <div className="row between">
                      <select
                        aria-label={'Design ' + (i + 1)}
                        value={k}
                        onChange={(e) => choose(view.map((v, j) => (i === j ? e.target.value : v)))}
                      >
                        {choices.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      {k !== 'original' && (
                        <button className="primary" onClick={() => apply(k)}>
                          Apply
                        </button>
                      )}
                    </div>
                    <div className={'frame dev' + device}>
                      {login ? (
                        <div className="loginDemo">
                          <Welcome p={display(design)} />
                        </div>
                      ) : (
                        <Sample
                          p={design}
                          rid="owner"
                          large={false}
                          device={device}
                          exit={() => choose([])}
                        />
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          </>
        ) : (
          <>
            <div className="filterBar">
              {[
                [
                  category,
                  filter,
                  ['All designs', ...families, 'Suggested', 'Favorites', 'Recent'],
                  'Design category',
                ],
                [tone, mood, ['All tones', 'Professional', 'Playful'], 'Design tone'],
                [cost, power, ['All costs', 'Low', 'Medium', 'High'], 'Rendering cost'],
                [appearance, prefer, ['Any appearance', 'Light', 'Dark'], 'Preferred appearance'],
              ].map(([v, set, choices, label]) => (
                <select key={label} value={v} aria-label={label} onChange={(e) => set(e.target.value)}>
                  {choices.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              ))}
            </div>
            <div className="row between wrap">
              <small role="status">
                {list.length} of 34 designs · {p.layout} layout
              </small>
              <small>
                {p.studio.locks.length ? 'Locks are active. ' : ''}Preview with your colors and
                overrides.
              </small>
            </div>
            {!list.length && (
              <div className="note">No matches. Try another filter or save a favorite.</div>
            )}
            <div className="designGrid">
              {list.map((t) => {
                const design = candidate(t.id),
                  fav = favorites.includes(t.id)
                return (
                  <article
                    key={t.id}
                    className={'designTile ' + (p.studio.id === t.id ? 'selected' : '')}
                  >
                    <Mini p={design} />
                    <div className="tileBody">
                      <div className="row between">
                        <div>
                          <small>{t.category}</small>
                          <h3>{t.name}</h3>
                        </div>
                        <button
                          className="favButton"
                          aria-pressed={fav}
                          aria-label={'Favorite ' + t.name}
                          onClick={() =>
                            change({
                              favorites: fav
                                ? favorites.filter((x) => x !== t.id)
                                : [t.id, ...favorites],
                            })
                          }
                        >
                          <Heart fill={fav ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <p>{t.description}</p>
                      <div className="row between">
                        <PaletteDots p={design} />
                        <small>{t.cost} effects cost</small>
                      </div>
                      <div className="tileFoot">
                        <button aria-label={'Preview ' + t.name} onClick={() => choose([t.id])}>
                          Preview
                        </button>
                        <button
                          aria-label={'Compare ' + t.name}
                          onClick={() => choose(['original', t.id])}
                        >
                          <Columns2 />
                        </button>
                        <button
                          className="primary"
                          aria-label={(p.studio.id === t.id ? 'Active ' : 'Apply ') + t.name}
                          onClick={() => apply(t.id)}
                        >
                          {p.studio.id === t.id ? (
                            <>
                              <Check /> Active
                            </>
                          ) : (
                            'Apply'
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
export function Studio({
  p,
  set,
  notify,
  Sample,
  history,
  director,
  tab,
  selectTab,
  choices = screens,
  selected,
  onSelect,
}) {
  const group = (key) => ({ 'data-group': key, hidden: !!tab && tab !== key, className: 'studioGroup' })
  const [gallery, browse] = useState(''),
    [prefs, store] = useState(initialPrefs),
    [ready, loaded] = useState(false),
    [screen, focus] = useState('Scanner'),
    [label, type] = useState('')
  const [error, warn] = useState('')
  useEffect(() => {
    if (!tab) return
    const root = document.querySelector('.qDesign')
    const detail = root?.querySelector('[data-group="' + tab + '"] > details')
    if (detail && ['Motion', 'Screens', 'QR cards'].includes(tab)) detail.open = true
    if (tab === 'QR cards') director.move({ view: 'Students', scenario: 'QR card' })
    else if (tab === 'Screens') director.show(screen)
    else if (director.scenario === 'QR card') director.show('Scanner')
  }, [tab])
  const s = p.studio
  const current = byId(s.id)
  const props = { ...byId('flat2').detail, ...current?.detail, ...s.edits }
  if (!current && !s.edits.background) props.background = 'Solid'
  const grades = report(p),
    suggestions = suggested(p)
  useEffect(() => {
    let active = true
    get(prefKey)
      .then((v) => {
        if (active && v) store(v)
      })
      .catch(() => warn('Local favorites unavailable. Save your theme as a file.'))
      .finally(() => {
        if (active) loaded(true)
      })
    return () => (active = false)
  }, [])
  function change(diff) {
    const next = { ...prefs, ...diff }
    store(next)
    if (ready) put(prefKey, next).catch(() => warn('Local storage is full. Save your theme as a file.'))
  }
  function record(next, hint = {}) {
    const theme = snapshot(next)
    try {
      checkValid(theme)
    } catch (e) {
      warn(e.message)
      notify(e.message)
      return
    }
    history.past = [...history.past.slice(-99), snapshot(p)]
    history.future = []
    warn('')
    if (tab) notify('')
    director.change({ ...p, ...theme }, hint)
    set(theme)
    if (theme.studio.id !== 'original' && theme.studio.id !== s.id)
      change({
        recent: [theme.studio.id, ...prefs.recent.filter((k) => k !== theme.studio.id)].slice(0, 60),
      })
  }
  function checkValid(theme) {
    if (p.shared && new TextEncoder().encode(JSON.stringify(theme)).length > 1550000)
      throw Error('Reduce your images or clip before saving this shared design.')
    checkThemeForEdit(theme)
  }
  const patch = (diff, hint) => record(edit(p, diff), hint || { key: Object.keys(diff)[0] })
  const chooseScreen = (v) => {
    focus(v)
    director.show(v)
  }
  const panel = { p, patch, director, notify }
  const useStyle = (key) => record(applyPreset(p, key))
  const undo = (from, to) => {
    if (history[from].length) {
      history[to].push(snapshot(p))
      const prev = history[from].pop()
      director.change({ ...p, ...prev }, {})
      set(prev)
      warn('')
    }
  }
  const value = (k) => p[k] ?? props[k]
  const select = (k) => (
    <div className="designOption" key={k}>
      <Field
        label={name(k)}
        options={options[k] || extras[k]}
        value={value(k)}
        onChange={(v) => patch({ [k]: v })}
      />
      {s.manual.includes(k) && (
        <button
          className="resetOption"
          aria-label={'Reset ' + name(k)}
          onClick={() => record(resetKey(p, k))}
        >
          <RotateCcw />
        </button>
      )}
    </div>
  )
  const range = (k) => {
    const [min, max, step] = ranges[k] || [0, 26, 1]
    return (
      <div key={k} className="designOption">
        <Field
          label={
            name(k) +
            ' · ' +
            value(k) +
            (['opacity', 'intensity', 'scale'].includes(k)
              ? '%'
              : ['radius', 'tracking', 'blur', 'stroke'].includes(k)
                ? ' px'
                : k === 'speed'
                  ? ' ms'
                  : '')
          }
          type="range"
          min={min}
          max={max}
          step={step}
          value={value(k)}
          onChange={(v) => patch({ [k]: +v })}
        />
        {s.manual.includes(k) && (
          <button
            className="resetOption"
            aria-label={'Reset ' + name(k)}
            onClick={() => record(resetKey(p, k))}
          >
            <RotateCcw />
          </button>
        )}
      </div>
    )
  }
  const locks = (k) => s.locks.includes(k)
  function toggleLock(k) {
    patch({ locks: locks(k) ? s.locks.filter((v) => v !== k) : [...s.locks, k] })
  }
  const clear = () => {
    const original = initial()
    if (s.id !== 'original') return record(applyPreset(p, s.id, 'reset'))
    let next = p
    for (const k of s.manual)
      if (!s.locks.includes(k)) {
        next = resetKey(next, k)
        if (Object.hasOwn(original, k)) next[k] = original[k]
      }
    record(next)
  }
  const image = (k, text) => {
    const src = k === 'image' ? s.image : p[k]
    return (
      <div className="stack slim" key={k}>
        <label className="upload">
          {src ? <img src={src} alt="" /> : <ImagePlus />}
          {text}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={async (e) => {
              const f = e.target.files[0]
              e.target.value = ''
              if (!f) return
              try {
                const next = await processImage(f, k !== 'logo')
                if (next.data.length >= 1500000)
                  throw Error('The processed image is too large. Use a smaller photo.')
                const diff = { [k]: next.data }
                if (k !== 'image')
                  diff.easy = { ...s.easy, ...(k === 'logo' ? { gif: '', strip: '' } : { film: '' }) }
                if (k === 'logo') {
                  if (!locks('brand') && next.brand) diff.brand = next.brand
                  if (!locks('secondary') && next.secondary) diff.secondary = next.secondary
                }
                if (k === 'image') {
                  diff.background = 'Image'
                  diff.easy = { ...s.easy, wall: true }
                }
                patch(diff)
              } catch (err) {
                warn(err.message)
              }
            }}
          />
        </label>
        {src && (
          <button
            onClick={() => {
              if (k !== 'image')
                return patch({
                  [k]: '',
                  easy: { ...s.easy, ...(k === 'logo' ? { gif: '', strip: '' } : { film: '' }) },
                })
              const a = s.advanced
              const pages =
                a &&
                Object.fromEntries(
                  Object.entries(a.pages).map(([n, pg]) => [
                    n,
                    pg.style?.background === 'Image'
                      ? { ...pg, style: { ...pg.style, background: 'Solid' } }
                      : pg,
                  ]),
                )
              patch({ image: '', background: 'Solid', ...(a ? { advanced: { ...a, pages } } : {}) })
            }}
          >
            Remove {k === 'image' ? 'background' : k}
          </button>
        )}
      </div>
    )
  }
  const pickColor = (k, v) => (
    <label className="colorWell" key={k}>
      <input type="color" value={v} onChange={(e) => patch({ [k]: e.target.value })} />
      <span>
        {name(k)}
        <small>{v.toUpperCase()}</small>
      </span>
    </label>
  )
  const optionsGroup = (heading, body) => (
    <details
      className="cardDesigner"
      onToggle={(e) => {
        if (heading === 'Per-screen styles' && e.currentTarget.open) director.show(screen)
      }}
    >
      <summary>{heading}</summary>
      <div className="stack">{body}</div>
    </details>
  )
  return (
    <>
      <div className="studioEditor">
        <div className="row between">
          <h3>
            <Palette />
            {tab ? tab : 'Design Studio'}
          </h3>
          <div className="row slimTools">
            <button
              title="Undo design change"
              aria-label="Undo design change"
              disabled={!history.past.length}
              onClick={() => undo('past', 'future')}
            >
              <Undo2 />
            </button>
            <button
              title="Redo design change"
              aria-label="Redo design change"
              disabled={!history.future.length}
              onClick={() => undo('future', 'past')}
            >
              <Redo2 />
            </button>
          </div>
        </div>
        {error && (
          <div role="alert" className="note warn">
            {error}
          </div>
        )}
        <Jump notify={notify} reveal={selectTab} />
        {tab === 'Library' && <Library {...{ p, record, change, prefs, ready, Mini, warn }} />}
        {(!tab || tab === 'Easy' || tab === 'Themes') && (
          <Atelier {...{ p, record, Mini, Sample, prefs, change }} />
        )}
        {tab === 'Components' && <Parts {...{ p, patch, selected, onSelect, choices, director }} />}
        {tab === 'Easy' && (
          <Easy
            {...{ p, patch, record, director, choices, selectTab, Mini, browse, selected, onSelect }}
          />
        )}
        {tab === 'Easy' && choices.includes('Overview') && (
          <Layers p={p} patch={patch} director={director} />
        )}
        <section {...group('Themes')}>
          <Collections p={p} record={record} Mini={Mini} director={director} />
          <div className="styleNow">
            <div className="miniButton">
              <Mini p={p} />
            </div>
            <div className="row between">
              <div>
                <small>Current design</small>
                <h3>{title(p)}</h3>
              </div>
              <PaletteDots p={p} />
            </div>
            <button className="primary" onClick={() => browse('all')}>
              <LayoutGrid /> Browse 34 designs <ArrowRight />
            </button>
            <div className="row">
              <button onClick={() => browse('compare')}>
                <Columns2 />
                Compare
              </button>
              <button onClick={() => record(shuffle(p))}>
                <Shuffle />
                Surprise me
              </button>
            </div>
          </div>
          <div className="row between wrap">
            <button onClick={clear}>
              <RotateCcw />
              Reset style
            </button>
            <button
              onClick={() => {
                const e = document.querySelector('.lockPanel')
                selectTab?.('More')
                e.open = true
                requestAnimationFrame(() => e.scrollIntoView({ block: 'center' }))
              }}
            >
              <LockKeyhole />
              {s.locks.length} locked
            </button>
          </div>
        </section>
        {(!tab || tab === 'Media') && <MediaDesk {...{ p, record, choices, director }} />}
        <section {...group('Brand')}>
          <h3>Your brand</h3>
          <BrandImport p={p} patch={patch} />
          <div className="pair">
            {image('logo', 'Upload logo')}
            {image('banner', 'Upload banner')}
          </div>
          <Artwork {...{ p, patch, choices, image, director }} />
          <div className="row wrap">
            {colors.map((c) => (
              <button
                key={c}
                aria-label={'Use ' + c}
                aria-pressed={p.brand === c}
                className="swatch"
                style={{ background: c }}
                onClick={() => patch({ brand: c })}
              >
                {p.brand === c && <Check />}
              </button>
            ))}
          </div>
          <div className="pair">
            {pickColor('brand', p.brand)}
            {pickColor('secondary', s.secondary || current?.secondary || '#309fbe')}
          </div>
          <small>
            Image colors and manual choices carry over when you try another preset. Lock a color to keep
            it during a shuffle or reset.
          </small>
          {grades.passed ? (
            <small>
              <Check /> White text contrast {themeRatio(p.brand).toFixed(2)} to 1
            </small>
          ) : (
            <div className="note warn">
              The chosen brand color needs more contrast on white. Preview uses a safe shade.
              <button onClick={() => patch({ brand: grades.fix })}>Use {grades.fix}</button>
            </div>
          )}
          <Toggle value={s.whiteLabel} onChange={(v) => patch({ whiteLabel: v })}>
            White label · only your branding
          </Toggle>
          {optionsGroup(
            'Institution presets & suggestions',
            <>
              <Field
                label="Institution type"
                value={s.institution}
                options={Object.keys(institutions)}
                onChange={(v) => patch({ institution: v })}
              />
              <button onClick={() => record(institutionDesign(p, s.institution))}>
                <Wand2 />
                Apply {s.institution.toLowerCase()} preset
              </button>
              <small>Recommended for your palette, appearance and institution</small>
              {suggestions.map((t) => (
                <button className="row between" key={t.id} onClick={() => useStyle(t.id)}>
                  {t.name}
                  <PaletteDots p={applyPreset(p, t.id)} />
                </button>
              ))}
            </>,
          )}
          <PaletteManager {...panel} />
        </section>
        <section {...group('Motion')}>
          <Toggle value={p.motion} onChange={(v) => patch({ motion: v })}>
            Enable interface transitions
          </Toggle>
          <label>
            Animation speed · {(s.easy?.speed || 100) / 100}×
            <input
              type="range"
              min="25"
              max="200"
              step="5"
              value={s.easy?.speed || 100}
              onChange={(ev) => patch({ easy: { ...s.easy, speed: +ev.target.value } })}
            />
          </label>
          {(!tab || tab === 'Motion') && <MotionDesk {...panel} />}
          <MotionEditor {...panel} />
        </section>
        <section {...group('Layout')}>
          {tab === 'Layout' && choices.includes('Overview') && (
            <Layers p={p} patch={patch} director={director} />
          )}
          <h3>Layout templates</h3>
          <div className="pair">
            {layouts.map((x, i) => (
              <button
                key={x}
                aria-pressed={p.layout === x}
                className={'layoutbtn ' + (x === p.layout ? 'chosen' : '')}
                onClick={() => patch({ layout: x })}
              >
                <span className={'skeleton sk' + i}>
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                {x}
              </button>
            ))}
          </div>
          <h3>Component styles</h3>
          <div className="pair">
            {[
              'mode',
              'nav',
              'buttons',
              'shape',
              'border',
              'shadow',
              'table',
              'density',
              'spacing',
              'inputStyle',
              'font',
              'feedback',
            ].map(select)}
          </div>
          {range('radius')}
        </section>
        <section {...group('QR cards')}>
          <CardDesigner p={display(p)} set={patch} expanded={!!tab} />
        </section>
        <section {...group('Layout')}>
          <DeviceTuning {...panel} />
          {optionsGroup(
            'Typography & icons',
            <>
              {range('scale')}
              {range('weight')}
              {range('tracking')}
              {select('icons')}
              {select('navIcons')}
              <small>
                Decorative and pixel typefaces apply to headings. Member records retain readable text.
              </small>
            </>,
          )}
          {optionsGroup(
            'Surfaces, charts & effects',
            <>
              {image('image', 'Upload background')}
              {select('background')}
              {range('intensity')}
              {range('blur')}
              {range('opacity')}
              {range('stroke')}
              {select('chart')}
              {select('badges')}
              {select('dialog')}
              {select('hover')}
              {range('speed')}
              <Toggle value={!!props.grid} onChange={(v) => patch({ grid: +v })}>
                Bento dashboard tiles
              </Toggle>
            </>,
          )}
        </section>
        <section {...group('Screens')}>
          {optionsGroup(
            'Per-screen styles',
            <>
              <Field label="Customize screen" options={choices} value={screen} onChange={chooseScreen} />
              <Field
                label="Screen design"
                options={[
                  { value: '', label: 'Use main style' },
                  ...presets.map((t) => ({ value: t.id, label: t.name })),
                ]}
                value={s.screens[screen] || ''}
                onChange={(v) => {
                  const changes = { ...s.screens }
                  if (v) changes[screen] = v
                  else delete changes[screen]
                  patch({ screens: changes }, { screen })
                }}
              />
              <small>
                Screen designs keep your branding and manual overrides. Scanners always reduce effects.
              </small>
              <ScreenOverrides key={screen} {...panel} screen={screen} />
              {Object.entries(s.screens).map(([n, k]) => (
                <button key={n} onClick={() => chooseScreen(n)}>
                  {n} · {byId(k)?.name}
                </button>
              ))}
              {grades.screens > 0 && (
                <button
                  onClick={() =>
                    patch({
                      screens: {},
                      ...(s.advanced ? { advanced: { ...s.advanced, pages: {} } } : {}),
                    })
                  }
                >
                  Use main style everywhere
                </button>
              )}
            </>,
          )}
        </section>
        <section {...group('More')}>
          <details className="cardDesigner lockPanel">
            <summary>Design locks & overrides</summary>
            <div className="stack">
              <small>
                Lock a value to keep it during redesigns. Direct edits remain available. Reset an
                individual setting to release its lock.
              </small>
              {keys.map((k) => (
                <div className="row between" key={k}>
                  <Toggle value={locks(k)} onChange={() => toggleLock(k)}>
                    {name(k)}
                  </Toggle>
                  {(s.manual.includes(k) || locks(k)) && (
                    <button onClick={() => record(resetKey(p, k))}>Default</button>
                  )}
                </div>
              ))}
              <button onClick={() => patch({ locks: [] })}>Unlock all</button>
            </div>
          </details>
          <Field
            label="Rendering quality"
            options={qualityModes}
            value={s.quality}
            onChange={(quality) => patch({ quality })}
          />
          {optionsGroup(
            'Design quality report',
            <>
              <h3>
                <ShieldCheck /> {grades.passed ? 'Contrast checks passed' : 'Action required'}
              </h3>
              {grades.pairs.map(([k, v]) => (
                <div className="row between" key={k}>
                  <span>{k}</span>
                  <strong>{v.toFixed(2)} to 1</strong>
                </div>
              ))}
              <p>
                {grades.cost} estimated effects cost · {s.quality}
              </p>
              <p>
                {grades.screens} screen variations · {grades.overrides} manual settings ·{' '}
                {s.locks.length} locks.
              </p>
              <small>
                Color checks use solid reference surfaces. Verify transparency, text size, focus and real
                devices with your final branding.
              </small>
            </>,
          )}
          <h3>Design library</h3>
          <Field
            label="Saved design name"
            maxLength={56}
            value={label}
            onChange={type}
            placeholder={title(p)}
          />
          <button
            disabled={!ready}
            onClick={() => {
              change({
                saved: [
                  { label: label.trim() || title(p), key: id(), theme: snapshot(p) },
                  ...prefs.saved,
                ].slice(0, 60),
              })
              type('')
            }}
          >
            <Bookmark /> Save locally
          </button>
          <small>
            Up to 60 saved designs stay on this device. Export a theme file to keep a separate copy.
          </small>
          {prefs.saved.map((item) => (
            <div className="row between" key={item.key}>
              <button
                onClick={() => {
                  try {
                    record({ ...p, ...importDesign(item.theme, p) })
                  } catch (e) {
                    warn(e.message)
                  }
                }}
              >
                {item.label}
              </button>
              <button
                aria-label={'Remove ' + item.label}
                onClick={() => change({ saved: prefs.saved.filter((x) => x.key !== item.key) })}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <div className="row wrap">
            <button onClick={() => save('Theme.json', JSON.stringify(snapshot(p)))}>
              <Download /> Save theme
            </button>
            <label className="btn">
              <Upload /> Load theme
              <input
                type="file"
                accept=".json"
                hidden
                onChange={async (e) => {
                  try {
                    const f = e.target.files[0]
                    e.target.value = ''
                    if (!f) return
                    if (f.size > 7200000) throw Error('Choose a theme smaller than 7.2 MB.')
                    record({ ...p, ...importDesign(JSON.parse(await f.text()), p) })
                  } catch (err) {
                    warn(err.message)
                    notify(err.message)
                  }
                }}
              />
            </label>
          </div>
        </section>
      </div>
      {gallery && (
        <Gallery
          {...{ p, prefs, change, Sample }}
          startCompare={gallery === 'compare'}
          onApply={record}
          close={() => browse('')}
        />
      )}
    </>
  )
}
