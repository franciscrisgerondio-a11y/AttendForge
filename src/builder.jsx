import { defaults, verifyPolicy, estimateUsage } from './policy.js'
import { PolicyEditor, CardDesigner } from './design.jsx'
import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  PanelsTopLeft,
  CalendarClock,
  Users,
  Palette,
  Activity,
  PackageCheck,
  Plus,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Smartphone,
  Tablet,
  Expand,
  Folder,
  Download,
  Check,
  ShieldCheck,
  Upload,
  FilePlus,
  Copy,
  Trash2,
  CloudOff,
  ArrowLeft,
  Save,
  School,
  CheckCircle2,
  AlertTriangle,
  ImagePlus,
  HardDrive,
  ChevronDown,
  Settings2,
  ScanLine,
  Layers,
  UserCircle,
  ArrowUpRight,
  LockKeyhole,
} from 'lucide-react'
import { get, set as put, del, entries } from 'idb-keyval'
import { initial, types, layouts, colors, validate, themeRatio, validRoles, id, check } from './model.js'
import { Roles, Navigation, Modal, Field, Toggle, Mark, save } from './ui.jsx'
import { Tracker, Logo, brandStyle } from './tracker.jsx'
import { projectZip, processImage } from './generate.js'
import { simulate } from './preview.js'
const steps = [
  ['Project setup', PanelsTopLeft, 'Name your tracker and choose who owns it.'],
  ['Attendance', CalendarClock, 'Choose a schedule and the rules for each session.'],
  ['Roles & access', Users, 'Design staff roles before generating your tracker.'],
  ['Brand & layout', Palette, 'Make the tracker feel like your institution.'],
  ['Maintenance', Activity, 'Run scheduled checks even when no one visits.'],
  ['Review & export', PackageCheck, 'Check your settings and generate the deployment files.'],
]
const styles = {
  density: ['Medium', 'Small', 'Large'],
  inputStyle: ['Box', 'Underlined', 'Filled'],
  feedback: ['Quiet', 'Vibrate', 'Sound'],
  buttons: ['Solid', 'Outline', 'Soft', 'Elevated'],
  shape: ['Rounded', 'Square', 'Pill'],
  nav: ['Automatic', 'Side', 'Top', 'Bottom', 'Compact'],
  border: ['Thin', 'Bold', 'None'],
  shadow: ['Subtle', 'Strong', 'None'],
  font: ['Inter', 'System', 'Serif'],
  table: ['Striped', 'Plain', 'Grid'],
  spacing: ['Comfortable', 'Compact', 'Spacious'],
  mode: ['Light', 'Dark'],
}
const themes = ['card', 'brand', 'logo', 'banner', 'layout', 'radius', 'motion', ...Object.keys(styles)]
const historyKey = (id) => 'attendforge/history/' + id
const pkey = 'attendforge/draft/'
const defaultTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
function Config({ p, set, step, preview, notify, exportZip, busy }) {
  const estimate = estimateUsage(p)
  const f = (key, label, options, extra = {}) => (
    <Field
      label={label}
      value={p[key]}
      onChange={(v) => set({ [key]: v })}
      options={options}
      {...extra}
    />
  )
  const t = (k, l) => (
    <Toggle value={p[k]} onChange={(v) => set({ [k]: v })}>
      {l}
    </Toggle>
  )
  if (step === 0)
    return (
      <>
        <div className="stack">
          {f('title', 'Tracker name', null, { maxLength: 70 })}
          {f('school', 'Institution', null, { placeholder: 'e.g. Westbridge Academy', maxLength: 100 })}
          {f('zone', 'Time zone', [
            ...new Set(['Asia/Manila', 'UTC', ...Intl.supportedValuesOf('timeZone')]),
          ])}
        </div>
        <section className="stack">
          <h3>
            <ShieldCheck /> Main administrator
          </h3>
          {f('ownerName', 'Full name', null, { placeholder: 'Owner’s name', autoComplete: 'off' })}
          {f('owner', 'Google account', null, {
            type: 'email',
            autoComplete: 'off',
            placeholder: 'owner@school.edu',
          })}
          <small>
            Only this verified Google account can activate the tracker using the private setup code.
          </small>
        </section>
        {f('privacy', 'Privacy notice', null, {
          rows: 3,
          maxLength: 2000,
          placeholder: 'Who uses these records, how long they are kept and who to contact.',
        })}
      </>
    )
  if (step === 1)
    return (
      <>
        <Field
          label="Attendance type"
          value={p.type}
          options={types}
          onChange={(type) =>
            set({
              type,
              checkout: ['Time in / out', 'Laboratory', 'Multiple sessions'].includes(type),
              days: ['Event check-in', 'Organization'].includes(type)
                ? [0, 1, 2, 3, 4, 5, 6]
                : [1, 2, 3, 4, 5],
              start: type === 'Event check-in' ? '09:00' : '07:30',
              end: type === 'Event check-in' ? '23:59' : '16:30',
            })
          }
        />
        <Field
          label="Groups, sections or subjects"
          value={p.groups.join('\n')}
          rows={3}
          onChange={(v) => set({ groups: v.split('\n') })}
          help="One per line. Staff assignments use these names."
        />
        <div className="pair">
          {f('start', 'Starts', null, { type: 'time' })}
          {f('end', 'Last scan', null, { type: 'time' })}
        </div>
        <div className="pair">
          {f('grace', 'Grace (minutes)', null, { type: 'number', min: 0, max: 1439 })}
          {f('threshold', 'Target (%)', null, { type: 'number', min: 0, max: 100 })}
        </div>
        <div className="stack slim">
          <strong>Attendance days</strong>
          <div className="row days">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((x, i) => (
              <button
                key={x}
                aria-pressed={p.days.includes(i)}
                className={p.days.includes(i) ? 'chosen' : ''}
                onClick={() =>
                  set({ days: p.days.includes(i) ? p.days.filter((d) => d !== i) : [...p.days, i] })
                }
              >
                {x}
              </button>
            ))}
          </div>
        </div>
        {f('holidays', 'Excluded dates', null, { placeholder: '2026-12-25, 2027-01-01' })}
        {t('checkout', 'Require a separate check-out scan')}
        {t('excused', 'Exclude excused absences from rates')}
        <small>
          Open sessions manually or configure recurring sessions below. Closing a session marks remaining
          students absent.
        </small>
        <PolicyEditor p={p} set={set} />
      </>
    )
  if (step === 2) return <Roles p={p} set={set} preview={preview} />
  if (step === 3)
    return (
      <>
        <div className="pair">
          {['logo', 'banner'].map((k) => (
            <div key={k} className="stack slim">
              <label className="upload">
                {p[k] ? <img alt={k} src={p[k]} /> : <ImagePlus />}
                {k === 'logo' ? 'Upload logo' : 'Login banner'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={async (e) => {
                    try {
                      const img = await processImage(e.target.files[0], k === 'banner')
                      set({ [k]: img.data, ...(k === 'logo' && img.brand ? { brand: img.brand } : {}) })
                    } catch (e) {
                      notify(e.message)
                    }
                  }}
                />
              </label>
              {p[k] && <button onClick={() => set({ [k]: '' })}>Remove</button>}
            </div>
          ))}
        </div>
        <small>PNG, JPG or WebP · up to 5 MB. A logo can supply your primary color.</small>
        <div className="row wrap">
          {colors.map((c) => (
            <button
              key={c}
              aria-label={'Use ' + c}
              aria-pressed={p.brand === c}
              className="swatch"
              style={{ background: c }}
              onClick={() => set({ brand: c })}
            >
              {p.brand === c && <Check />}
            </button>
          ))}
          <input
            type="color"
            aria-label="Custom brand color"
            value={p.brand}
            onChange={(e) => set({ brand: e.target.value })}
          />
        </div>
        <small>
          White text contrast {themeRatio(p.brand).toFixed(2)} to 1 ·{' '}
          {themeRatio(p.brand) >= 4.5 ? 'Pass' : 'Choose a darker shade'}
        </small>
        <h3>Layout templates</h3>
        <div className="pair">
          {layouts.map((x, i) => (
            <button
              key={x}
              aria-pressed={p.layout === x}
              className={'layoutbtn ' + (x === p.layout ? 'chosen' : '')}
              onClick={() => set({ layout: x, nav: 'Automatic' })}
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
        {t('motion', 'Enable interface transitions')}
        <CardDesigner p={p} set={set} />
        <div className="pair">
          {Object.entries(styles).map(([k, v]) => (
            <div key={k}>
              {f(k, k === 'inputStyle' ? 'Input style' : k[0].toUpperCase() + k.slice(1), v)}
            </div>
          ))}
        </div>
        {f('radius', 'Card radius · ' + p.radius + ' px', null, { type: 'range', min: 0, max: 26 })}
        <div className="row wrap">
          <button
            onClick={() =>
              save('Theme.json', JSON.stringify(Object.fromEntries(themes.map((k) => [k, p[k]]))))
            }
          >
            Save theme
          </button>
          <label className="btn">
            Load theme
            <input
              type="file"
              hidden
              accept=".json"
              onChange={async (e) => {
                try {
                  let theme = { ...defaults(), ...JSON.parse(await e.target.files[0].text()) }
                  checkTheme(theme)
                  verifyPolicy({ ...initial(), card: theme.card })
                  set(Object.fromEntries(themes.map((k) => [k, theme[k]])))
                } catch (e) {
                  notify(e.message)
                }
              }}
            />
          </label>
        </div>
      </>
    )
  if (step === 4)
    return (
      <>
        <div className="note">
          <h3>
            <CloudOff /> No regular visits needed
          </h3>
          <p>
            The cloud schedule runs independently of this builder. Enable it in the deployment assistant
            after export.
          </p>
        </div>
        {t('maintenance', 'Schedule maintenance on Workers Free')}
        {p.maintenance && (
          <>
            <Field
              label="Google identity check"
              options={[14, 30, 60].map((value) => ({ value, label: 'Every ' + value + ' days' }))}
              value={p.interval}
              onChange={(v) => set({ interval: +v })}
            />
            {[
              'Website and database · every 15 minutes',
              'Google discovery service · daily',
              'Retry network failures up to twice',
              'Optional alert webhook · 6-hour cooldown',
            ].map((x) => (
              <div className="row" key={x}>
                <CheckCircle2 />
                {x}
              </div>
            ))}
            <small>
              One-time consent uses a separate Google account without tracker access and the tracker’s
              own OAuth client. Credentials stay in Cloudflare secrets. Revocation or service outages can
              still require intervention.
            </small>
          </>
        )}
        <details className="cardDesigner">
          <summary>Independent uptime alerts</summary>
          <div className="stack">
            <p>
              After deployment, run Monitor-Windows.cmd to create a private Google Apps Script. Authorize
              it once to check hosting, the Worker and the scheduler every 15 minutes. It emails the
              installer after two missed checks and again on recovery.
            </p>
            <small>
              The monitor can read service health only. It never needs student records or the owner’s
              Google password.
            </small>
          </div>
        </details>
        <section className="stack">
          <h3>Free tier estimate</h3>
          {f('warning', 'Usage alert threshold (%)', null, { type: 'number', min: 25, max: 100 })}
          <small>
            After deployment, Health displays recent tracker usage. Cloudflare recovery points and
            attendance schedules use the same trigger even when identity maintenance is off.
          </small>
          {f('attendance', 'Expected students per day', null, { type: 'number', min: 1 })}
          {f('sessionsPerDay', 'Sessions per student per day', null, {
            type: 'number',
            min: 1,
            max: 1440,
          })}
          {estimate ? (
            <div aria-live="polite" className={estimate.high ? 'note warn' : 'note'}>
              <strong>{estimate.scans.toLocaleString()} scans per day</strong>
              <p>
                About {estimate.writes.toLocaleString()} SQL row writes from scans alone. Allow for
                100,000 writes and 100,000 Worker requests daily across the free account.
              </p>
              {estimate.high && (
                <strong>
                  {estimate.exceeded
                    ? 'The estimate reaches or exceeds a free limit. Reduce volume before deployment.'
                    : 'This estimate reaches your warning threshold. Check available capacity before deployment.'}
                </strong>
              )}
            </div>
          ) : (
            <small role="alert">Enter a positive whole number of students and 1–1,440 sessions.</small>
          )}
          <small>
            Plan for 12 writes per scan based on a local test. Any checkout schedule counts two scans per
            session. Extra visits, enrollment, reports, retries and other apps use additional capacity.
            Verify CPU, usage and bandwidth during your pilot.
          </small>
        </section>
      </>
    )
  let error = ''
  try {
    validate(p)
    checkTheme(p)
  } catch (e) {
    error = e.message
  }
  return (
    <>
      <div className={'note ' + (error ? 'warn' : '')}>
        <h3>
          {error ? <AlertTriangle /> : <CheckCircle2 />}
          {error ? 'Review required' : 'Ready to generate'}
        </h3>
        <p>{error || 'Offline configuration checks passed.'}</p>
      </div>
      {[
        [p.school || 'Institution missing', p.owner || 'No owner'],
        [p.type, p.groups.length + ' groups · ' + p.zone],
        [
          p.roles.length + ' staff roles',
          p.roles.filter((r) => r.enabled).length + ' enabled · 1 protected owner',
        ],
        [p.layout, p.buttons + ' buttons · ' + p.nav + ' navigation'],
        ['Maintenance', p.maintenance ? 'Consent required at setup' : 'Off'],
      ].map(([k, v], i) => (
        <button className="review" key={i} onClick={() => set({ step: i })}>
          <div>
            <strong>{k}</strong>
            <small>{v}</small>
          </div>
          <ChevronRight />
        </button>
      ))}
      <button disabled={!!error || busy} className="primary" onClick={exportZip}>
        <Download />
        {busy ? 'Packaging…' : 'Generate tracker ZIP'}
      </button>
      <small>
        Includes the web app, source, private settings, setup assistant, maintenance Worker and
        deployment guide. Share the ZIP only with the deployer. Live sign-in and security checks are
        still required.
      </small>
    </>
  )
}
function checkTheme(p) {
  check(
    layouts.includes(p.layout) &&
      Object.entries(styles).every(([k, v]) => v.includes(p[k])) &&
      Number.isFinite(+p.radius) &&
      /^#[0-9a-f]{6}$/i.test(p.brand),
    'Invalid theme settings.',
  )
  for (let k of ['logo', 'banner'])
    check(!p[k] || /^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(p[k]), 'Invalid image')
}
function Sample({ p, device, rid, exit, large }) {
  const [api, A] = useState(null),
    [err, E] = useState(''),
    box = useRef(null),
    [size, Z] = useState([870, 680])
  useEffect(() => {
    let alive = true,
      previous
    simulate(p, rid)
      .then((fn) => {
        if (alive) {
          previous = fn
          E('')
          A(() => fn)
        } else fn.dispose()
      })
      .catch((e) => {
        if (alive) {
          A(null)
          E(e.message)
        }
      })
    return () => {
      alive = false
      previous?.dispose()
    }
  }, [
    rid,
    p.id,
    p.formula,
    p.annual,
    p.halfDates,
    p.halfEnd,
    p.autoClose,
    p.closeDelay,
    p.qrDays,
    p.roles,
    p.groups,
    p.type,
    p.zone,
    p.checkout,
    p.ownerLabel,
    p.start,
    p.end,
    p.days,
    p.holidays,
    p.grace,
    p.year,
    p.early,
    p.creditEarly,
    p.lateHalf,
    p.creditLate,
    p.creditHalf,
    p.fields,
    p.statuses,
    p.units,
    p.repeat,
    p.excused,
    p.schedules,
    p.minDuration,
  ])
  useEffect(() => {
    let frame = 0
    const ro = new ResizeObserver(([e]) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => Z([e.contentRect.width, e.contentRect.height]))
    })
    ro.observe(box.current)
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
    }
  }, [])
  const w = Math.max(
      1,
      device === 0
        ? large
          ? Math.max(960, size[0])
          : 1000
        : device === 1
          ? 760
          : Math.min(390, size[0]),
    ),
    scale = Math.max(0.01, Math.min(1, size[0] / w))
  return (
    <div ref={box} className="viewport">
      <div
        className="viewportinner"
        style={{
          width: w,
          '--pane-height': size[1] / scale + 'px',
          height: size[1] / scale,
          transform: 'scale(' + scale + ')',
        }}
      >
        {api ? (
          <Tracker p={p} preview api={api} logout={exit} />
        ) : (
          <p>{err || 'Preparing sample data…'}</p>
        )}
      </div>
    </div>
  )
}
const autoDevice = () => (window.innerWidth <= 540 ? 2 : window.innerWidth <= 1130 ? 1 : 0)
function App() {
  const [p, U] = useState(initial),
    [step, S] = useState(0),
    [device, D] = useState(autoDevice),
    [rid, V] = useState('owner'),
    [full, F] = useState(false),
    [msg, M] = useState(''),
    [snapshots, H] = useState([]),
    [projects, J] = useState(null),
    [status, W] = useState('Local draft'),
    [busy, B] = useState(false),
    [loaded, R] = useState(false)
  const deviceChosen = useRef(false)
  useEffect(() => {
    const onResize = () => {
      if (!deviceChosen.current) D(autoDevice())
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const expandButton = useRef(null)
  const lastFocused = useRef(null)
  const wasFull = useRef(false)
  React.useLayoutEffect(() => {
    if (!full) {
      if (wasFull.current && lastFocused.current?.isConnected)
        lastFocused.current.focus({ preventScroll: true })
      wasFull.current = false
      return
    }
    lastFocused.current = document.activeElement
    wasFull.current = true
    expandButton.current?.focus({ preventScroll: true })
    const escape = (e) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        F(false)
      }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [full])
  const timer = useRef(null)
  const notify = (m) => {
    M(m)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => M(''), 4600)
  }
  useEffect(() => {
    get('last')
      .then((k) => (k ? get(k) : null))
      .then((x) => {
        if (x?.data) U({ ...defaults(), ...x.data })
      })
      .catch(() => W('Save project to keep changes'))
      .finally(() => R(true))
  }, [])
  useEffect(() => {
    if (!loaded) return
    W('Saving…')
    const t = setTimeout(async () => {
      try {
        await put(pkey + p.id, { data: p, at: Date.now() })
        await put('last', pkey + p.id)
        W('Saved locally · ' + defaultTime())
      } catch {
        W('Use Save project to keep changes')
      }
    }, 220)
    return () => clearTimeout(t)
  }, [p, loaded])
  useEffect(() => {
    if (rid !== 'owner' && !p.roles.some((r) => r.id === rid && r.enabled)) V('owner')
  }, [p.roles, rid])
  useEffect(() => {
    document.querySelector('.controls')?.scrollTo(0, 0)
    if (window.innerWidth < 861) window.scrollTo(0, 0)
  }, [step])
  function update(o) {
    if (o.step !== undefined) return S(o.step)
    U((x) => ({ ...x, ...o }))
  }
  const preview = (r) => {
    V(r)
    F(true)
  }
  async function openProjects() {
    try {
      await put(pkey + p.id, { data: p, at: Date.now() })
      H((await get(historyKey(p.id))) || [])
      J(
        (await entries())
          .filter(([k]) => k.startsWith(pkey))
          .map(([, v]) => v)
          .sort((a, b) => b.at - a.at),
      )
    } catch {
      J([])
    }
  }
  function load(v) {
    U({ ...defaults(), ...v })
    S(0)
    V('owner')
    J(null)
  }
  async function generate() {
    B(true)
    try {
      await projectZip(p)
      try {
        const key = historyKey(p.id),
          list = (await get(key)) || []
        await put(key, [{ data: p, at: Date.now() }, ...list].slice(0, 5))
      } catch {
        notify('ZIP generated. Local history unavailable. Save your project separately.')
        return
      }
      notify('ZIP generated. Start with START-HERE.html inside the extracted folder.')
    } catch (e) {
      notify(e.message)
    } finally {
      B(false)
    }
  }
  const tools = (
    <div className="row wrap">
      <select aria-label="Preview role" value={rid} onChange={(e) => V(e.target.value)}>
        <option value="owner">{p.ownerLabel}</option>
        {p.roles
          .filter((r) => r.enabled)
          .map((r) => (
            <option value={r.id} key={r.id}>
              {r.name}
            </option>
          ))}
      </select>
      <div className="row device">
        {[Monitor, Tablet, Smartphone].map((Icon, i) => (
          <button
            key={i}
            aria-label={['Desktop', 'Tablet', 'Phone'][i] + ' preview'}
            aria-pressed={device === i}
            className={device === i ? 'chosen' : ''}
            onClick={() => {
              deviceChosen.current = true
              D(i)
            }}
          >
            <Icon />
          </button>
        ))}
      </div>
      <button
        ref={expandButton}
        aria-label={full ? 'Close preview' : 'Expand preview'}
        onClick={() => F(!full)}
      >
        {full ? <ArrowLeft /> : <Expand />}
      </button>
    </div>
  )
  return (
    <div className="builder">
      <header className="top" inert={full}>
        <div className="row">
          <Mark />
          <b>AttendForge</b>
          <span className="sep" />
          <button className="ghost" aria-label="Projects" title="Projects" onClick={openProjects}>
            <Folder /> Projects <ChevronDown />
          </button>
        </div>
        <div className="row">
          <small className="status">
            <HardDrive />
            {status}
          </small>
          <button
            aria-label="Save project"
            onClick={() => save('Project.attendforge', JSON.stringify(p))}
          >
            <Save />
            <span>Save project</span>
          </button>
          <button className="primary" onClick={() => S(5)}>
            <PackageCheck />
            Export
          </button>
        </div>
      </header>
      <div className="workspace">
        <aside className="steps" inert={full}>
          <div>
            <small className="caps">Tracker builder</small>
            <h3>{p.title || 'Untitled project'}</h3>
          </div>
          <Navigation label="Setup steps" selected={step}>
            {steps.map(([label, Icon], i) => (
              <button
                key={label}
                aria-current={step === i ? 'step' : undefined}
                className={step === i ? 'chosen' : ''}
                onClick={() => S(i)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </Navigation>
          <div className="local">
            <span className="dot" /> Offline builder<small>Projects stay on this device.</small>
          </div>
        </aside>
        <section className="wizard" inert={full}>
          <div className="controls">
            <small className="caps">Step {step + 1} of 6</small>
            <h1>{steps[step][0]}</h1>
            <p>{steps[step][2]}</p>
            <div className="stack">
              <Config {...{ p, set: update, preview, step, notify, busy, exportZip: generate }} />
            </div>
          </div>
          <footer className="row between">
            {step ? (
              <button className="ghost" onClick={() => S(step - 1)}>
                <ChevronLeft /> Back
              </button>
            ) : (
              <button className="ghost" onClick={openProjects}>
                <Plus /> New
              </button>
            )}
            {step < 5 ? (
              <button className="primary" onClick={() => S(step + 1)}>
                Continue <ArrowRight />
              </button>
            ) : (
              <button onClick={() => preview(rid)}>
                Test tracker <ArrowUpRight />
              </button>
            )}
          </footer>
        </section>
        <section aria-label="Live preview" className={'studio ' + (full ? 'expanded' : '')}>
          <div className="row between studiobar">
            <strong>
              <span className="dot" />
              Live preview
            </strong>
            {tools}
          </div>
          <div className="stage">
            <div className={'frame dev' + device}>
              <div className="chrome">
                <span />
                <span />
                <span />
                <small>
                  <LockKeyhole /> {p.title || 'Tracker'}
                </small>
              </div>
              <Sample
                key={p.id}
                {...{
                  p,
                  rid,
                  device,
                  large: full,
                  exit: () => {
                    F(false)
                    V('owner')
                    notify('Preview uses fictional staff.')
                  },
                }}
              />
            </div>
          </div>
          <div className="row between legend">
            <small>Interactive sample · no live records</small>
            <button className="ghost" onClick={() => F(!full)}>
              {full ? 'Back to builder' : 'Open preview'} <ArrowUpRight />
            </button>
          </div>
        </section>
      </div>
      {projects && (
        <Modal title="Your projects" close={() => J(null)}>
          <div className="stack">
            <div className="row wrap">
              <button className="primary" onClick={() => load(initial())}>
                <FilePlus /> New project
              </button>
              <label className="btn">
                <Upload /> Import project
                <input
                  type="file"
                  accept=".attendforge,.json"
                  hidden
                  onChange={async (e) => {
                    try {
                      check(e.target.files[0].size < 4000000, 'Project too large')
                      const data = { ...defaults(), ...JSON.parse(await e.target.files[0].text()) }
                      check(
                        data.version === 1 &&
                          typeof data.id === 'string' &&
                          typeof data.title === 'string' &&
                          Array.isArray(data.groups) &&
                          Array.isArray(data.roles),
                        'Invalid project',
                      )
                      check(
                        data.groups.every((g) => typeof g === 'string') &&
                          Array.isArray(data.days) &&
                          Array.isArray(data.fields) &&
                          Array.isArray(data.statuses) &&
                          Array.isArray(data.schedules),
                        'Invalid project',
                      )
                      check(
                        Object.keys(initial()).every(
                          (k) => typeof initial()[k] === typeof data[k] && data[k] !== null,
                        ),
                        'Invalid project fields',
                      )
                      checkTheme(data)
                      verifyPolicy(data)
                      new Intl.DateTimeFormat('en', { timeZone: data.zone })
                      validRoles(data.roles, data.ownerLabel)
                      if (
                        projects.some((x) => x.data.id === data.id) &&
                        !confirm('Replace the local draft with this project?')
                      )
                        return
                      load(data)
                    } catch (e) {
                      alert(e.message)
                    }
                  }}
                />
              </label>
            </div>
            <details className="cardDesigner">
              <summary>Updates & recovery · 0.3.1</summary>
              <div className="stack">
                <p>
                  Open your previous project or import project.attendforge from the private folder.
                  Earlier settings upgrade locally. Keep the same project ID, groups, field names and
                  deployment account. The server preserves the active owner, live roles and attendance.
                </p>
                <small>
                  To publish an update, back up the tracker first. Copy deployment.json from the previous
                  private folder into the new private folder and run Update-Windows.cmd. For older
                  installations use Deploy-Windows.cmd and choose update.
                </small>
                <strong>Last five exports of this project</strong>
                <small>
                  Restoring a draft only changes this browser. Re-export and deploy to update your
                  tracker. Database recovery is separate.
                </small>
                {snapshots.length ? (
                  snapshots.map(({ at, data }) => (
                    <button
                      key={at}
                      className="review"
                      onClick={() => {
                        if (confirm('Replace the current draft with this export?')) load(data)
                      }}
                    >
                      Restore {data.title} · {new Date(at).toLocaleString()}
                    </button>
                  ))
                ) : (
                  <small>No saved exports on this device yet.</small>
                )}
              </div>
            </details>
            {projects.map(({ data, at }) => (
              <div key={data.id} className="row between projectItem">
                <button className="review" onClick={() => load(data)}>
                  <div>
                    <strong>{data.title || 'Untitled'}</strong>
                    <small>{new Date(at).toLocaleString()}</small>
                  </div>
                </button>
                <button
                  aria-label="Duplicate"
                  title="Duplicate project"
                  onClick={() =>
                    load({ ...data, title: data.title + ' copy', id: id(), owner: '', ownerName: '' })
                  }
                >
                  <Copy />
                </button>
                <button
                  aria-label="Delete"
                  title="Delete project"
                  disabled={data.id === p.id}
                  onClick={async () => {
                    if (confirm('Delete this local draft?')) {
                      await del(pkey + data.id)
                      await del(historyKey(data.id))
                      await openProjects()
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
