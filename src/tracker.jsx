import { Ellipsis, Check, X } from 'lucide-react'
import { ShareQR } from './ShareQR.jsx'
import { ScanResult } from './scanner.jsx'
import { scanCue, scanFailure, scanOutcome } from './scan-feedback.js'
import { SharePass } from './pass-portal.jsx'
import { validAddress } from './recipient.js'
import { TrendChart } from './TrendChart.jsx'
import { Emblem, Reel } from './Reel.jsx'
import { GroupAssignment } from './GroupAssignment.jsx'
import { Inbox } from './Inbox.jsx'
import { useLanguage } from './Language.jsx'
import { Ordered } from './Layers.jsx'
import { ShareReport } from './ShareReport.jsx'
import { Agenda } from './Agenda.jsx'
import { Sheets } from './Sheets.jsx'
import { Digest } from './Digest.jsx'
import { PaperSheet } from './PaperSheet.jsx'
import { SavedReports } from './SavedReports.jsx'
import { workbook } from './workbook.js'
import { Rankings } from './Rankings.jsx'
import { Absences } from './Absences.jsx'
import { HeatMap } from './HeatMap.jsx'
import { Kiosk } from './Kiosk.jsx'
import { TapPass } from './TapPass.jsx'
import { SchoolID } from './SchoolID.jsx'
import { Gate, Family, Admissions } from './participant.jsx'
import { RefreshNotice } from './RefreshNotice.jsx'
import { Finder } from './Finder.jsx'
import { Guide } from './Guide.jsx'
import { Checks } from './duplicates.jsx'
import { useCopies } from './scheduled.jsx'
import { Drawer, Mode, useMode, inMode } from './controls.jsx'
import { askUser } from './ask.js'
import { SessionOptions } from './session-options.jsx'
import { Receipt, heading } from './visuals.jsx'
import { useUpdates } from './updates.js'
import { JoinCode } from './join-code.jsx'
import { useAppearance } from './appearance.js'
import { flushSync } from 'react-dom'
import { Badge, UnitPicker } from './design.jsx'
import {
  allRows,
  archive,
  recover,
  Year,
  Meter,
  ReportOptions,
  columns,
  Insights,
} from './management.jsx'
import { details } from './policy.js'
import React, { useEffect, useState, useRef } from 'react'
import {
  Users,
  UserCheck,
  ScanLine,
  LayoutGrid,
  CalendarDays,
  FileBarChart,
  Shield,
  Clock3,
  Activity,
  Settings,
  GraduationCap,
  Printer,
  ArrowUpRight,
  Download,
  LogOut,
  RotateCw,
  ChevronRight,
  ChevronDown,
  UserRoundPlus,
} from 'lucide-react'
import { issueCode } from './qr-render.js'
import JSZip from 'jszip'
import Papa from 'papaparse'
import { id, summary, clock, check, available, sections, csvSafe, minutes, validRoles } from './model.js'
import { Field, Navigation, Modal, Roles, Toggle, save, icons } from './ui.jsx'
import { CameraBox, Offline, prepare, seal, unseal } from './scanner.jsx'
const symbols = [
  LayoutGrid,
  ScanLine,
  Users,
  CalendarDays,
  FileBarChart,
  Shield,
  Clock3,
  Activity,
  Settings,
]
const safeStatus = { Late: 'amber', Pending: 'slate', Absent: 'red', Excused: 'blue', Present: 'green' }
export function brandStyle(p) {
  const layout = p.layout
  return {
    '--accent': p.brand,
    '--curve': p.radius + 'px',
    '--gap': p.spacing === 'Compact' ? '10px' : p.spacing === 'Spacious' ? '26px' : '18px',
    '--bsize': p.border === 'None' ? '0px' : p.border === 'Bold' ? '2px' : '1px',
    '--shadow':
      p.shadow === 'None'
        ? 'none'
        : p.shadow === 'Strong'
          ? '0 9px 28px #1533591f'
          : '0 2px 5px #17346508',
    '--btn': p.shape === 'Pill' ? '40px' : p.shape === 'Square' ? '2px' : '9px',
    fontFamily:
      p.font === 'Serif'
        ? 'Georgia,serif'
        : p.font === 'System'
          ? 'system-ui,sans-serif'
          : 'Inter,Arial,sans-serif',
  }
}
export function screenProject(p, view) {
  const skin = p.appearance?.screens?.[view] || p.appearance?.base
  return skin && !skin.legacy ? { ...p, ...skin.shell, paintStatus: skin.status } : p
}
export function Entry({ p, children, screen = 'Sign in', inert }) {
  p = screenProject(p, screen)
  const visual = useAppearance(p, screen, brandStyle(p))
  return (
    <main className={'entry ' + p.mode + ' ' + p.buttons + (p.motion ? '' : ' still')} {...visual}>
      <div className="gate" inert={inert}>
        {screen === 'Offline scanner' && (
          <div className="offlineBrand">
            <Logo p={p} />
          </div>
        )}
        {children}
        {p.appearance?.whiteLabel === false && <small className="powered">Built with AttendForge</small>}
      </div>
    </main>
  )
}
export function Logo({ p }) {
  return (
    <div className="row org">
      <Emblem p={p} />
      <strong>{p.school || 'Westbridge Academy'}</strong>
    </div>
  )
}
function navigationMode(p) {
  return p.nav === 'Automatic'
    ? ['Campus', 'Minimal', 'Classic', 'Event'].includes(p.layout)
      ? 'Top'
      : p.layout === 'Mobile first'
        ? 'Bottom'
        : p.layout === 'Kiosk'
          ? 'Compact'
          : 'Side'
    : p.nav
}
export function shellClass(p) {
  const nav = navigationMode(p)
  return [
    'track',
    nav,
    'controls' + p.density,
    'inputs' + p.inputStyle,
    p.motion ? '' : 'still',
    p.mode,
    p.buttons,
    p.table,
    p.layout.replaceAll(' ', '_'),
  ].join(' ')
}
const toFile = (rows) =>
  save(
    'Attendance-' + new Date().toISOString().slice(0, 10) + '.csv',
    '\ufeff' +
      Papa.unparse(
        rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, csvSafe(v)]))),
      ),
    'text/csv',
  )
function Table({ headers, rows }) {
  const [idx, setIdx] = useState(0),
    [printing, print] = useState(false)
  const table = useRef(null)
  const goto = (n) => {
    setIdx(n)
    if (table.current) {
      table.current.scrollLeft = 0
      table.current.scrollIntoView({ block: 'start', inline: 'nearest' })
    }
  }
  const pages = Math.max(1, Math.ceil(rows.length / 100)),
    pos = Math.min(idx, pages - 1)
  useEffect(() => {
    const begin = () => flushSync(() => print(true)),
      end = () => print(false)
    window.addEventListener('beforeprint', begin)
    window.addEventListener('afterprint', end)
    return () => {
      window.removeEventListener('beforeprint', begin)
      window.removeEventListener('afterprint', end)
    }
  }, [])

  return (
    <div ref={table} className="scroll dataScroll">
      {pages > 1 && (
        <div className="row between noprint pagination">
          <button disabled={!pos} onClick={() => goto(pos - 1)}>
            Previous
          </button>
          <span>
            {pos + 1} of {pages}
          </span>
          <button disabled={pos === pages - 1} onClick={() => goto(pos + 1)}>
            Next
          </button>
        </div>
      )}
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            {headers.map((h, i) => (
              <th role="columnheader" key={i} scope="col">
                {h || <span className="visuallyHidden">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {(printing ? rows : rows.slice(pos * 100, pos * 100 + 100)).map((row, i) => (
            <tr key={i} role="row">
              {row.map((v, j) => (
                <td
                  role="cell"
                  key={j}
                  className={!headers[j] || headers[j] === 'Actions' ? 'actionsCell' : ''}
                >
                  {headers[j] && headers[j] !== 'Actions' && (
                    <span className="columnLabel" aria-hidden="true" data-label={headers[j]} />
                  )}
                  {v ?? (headers[j] ? '—' : null)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="empty">No entries to display</p>}
    </div>
  )
}
export function Stats({ rows, p, tr = (x) => x }) {
  const s = summary(rows, p.excused)
  return (
    <div className="stats">
      {[
        ['Attendance', s.rate == null ? '—' : s.rate + '%', Activity, 'blue'],
        ['On time', s.present, UserCheck, 'green'],
        ['Late', s.late, Clock3, 'amber'],
        ['Absent', s.absent, Users, 'red'],
      ].map(([n, v, I, c]) => (
        <div key={n} className="card">
          <span className={'metric ' + c}>
            <I />
          </span>
          <small>{tr(n)}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  )
}
function Analytics({ rows, p, role, tr }) {
  const show = (k) => !role.widgets || role.widgets.includes(k)
  let dates = Object.groupBy(rows, (r) => r.day),
    groups = Object.groupBy(rows, (r) => r.g),
    students = Object.groupBy(rows, (r) => r.student)
  let sorted = Object.entries(dates).sort().slice(-12),
    tab = (entries) =>
      entries.map(([k, v]) => {
        let s = summary(v, p.excused)
        return [
          k,
          s.present,
          s.late,
          s.absent,
          s.exc,
          s.rate == null ? '—' : s.rate + '%',
          v.reduce(
            (a, x) =>
              a +
              (x.minutes ?? (x.arrival && x.departure ? minutes(x.departure) - minutes(x.arrival) : 0)),
            0,
          ),
        ]
      })
  const studentStats = Object.entries(students).map(([k, v]) => {
    const stats = summary(v, p.excused)
    const attended = v.filter((x) => x.arrival),
      avg = attended.length
        ? Math.round(attended.reduce((n, x) => n + minutes(x.arrival), 0) / attended.length)
        : null
    const avgText =
      avg === null
        ? '—'
        : String(Math.floor(avg / 60)).padStart(2, '0') + ':' + String(avg % 60).padStart(2, '0')
    let consecutive = 0
    for (const x of v.filter((x) => x.closed)) {
      if (x.status !== 'Absent') break
      consecutive++
    }
    return [
      v[0].name + ' · ' + k,
      stats.rate === null ? '—' : stats.rate + '%',
      consecutive,
      avgText,
      v.filter((x) => x.device).length,
    ]
  })
  const h = ['Group', 'On time', 'Late', 'Absent', 'Excused', 'Rate', 'Minutes']
  return (
    <Ordered p={p}>
      <div className="attendanceSummary">
        <div className="row between wrap">
          <h2>{tr('Attendance summary')}</h2>
          <small>
            {rows.filter((r) => r.arrival).length} {tr('arrivals')} · {rows.length.toLocaleString()}{' '}
            {tr('records')}
          </small>
        </div>
        <Stats tr={tr} rows={rows} p={p} />
      </div>
      {show('trend') && (
        <div className="card stack">
          <div className="row between wrap">
            <h2 className="trendTitle">{tr('Attendance trend')}</h2>
          </div>
          {sorted.length ? (
            <TrendChart
              percentage
              label="Attendance trend by date"
              points={sorted.map(([date, records]) => [date, summary(records, p.excused).rate])}
            />
          ) : (
            <p>Open a session to see attendance here.</p>
          )}
          <small>Average of eligible credits under each session’s rules</small>
        </div>
      )}
      {show('groups') && rows.some((x) => x.g !== 'Everyone') && (
        <div className="card">
          <h3>Group performance</h3>
          <Table headers={h} rows={tab(Object.entries(groups))} />
        </div>
      )}
      {show('students') && (
        <div className="card">
          <h3>Members below target</h3>
          <Table
            headers={['Member', ...h.slice(1)]}
            rows={tab(
              Object.entries(students)
                .filter(([, v]) => {
                  const s = summary(v, p.excused)
                  return s.rate !== null && s.rate < p.threshold
                })
                .map(([k, v]) => [k + ' · ' + v[0].name, v]),
            )}
          />
        </div>
      )}
      {show('students') && (
        <details className="card">
          <summary>Individual attendance details</summary>
          <Table
            headers={['Member', 'Rate', 'Latest absence streak', 'Mean arrival', 'Offline scans']}
            rows={studentStats}
          />
        </details>
      )}
    </Ordered>
  )
}
export function Tracker({
  reportArea,
  p,
  api,
  logout,
  profileChanged,
  colorMode,
  syncGeneration = 0,
  connection,
  blocked,
  offline,
  preview = false,
  request,
  onNavigate,
}) {
  const [tr, language] = useLanguage()
  const [bulk, Bulk] = useState(false)
  const [picked, pickRows] = useState({}),
    [destination, moveTo] = useState('')
  const [state, S] = useState(null),
    [page, P] = useState(''),
    [msg, M] = useState(''),
    [rev, R] = useState(0),
    [modal, D] = useState(null),
    [form, F] = useState({}),
    [q, Q] = useState(''),
    [sid, I] = useState(''),
    [out, O] = useState(false),
    [local, L] = useState(false),
    [rows, A] = useState([]),
    [cards, C] = useState([]),
    [roles, V] = useState([]),
    [filter, Z] = useState(''),
    [busy, B] = useState(false)
  const [activityQuery, setActivityQuery] = useState('')
  const [staffSearch, setStaffSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [op, setOp] = useState({
    cols: ['day', 'session', 'g', 'student', 'name', 'status', 'arrival', 'departure', 'minutes'],
    year: '',
    session: '',
    status: '',
  })
  const [attempt, bump] = useState(0)
  const [result, resultType] = useState('')
  const [mode, toggleMode] = useMode(p, preview, colorMode)
  const originalProject = inMode(p, mode)
  React.useLayoutEffect(() => {
    reportArea?.(page || 'Overview')
  }, [page, reportArea])
  p = screenProject(originalProject, page)
  const visual = useAppearance(p, page, brandStyle(p), !!state?.role && !local)
  const lock = useRef(false),
    today = clock(p.zone).date,
    weekStart = new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10),
    [from, H] = useState(weekStart),
    [to, T] = useState(today)
  const can = (k) => state?.role?.perm.includes(k)
  const main = useRef(null)
  const [more, showMore] = useState(false)
  const [finished, setFinished] = useState('')
  const setupKey = 'af-setup/' + JSON.stringify([p.id, state?.uid])
  function finishSetup() {
    setFinished(setupKey)
    try {
      localStorage.setItem(setupKey, 'done')
    } catch {}
  }
  const [filtersOpen, setFiltersOpen] = useState(false)
  const invalidDates = !from || !to || from > to
  const filterId = React.useId()
  const change = (page) => {
    if (!state || !available(state.role).includes(page)) return
    showMore(false)
    setFiltersOpen(false)
    const inbox = main.current?.querySelector('.toolInbox')
    if (inbox) inbox.open = false
    const pane = main.current?.closest('.viewportinner')
    if (pane) pane.scrollTop = 0
    else window.scrollTo(0, 0)
    Bulk(false)
    pickRows({})
    moveTo('')
    P(page)
    resultType('')
    M('')
    Q('')
    Z('')
    O(false)
    D(null)
  }
  const jump = (page, data) => {
    change(page)
    if (data?.section) {
      requestAnimationFrame(() => {
        const match = [...(main.current?.querySelectorAll('details>summary') || [])].find((x) =>
          data.section === 'Manage groups'
            ? x.closest('.groupTools')
            : x.textContent.trim().startsWith(data.section),
        )
        if (match) {
          for (let d = match.parentElement; d; d = d.parentElement?.closest('details')) d.open = true
          match.focus()
          match.scrollIntoView({ block: 'center' })
        }
      })
      return
    }
  }
  const reload = () => R((x) => x + 1),
    fields = (o) => F((x) => ({ ...x, ...o })),
    open = (kind, obj = {}) => {
      F(obj)
      D(kind)
      M('')
    }
  async function task(fn, scan = false) {
    if (lock.current) {
      M('Still saving. Please scan again when ready.')
      return
    }
    lock.current = true
    resultType(scan ? 'saving' : '')
    B(true)
    M('')
    try {
      await fn()
    } catch (e) {
      if (scan) scanCue(p, true)
      resultType(scan ? scanFailure(e) : 'error')
      M(e.message)
    } finally {
      if (scan) bump((n) => n + 1)
      lock.current = false
      B(false)
    }
  }
  const send = (action, params = {}, after) =>
    task(async () => {
      const r = await api({ ...params, action })
      if (r.sid) I(r.sid)
      D(null)
      resultType(['scan', 'manual'].includes(action) ? scanOutcome(r) : r.warning ? 'error' : 'success')
      M(r.message || 'Saved')
      if (['scan', 'manual'].includes(action)) {
        scanCue(p, r.pending || r.review ? 'pending' : !!r.warning)
        if (!r.pending && !r.review && !preview && state.role.id === 'owner' && !dismissed) finishSetup()
      }
      if (after) await after(r)
      if (action === 'roles') dirty.current = false
      if (action !== 'scan') reload()
    }, ['scan', 'manual'].includes(action))
  const loading = useRef(false)
  const dirty = useRef(false)
  const updated = useUpdates(
    !!p.hosted && !local && !preview,
    api,
    p.id,
    state?.revision,
    () => {
      if (lock.current || loading.current) return false
      reload()
    },
    (msg) => {
      S(null)
      A([])
      D(null)
      M(msg)
      blocked?.(msg)
    },
    page,
  )
  // Single-tracker exports use their existing authenticated endpoint.
  useEffect(() => {
    if (p.hosted || preview || local || !state?.role) return
    let alive = true,
      reading = false
    async function checkVersion() {
      if (document.hidden || !navigator.onLine || lock.current || loading.current || reading) return
      reading = true
      try {
        const current = await api({ action: 'revision' })
        if (alive && current.revision !== state.revision && !lock.current) reload()
      } catch (e) {
        if (alive && e.rejected) reload()
      } finally {
        reading = false
      }
    }
    const timer = setInterval(checkVersion, 30000)
    window.addEventListener('online', checkVersion)
    document.addEventListener('visibilitychange', checkVersion)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('online', checkVersion)
      document.removeEventListener('visibilitychange', checkVersion)
    }
  }, [api, p.hosted, local, preview, state?.revision, state?.role?.id])
  const currentState = useRef()
  currentState.current = { modal, form, cards }
  useEffect(() => {
    let alive = true
    loading.current = true
    api({ action: 'state' })
      .then((s) => {
        if (!alive) return
        loading.current = false
        if (p.hosted && (s.designVersion !== p.designVersion || (s.role?.id === 'owner') !== p.owner))
          profileChanged?.()
        const open = currentState.current
        if (
          state &&
          (JSON.stringify(state.role) !== JSON.stringify(s.role) ||
            JSON.stringify(state.groups) !== JSON.stringify(s.groups))
        ) {
          D(null)
          Q('')
          Z('')
          F({})
          C([])
          A([])
          dirty.current = false
        } else if (
          open.modal === 'QR cards' &&
          (s.designVersion !== state?.designVersion ||
            open.cards.some(
              (c) =>
                !s.students?.some(
                  (x) => x.id === c.id && x.qr === c.qr && x.active && x.name === c.name && x.g === c.g,
                ),
            ))
        ) {
          D(null)
          C([])
          M('Cards changed. Reopen them to print the current codes.')
        } else if (
          open.modal === 'Edit member' &&
          JSON.stringify(state?.students?.find((x) => x.id === open.form.id)) !==
            JSON.stringify(s.students?.find((x) => x.id === open.form.id))
        ) {
          D(null)
          M('Another user updated this member. Reopen the record to review the changes.')
        }
        S(s)
        if (s.locked) return
        const nav = available(s.role)
        P((v) => (nav.includes(v) ? v : nav.includes(s.role.home) ? s.role.home : nav[0] || ''))
        I((v) =>
          s.sessions?.find((x) => x.id === v && !x.closed)
            ? v
            : s.sessions?.find((x) => !x.closed && x.g === s.defaultGroup)?.id ||
              s.sessions?.find((x) => !x.closed)?.id ||
              '',
        )
        if (!dirty.current) V(s.roles)
      })
      .catch((e) => {
        if (alive) {
          loading.current = false
          if (
            p.hosted &&
            state &&
            !e.rejected &&
            !/unavailable|sign in again|revoked/i.test(e.message)
          ) {
            M('Could not sync. Reconnect or use Refresh data.')
            return
          }
          D(null)
          C([])
          F({})
          S(null)
          A([])
          M(e.message)
        }
      })
    return () => {
      alive = false
    }
  }, [rev, api, syncGeneration])
  useEffect(() => {
    let alive = true
    if (!state?.role || !can('records')) A([])
    if ((page === 'Overview' || page === 'Reports') && from && to && from <= to && can('records'))
      allRows(api, { action: 'report', from, to })
        .then((r) => {
          if (alive) A(r)
        })
        .catch((e) => {
          if (alive) M(e.message)
        })
    return () => {
      alive = false
    }
  }, [
    page,
    from,
    to,
    rev,
    syncGeneration,
    api,
    state?.role?.id,
    can('records'),
    JSON.stringify(state?.groups),
  ])
  useEffect(() => {
    A([])
  }, [page, from, to])
  useEffect(() => {
    if (!preview || !state?.role || !request?.view) return
    const list = available(state.role)
    if (list.includes(request.view) && request.view !== page) change(request.view)
  }, [request?.view, request?.serial, state?.role?.id, api])
  useEffect(() => {
    if (!p.hosted || preview || local) return
    const next = setInterval(() => {
      const date = clock(p.zone).date
      if (date !== today && !document.hidden && !lock.current) {
        if (to === today) T(date)
        reload()
      }
    }, 30000)
    return () => clearInterval(next)
  }, [today, to, p.zone, p.hosted, preview, local])
  const copies = useCopies(!preview && !local && state?.role?.id === 'owner', api, state?.uid, p.id)
  if (!state?.role)
    return (
      <Entry p={originalProject} screen={msg ? 'Error' : state ? 'Activation' : 'Loading'}>
        <div className="card stack">
          <Logo p={p} />
          {state?.locked && (
            <>
              <Field
                label="One-time owner activation code"
                type="password"
                value={form.code}
                onChange={(code) => fields({ code })}
              />
              <button className="primary" onClick={() => send('activate', { code: form.code })}>
                Activate
              </button>
            </>
          )}
          <p role="alert">{msg || (!state ? 'Checking access…' : 'Owner activation required')}</p>
          <button onClick={reload}>Retry</button>
          <button onClick={logout}>Sign out</button>
        </div>
      </Entry>
    )
  const { role, groups, students = [], sessions = [], staff = [], transfer } = state,
    nav = available(role)
  const RoleIcon = icons[role.icon] || Shield
  const active = sessions.filter((s) => !s.closed),
    s = active.find((s) => s.id === sid),
    owner = role.id === 'owner',
    mailOwner = owner && p.hosted && !local && !preview,
    defaultGroup = groups.includes(state.defaultGroup) ? state.defaultGroup : groups[0],
    grouped = groups.some((g) => g !== 'Everyone'),
    gopt = groups.map((g) => (g === 'Everyone' ? { label: 'No group', value: g } : g))
  const primary = nav.filter((n) =>
    ['Overview', 'Scanner', 'Students', 'Sessions', 'Reports', role.home].includes(n),
  )
  const secondary = nav.filter((n) => !primary.includes(n))
  if (!primary.length || secondary.length === 1) primary.push(...secondary.splice(0))
  function visit(n) {
    if (!nav.includes(n)) return
    change(n)
    onNavigate?.(n)
  }
  function navButton(n) {
    const Icon = symbols[sections.indexOf(n)]
    return (
      <button
        key={n}
        aria-label={tr(n)}
        title={tr(n)}
        aria-current={n === page ? 'page' : undefined}
        className={n === page ? 'current' : ''}
        onClick={() => visit(n)}
      >
        <Icon />
        <span>{tr(n)}</span>
      </button>
    )
  }
  let dismissed = finished === setupKey
  try {
    dismissed ||= !!localStorage.getItem(setupKey)
  } catch {}
  const enrolled = owner && !dismissed && !state.hasAttendance ? students.filter((x) => x.active) : []
  const enrolledGroups = new Set(enrolled.map((member) => member.g))
  const readySession = s && enrolledGroups.has(s.g) ? s : active.find((x) => enrolledGroups.has(x.g))
  const nextStep = !enrolled.length ? 'Students' : !readySession ? 'Sessions' : 'Scanner'
  const onboarding =
    owner &&
    !preview &&
    !dismissed &&
    !state.hasAttendance &&
    !sessions.some((x) => x.closed) &&
    ['Overview', 'Students', 'Sessions', 'Scanner'].includes(page) &&
    nav.includes(nextStep) &&
    can('edit') &&
    can('sessions') &&
    can('scan')
  const showGroup = grouped || rows.some((x) => x.g && x.g !== 'Everyone')
  const visibleCols = op.cols.filter((k) => showGroup || k !== 'g')
  const pick = (
    <label className="field">
      <span>Open session</span>
      <span className="sessionChoice">
        <span className="sessionSummary" aria-hidden="true">
          <span>
            {s ? s.name : active.length ? 'Select a session' : 'No open sessions'}
            {s && (
              <small>
                {grouped && s.g !== 'Everyone' ? s.g + ' · ' : ''}
                {s.day}
              </small>
            )}
          </span>
          <ChevronDown size={18} />
        </span>
        <select
          value={sid || ''}
          onChange={(e) => {
            M('')
            resultType('')
            I(e.target.value)
            O(false)
          }}
          disabled={busy || !active.length}
        >
          {!s && <option value="">{active.length ? 'Select a session' : 'No open sessions'}</option>}
          {active.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {grouped && item.g !== 'Everyone' ? item.g + ' · ' : ''}
              {item.day}
            </option>
          ))}
        </select>
      </span>
    </label>
  )
  const scenario = preview ? request?.scenario : ''
  const roster =
    scenario === 'Empty roster'
      ? []
      : scenario === 'Large roster'
        ? Array.from({ length: 25 }, (_, i) =>
            students.map((x) => ({ ...x, name: x.name + ' · ' + (i + 1), id: x.id + '-' + i })),
          ).flat()
        : students
  const filtered = roster.filter((x) =>
    (x.name + ' ' + x.id + ' ' + x.g).toLowerCase().includes(q.trim().toLowerCase()),
  )
  const narrow = (items) =>
    items.filter(
      (x) =>
        (!filter || x.g === filter) &&
        (page !== 'Reports' || ['year', 'session', 'status'].every((k) => !op[k] || x[k] === op[k])) &&
        (x.student + ' ' + x.name + ' ' + x.session).toLowerCase().includes(q.trim().toLowerCase()),
    )
  const report = scenario === 'No analytics' ? [] : narrow(rows)
  const f = (key, label, options, type = 'text') => (
    <Field
      label={label}
      value={form[key]}
      options={options}
      type={type}
      onChange={(v) => fields({ [key]: v })}
    />
  )
  const printCards = (list) =>
    task(async () => {
      check(list.length, 'No active members selected.')
      const out = []
      for (const x of list) {
        if (out.length && out.length % 16 === 0) await new Promise((ok) => setTimeout(ok, 0))
        out.push({ ...x, url: await issueCode(x.qr, p.card, list.length === 1 ? 640 : 420, p.logo) })
      }
      C(out)
      D('QR cards')
    })
  const invite = (role) => ({ role: role || state.roles.find((r) => r.enabled)?.id, groups: [] })
  const selected = state.roles.find((r) => r.id === form.role)
  const search = (
    <input
      aria-label="Search"
      aria-description="Search by name or member ID"
      placeholder="Name or ID"
      type="search"
      value={q}
      onChange={(e) => Q(e.target.value)}
    />
  )
  const sessionPage =
    s && nav.includes('Scanner') ? 'Scanner' : nav.includes('Sessions') ? 'Sessions' : null
  const events =
    page === 'Activity'
      ? state.logs.filter((log) =>
          [log.actor, log.action, log.detail]
            .join(' ')
            .toLowerCase()
            .includes(activityQuery.trim().toLowerCase()),
        )
      : []
  const roleLabel = (id) => (id === 'owner' ? p.ownerLabel : state.labels?.[id] || id)
  const staffRoles = [...new Set(staff.map((person) => person.role))]
  const directory =
    page === 'Team'
      ? staff.filter(
          (person) =>
            (!roleFilter || person.role === roleFilter) &&
            [person.email, roleLabel(person.role)]
              .join(' ')
              .toLowerCase()
              .includes(staffSearch.trim().toLowerCase()),
        )
      : []
  const content = {
    Overview: () => (
      <>
        {sessionPage && !onboarding && (
          <section className="card sessionBar noprint" aria-label="Session shortcuts">
            <div>
              <small>
                {active.length
                  ? active.length + ' open · ' + (s?.day || 'Choose a session')
                  : 'Sessions'}
              </small>
              <strong>{s?.name || (active.length ? 'Select a session' : 'No open sessions')}</strong>
            </div>
            <button
              className="primary"
              onClick={() => {
                change(sessionPage)
                onNavigate?.(sessionPage)
              }}
            >
              {tr(sessionPage === 'Scanner' ? 'Open scanner' : 'View sessions')}
            </button>
          </section>
        )}
        <Analytics tr={tr} rows={report} p={p} role={role} />
        {(!role.widgets || role.widgets.includes('trend')) && <Insights rows={report} p={p} />}
      </>
    ),
    Students: () => (
      <div className="card stack">
        <div className="row wrap memberTools">
          {p.shared && !students.length && !sessions.length && owner && !preview && (
            <label className="btn">
              Import Quick backup
              <input
                hidden
                type="file"
                accept=".afquick"
                onChange={(e) => {
                  const file = e.target.files[0]
                  e.target.value = ''
                  if (!file) return
                  task(async () => {
                    check(file.size <= 50000000, 'Choose a smaller backup.')
                    const raw = JSON.parse(await file.text())
                    const d = raw.encrypted
                      ? await unseal(await askUser.prompt('Backup password'), raw.encrypted)
                      : raw
                    check(
                      d?.format === 'AttendForge-Quick-1' &&
                        Array.isArray(d.people) &&
                        Array.isArray(d.records),
                      'Choose a private Quick backup.',
                    )
                    const data = {
                      action: 'quickMigration',
                      people: d.people.map(({ id, name, qr }) => ({ id, name, qr })),
                      rows: d.records.map(({ id, at, action, status }) => ({ id, at, action, status })),
                    }
                    check(
                      JSON.stringify(data).length <= (p.hosted ? 3400000 : 600000),
                      'Backup too large for one transaction. Keep your original and import a smaller roster.',
                    )
                    if (
                      !(await askUser.confirm(
                        'Move ' +
                          data.people.length +
                          ' IDs, names and QR credentials plus ' +
                          data.rows.length +
                          ' scans into this empty tracker? Scans become historical sessions. Contact details, custom fields, notes and event labels remain in your private backup.',
                      ))
                    )
                      return
                    const result = await api(data)
                    M(result.message)
                    reload()
                  })
                }}
              />
            </label>
          )}
          {owner && (
            <details className="groupTools">
              <summary>{grouped ? 'Manage groups' : 'Groups (optional)'}</summary>
              <div className="stack">
                <button onClick={() => open('Add group', { name: '' })}>Add group</button>
                {grouped && (
                  <Field
                    label="Default group"
                    options={gopt}
                    value={defaultGroup}
                    onChange={(g) => send('setDefaultGroup', { g })}
                    help="Applies to new members, CSV rows without a group and new sessions. Existing assignments stay unchanged."
                  />
                )}
                {groups
                  .filter((g) => g !== 'Everyone')
                  .map((g) => (
                    <div key={g} className="row wrap">
                      <strong>{g}</strong>
                      <button onClick={() => open('Rename group', { previous: g, name: g })}>
                        Rename
                      </button>
                      <button
                        className="danger"
                        onClick={async () => {
                          if (
                            await askUser.confirm(
                              'Delete “' +
                                g +
                                '”? Sync all offline scans first. Open sessions will close without marking pending people absent. People move to No group. Attendance history stays available. Group-specific staff access and invitations will be removed.',
                            )
                          )
                            send('deleteGroup', { previous: g })
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  ))}
              </div>
            </details>
          )}
          {can('edit') && (
            <>
              <button className="primary" onClick={() => open('Add member', { g: defaultGroup })}>
                <UserRoundPlus /> {tr('Add member')}
              </button>
              {grouped && (
                <GroupAssignment
                  groups={groups}
                  none="Everyone"
                  busy={busy}
                  people={students.filter((x) => x.active)}
                  limit={100}
                  save={(items, group) =>
                    send(
                      'bulkRoster',
                      {
                        kind: 'edit',
                        group,
                        items: items.map(({ id, name, g, active }) => ({ id, name, g, active })),
                      },
                      () => pickRows({}),
                    )
                  }
                />
              )}
              <label className="btn">
                {tr('Import CSV')}
                <input
                  hidden
                  type="file"
                  accept=".csv"
                  onChange={(e) => {
                    const file = e.target.files[0]
                    e.target.value = ''
                    if (file)
                      task(async () => {
                        check(file.size < 1000000, 'File too large.')
                        const parsed = Papa.parse(await file.text(), {
                          header: true,
                          skipEmptyLines: 'greedy',
                          transformHeader: (h) => {
                            const k = h.trim().toLowerCase()
                            return (
                              new Map([
                                ['member id', 'id'],
                                ['member number', 'id'],
                                ['member name', 'name'],
                                ['student id', 'id'],
                                ['student number', 'id'],
                                ['lrn', 'id'],
                                ['student name', 'name'],
                                ['section', 'group'],
                                ['team', 'group'],
                                ['class', 'group'],
                                ['department', 'group'],
                              ]).get(k) || k
                            )
                          },
                        })
                        check(
                          !parsed.errors.some((e) => e.type !== 'Delimiter') && parsed.data.length,
                          'Review CSV formatting.',
                        )
                        const rows = parsed.data.map((x) => ({
                            id: x.id?.trim() || id().slice(0, 12),
                            name: x.name?.trim() || x['full name']?.trim() || x.id?.trim(),
                            g: x.group?.trim() || defaultGroup,
                            ...(mailOwner
                              ? {
                                  contactEmail: (
                                    x['qr email'] ??
                                    x.email ??
                                    x['email address'] ??
                                    x['e-mail'] ??
                                    ''
                                  ).trim(),
                                }
                              : {}),
                            extra: details(
                              state.fields,
                              Object.fromEntries(
                                state.fields.map((f) => [f.name, x[f.name.toLowerCase()]]),
                              ),
                            ),
                          })),
                          seen = new Set(students.map((x) => x.id))
                        for (const [i, x] of rows.entries()) {
                          check(
                            x.id &&
                              x.id.length <= 50 &&
                              x.name &&
                              x.name.length <= 100 &&
                              groups.includes(x.g) &&
                              !seen.has(x.id),
                            'Invalid or duplicate entry on line ' + (i + 2),
                          )
                          seen.add(x.id)
                        }
                        open('Import members', {
                          rows,
                          missing: parsed.data.flatMap((x, i) => (x.group?.trim() ? [] : [i])),
                          fallback: defaultGroup,
                        })
                      })
                  }}
                />
              </label>
              <button
                onClick={() =>
                  save(
                    'Members.csv',
                    Papa.unparse([
                      {
                        id: 'S-101',
                        name: 'Sample Member',
                        ...(mailOwner ? { 'QR email': '' } : {}),
                        ...(grouped
                          ? { group: csvSafe(groups[0] === 'Everyone' ? '' : groups[0]) }
                          : {}),
                        ...Object.fromEntries(state.fields.map((f) => [f.name, ''])),
                      },
                    ]),
                    'text/csv',
                  )
                }
              >
                CSV template
              </button>
            </>
          )}
          {(owner || can('qr')) && (
            <SharePass
              students={students}
              p={p}
              api={api}
              available={mailOwner}
              owner={owner}
              preview={preview}
            />
          )}
          {can('qr') && (
            <button onClick={() => printCards(filtered.filter((x) => x.active))}>
              <Printer /> {tr('Print cards')}
            </button>
          )}
        </div>
        {!grouped && owner && (
          <small>
            Groups are optional. Open Groups above to create one and assign members after import.
          </small>
        )}
        {search}
        <div className="row between wrap rosterCount">
          <small role="status">
            {filtered.length} of {roster.length} members
          </small>
          {q && <button onClick={() => Q('')}>Clear search</button>}
        </div>
        {(can('edit') || can('archive')) && (
          <details open={bulk} onToggle={(e) => Bulk(e.currentTarget.open)}>
            <summary>Bulk actions · {Object.keys(picked).length} selected</summary>
            <div className="stack">
              <button
                onClick={() =>
                  pickRows(Object.fromEntries(filtered.slice(0, 100).map((x) => [x.id, x.name])))
                }
              >
                Select first 100 matching
              </button>
              <button onClick={() => pickRows({})}>Clear selection</button>
              {bulk &&
                filtered.slice(0, 100).map((x) => (
                  <div className="row wrap batchMember" key={x.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={Object.hasOwn(picked, x.id)}
                        onChange={(e) => {
                          const next = { ...picked }
                          if (e.target.checked)
                            Object.defineProperty(next, x.id, { value: x.name, enumerable: true })
                          else delete next[x.id]
                          pickRows(next)
                        }}
                      />
                      {x.name} · {x.id}
                    </label>
                    {can('edit') && Object.hasOwn(picked, x.id) && (
                      <input
                        aria-label={'New name for ' + x.id}
                        value={picked[x.id]}
                        onChange={(e) => pickRows({ ...picked, [x.id]: e.target.value })}
                      />
                    )}
                  </div>
                ))}
              {can('edit') && (
                <label>
                  Assign to group
                  <select value={destination} onChange={(e) => moveTo(e.target.value)}>
                    <option value="">Keep groups</option>
                    {groups.map((g) => (
                      <option key={g} value={g}>
                        {g === 'Everyone' ? 'No group' : g}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {['edit', 'archive', 'restore']
                .filter((k) => can(k === 'edit' ? 'edit' : 'archive'))
                .map((kind) => (
                  <button
                    key={kind}
                    disabled={!Object.keys(picked).length}
                    onClick={async () => {
                      const items = students
                        .filter((x) => Object.hasOwn(picked, x.id))
                        .map(({ id, name, g, active }) => ({ id, name, g, active, next: picked[id] }))
                      if (
                        await askUser.confirm(
                          'Apply ' +
                            kind +
                            ' to ' +
                            items.length +
                            ' members?' +
                            (kind === 'edit' ? '' : ' QR credentials will change.'),
                        )
                      )
                        send('bulkRoster', { items, group: destination, kind }, () => pickRows({}))
                    }}
                  >
                    Bulk {kind}
                  </button>
                ))}
            </div>
          </details>
        )}
        <Checks people={students} />
        <Table
          key={q}
          headers={[
            'ID',
            'Name',
            ...(grouped ? ['Group'] : []),
            ...(can('attributes') ? state.fields.map((f) => f.name) : []),
            'Actions',
          ]}
          rows={filtered.map((x) => [
            x.id,
            x.name + (x.active ? '' : ' · Archived'),
            ...(grouped ? [x.g === 'Everyone' ? '—' : x.g] : []),
            ...(can('attributes') ? state.fields.map((f) => x.extra?.[f.name] || '—') : []),
            <div className="row wrap">
              {owner && !x.active && (
                <button
                  className="danger"
                  onClick={async () =>
                    (await askUser.confirm(
                      'Permanently de-identify this archived member and remove linked personal data? Prior backups are separate.',
                    )) && send('anonymize', { id: x.id })
                  }
                >
                  De-identify
                </button>
              )}
              {x.expires > 0 && (
                <small>
                  {x.expires < Date.now()
                    ? 'QR expired'
                    : 'Valid until ' + new Date(x.expires).toLocaleDateString()}
                </small>
              )}
              {!!x.active && can('qr') && <button onClick={() => printCards([x])}>QR</button>}
              {can('edit') && <button onClick={() => open('Edit member', x)}>Edit</button>}
              {can('archive') && (
                <button
                  onClick={async () => {
                    if (await askUser.confirm('Change enrollment and invalidate the previous card?'))
                      send('archive', { id: x.id })
                  }}
                >
                  {x.active ? 'Archive' : 'Restore'}
                </button>
              )}
            </div>,
          ])}
        />
      </div>
    ),
    Scanner: () => (
      <div className="card stack">
        {pick}
        {s ? (
          <>
            {!!s.checkout && (
              <Toggle value={out} onChange={O}>
                {tr('Record check-out')}
              </Toggle>
            )}
            <Kiosk barcodes={can('manual')} key={sid} sid={sid} out={out} api={api} title={s.name} />
            <TapPass accept={(value) => send('scan', { value, sid, out, event: id() })} />
            {!can('manual') && (
              <small>
                QR only. Ask the owner for Record manually access to scan member ID barcodes.
              </small>
            )}
            {p.hosted && owner && !preview && (
              <Gate key={sid + out} sid={sid} tid={p.id} out={out} api={api} />
            )}
            <CameraBox
              feedback={
                <ScanResult
                  status={result || 'ready'}
                  message={p.appearance?.easy?.private && result === 'success' ? null : msg}
                  session={s.name}
                  tr={tr}
                />
              }
              barcodes={can('manual')}
              isBusy={() => lock.current}
              tr={tr}
              notify={(m) => {
                resultType('error')
                M(m)
              }}
              onCode={(value, source) =>
                source === 'Barcode'
                  ? send('manual', { value, sid, out })
                  : send('scan', { value, sid, out, event: id() })
              }
            />
            {can('manual') && <SchoolID accept={(value) => send('manual', { value, sid, out })} />}
            {can('offline') && !preview && (
              <button onClick={() => task(() => prepare(p, api, s, state))}>
                Prepare offline session
              </button>
            )}
          </>
        ) : (
          <p>
            {!onboarding &&
              tr(
                can('sessions')
                  ? 'Open a session under Sessions.'
                  : 'Ask your coordinator to open a session.',
              )}
          </p>
        )}
        {!preview && <button onClick={() => L(true)}>Open offline scanner</button>}
      </div>
    ),
    Sessions: () => (
      <div className="card stack">
        {p.hosted && !preview && <Agenda sessions={sessions} zone={p.zone} />}
        {can('sessions') && (
          <details>
            <summary>Event with multiple checkpoints</summary>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const { name, g, stops } = Object.fromEntries(new FormData(e.target))
                send('checkpoints', {
                  name,
                  g,
                  stops: stops
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }}
            >
              <label>
                Event
                <input required name="name" maxLength={50} />
              </label>
              <select aria-label="Event roster" name="g" hidden={!grouped}>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g === 'Everyone' ? 'No group' : g}
                  </option>
                ))}
              </select>
              <label>
                Checkpoints separated by commas
                <input required name="stops" placeholder="Entrance, Workshop, Lunch" />
              </label>
              <button>Open checkpoints</button>
            </form>
          </details>
        )}
        {can('sessions') && (
          <div className="row wrap">
            <button
              className="primary"
              onClick={() => open('New session', { g: defaultGroup, name: p.type })}
            >
              + Open session
            </button>
            <small>
              {today} · {p.start} – {p.end} · {p.zone}
            </small>
          </div>
        )}
        {can('manual') && active.length > 0 && (
          <>
            {pick}
            <div className="row wrap">
              <button
                onClick={() =>
                  open('Record manually', {
                    value: students.find((x) => x.g === s?.g && x.active)?.id,
                    out: false,
                  })
                }
              >
                Manual entry
              </button>
            </div>
          </>
        )}
        <Table
          headers={['Session', ...(grouped ? ['Group'] : []), 'Date', 'Status', '']}
          rows={sessions.map((x) => [
            x.name,
            ...(grouped ? [x.g === 'Everyone' ? '—' : x.g] : []),
            x.day,
            x.closed ? 'Finalized' : 'Open',
            !x.closed && can('sessions') ? (
              <button
                onClick={async () => {
                  if (
                    await askUser.confirm(
                      'Finalize this session? All pending members will be marked absent. Sync offline devices first.',
                    )
                  )
                    send('close', { sid: x.id })
                }}
              >
                Close
              </button>
            ) : owner && x.closed ? (
              <button
                onClick={async () =>
                  (await askUser.confirm('Move the session to the Recycle Bin?')) &&
                  send('recycle', { sid: x.id })
                }
              >
                Move to bin
              </button>
            ) : null,
          ])}
        />
      </div>
    ),
    Reports: () => (
      <div className="card stack">
        <section className="reportSummary" aria-label="Filtered totals">
          <div>
            <small>{tr('Records')}</small>
            <strong>{report.length.toLocaleString()}</strong>
          </div>
          <div>
            <small>{tr('Members')}</small>
            <strong>{new Set(report.map((r) => r.student)).size.toLocaleString()}</strong>
          </div>
          <div>
            <small>{tr('Sessions')}</small>
            <strong>{new Set(report.map((r) => r.sid)).size.toLocaleString()}</strong>
          </div>
        </section>
        <ReportOptions showGroup={showGroup} options={op} set={setOp} rows={rows} />
        <div className="row wrap reportActions">
          {owner && can('csv') && p.hosted && !preview && (
            <ShareReport
              key={JSON.stringify([p.id, state.uid, from, to, filter, q, op, state.revision])}
              title={p.title}
              from={from}
              to={to}
              members={students.filter((x) => x.active && (!filter || x.g === filter))}
              load={async (student) => {
                const current = await api({ action: 'state' })
                check(
                  current.role?.id === 'owner' &&
                    current.students?.some((x) => x.id === student && x.active),
                  'Access changed. Refresh the tracker.',
                )
                return narrow(await allRows(api, { action: 'report', from, to, export: true })).filter(
                  (x) => x.student === student,
                )
              }}
            />
          )}
          {can('csv') && (
            <>
              <button
                className="primary"
                onClick={() =>
                  task(async () => {
                    const d = narrow(await allRows(api, { action: 'report', from, to, export: true }))
                    check(d.length, 'No rows in range')
                    await toFile(
                      d.map((row) => Object.fromEntries(visibleCols.map((k) => [columns[k], row[k]]))),
                    )
                  })
                }
              >
                <Download /> {tr('Export CSV')}
              </button>
              <button
                onClick={() =>
                  task(async () => {
                    const data = narrow(await allRows(api, { action: 'report', from, to, export: true }))
                    check(data.length, 'No rows in range')
                    await save(
                      'Attendance.xlsx',
                      await workbook([
                        visibleCols.map((k) => columns[k]),
                        ...data.map((x) => visibleCols.map((k) => x[k])),
                      ]),
                      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    )
                  })
                }
              >
                Export Excel
              </button>
              {['student', ...(showGroup ? ['g'] : []), 'session'].map((key) => (
                <button
                  key={key}
                  onClick={() =>
                    task(async () => {
                      const rows = narrow(
                        await allRows(api, { action: 'report', from, to, export: true }),
                      )
                      check(rows.length, 'No records in range')
                      await toFile(
                        Object.entries(Object.groupBy(rows, (r) => r[key])).map(([k, list]) => {
                          const s = summary(list, p.excused)
                          return {
                            [columns[key]]: k,
                            ...(key === 'student' ? { Name: list[0].name } : {}),
                            Sessions: list.length,
                            Eligible: s.total,
                            Present: s.present,
                            Late: s.late,
                            Absent: s.absent,
                            Excused: s.exc,
                            'Half days': list.filter((x) => x.status === 'Half day').length,
                            'Early exits': list.filter((x) => x.status === 'Early departure').length,
                            'Rate %': s.rate ?? '',
                            Minutes: list.reduce((a, x) => a + (x.minutes || 0), 0),
                          }
                        }),
                      )
                    })
                  }
                >
                  {key === 'student' ? 'Member' : columns[key]} totals CSV
                </button>
              ))}
              <button
                onClick={() =>
                  task(async () => {
                    await api({ action: 'report', from, to, export: true })
                    if (window.AttendForgeFiles) window.AttendForgeFiles.print()
                    else window.print()
                  })
                }
              >
                <Printer /> Print / PDF
              </button>
            </>
          )}
        </div>
        <details className="noprint reportToolbox">
          <summary>{tr('Report tools and layouts')}</summary>
          <div className="stack">
            {owner && (
              <details className="noprint">
                <summary>Import attendance history</summary>
                <p>
                  Import the roster first. Use up to 500 rows, keeping each session in a single file.
                  Dates use YYYY-MM-DD and times use HH:MM. Existing sessions cannot be overwritten.
                </p>
                <button
                  onClick={() =>
                    save('History.csv', 'id,day,session,status,arrival,departure\n', 'text/csv')
                  }
                >
                  History template
                </button>
                <input
                  aria-label="Historical attendance CSV"
                  type="file"
                  accept=".csv"
                  onChange={(e) => {
                    const file = e.target.files[0]
                    e.target.value = ''
                    if (!file) return
                    task(async () => {
                      check(file.size <= 500000, 'Choose a smaller file.')
                      const d = Papa.parse(await file.text(), {
                        header: true,
                        skipEmptyLines: 'greedy',
                        transformHeader: (h) => {
                          const k = h.trim().toLowerCase()
                          return (
                            new Map([
                              ['date', 'day'],
                              ['member id', 'id'],
                              ['member number', 'id'],
                              ['member name', 'name'],
                              ['student id', 'id'],
                              ['student', 'id'],
                              ['time in', 'arrival'],
                              ['time out', 'departure'],
                            ]).get(k) || k
                          )
                        },
                        transform: (v) => v.trim(),
                      })
                      check(
                        !d.errors.length && d.data.length && d.data.length <= 500,
                        'Check file format and row count.',
                      )
                      if (
                        await askUser.confirm(
                          'Import ' + d.data.length + ' rows as finalized attendance?',
                        )
                      ) {
                        const r = await api({ action: 'historyImport', rows: d.data })
                        M(r.message)
                        reload()
                      }
                    })
                  }}
                />
              </details>
            )}
            <SavedReports scope={p.id + state.uid} op={op} apply={setOp} />
            <PaperSheet
              students={students}
              group={filter}
              title={p.title}
              authorize={can('csv') && (() => api({ action: 'report', from, to, export: true }))}
            />
            <Digest rows={report} p={p} />
            {can('csv') && p.hosted && !preview && (
              <Sheets
                scope={p.id + state.uid}
                load={async () => {
                  const data = narrow(await allRows(api, { action: 'report', from, to, export: true }))
                  check(data.length, 'No rows in range')
                  return [
                    visibleCols.map((k) => columns[k]),
                    ...data.map((x) => visibleCols.map((k) => x[k])),
                  ]
                }}
              />
            )}
          </div>
        </details>
        {!report.length && <p role="status">No matching records. Check the dates and filters.</p>}
        <Table
          key={JSON.stringify([q, filter, from, to, op.session, op.year, op.status])}
          headers={[...visibleCols.map((k) => columns[k]), '']}
          rows={report.map((x) => [
            ...visibleCols.map((k) =>
              k === 'status' ? (
                <span
                  style={
                    Object.hasOwn(p.paintStatus || {}, x.status)
                      ? { background: p.paintStatus[x.status][0], color: p.paintStatus[x.status][1] }
                      : undefined
                  }
                  className={'chip ' + (safeStatus[x.status] || 'blue')}
                >
                  {state.statuses
                    ?.filter((y) => y.name === x.status)
                    .map((y) => (
                      <b
                        key={y.name}
                        style={{ color: `color-mix(in srgb, ${y.color} 30%, currentColor)` }}
                      >
                        {y.icon}{' '}
                      </b>
                    ))}
                  {tr(x.status)}
                </span>
              ) : (
                x[k]
              ),
            ),
            can('correct') ? (
              <div className="row wrap">
                {owner && !!x.closed && (
                  <button
                    onClick={async () =>
                      (await askUser.confirm('Move this record to the Recycle Bin?')) &&
                      send('recycle', { sid: x.sid, student: x.student })
                    }
                  >
                    Move to bin
                  </button>
                )}
                <button
                  onClick={() =>
                    open('Correct record', {
                      choices: x.choices,
                      sid: x.sid,
                      value: x.student,
                      status: x.status === 'Pending' ? 'Present' : x.status,
                    })
                  }
                >
                  Correct
                </button>
              </div>
            ) : null,
          ])}
        />
        <Checks rows={rows} />
        <HeatMap rows={report} p={p} />
        <Absences rows={report} p={p} />
        <Rankings rows={report} p={p} />
      </div>
    ),
    Team: () => (
      <div className="card stack directory">
        <div className="row between wrap">
          <h2>{tr('Staff access')}</h2>
          {can('invite') && (
            <button className="primary" onClick={() => open('Invite staff', invite())}>
              Invite staff
            </button>
          )}
        </div>
        <div className="directoryTools">
          <label className="field">
            {tr('Find staff')}
            <input
              type="search"
              autoComplete="off"
              placeholder="Email or role…"
              value={staffSearch}
              onChange={(e) => setStaffSearch(e.target.value)}
            />
          </label>
          <label className="field">
            {tr('Filter by role')}
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">{tr('All roles')}</option>
              {staffRoles.map((id) => (
                <option key={id} value={id}>
                  {roleLabel(id)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row between wrap">
          <small role="status">
            {directory.length} of {staff.length} staff accounts
          </small>
          {(staffSearch || roleFilter) && (
            <button
              onClick={() => {
                setStaffSearch('')
                setRoleFilter('')
              }}
            >
              {tr('Clear staff filters')}
            </button>
          )}
        </div>
        <Table
          key={JSON.stringify([staffSearch, roleFilter])}
          headers={['Staff', 'Role', ...(grouped ? ['Groups'] : []), '']}
          rows={directory.map((x) => [
            x.email,
            roleLabel(x.role),
            ...(grouped
              ? [
                  JSON.parse(x.groupset).join(', ') ||
                    (state.roles.find((r) => r.id === x.role)?.scope === 'Assigned' ? 'None' : 'All'),
                ]
              : []),
            owner && x.uid !== state.uid ? (
              <div className="row wrap">
                <button
                  onClick={() =>
                    open('Change assignment', {
                      uid: x.uid,
                      role: x.role,
                      groups: JSON.parse(x.groupset),
                    })
                  }
                >
                  Assign
                </button>
                <button
                  onClick={async () =>
                    (await askUser.confirm(
                      'Offer ownership to ' + x.email + '? Once accepted you lose access.',
                    )) && send('transfer', { uid: x.uid })
                  }
                >
                  Transfer
                </button>
                <button
                  className="danger"
                  onClick={async () =>
                    (await askUser.confirm('Remove this account?')) && send('remove', { uid: x.uid })
                  }
                >
                  Remove
                </button>
              </div>
            ) : null,
          ])}
        />
        <h2>{tr('Pending invitations')}</h2>
        {!state.invites.length && <small>No outstanding invitations.</small>}
        {state.invites.map((x) => (
          <div key={x.email} className="row between">
            {x.email}
            {owner && <button onClick={() => send('cancelInvite', { email: x.email })}>Revoke</button>}
          </div>
        ))}
      </div>
    ),
    Activity: () => (
      <div className="card stack">
        <label className="field">
          {tr('Search activity')}
          <input
            type="search"
            autoComplete="off"
            value={activityQuery}
            placeholder="Account, action or detail…"
            onChange={(e) => setActivityQuery(e.target.value)}
          />
        </label>
        <div className="row between wrap">
          <small role="status">
            {events.length} of {state.logs.length} events
          </small>
          {activityQuery && (
            <button onClick={() => setActivityQuery('')}>{tr('Clear activity search')}</button>
          )}
        </div>
        <details>
          <summary>Before and after</summary>
          {events
            .filter((x) => x.detail?.includes(' → After '))
            .map((x, i) => (
              <p key={i}>
                {new Date(x.t).toLocaleString()} · {x.actor} · {x.action} · {x.detail}
              </p>
            ))}
        </details>
        <Table
          key={activityQuery}
          headers={['Time', 'Account', 'Action', 'Detail']}
          rows={events.map((x) => [new Date(x.t).toLocaleString(), x.actor, x.action, x.detail])}
        />
      </div>
    ),
    Health: () => (
      <div className="card stack">
        <Meter api={api} p={p} state={state} />
        <h3>Automated maintenance</h3>
        {state.heartbeat && <p>Last scheduled run · {new Date(state.heartbeat.at).toLocaleString()}</p>}
        {!!state.heartbeat?.alerts?.length && (
          <p className="note warn" role="alert">
            Check {state.heartbeat.alerts.join(', ')}
          </p>
        )}
        {state.heartbeat && Date.now() - state.heartbeat.at > 45 * 60000 && (
          <div className="note warn">
            No recent scheduled checks. Review the Cloudflare Cron Trigger.
          </div>
        )}
        <small>
          {p.hosted
            ? 'Scheduled checks run on the shared service. Contact the site operator if checks stop.'
            : 'Use Monitor-Windows.cmd in your deployed folder to set up independent outage and recovery emails.'}
        </small>
        {['Hosting', 'Google configuration', 'Google token exchange', 'Alert sent'].map((k) => {
          const item = state.health.find((x) => x.kind === k)
          return item ? (
            <p key={k}>
              <strong>{k}</strong> · {item.status} · {new Date(item.t).toLocaleString()}
            </p>
          ) : null
        })}
        <small>
          Last backup request ·{' '}
          {state.lastBackup ? new Date(state.lastBackup).toLocaleString() : 'None recorded'}. Confirm
          that the encrypted file was saved.
        </small>
        <p>
          {p.hosted
            ? state.monitoring
              ? 'Google identity check configured · every 30 days'
              : 'Optional Google identity check not configured'
            : p.maintenance
              ? 'Hosting every 15 minutes · Google token check every ' + p.interval + ' days'
              : 'Identity monitoring disabled'}
        </p>
        {!state.health.length && (
          <p>No checks recorded yet. Confirm the Worker schedule after deployment.</p>
        )}
        <Table
          headers={['Checked', 'Service', 'Result']}
          rows={state.health.map((x) => [new Date(x.t).toLocaleString(), x.kind, x.status])}
        />
      </div>
    ),
    Settings: () => (
      <div className="card stack">
        {p.hosted && owner && !preview && (
          <>
            <Admissions state={state} send={send} tid={p.id} />
            <Family excuses={state.excuses} members={state.family} send={send} tid={p.id} />
          </>
        )}
        <details>
          <summary>
            Retention · {state.retentionDays ? state.retentionDays + ' days' : 'Keep history'}
          </summary>
          <p>
            Daily maintenance permanently removes old finalized sessions, recycled records and activity
            history. Save a backup first. Zero keeps history indefinitely. Pending applications expire
            after 30 days.
          </p>
          <form
            key={state.retentionDays}
            onSubmit={async (e) => {
              e.preventDefault()
              const days = +e.target.days.value
              if (
                await askUser.confirm(
                  days
                    ? 'Permanently remove records older than ' + days + ' days during maintenance?'
                    : 'Keep all future records?',
                )
              )
                send('retentionDays', { days })
            }}
          >
            <label>
              Days to retain
              <input
                name="days"
                type="number"
                min="0"
                max="7300"
                required
                defaultValue={state.retentionDays}
              />
            </label>
            <button>Update retention</button>
          </form>
        </details>
        <Year state={state} send={send} />
        <details>
          <summary>Custom attendance statuses</summary>
          <p>Scoring applies to new sessions. Use Correct in Reports to set a status.</p>
          {state.statuses?.map((item, i) => (
            <div className="row wrap" key={item.name}>
              <span style={{ color: `color-mix(in srgb, ${item.color} 30%, currentColor)` }}>
                {item.icon}
              </span>
              {item.name} · {item.exclude ? 'Excluded' : item.credit + '%'}
              <button
                onClick={() =>
                  send('setStatuses', { statuses: state.statuses.filter((_, j) => j !== i) })
                }
              >
                Remove {item.name}
              </button>
            </div>
          ))}
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const v = Object.fromEntries(new FormData(e.target))
              send('setStatuses', {
                statuses: [
                  ...(state.statuses || []).filter((x) => x.name !== v.name),
                  { ...v, credit: +v.credit, exclude: !!v.exclude },
                ],
              })
            }}
          >
            <label>
              Status name
              <input name="name" required maxLength={45} />
            </label>
            <label>
              Credit %<input name="credit" type="number" min="0" max="100" defaultValue="100" required />
            </label>
            <label>
              Icon
              <input name="icon" defaultValue="★" maxLength={8} />
            </label>
            <label>
              Color
              <input name="color" type="color" defaultValue="#3651ab" />
            </label>
            <label>
              <input type="checkbox" name="exclude" /> Exclude from scoring
            </label>
            <button>Save or replace status</button>
          </form>
        </details>
        {p.hosted && (
          <details>
            <summary>
              Offline window · {state.offlineDays || 1} days · {state.delayed?.length || 0} for review
            </summary>
            <p>
              Older arrivals and closed-session scans need your approval when extended. Keep device
              clocks accurate.
            </p>
            <select
              aria-label="Offline window"
              value={state.offlineDays || 1}
              onChange={(e) => send('offlineDays', { days: +e.target.value })}
            >
              {[1, 3, 7].map((n) => (
                <option value={n} key={n}>
                  {n} days
                </option>
              ))}
            </select>
            {state.delayed?.map((d) => (
              <div className="row wrap" key={d.k}>
                {d.name} · {d.session} · {d.departure ? 'Out' : 'In'} ·{' '}
                {new Date(d.stamp).toLocaleString()} · {d.actor}
                {[true, false].map((approve) => (
                  <button
                    key={String(approve)}
                    onClick={() => send('reviewDelayed', { approve, key: d.k })}
                  >
                    {approve ? 'Approve' : 'Reject'}
                  </button>
                ))}
              </div>
            ))}
          </details>
        )}
        <h3>Staff roles</h3>
        <p>Saving roles revokes pending invitations and ownership offers. Check assignments first.</p>
        <Roles
          p={{ ...p, roles }}
          live
          set={(o) => {
            dirty.current = true
            V(o.roles)
          }}
        />
        <button
          className="primary"
          onClick={async () => {
            try {
              validRoles(roles, p.ownerLabel)
              if (await askUser.confirm('Apply permissions immediately?')) send('roles', { roles })
            } catch (e) {
              M(e.message)
            }
          }}
        >
          Save live roles
        </button>
        <details>
          <summary>
            Recycle Bin · {(state.bin?.length || 0) + students.filter((x) => !x.active).length}
          </summary>
          <p>
            Archived members receive a new QR credential when restored. Restoring a record in a removed
            session also requires restoring that session.
          </p>
          {students
            .filter((x) => !x.active)
            .map((x) => (
              <div key={x.id} className="row wrap">
                {x.name}
                <button onClick={() => send('archive', { id: x.id })}>Restore member</button>
              </div>
            ))}
          {state.bin?.map((x) => (
            <div key={JSON.stringify([x.sid, x.student])} className="row wrap">
              {x.day} · {x.session} · {x.name || 'Whole session'}
              <button onClick={() => send('undoRemoval', { sid: x.sid, student: x.student })}>
                Restore
              </button>
            </div>
          ))}
        </details>
        <h3>Encrypted attendance backup</h3>
        {copies}
        <p>
          Includes attendance, QR credentials, enrollments, roles, staff and audit history. Restore to an
          empty tracker under the same verified owner. Keep the passphrase separate.
        </p>
        <button
          onClick={() =>
            task(async () => {
              let pass = await askUser.prompt('Backup passphrase · at least 12 characters')
              if (pass)
                await save('Attendance.afbackup', JSON.stringify(await seal(pass, await archive(api))))
            })
          }
        >
          Download backup
        </button>
        <label className="btn">
          Restore to empty roster
          <input
            hidden
            type="file"
            accept=".afbackup"
            onChange={(e) => {
              const file = e.target.files[0]
              if (file)
                task(async () => {
                  const data = await unseal(
                    await askUser.prompt('Backup passphrase'),
                    JSON.parse(await file.text()),
                  )
                  if (
                    await askUser.confirm(
                      'Restore ' +
                        data.students.length +
                        ' members and ' +
                        data.marks.length +
                        ' attendance records?',
                    )
                  ) {
                    await recover(api, data)
                    reload()
                  }
                })
            }}
          />
        </label>
      </div>
    ),
  }
  if (local)
    return (
      <Entry p={originalProject} screen="Offline scanner">
        <Offline p={p} api={api} uid={state.uid} close={() => L(false)} />
      </Entry>
    )
  return (
    <div className={shellClass(p)} {...visual}>
      <aside>
        <Logo p={p} />
        <Navigation label="Tracker navigation" selected={page} layout={shellClass(p)}>
          {primary.map(navButton)}
          {!!secondary.length && (
            <button
              title={tr('More')}
              aria-label={tr('More')}
              className={secondary.includes(page) ? 'current' : ''}
              aria-haspopup="dialog"
              aria-expanded={more}
              onClick={() => showMore(true)}
            >
              <Ellipsis />
              <span>{tr('More')}</span>
            </button>
          )}
        </Navigation>
        {p.appearance?.whiteLabel === false && <small className="powered">AttendForge</small>}
        <button onClick={logout} title={preview ? 'Exit preview' : 'Sign out'}>
          <LogOut />
          {preview ? 'Exit preview' : 'Sign out'}
        </button>
      </aside>
      {more && secondary.length > 0 && (
        <Modal title={tr('More')} close={() => showMore(false)}>
          <div className="stack navExtra">{secondary.map(navButton)}</div>
        </Modal>
      )}
      <main ref={main}>
        {navigationMode(p) === 'Bottom' && (
          <div className="mobileBrand">
            <Logo p={p} />
          </div>
        )}
        <Reel p={p} page={page} />
        <div className="printOnly">
          <Logo p={p} />
          <p>
            {from} – {to} {grouped && (filter || 'All groups')}
          </p>
        </div>
        <div className="row between trackerHeading" {...heading(p, page)}>
          <Drawer mode={p.mode} label="Menu" title={p.title}>
            {primary.map(navButton)}
            {!!secondary.length && (
              <details className="navExtra" open={secondary.includes(page)}>
                <summary>
                  <Ellipsis />
                  {tr('More')}
                </summary>
                {secondary.map(navButton)}
              </details>
            )}
            <button onClick={logout}>
              <LogOut />
              {preview ? 'Exit preview' : 'Sign out'}
            </button>
          </Drawer>
          <Mode mode={mode} toggle={toggleMode} />
          <div>
            <small className="row" title={role.description}>
              <RoleIcon color={`color-mix(in srgb, ${role.color} 35%, currentColor)`} />
              {role.name} · {state.email}
            </small>
            <h1>{tr(page) || 'No pages assigned'}</h1>
            {p.hosted && (
              <small
                className="syncStatus noprint"
                data-live={!connection?.offline && !connection?.count && updated === 'Live'}
                role="status"
              >
                {connection?.offline ? 'Offline' : connection?.count ? 'Pending sync' : updated}
              </small>
            )}
          </div>
          <button aria-label={tr('Refresh data')} disabled={busy} onClick={reload}>
            <RotateCw />
          </button>
        </div>
        <div className="row wrap noprint trackerTools">
          {language}
          <Guide key={state.uid + role.id} nav={nav} identity={p.id + state.uid + role.id} go={change} />
          <Finder
            hosted={p.hosted}
            owner={owner}
            can={can}
            hasSession={!!s}
            tr={tr}
            nav={nav}
            students={students}
            sessions={sessions}
            go={(page, data) => {
              jump(page, data)
              if (page === 'Students' && data) Q(data)
              if (page === 'Reports' && data) {
                setOp((v) => ({ ...v, session: '', status: '', year: '' }))
                H(data.day)
                T(data.day)
                Q(data.name)
              }
              if (page === 'Scanner' && data) I(data.id)
            }}
          />
          <Inbox state={state} connection={connection} message={msg} tr={tr} go={jump} />
        </div>
        {onboarding && (
          <section aria-label={tr('First check-in')} className="card noprint afOnboard">
            <div className="row between">
              <strong>{tr('First check-in')}</strong>
              <button
                aria-label={tr('Dismiss checklist')}
                title={tr('Dismiss checklist')}
                onClick={finishSetup}
              >
                <X />
              </button>
            </div>
            <ol aria-live="polite">
              {['Create tracker', 'Add members', 'Open session', 'Start scanning'].map(
                (label, index) => {
                  const current = !enrolled.length ? 1 : !readySession ? 2 : 3
                  const done =
                    index === 0 || (index === 1 && !!enrolled.length) || (index === 2 && !!readySession)
                  return (
                    <li
                      key={label}
                      data-done={done}
                      aria-current={index === current ? 'step' : undefined}
                    >
                      <b aria-label={done ? tr('Complete') : undefined}>
                        {done ? <Check aria-hidden="true" /> : index + 1}
                      </b>
                      {tr(label)}
                    </li>
                  )
                },
              )}
            </ol>
            <div className="row wrap between">
              <span>
                {tr(
                  nextStep === 'Students'
                    ? 'Add a member or import a CSV file.'
                    : nextStep === 'Sessions'
                      ? 'Open a session for a group with members.'
                      : 'Scan a member pass to record attendance.',
                )}
              </span>
              {!(page === 'Scanner' && nextStep === 'Scanner' && readySession.id === sid) && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    visit(nextStep)
                    if (nextStep === 'Sessions') open('New session', { g: enrolled[0].g, name: p.type })
                    if (nextStep === 'Scanner') I(readySession.id)
                    if (nextStep === 'Students' && page === 'Students')
                      open('Add member', { g: defaultGroup })
                  }}
                >
                  {tr(
                    nextStep === 'Students'
                      ? 'Add members'
                      : nextStep === 'Sessions'
                        ? 'Open session'
                        : 'Start scanning',
                  )}
                </button>
              )}
            </div>
          </section>
        )}
        <RefreshNotice
          blocked={busy || page === 'Scanner' || !!connection?.count || !!connection?.offline || !!modal}
        />
        {transfer && (
          <div className="card">
            <p>Ownership transfer pending · expires {new Date(transfer.until).toLocaleString()}</p>
            <button
              onClick={async () =>
                (await askUser.confirm('Confirm ownership change?')) &&
                send(owner ? 'cancelTransfer' : 'takeOwnership')
              }
            >
              {owner ? 'Cancel transfer' : 'Accept ownership'}
            </button>
          </div>
        )}
        {preview && request?.sample}
        {!modal && !['pending', 'saving', 'duplicate', 'retry', 'warning'].includes(result) && (
          <Receipt
            key={'receipt-' + attempt}
            p={p}
            msg={msg}
            error={result === 'error'}
            preview={preview}
          />
        )}
        {msg && !modal && !(page === 'Scanner' && s) && (
          <div key={attempt} className="note" role="status" data-result={result || undefined}>
            {msg}
          </div>
        )}
        {['Overview', 'Reports'].includes(page) && (
          <div className="filterArea noprint">
            <button
              className="filterSwitch"
              aria-controls={filterId}
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <span>{tr(filtersOpen ? 'Hide filters' : 'Filters')}</span>
              <span>
                {from || 'From?'} – {to || 'To?'}
                {filter || q || (page === 'Reports' && (op.session || op.year || op.status))
                  ? ' · ' + tr('Filtered')
                  : ''}
              </span>
            </button>
            <div id={filterId} className="row wrap filters">
              <Field label="From" type="date" value={from} onChange={H} />
              <Field label="To" type="date" value={to} onChange={T} />
              {grouped && (
                <Field
                  label="Group"
                  value={filter}
                  onChange={Z}
                  options={[{ label: 'All groups', value: '' }, ...gopt]}
                />
              )}
              <label className="field rosterSearch">
                <span>Search</span>
                {search}
              </label>
              {(q ||
                filter ||
                from !== weekStart ||
                to !== today ||
                (page === 'Reports' && (op.session || op.year || op.status))) && (
                <button
                  onClick={() => {
                    Q('')
                    Z('')
                    H(weekStart)
                    T(today)
                    if (page === 'Reports') setOp((v) => ({ ...v, session: '', status: '', year: '' }))
                  }}
                >
                  {tr('Clear filters')}
                </button>
              )}
            </div>
            {invalidDates && (
              <p role="alert" className="note warn">
                {!from || !to
                  ? 'Choose both dates or clear filters.'
                  : 'Choose an end date on or after the start date.'}
              </p>
            )}
          </div>
        )}
        {(!invalidDates || !['Overview', 'Reports'].includes(page)) && content[page]?.()}
      </main>
      {modal && (
        <Modal
          wide={modal === 'QR cards' && cards.length > 1}
          variant={modal === 'QR cards' && cards.length === 1 ? 'memberPass' : ''}
          title={modal === 'QR cards' && cards.length === 1 ? 'Member QR' : modal}
          close={() => {
            D(null)
            C([])
          }}
        >
          <div className="stack">
            {msg && (
              <p className="note" role="alert">
                {msg}
              </p>
            )}
            {modal === 'QR cards' ? (
              <>
                {cards.length === 1 && (
                  <div className="cards">
                    <Badge p={p} record={cards[0]} />
                  </div>
                )}
                <div className="row wrap noprint passActions">
                  <button
                    onClick={() =>
                      window.AttendForgeFiles ? window.AttendForgeFiles.print() : window.print()
                    }
                  >
                    Print / PDF
                  </button>
                  {cards.length > 1 && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        task(async () => {
                          const zip = new JSZip()
                          cards.forEach((x, i) =>
                            zip.file(
                              i + 1 + '-' + x.id.replace(/[^a-z0-9_-]/gi, '_') + '.png',
                              x.url.split(',')[1],
                              { base64: true },
                            ),
                          )
                          await save(
                            'QR-cards.zip',
                            await zip.generateAsync({ type: 'blob' }),
                            'application/zip',
                          )
                        })
                      }
                    >
                      Download ZIP
                    </button>
                  )}
                  {cards.length === 1 && (
                    <>
                      <button
                        className="primary"
                        onClick={() =>
                          task(async () => {
                            await save(
                              'Member.png',
                              Uint8Array.from(atob(cards[0].url.split(',')[1]), (x) => x.charCodeAt(0)),
                              'image/png',
                            )
                          })
                        }
                      >
                        Save PNG
                      </button>
                      <ShareQR url={cards[0].url} />
                      <button
                        className="replacePass"
                        onClick={async () =>
                          (await askUser.confirm('Invalidate this card and issue a new one?')) &&
                          send('rotate', { id: cards[0].id })
                        }
                      >
                        Replace QR
                      </button>
                    </>
                  )}
                </div>
                <style>
                  {'@page { size: ' + (p.card.paper === 'Letter' ? 'Letter' : 'A4') + ';margin:10mm; }'}
                </style>
                {cards.length > 1 && (
                  <div className="cards">
                    {cards.map((x) => (
                      <Badge p={p} record={x} key={x.id} />
                    ))}
                  </div>
                )}
              </>
            ) : modal === 'Invitation link' ? (
              <>
                {p.hosted && <JoinCode logo={p.logo} card={p.card} value={form.link} />}
                <p>Share privately with the recipient. Expires in 48 hours.</p>
                <input
                  aria-label="Invitation link"
                  readOnly
                  value={form.link}
                  onFocus={(e) => e.target.select()}
                />
                <button
                  onClick={() =>
                    task(async () => {
                      await navigator.clipboard.writeText(form.link)
                      M('Copied')
                    })
                  }
                >
                  Copy
                </button>
              </>
            ) : (
              <>
                {['Add member', 'Edit member'].includes(modal) && (
                  <>
                    {modal === 'Add member' && (
                      <>
                        <small>Enter a name or ID. Blank IDs are generated automatically.</small>
                        {f('id', 'Member ID')}
                      </>
                    )}
                    {f('name', 'Member name')}
                    {mailOwner && f('contactEmail', 'QR email (optional · owner only)')}
                    {(groups.length > 1 || groups[0] !== 'Everyone') && f('g', 'Group', gopt)}
                    {(modal === 'Add member' || can('attributes')) &&
                      state.fields.map((x) => (
                        <Field
                          key={x.name}
                          label={x.name + (x.required ? ' *' : '')}
                          type={x.type === 'Number' ? 'text' : x.type.toLowerCase()}
                          maxLength={150}
                          value={form.extra?.[x.name] || ''}
                          onChange={(v) => fields({ extra: { ...form.extra, [x.name]: v } })}
                        />
                      ))}
                  </>
                )}
                {modal === 'Import members' && (
                  <>
                    {grouped && form.missing?.length > 0 && (
                      <Field
                        label="Group for rows without one"
                        value={form.fallback}
                        options={gopt}
                        onChange={(g) =>
                          fields({
                            fallback: g,
                            rows: form.rows.map((x, i) => (form.missing.includes(i) ? { ...x, g } : x)),
                          })
                        }
                      />
                    )}
                    <small>
                      Review {form.rows.length} members. Each batch of 100 saves separately. If
                      interrupted, check saved rows before retrying.
                    </small>
                  </>
                )}
                {modal === 'Import members' && (
                  <Table
                    headers={[
                      'ID',
                      'Name',
                      ...(mailOwner ? ['QR email'] : []),
                      ...(grouped ? ['Group'] : []),
                    ]}
                    rows={form.rows.map((x) => [
                      x.id,
                      x.name,
                      ...(mailOwner
                        ? [
                            !x.contactEmail
                              ? 'Missing'
                              : validAddress(x.contactEmail)
                                ? x.contactEmail
                                : 'Check address',
                          ]
                        : []),
                      ...(grouped ? [x.g === 'Everyone' ? '—' : x.g] : []),
                    ])}
                  />
                )}
                {['Add group', 'Rename group'].includes(modal) && f('name', 'Group name')}
                {modal === 'New session' && (
                  <>
                    {f('name', 'Session name')}
                    <SessionOptions form={form} fields={fields} />
                    {(groups.length > 1 || groups[0] !== 'Everyone') && f('g', 'Group', gopt)}
                  </>
                )}
                {modal === 'Record manually' && (
                  <>
                    {f(
                      'value',
                      'Member',
                      students
                        .filter((x) => x.active && x.g === s?.g)
                        .map((x) => ({ label: x.name + ' · ' + x.id, value: x.id })),
                    )}
                    {!!s?.checkout && (
                      <Toggle value={form.out} onChange={(out) => fields({ out })}>
                        Check-out
                      </Toggle>
                    )}
                  </>
                )}
                {modal === 'Correct record' && (
                  <>
                    {f('status', 'New status', form.choices || ['Present', 'Late', 'Absent', 'Excused'])}
                    {f('reason', 'Reason for correction')}
                  </>
                )}
                {['Invite staff', 'Change assignment'].includes(modal) && (
                  <>
                    {modal === 'Invite staff' && f('email', 'Recipient Google email', null, 'email')}
                    {f(
                      'role',
                      'Role',
                      state.roles.filter((r) => r.enabled).map((r) => ({ label: r.name, value: r.id })),
                    )}
                    {selected?.scope === 'Assigned' && (
                      <UnitPicker state={state} onSelect={(groups) => fields({ groups })} />
                    )}
                    {selected?.scope === 'Assigned' &&
                      groups.map((g) => (
                        <Toggle
                          key={g}
                          value={form.groups.includes(g)}
                          onChange={(on) =>
                            fields({
                              groups: on ? [...form.groups, g] : form.groups.filter((x) => x !== g),
                            })
                          }
                        >
                          {g}
                        </Toggle>
                      ))}
                  </>
                )}
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    switch (modal) {
                      case 'Add member':
                        send('import', {
                          rows: [
                            {
                              ...form,
                              id: form.id?.trim() || id().slice(0, 12),
                              name: form.name?.trim() || form.id?.trim(),
                            },
                          ],
                        })
                        break
                      case 'Import members':
                        task(async () => {
                          let done = 0
                          try {
                            while (done < form.rows.length) {
                              const rows = form.rows.slice(done, done + 100)
                              await api({ action: 'import', rows })
                              done += rows.length
                              M(done + ' of ' + form.rows.length + ' members added')
                            }
                            D(null)
                            M('Imported ' + done + ' members')
                          } catch (e) {
                            fields({
                              rows: form.rows.slice(done),
                              missing: form.missing?.filter((i) => i >= done).map((i) => i - done),
                            })
                            throw Error(done + ' members imported. Check remaining rows. ' + e.message)
                          } finally {
                            reload()
                          }
                        })
                        break
                      case 'Edit member':
                        send('edit', form)
                        break
                      case 'Rename group':
                        send('renameGroup', form)
                        break
                      case 'Add group':
                        send('addGroup', { name: form.name })
                        break
                      case 'New session':
                        send('open', form)
                        break
                      case 'Correct record':
                        send('correct', form)
                        break
                      case 'Record manually':
                        send('manual', { ...form, sid })
                        break
                      case 'Invite staff':
                        send('invite', form, (r) =>
                          open('Invitation link', {
                            link:
                              (preview ? 'https://preview.invalid' : location.origin) +
                              (p.hosted ? '/#t=' + p.id + '&invite=' : '/#invite=') +
                              r.code,
                          }),
                        )
                        break
                      case 'Change assignment':
                        send('assign', form)
                    }
                  }}
                >
                  {modal === 'Invite staff' ? 'Generate invitation' : 'Save'}
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
