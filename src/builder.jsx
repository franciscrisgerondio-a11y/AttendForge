import { version as releaseVersion } from '../package.json'
import { useRevisions } from './Library.jsx'
import { starters, Starter, Hours, Checklist } from './Launch.jsx'
import { Drawer, Mode, useMode } from './controls.jsx'
import { askUser } from './ask.js'
import { useCode } from './qr-render.js'
import { Publish, HubPortal } from './hub.jsx'
import { useDirector, Tools, Affected, Comparison, PreviewScene } from './preview-controller.jsx'
import { Studio } from './studio.jsx'
import { defaultStudio, screens, byId } from './themes.js'
import { checkTheme, compile, edit as editTheme } from './theme-engine.js'
import { defaults, verifyPolicy, estimateUsage } from './policy.js'
import { Badge, PolicyEditor } from './design.jsx'
import React, { useMemo, useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Landmark,
  Building2,
  Ticket,
  Trophy,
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
import { normalized, initial, types, validate, validRoles, id, check } from './model.js'
import { Roles, Navigation, Modal, Field, Toggle, Mark, save } from './ui.jsx'
import { Tracker } from './tracker.jsx'
import loadTemplate from 'virtual:bundle'
import { buildLook } from './catalog.js'
import { processImage, projectZip } from './generate.js'
import { simulate } from './preview.js'
const steps = [
  ['Project setup', PanelsTopLeft, 'Name your tracker and choose who owns it.'],
  ['Attendance', CalendarClock, 'Choose a schedule and the rules for each session.'],
  ['Roles & access', Users, 'Design staff roles before generating your tracker.'],
  ['Brand & layout', Palette, 'Make the tracker feel like your institution.'],
  ['Maintenance', Activity, 'Run scheduled checks even when no one visits.'],
  ['Review & export', PackageCheck, 'Check your settings and generate the deployment files.'],
]
const historyKey = (id) => 'attendforge/history/' + id
const pkey = 'attendforge/draft/'
const defaultTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
function ExportReadiness() {
  const [message, update] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    update('Preparing export files…')
    loadTemplate()
      .then(({ saved }) => {
        if (active)
          update(saved ? 'Export files ready offline.' : 'Export files ready for this tab only.')
      })
      .catch((error) => {
        if (active) update(error.message)
      })
    return () => {
      active = false
    }
  }, [attempt])
  return (
    <small role="status">
      {message} {message.includes('retry') && <button onClick={() => retry((n) => n + 1)}>Retry</button>}
    </small>
  )
}

function Config({ director, history, p, set, step, preview, notify, exportZip, busy }) {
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
          {!p.shared && <Starter p={p} update={set} />}
          {f('title', 'Tracker name', null, { maxLength: 70 })}
          {f('school', 'Institution', null, { placeholder: 'e.g. Westbridge Academy', maxLength: 100 })}
          <small>Tracker, institution and full name are optional. Defaults apply if blank.</small>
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
            placeholder: 'name@gmail.com',
          })}
          <small>
            A personal Gmail address works. Only this verified Google account can activate the tracker
            using the private setup code.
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
              scheduleEnabled: !['Event check-in', 'Organization'].includes(type),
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
          label="Groups, sections or subjects (optional)"
          value={p.groups.join('\n') === 'Everyone' ? '' : p.groups.join('\n')}
          rows={3}
          onChange={(v) => set({ groups: v.split('\n') })}
          help="One per line. Staff assignments use these names."
        />
        {p.groups.some((g) => g.trim() && g.trim() !== 'Everyone') && (
          <Field
            label="Default group"
            value={
              p.defaultGroup && normalized(p).groups.includes(p.defaultGroup)
                ? p.defaultGroup
                : normalized(p).groups[0]
            }
            options={[...new Set(normalized(p).groups)].map((g) =>
              g === 'Everyone' ? { label: 'No group', value: g } : g,
            )}
            onChange={(defaultGroup) => set({ defaultGroup })}
          />
        )}
        <Toggle
          value={p.scheduleEnabled !== false}
          onChange={(v) => set({ scheduleEnabled: v, shared: v ? false : p.shared })}
        >
          Use scheduled hours and weekdays
        </Toggle>
        {p.scheduleEnabled !== false && (
          <>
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
          </>
        )}
        <Hours p={p} />
        {t('checkout', 'Require a separate check-out scan')}
        {t('excused', 'Exclude excused absences from rates')}
        <small>
          Open sessions manually or configure recurring sessions below. Closing a session marks remaining
          members absent.
        </small>
        {p.scheduleEnabled !== false && <PolicyEditor p={p} set={set} />}
      </>
    )
  if (step === 2) return <Roles p={p} set={set} preview={preview} />
  if (step === 3) return <Studio {...{ p, set, notify, Sample, history, director }} />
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
              The monitor can read service health only. It never needs member records or the owner’s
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
          {f('attendance', 'Expected members per day', null, { type: 'number', min: 1 })}
          {f('sessionsPerDay', 'Sessions per member per day', null, {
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
            <small role="alert">Enter a positive whole number of members and 1–1,440 sessions.</small>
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
        {error && (
          <button
            onClick={() =>
              set({
                step: /owner|Google|institution/i.test(error)
                  ? 0
                  : /role/i.test(error)
                    ? 2
                    : /brand|color|theme/i.test(error)
                      ? 3
                      : 1,
              })
            }
          >
            Review setting
          </button>
        )}
      </div>
      {[
        [normalized(p).school, p.owner || 'No owner'],
        [
          p.type,
          normalized(p).groups.join() === 'Everyone'
            ? p.zone
            : normalized(p).groups.length +
              (normalized(p).groups.length === 1 ? ' group · ' : ' groups · ') +
              p.zone,
        ],
        [
          p.roles.length + ' staff roles',
          p.roles.filter((r) => r.enabled).length + ' enabled · 1 protected owner',
        ],
        [p.layout + ' · ' + p.mode, p.buttons + ' buttons · ' + p.nav + ' navigation'],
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
      {window.afHosted && <Publish project={p} />}
      {window.afHosted && <ExportReadiness />}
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
function Sample({ p, device, rid, exit, large, d, fixed }) {
  const previewProject = useMemo(
    () => ({
      ...p,
      appearance: compile(p),
      alternate: compile({ ...p, mode: p.mode === 'Dark' ? 'Light' : 'Dark' }),
    }),
    [p],
  )
  const [api, A] = useState(null),
    [err, E] = useState(''),
    box = useRef(null),
    [size, Z] = useState([870, 680])
  useEffect(() => {
    let alive = true,
      previous
    simulate(normalized(p), rid)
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
          ? Math.max(1080, size[0])
          : 1080
        : device === 1
          ? 760
          : fixed
            ? 390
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
          <PreviewScene p={previewProject} d={d} api={api} exit={exit} />
        ) : (
          <p>{err || 'Preparing sample data…'}</p>
        )}
      </div>
    </div>
  )
}
const autoDevice = () => (window.innerWidth <= 540 ? 2 : window.innerWidth <= 1130 ? 1 : 0)
function App({ home, shared }) {
  useEffect(() => {
    if (window.afHosted) loadTemplate().catch(() => {}) // Review & export offers retry.
  }, [])
  const edits = useRef({ past: [], future: [] })
  const [p, U] = useState(() => shared || { ...initial(), studio: defaultStudio() }),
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
  const [drawer, setDrawer] = useState(false)
  useEffect(() => {
    if (!full) setDrawer(false)
  }, [full])
  const director = useDirector(p, step, rid)
  director.device = (v) => {
    deviceChosen.current = true
    D(['Desktop', 'Tablet', 'Phone'].indexOf(v))
  }
  const comparing =
    step === 3 && ['Multi-device', 'Affected screens', 'Before and after'].includes(director.mode)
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
      if (wasFull.current) window.dispatchEvent(new Event('af-stop-camera'))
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
    if (shared) {
      R(true)
      return
    }
    get('last')
      .then((k) => (k ? get(k) : null))
      .then((x) => {
        if (x?.data) {
          const draft = { ...defaults(), studio: defaultStudio(), ...x.data }
          checkTheme(draft)
          U(draft)
        }
      })
      .catch(() => W('Save project to keep changes'))
      .finally(() => R(true))
  }, [])
  useEffect(() => {
    if (!loaded || shared) return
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
    edits.current = { past: [], future: [] }
    U({ ...defaults(), studio: defaultStudio(), ...v })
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
          <Drawer mode="Light" label="Setup menu" title="Tracker builder">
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
          </Drawer>
          <button aria-label="Back to home" className="ghost" onClick={home}>
            <ArrowLeft />
          </button>
          <button className="afHomeLink" aria-label="AttendForge home" onClick={home}>
            <Mark />
            <b>AttendForge</b>
          </button>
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
        <section className={full && drawer ? 'wizard editingDrawer' : 'wizard'} inert={full && !drawer}>
          {full && drawer && (
            <button className="drawerClose" onClick={() => setDrawer(false)}>
              Hide editing panel
            </button>
          )}
          <div className="controls">
            <small className="caps">Step {step + 1} of 6</small>
            <h1>{steps[step][0]}</h1>
            <p>{steps[step][2]}</p>
            <div className="stack">
              <Config
                {...{
                  director,
                  history: edits.current,
                  p,
                  set: update,
                  preview,
                  step,
                  notify,
                  busy,
                  exportZip: generate,
                }}
              />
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
            {step === 3 && (
              <button className="previewMobile" onClick={() => F(true)}>
                Preview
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
            {full && step === 3 && !drawer && (
              <button className="previewMobile" onClick={() => setDrawer(true)}>
                Edit design
              </button>
            )}
            {tools}
          </div>
          {step === 3 && <Tools d={director} />}
          <div className="stage">
            {comparing ? (
              <Comparison
                Sample={Sample}
                p={p}
                rid={rid}
                d={director}
                device={device}
                exit={() => F(false)}
              />
            ) : (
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
                  d={step === 3 ? director : undefined}
                  key={p.id + rid}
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
            )}
          </div>
          {step === 3 && <Affected d={director} />}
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
                      check(e.target.files[0].size < 8000000, 'Project too large')
                      const data = {
                        ...defaults(),
                        studio: defaultStudio(),
                        ...JSON.parse(await e.target.files[0].text()),
                      }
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
                      verifyPolicy(normalized(data))
                      new Intl.DateTimeFormat('en', { timeZone: data.zone })
                      validRoles(data.roles, data.ownerLabel)
                      if (
                        projects.some((x) => x.data.id === data.id) &&
                        !(await askUser.confirm('Replace the local draft with this project?'))
                      )
                        return
                      load(data)
                    } catch (e) {
                      await askUser.alert(e.message)
                    }
                  }}
                />
              </label>
            </div>
            <details className="cardDesigner">
              <summary>Updates & recovery · {releaseVersion}</summary>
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
                      onClick={async () => {
                        if (await askUser.confirm('Replace the current draft with this export?'))
                          load(data)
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
                    if (await askUser.confirm('Delete this local draft?')) {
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

import { QuickBoard, QuickApp, CameraTest } from './quick.jsx'
import { quickPackage } from './quick-package.js'
import { blank } from './quick-store.js'
import { participant, mark } from './quick-data.js'
import { snapshot } from './themes.js'
const workTools = {
  Easy: PanelsTopLeft,
  Brand: Palette,
  Media: ImagePlus,
  Components: Settings2,
  Layout: Settings2,
  Screens: Monitor,
  Motion: Activity,
  'QR cards': ScanLine,
  Saved: Folder,
  More: Settings2,
}
function LocalDesign({ doc, shared, cancel, commit }) {
  const [selected, onSelect] = useState(''),
    [point, aim] = useState(false)
  const [section, pick] = useState('Easy'),
    [device, resize] = useState(() => (innerWidth < 661 ? 2 : innerWidth < 1050 ? 1 : 0))
  const [saving, saveBusy] = useState(false),
    [zoom, expand] = useState(false)
  const panel = useRef(null),
    root = useRef(null)
  const [rail, setRail] = useState(false)
  const [inspector, setInspector] = useState(true)
  const [wide, setWide] = useState(382)
  const [scale, setScale] = useState(100)
  const [split, setSplit] = useState(54)
  const [before, compare] = useState(false)
  const selectTab = (k) => {
    compare(false)
    aim(false)
    setSplit((v) => Math.min(54, v))
    setInspector(true)
    pick(k)
    if (panel.current) panel.current.scrollTop = 0
  }
  useEffect(() => {
    root.current
      ?.querySelector('.editGroups [aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [section])
  useEffect(() => {
    const other = [...root.current.parentElement.children].filter((x) => x !== root.current && !x.inert)
    other.forEach((x) => (x.inert = true))
    return () => other.forEach((x) => (x.inert = false))
  }, [])
  const choices = shared
    ? screens.filter((k) => !['Activation', 'Sign in', 'Loading', 'Error'].includes(k))
    : ['Scanner', 'Students', 'Reports', 'Settings']
  doc ??= {
    uid: shared.id,
    design: snapshot(shared),
    options: { title: shared.title, zone: shared.zone },
  }

  const [p, set] = useState(() => ({
    ...initial(),
    studio: defaultStudio(),
    ...doc.design,
    ...(shared
      ? {
          groups: shared.groups || ['Everyone'],
          shared: shared.shared,
          type: shared.type,
          zone: shared.zone,
          scheduleEnabled: !shared.shared,
          roles: shared.roles,
        }
      : {}),
    id: doc.uid,
    school: shared?.school || doc.options.title,
    title: doc.options.title,
  }))
  const history = useRef({ past: [], future: [] })
  const director = useDirector(p, 3, 'owner')
  director.device = (v) => resize(Math.max(0, ['Desktop', 'Tablet', 'Phone'].indexOf(v)))
  if (shared && !choices.includes(director.view)) director.view = 'Overview'
  if (!shared && !director.serial) director.view = 'Scanner'
  const original = useRef(p)
  const dirty = useMemo(
    () => JSON.stringify(snapshot(original.current)) !== JSON.stringify(snapshot(p)),
    [p],
  )
  const shown = before ? original.current : p
  const leave = async () => {
    if (!dirty || (await askUser.confirm('Discard your unapplied design changes?'))) cancel()
  }
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const actual = director.view
  const cardSample = useCode(
    section === 'QR cards' ? 'AF1-00000000-0000-0000-0000-000000000000' : null,
    p.card,
    p.logo,
  )
  const cardTheme = useMemo(() => (cardSample ? compile(p) : null), [p, cardSample])

  const [notice, notify] = useState('')
  useRevisions(doc.uid, p, dirty, notify)
  const [demo, D] = useState(() => {
    const person = participant({ id: 'P-101', name: 'Mia Santos' })
    return mark(
      { ...blank(), options: doc.options, people: [person, participant({ name: 'Alex Reyes' })] },
      person,
    )
  })
  const page =
    { Scanner: 0, 'Offline scanner': 0, Students: 1, Reports: 2, Settings: 3, Overview: 2 }[
      director.view
    ] ?? 0
  const [tab, T] = useState(0)
  useEffect(() => {
    if (director.serial) T(page)
  }, [page, director.serial])
  return (
    <div
      ref={root}
      data-rail={rail}
      data-panel={inspector}
      style={{ '--canvas-size': split + '%', '--panelSize': wide + 'px', '--designZoom': scale / 100 }}
      data-tone={p.mode}
      className={'qDesign editor11' + (zoom ? ' zoom11' : '')}
    >
      <header className="editTop">
        <button
          className="deskOnly"
          aria-label="Compact tool rail"
          aria-pressed={rail}
          onClick={() => setRail(!rail)}
        >
          <Layers />
        </button>
        <Drawer mode={p.mode} label="Design menu" title={'Design Studio'}>
          {Object.keys(workTools).map((k) => (
            <button key={k} onClick={() => selectTab(k)} aria-pressed={section === k}>
              {k === 'Easy' ? 'Design' : k}
            </button>
          ))}
        </Drawer>
        <div>
          {p.logo ? <img className="studioLogo" width="32" height="32" src={p.logo} alt="" /> : <Mark />}
          <strong>Design Studio</strong>
          <small>{p.title}</small>
        </div>
        <button disabled={saving} onClick={leave}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={saving}
          onClick={async () => {
            saveBusy(true)
            notify('')
            try {
              await commit(snapshot(p))
            } catch (e) {
              notify(e.message)
            } finally {
              saveBusy(false)
            }
          }}
        >
          {saving ? 'Saving…' : 'Apply design'}
        </button>
      </header>
      <div className="editSide">
        <input
          className="inspectorSize"
          type="range"
          aria-label="Inspector width"
          min="340"
          max="520"
          step="10"
          value={wide}
          onChange={(e) => setWide(Number(e.target.value))}
        />
        <div
          className="splitTools"
          onPointerDown={(e) => {
            if (e.target !== e.currentTarget) return
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId) && e.target === e.currentTarget)
              setSplit(Math.min(72, Math.max(28, Math.round(((e.clientY - 56) / innerHeight) * 100))))
          }}
        >
          <button
            aria-label="More editing space"
            disabled={split <= 28}
            onClick={() => setSplit(Math.max(28, split - 13))}
          >
            −
          </button>
          <input
            type="range"
            aria-label="Preview height"
            min={28}
            max={72}
            value={split}
            aria-valuetext={split + ' percent'}
            onChange={(e) => setSplit(+e.target.value)}
          />
          <button
            aria-label="More preview space"
            disabled={split >= 72}
            onClick={() => setSplit(Math.min(72, split + 13))}
          >
            +
          </button>
        </div>
        <nav className="editGroups" aria-label="Design categories">
          {Object.entries(workTools).map(([k, Icon]) => (
            <button
              key={k}
              aria-label={k === 'Easy' ? 'Design' : k}
              title={k === 'Easy' ? 'Design' : k}
              onClick={() => selectTab(k)}
              aria-pressed={section === k}
            >
              <Icon aria-hidden="true" />
              <span>{k === 'Easy' ? 'Design' : k}</span>
            </button>
          ))}
        </nav>
        {notice && (
          <button className="note warn studioNotice" onClick={() => notify('')}>
            <span role="alert">{notice}</span> ×
          </button>
        )}
        <div className="controls" ref={panel}>
          <Studio
            p={p}
            set={(diff) => {
              compare(false)
              set((old) => ({ ...old, ...diff }))
            }}
            notify={notify}
            history={history.current}
            tab={section}
            selected={selected}
            onSelect={onSelect}
            selectTab={selectTab}
            choices={choices}
            Sample={Sample}
            director={director}
          />
        </div>
      </div>
      <div className="quickPreview" role="region" aria-label="Live preview">
        <div className="canvasStatus">
          <b>{p.title}</b>
          <span role="status">
            {point ? 'Tap a part to edit' : before ? 'Original' : dirty ? 'Unsaved' : 'Sample data'}
          </span>
          {dirty && !cardSample && (
            <button
              aria-pressed={before}
              onClick={() => {
                aim(false)
                compare(!before)
              }}
            >
              {before ? 'Show edits' : 'Compare original'}
            </button>
          )}
        </div>
        <div className="previewTools">
          <strong>Live preview</strong>
          <select
            className="deskOnly canvasScale"
            aria-label="Canvas zoom"
            value={scale}
            onChange={(e) => setScale(+e.target.value)}
          >
            {[60, 75, 85, 100, 115, 125].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
          {!zoom && (
            <button
              className="deskOnly"
              aria-label="Toggle inspector"
              aria-pressed={inspector}
              onClick={() => setInspector(!inspector)}
            >
              <PanelsTopLeft />
            </button>
          )}
          {!cardSample && (
            <button
              className="pickTool"
              aria-pressed={point}
              title="Pick a part in the preview"
              onClick={() => {
                compare(false)
                aim(!point)
              }}
            >
              {point ? 'Picking' : 'Pick'}
            </button>
          )}
          {cardSample ? (
            <small>Printed card</small>
          ) : shared ? (
            <select
              aria-label="Preview screen"
              value={actual}
              onChange={(e) => director.show(e.target.value)}
            >
              {choices.map((x) => (
                <option key={x} value={x}>
                  {x === 'Students' ? 'Members' : x}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Quick preview screen"
              value={tab}
              onChange={(e) => {
                T(+e.target.value)
                director.show(choices[+e.target.value])
              }}
            >
              {['Scan', 'Members', 'Records', 'Settings'].map((x, i) => (
                <option value={i} key={i}>
                  {x}
                </option>
              ))}
            </select>
          )}
          {!cardSample &&
            shared &&
            [Monitor, Tablet, Smartphone].map((Icon, i) => (
              <button
                key={i}
                aria-label={['Desktop', 'Tablet', 'Phone'][i] + ' preview'}
                aria-pressed={device === i}
                onClick={() => resize(i)}
              >
                <Icon />
              </button>
            ))}
          <button
            title={zoom ? 'Return to editor' : 'Expand preview'}
            aria-label={zoom ? 'Return to editor' : 'Expand preview'}
            aria-pressed={zoom}
            onClick={() => expand(!zoom)}
          >
            <Expand />
          </button>
        </div>
        <div
          className={'previewFrame' + (shared ? ' dev' + device : '')}
          data-device={shared ? device : 0}
          data-pick={point ? 'on' : undefined}
          onClickCapture={(ev) => {
            if (!point || cardSample) return
            ev.preventDefault()
            ev.stopPropagation()
            const matches = [
              ['.org', 'Logo'],
              ['.banner,.motionBanner', 'Banner'],
              ['nav', 'Navigation'],
              ['button,.btn', 'Buttons'],
              ['input,select,textarea,label', 'Forms'],
              ['table', 'Tables'],
              ['.chart', 'Charts'],
              ['.note', 'Notifications'],
              ['.scanWindow,video', 'Scanner'],
              ['.card', 'Cards'],
              ['h1', 'Page'],
            ]
            const channel = matches.find(([sel]) => ev.target.closest(sel))?.[1] || 'Background'
            aim(false)
            if (channel === 'Banner' || channel === 'Logo') {
              selectTab(channel === 'Banner' && p.studio.easy?.film ? 'Media' : 'Brand')
              return
            }
            onSelect(channel)
            selectTab(
              ['Cards', 'Charts', 'Navigation', 'Scanner', 'Buttons', 'Forms', 'Tables'].includes(
                channel,
              )
                ? 'Components'
                : 'Easy',
            )
          }}
        >
          {cardSample ? (
            <div className="qrCanvas" style={(cardTheme?.screens?.Students || cardTheme?.base)?.vars}>
              <Badge
                p={p}
                record={{ id: 'S-101', name: 'Mia Santos', g: p.groups[0], url: cardSample }}
              />
            </div>
          ) : shared ? (
            <Sample
              p={shown}
              device={device}
              rid="owner"
              large
              d={director}
              exit={() => director.show('Scanner')}
            />
          ) : (
            <QuickBoard
              key={tab}
              preview
              start={tab}
              doc={{ ...demo, design: snapshot(shown) }}
              replay={director.replay}
              replayKind={director.replayKind}
              run={async (fn, fail) => {
                try {
                  await fn()
                } catch (e) {
                  fail?.(e)
                }
              }}
              change={async (fn) => {
                const next = fn(demo)
                D(next)
                return next
              }}
              lock={() => notify('Set your lock in the actual tracker.')}
            />
          )}
        </div>
        <small className="previewLabel">Sample data only · Changes appear here as you edit</small>
      </div>
    </div>
  )
}
function GuidedSetup({ doc, p, name, N, update, close, slug, Slug, children }) {
  const [step, setStep] = useState(0),
    [back, setBack] = useState(0),
    [editing, editingSet] = useState(false)
  const [studio, openStudio] = useState(false),
    [choice, choose] = useState(-1),
    [phone, device] = useState(innerWidth < 660)
  const [error, fail] = useState(''),
    [busy, working] = useState(false),
    [changed, dirty] = useState(false)
  const [publishSlot, slot] = useState(null)
  const [open, expand] = useState(innerWidth > 660),
    [reverse, direction] = useState(false)
  const pane = useRef(),
    heading = useRef(),
    manualName = useRef(false),
    lock = useRef(false)
  const steps = ['Basics', 'Design', 'Groups & access', 'Review']
  const groups = doc ? ['Everyone', ...(doc.groups || []).filter((g) => g !== 'Everyone')] : p.groups
  const roles = p.roles.filter((r) => r.enabled)
  const patch = (diff) => {
    dirty(true)
    fail('')
    update(diff)
  }
  const paint = (diff) => patch(snapshot(editTheme(p, diff)))
  useEffect(() => {
    const viewport = window.visualViewport
    const dialog = pane.current?.closest('dialog')
    if (!viewport || !dialog) return
    const size = () => {
      dialog.style.setProperty('--keyboard-height', viewport.height + 'px')
      dialog.style.setProperty('--keyboard-top', viewport.offsetTop + 'px')
    }
    size()
    viewport.addEventListener('resize', size)
    viewport.addEventListener('scroll', size)
    return () => {
      viewport.removeEventListener('resize', size)
      viewport.removeEventListener('scroll', size)
    }
  }, [studio])
  const discard = async () => {
    if (
      !busy &&
      (!changed || (await askUser.confirm('Discard this tracker draft and all setup changes?')))
    )
      close()
  }
  useEffect(() => {
    if (!changed || busy) return
    const guard = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [changed, busy])
  React.useLayoutEffect(() => {
    if (!studio && pane.current) {
      pane.current.scrollTop = 0
      heading.current.focus({ preventScroll: true })
    }
  }, [step, studio])
  function invalid(text, selector) {
    fail(text)
    requestAnimationFrame(() => {
      const field = pane.current?.querySelector(selector)
      if (field?.tagName === 'SUMMARY') field.parentElement.open = true
      field?.focus()
      field?.scrollIntoView({ block: 'center' })
    })
  }
  function move(next, quick = false) {
    if (busy) return
    if (next > step || next === 3) {
      if (step === 0 && !name.trim()) return invalid('Enter a tracker name.', '#afName')
      if (step === 2 || next === 3) {
        try {
          validRoles(p.roles, p.ownerLabel)
        } catch (e) {
          setStep(2)
          return invalid(e.message, '.afPermissions summary')
        }
      }
      if ((step === 2 || next === 3) && !doc) {
        const trimmed = groups.map((g) => g.trim())
        const bad = trimmed.findIndex((g, i) => !g || trimmed.indexOf(g) !== i)
        if (bad >= 0) setStep(2)
        if (bad >= 0)
          return invalid(
            'Enter a different name for each group, or remove the empty row.',
            '#group' + bad,
          )
      }
    }
    if (next === 3) {
      if (!editing) setBack(quick ? 0 : 2)
      editingSet(false)
    }
    direction(next < step)
    fail('')
    setStep(next)
  }
  const design = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    working(true)
    try {
      const image = await processImage(file, false)
      check(image.data.length < 1500000, 'Choose a smaller image.')
      paint({ logo: image.data, easy: { ...p.studio.easy, gif: '', strip: '' } })
    } catch (err) {
      fail(err.message)
    } finally {
      working(false)
    }
  }
  function groupChange(next) {
    const def = groups.findIndex((g) => g.trim() === p.defaultGroup)
    patch({ groups: next, defaultGroup: next[def]?.trim() || 'Everyone' })
  }
  if (studio)
    return (
      <LocalDesign
        shared={p}
        cancel={() => openStudio(false)}
        commit={async (diff) => {
          patch(diff)
          openStudio(false)
        }}
      />
    )
  const summary = [
    ['Tracker', p.title + ' · All-day check-in', 0],
    ['Design', (byId(p.studio.id)?.name || p.layout) + ' · ' + p.layout + ' · ' + p.mode, 1],
    [
      'Groups',
      groups.join(', ') + ' · Default group is ' + (doc?.defaultGroup || p.defaultGroup || 'Everyone'),
      2,
    ],
    ['Staff roles', roles.map((r) => r.name).join(', ') || 'Owner only', 2],
    [
      'Roster',
      doc
        ? doc.people.length + ' members · ' + doc.records.length + ' scans'
        : 'No members yet. Add or import them after publishing.',
      null,
    ],
  ]
  return (
    <Modal title="Create a shared tracker" variant="afSetup" close={discard}>
      <ol aria-label="Setup progress" className="afSteps">
        {steps.map((s, i) => (
          <li key={s} aria-current={step === i ? 'step' : undefined} data-done={step > i}>
            <b>{step > i ? <Check /> : i + 1}</b>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <div className="afPane" ref={pane}>
        <fieldset disabled={busy} className="afContent" data-back={reverse} key={step}>
          <h3 tabIndex={-1} ref={heading} aria-describedby={error ? 'afSetupError' : undefined}>
            {['Name your tracker', 'Make it yours', 'Groups and access', 'Review your tracker'][step]}
          </h3>
          {step === 0 && (
            <>
              <p>
                Share daily check-ins across devices. A personal Google account works. Participants need
                no account to check in.
              </p>
              <Field
                id="afName"
                label="Tracker name"
                maxLength={70}
                value={name}
                onChange={(v) => {
                  manualName.current = true
                  N(v)
                  dirty(true)
                  fail('')
                }}
              />
              {doc ? (
                <p className="note">
                  Keep your Quick Attendance design and copy {doc.people.length} members and{' '}
                  {doc.records.length} scans. Your local copy stays on this device.
                </p>
              ) : (
                <>
                  <h4>
                    Starting look <small> · Optional</small>
                  </h4>
                  <div className="afLooks">
                    {starters.map(([label, t], i) => {
                      const Icon = [School, Landmark, Building2, Ticket, Users, Trophy][i]
                      return (
                        <button
                          key={label}
                          aria-pressed={choice === i}
                          style={{ '--hue': [218, 258, 171, 20, 119, 332][i] }}
                          onClick={() => {
                            choose(i)
                            patch(snapshot(buildLook(p, t)))
                            if (!manualName.current)
                              N(
                                [
                                  'Class attendance',
                                  'Course attendance',
                                  'Team attendance',
                                  'Event check-in',
                                  'Community attendance',
                                  'Club attendance',
                                ][i],
                              )
                          }}
                        >
                          <span className="afArt">
                            <Icon />
                          </span>
                          <span>
                            {label}
                            {choice === i && <Check />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
              <div className="afHours">
                <CalendarClock /> All-day check-in · Every day · No late cutoff
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <p>Use your organization’s colors or fine-tune the full design in Design Studio.</p>
              <div className="afSplit">
                <div className="stack">
                  {p.logo && (
                    <div className="row">
                      <img src={p.logo} width="52" alt="Tracker logo" />
                      <button onClick={() => paint({ logo: '' })}>Remove logo</button>
                    </div>
                  )}
                  <label className="field">
                    Upload logo
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={design} />
                  </label>
                  <Field
                    label="Brand color"
                    type="color"
                    value={p.brand}
                    onChange={(brand) => paint({ brand })}
                  />
                  <Field
                    label="Appearance"
                    value={p.mode}
                    options={['Light', 'Dark']}
                    onChange={(mode) => paint({ mode })}
                  />
                  <button onClick={() => openStudio(true)}>
                    <Palette />
                    Brand & layout
                  </button>
                </div>
                <div className="afCanvas">
                  <button className="afReveal" aria-expanded={open} onClick={() => expand(!open)}>
                    {open ? 'Hide' : 'Show'} live preview
                  </button>
                  {open && (
                    <>
                      <div className="row wrap">
                        <button aria-pressed={!phone} onClick={() => device(false)}>
                          <Monitor />
                          Desktop
                        </button>
                        <button aria-pressed={phone} onClick={() => device(true)}>
                          <Smartphone />
                          Mobile
                        </button>
                      </div>
                      <div className="afSample" data-phone={phone} inert>
                        <Sample p={p} rid="owner" device={phone ? 2 : 0} fixed exit={() => {}} />
                      </div>
                      <small>Live preview · Sample data only</small>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <p>You own this tracker. Staff can join by invitation after you publish.</p>
              <div className="afSplit">
                <div className="stack">
                  <h4>Member groups</h4>
                  {doc ? (
                    <p>{groups.join(', ')}. Quick Attendance groups transfer with your roster.</p>
                  ) : (
                    <>
                      <small>Everyone is always available.</small>
                      {groups.slice(1).map((g, i) => (
                        <div className="row afGroup" key={i}>
                          <input
                            maxLength={80}
                            id={'group' + (i + 1)}
                            aria-label={'Group ' + (i + 1)}
                            placeholder="Group name"
                            value={g}
                            onChange={(e) =>
                              groupChange(groups.map((v, j) => (j === i + 1 ? e.target.value : v)))
                            }
                          />
                          <button
                            aria-label={'Remove group ' + (i + 1)}
                            onClick={() => groupChange(groups.filter((_, j) => j !== i + 1))}
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ))}
                      <button
                        disabled={groups.length >= 120}
                        onClick={() => {
                          groupChange([...groups, ''])
                          requestAnimationFrame(() =>
                            pane.current?.querySelector('#group' + groups.length)?.focus(),
                          )
                        }}
                      >
                        <Plus />
                        Add group
                      </button>
                      <Field
                        label="Default group"
                        value={p.defaultGroup || 'Everyone'}
                        options={[...new Set(groups.map((g) => g.trim()).filter(Boolean))]}
                        onChange={(defaultGroup) => patch({ defaultGroup })}
                      />
                    </>
                  )}
                </div>
                <div>
                  <h4>Staff roles</h4>
                  {roles.map((r) => (
                    <div className="afRole" key={r.id}>
                      <strong>{r.name}</strong>
                      <small>
                        {[
                          r.perm.includes('scan') && 'Scan passes',
                          r.perm.includes('roster') && 'Manage members',
                          r.perm.includes('sessions') && 'Run sessions',
                          r.perm.includes('records') && 'View records',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'See custom permissions'}
                      </small>
                    </div>
                  ))}
                </div>
              </div>
              <details className="afPermissions" onCancel={(e) => e.stopPropagation()}>
                <summary>Customize staff roles</summary>
                <Roles p={p} set={patch} />
              </details>
            </>
          )}
          {step === 3 && (
            <>
              {summary.map(([label, v, i]) => (
                <div key={label} className="afReview">
                  <div>
                    <strong>{label}</strong>
                    <div>{v}</div>
                  </div>
                  {i !== null && (
                    <button
                      aria-label={'Edit ' + label}
                      onClick={() => {
                        editingSet(true)
                        move(i)
                      }}
                    >
                      Edit
                    </button>
                  )}
                </div>
              ))}
              <Publish
                project={{ ...p, owner: '' }}
                doc={doc}
                address={slug}
                setAddress={(v) => {
                  Slug(v)
                  dirty(true)
                }}
                wizard={{ working, lock, publishSlot }}
              />
            </>
          )}
          {(step === 0 || step === 3) && children}
        </fieldset>
        {error && (
          <div id="afSetupError" role="alert" className="note warn">
            {error}
          </div>
        )}
      </div>
      <div className="afSetupActions">
        {step > 0 && (
          <button disabled={busy} onClick={() => move(step === 3 ? back : step - 1)}>
            <ChevronLeft />
            Back
          </button>
        )}
        {step === 0 && !editing && <button onClick={() => move(3, true)}>Use defaults & review</button>}
        {step > 0 && step < 3 && !editing && (
          <button disabled={busy} onClick={() => move(step + 1)}>
            Skip
          </button>
        )}
        {step === 3 ? (
          <span key="publish" ref={slot} />
        ) : (
          <button disabled={busy} className="primary" onClick={() => move(editing ? 3 : step + 1)}>
            {editing ? 'Return to review' : 'Continue'}
            <ArrowRight />
          </button>
        )}
      </div>
    </Modal>
  )
}

function SharedSetup({ doc, close, more }) {
  const [custom, adjust] = useState({})
  const [slug, Slug] = useState('')
  const update = (diff) => adjust((prev) => ({ ...prev, ...diff }))
  const [owner, set] = useState(''),
    [name, N] = useState(doc?.options.title || 'Shared attendance'),
    [busy, B] = useState(false),
    [msg, M] = useState('')
  const project = useMemo(
    () => ({
      ...initial(),
      studio: defaultStudio(),
      ...doc?.design,
      zone: doc?.options.zone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      shared: true,
      maintenance: false,
      type: 'Event check-in',
      groups: ['Everyone'],
      scheduleEnabled: false,
    }),
    [doc],
  )
  const p = {
    ...project,
    ...custom,
    title: name.trim() || 'Shared attendance',
    school: name.trim() || 'Shared attendance',
    owner: owner.trim(),
  }
  const developer = (
    <details
      open={!window.afHosted}
      onToggle={(e) => {
        if (window.afHosted && e.currentTarget.open) loadTemplate().catch(() => {})
      }}
    >
      <summary>Developer settings</summary>
      <div className="stack">
        <p>Deploy this tracker separately on your own account. These steps are optional.</p>
        {window.afHosted && (
          <a href="/guide.html#single" target="_blank" rel="noopener">
            Self-hosting guide
          </a>
        )}
        <Field
          label="Owner Google account"
          type="email"
          placeholder="Personal Gmail is welcome"
          value={owner}
          onChange={set}
        />
        <small>
          Optional groups · automatic daily check-in · no schedule. Optional staff roles and branding are
          available in the builder.
        </small>
        {doc && (
          <p className="note">
            First save a private Quick backup. After deployment, open Members and choose Import Quick
            backup to move your roster and scan history. This device keeps its own copy.
          </p>
        )}
        {msg && <p role="status">{msg}</p>}
        <button
          className="primary"
          disabled={busy}
          onClick={async () => {
            B(true)
            try {
              await projectZip(p)
              M('Ready. Extract the ZIP and open START-HERE.html.')
            } catch (e) {
              M(e.message)
            } finally {
              B(false)
            }
          }}
        >
          {busy ? 'Packaging…' : 'Download deployment ZIP'}
        </button>
        <button onClick={() => more(p)}>Customize roles and design</button>
      </div>
    </details>
  )
  if (window.afHosted)
    return <GuidedSetup {...{ doc, p, name, N, update, close, slug, Slug }}>{developer}</GuidedSetup>
  return (
    <Modal title="Shared attendance" close={close}>
      <div className="launchStep">1 · Name and style</div>
      <div className="stack">
        <p>
          Share daily check-ins across devices. A personal Google account works. Participants need no
          accounts.
        </p>
        <Field label="Tracker name" maxLength={70} value={name} onChange={N} />
        {!doc && <Starter p={p} update={update} shared />}
        <Hours p={p} />
        <div className="launchStep">2 · People and access</div>
        {!doc && (
          <details>
            <summary>Groups (optional)</summary>
            <div className="stack">
              <Field
                label="Group names"
                rows={3}
                help="One per line. You can also create groups later under Members."
                value={p.groups.join('\n') === 'Everyone' ? '' : p.groups.join('\n')}
                onChange={(v) => update({ groups: v.split('\n') })}
              />
              <Field
                label="Default group"
                options={[...new Set(normalized(p).groups)].map((g) =>
                  g === 'Everyone' ? { value: g, label: 'No group' } : g,
                )}
                value={normalized(p).groups.includes(p.defaultGroup) ? p.defaultGroup : 'Everyone'}
                onChange={(defaultGroup) => update({ defaultGroup })}
              />
            </div>
          </details>
        )}
        <div className="launchStep">3 · Review and share</div>
        <Checklist p={p} doc={doc} />
        <Publish project={{ ...p, owner: '' }} doc={doc} address={slug} setAddress={Slug} />
        {developer}
      </div>
    </Modal>
  )
}
function Root() {
  const [route, set] = useState(location.hash),
    [share, S] = useState(null),
    [config, C] = useState(null)
  useEffect(() => {
    const route = () => {
      S(null)
      set(location.hash)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', route)
    return () => removeEventListener('hashchange', route)
  }, [])
  if (
    window.afHosted &&
    (route === '' || route === '#shared' || route.startsWith('#t=') || route.startsWith('#guest='))
  )
    return (
      <>
        <HubPortal Editor={LocalDesign} key={route} hash={route} create={() => S({})} />
        {share && (
          <SharedSetup
            close={() => S(null)}
            more={(p) => {
              C(p)
              S(null)
              location.hash = 'advanced'
            }}
          />
        )}
      </>
    )
  if (route === '#advanced')
    return (
      <App
        shared={config}
        home={() => {
          C(null)
          location.hash = window.afHosted ? 'shared' : ''
        }}
      />
    )
  return (
    <>
      <QuickApp
        advanced={() => {
          C(null)
          location.hash = 'advanced'
        }}
        shared={(d) => S({ doc: d })}
        pack={window.afHosted ? null : quickPackage}
        customize={(doc, cancel, commit) => <LocalDesign {...{ doc, cancel, commit }} />}
      />
      {share && (
        <SharedSetup
          doc={share.doc}
          close={() => S(null)}
          more={(p) => {
            C(p)
            S(null)
            location.hash = 'advanced'
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<Root />)
