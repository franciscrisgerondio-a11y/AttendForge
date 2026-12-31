import { Drawer, Mode, useMode } from './controls.jsx'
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
      {p.logo && <img alt="" src={p.logo} />}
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
export function Stats({ rows, p }) {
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
          <small>{n}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  )
}
function Analytics({ rows, p, role }) {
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
    <div className="afDash">
      <Stats rows={rows} p={p} />
      {show('trend') && (
        <div className="card stack">
          <h3>Attendance trend</h3>
          {sorted.length ? (
            <div className="chart" role="region" aria-label="Attendance trend by date" tabIndex={0}>
              {sorted.map(([k, rs]) => {
                let s = summary(rs, p.excused)
                return (
                  <div key={k}>
                    <small>{s.rate ?? '—'}%</small>
                    <b style={{ height: (s.rate || 1) + 'px' }} />
                    <small>{k.slice(5)}</small>
                  </div>
                )
              })}
            </div>
          ) : (
            <p>Open a session to see attendance here.</p>
          )}
          <small>Target {p.threshold}% · Average of eligible credits under each session’s rules</small>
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
          <h3>Students below target</h3>
          <Table
            headers={['Student', ...h.slice(1)]}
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
            headers={['Student', 'Rate', 'Latest absence streak', 'Mean arrival', 'Offline scans']}
            rows={studentStats}
          />
        </details>
      )}
    </div>
  )
}
export function Tracker({
  p,
  api,
  logout,
  profileChanged,
  syncGeneration = 0,
  connection,
  blocked,
  offline,
  preview = false,
  request,
  onNavigate,
}) {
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
  const [op, setOp] = useState({
    cols: ['day', 'session', 'g', 'student', 'name', 'status', 'arrival', 'departure', 'minutes'],
    year: '',
    session: '',
    status: '',
  })
  const [result, resultType] = useState('')
  const originalProject = p
  const [mode, toggleMode] = useMode(p, preview)
  p = screenProject(
    mode === p.mode
      ? p
      : {
          ...p,
          mode,
          appearance: p.alternate ? { ...p.alternate, image: p.appearance?.image } : p.appearance,
        },
    page,
  )
  const visual = useAppearance(p, page, brandStyle(p), !!state?.role && !local)
  const lock = useRef(false),
    today = clock(p.zone).date,
    [from, H] = useState(new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10)),
    [to, T] = useState(today)
  const can = (k) => state?.role?.perm.includes(k)
  const main = useRef(null)
  const change = (page) => {
    const pane = main.current?.closest('.viewportinner')
    if (pane) pane.scrollTop = 0
    else window.scrollTo(0, 0)
    P(page)
    resultType('')
    M('')
    Q('')
    Z('')
    O(false)
    D(null)
  }
  const reload = () => R((x) => x + 1),
    fields = (o) => F((x) => ({ ...x, ...o })),
    open = (kind, obj = {}) => {
      F(obj)
      D(kind)
      M('')
    }
  async function task(fn) {
    if (lock.current) {
      M('Still saving. Please scan again when ready.')
      return
    }
    lock.current = true
    B(true)
    M('')
    try {
      await fn()
    } catch (e) {
      resultType('error')
      M(e.message)
    } finally {
      lock.current = false
      B(false)
    }
  }
  const send = (action, params = {}, after) =>
    task(async () => {
      const r = await api({ ...params, action })
      if (r.sid) I(r.sid)
      D(null)
      resultType(r.warning ? 'error' : 'success')
      M(r.message || 'Saved')
      if (action === 'scan' && p.feedback === 'Vibrate') navigator.vibrate?.(100)
      if (action === 'scan' && p.feedback === 'Sound')
        try {
          const ctx = new AudioContext(),
            o = ctx.createOscillator(),
            g = ctx.createGain()
          g.gain.value = 0.06
          o.frequency.value = 850
          o.connect(g)
          g.connect(ctx.destination)
          o.start()
          o.stop(ctx.currentTime + 0.14)
          o.onended = () => ctx.close()
        } catch {}
      if (after) await after(r)
      if (action === 'roles') dirty.current = false
      if (action !== 'scan') reload()
    })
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
          open.modal === 'Edit student' &&
          JSON.stringify(state?.students?.find((x) => x.id === open.form.id)) !==
            JSON.stringify(s.students?.find((x) => x.id === open.form.id))
        ) {
          D(null)
          M('Another user updated this student. Reopen the record to review the changes.')
        }
        S(s)
        if (s.locked) return
        const nav = available(s.role)
        P((v) => (nav.includes(v) ? v : nav.includes(s.role.home) ? s.role.home : nav[0] || ''))
        I((v) =>
          s.sessions?.find((x) => x.id === v && !x.closed)
            ? v
            : s.sessions?.find((x) => !x.closed)?.id || '',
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
    if ((page === 'Overview' || page === 'Reports') && from && to && can('records'))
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
    grouped = groups.some((g) => g !== 'Everyone'),
    gopt = groups.map((g) => (g === 'Everyone' ? { label: 'No group', value: g } : g))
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
            I(e.target.value)
            O(false)
          }}
          disabled={!active.length}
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
    (x.name + ' ' + x.id + ' ' + x.g).toLowerCase().includes(q.toLowerCase()),
  )
  const narrow = (items) =>
    items.filter(
      (x) =>
        (!filter || x.g === filter) &&
        (page !== 'Reports' || ['year', 'session', 'status'].every((k) => !op[k] || x[k] === op[k])) &&
        (x.student + ' ' + x.name + ' ' + x.session).toLowerCase().includes(q.toLowerCase()),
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
      check(list.length, 'No active students selected.')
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
      aria-description="Search by name or student ID"
      placeholder="Name or ID"
      type="search"
      value={q}
      onChange={(e) => Q(e.target.value)}
    />
  )
  const content = {
    Overview: () => (
      <>
        <Analytics rows={report} p={p} role={role} />
        {(!role.widgets || role.widgets.includes('trend')) && <Insights rows={report} p={p} />}
      </>
    ),
    Students: () => (
      <div className="card stack">
        <div className="row wrap">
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
          {owner && p.hosted && !preview && (
            <details className="groupTools">
              <summary>{grouped ? 'Manage groups' : 'Groups (optional)'}</summary>
              <div className="stack">
                <button onClick={() => open('Add group', { name: '' })}>Add group</button>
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
              <button className="primary" onClick={() => open('Add student', { g: groups[0] })}>
                <UserRoundPlus /> Add student
              </button>
              <label className="btn">
                Import CSV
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
                          transformHeader: (h) => h.trim().toLowerCase(),
                        })
                        check(
                          !parsed.errors.some((e) => e.type !== 'Delimiter') && parsed.data.length,
                          'Review CSV formatting.',
                        )
                        const rows = parsed.data.map((x) => ({
                            id: x.id?.trim() || id().slice(0, 12),
                            name: x.name?.trim() || x['full name']?.trim() || x.id?.trim(),
                            g: x.group?.trim() || groups[0],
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
                        open('Import students', { rows })
                      })
                  }}
                />
              </label>
              <button
                onClick={() =>
                  save(
                    'Students.csv',
                    Papa.unparse([
                      {
                        id: 'S-101',
                        name: 'Sample Student',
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
          {can('qr') && (
            <button onClick={() => printCards(filtered.filter((x) => x.active))}>
              <Printer /> Print cards
            </button>
          )}
        </div>
        {search}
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
                      'Permanently de-identify this archived student and remove linked personal data? Prior backups are separate.',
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
              {can('edit') && <button onClick={() => open('Edit student', x)}>Edit</button>}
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
                Record check-out
              </Toggle>
            )}
            <CameraBox
              notify={(m) => {
                resultType('error')
                M(m)
              }}
              onCode={(value) => send('scan', { value, sid, out, event: id() })}
            />
            {can('offline') && !preview && (
              <button onClick={() => task(() => prepare(p, api, s, state))}>
                Prepare offline session
              </button>
            )}
          </>
        ) : (
          <p>
            {p.shared
              ? 'Add participants under Students or import a CSV to begin.'
              : 'Open a session under Sessions or ask your coordinator.'}
          </p>
        )}
        {!preview && <button onClick={() => L(true)}>Open offline scanner</button>}
      </div>
    ),
    Sessions: () => (
      <div className="card stack">
        {can('sessions') && (
          <div className="row wrap">
            <button
              className="primary"
              onClick={() => open('New session', { g: groups[0], name: p.type })}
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
                      'Finalize this session? All pending students will be marked absent. Sync offline devices first.',
                    )
                  )
                    send('close', { sid: x.id })
                }}
              >
                Close
              </button>
            ) : null,
          ])}
        />
      </div>
    ),
    Reports: () => (
      <div className="card stack">
        <ReportOptions showGroup={showGroup} options={op} set={setOp} rows={rows} />
        <div className="row wrap">
          {can('csv') && (
            <>
              <button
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
                <Download /> Export CSV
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
                  {key === 'student' ? 'Student' : columns[key]} totals CSV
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
          <small>{report.length} records</small>
        </div>
        <Table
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
                  {x.status}
                </span>
              ) : (
                x[k]
              ),
            ),
            can('correct') ? (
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
            ) : null,
          ])}
        />
      </div>
    ),
    Team: () => (
      <div className="card stack">
        {can('invite') && (
          <button className="primary" onClick={() => open('Invite staff', invite())}>
            Invite staff
          </button>
        )}
        <Table
          headers={['Staff', 'Role', ...(grouped ? ['Groups'] : []), '']}
          rows={staff.map((x) => [
            x.email,
            x.role === 'owner' ? p.ownerLabel : state.labels[x.role],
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
        <h3>Pending invitations</h3>
        {state.invites.map((x) => (
          <div key={x.email} className="row between">
            {x.email}
            {owner && <button onClick={() => send('cancelInvite', { email: x.email })}>Revoke</button>}
          </div>
        ))}
      </div>
    ),
    Activity: () => (
      <div className="card">
        <Table
          headers={['Time', 'Account', 'Action', 'Detail']}
          rows={state.logs.map((x) => [new Date(x.t).toLocaleString(), x.actor, x.action, x.detail])}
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
        <Year state={state} send={send} />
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
        <h3>Encrypted attendance backup</h3>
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
                        ' students and ' +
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
          {nav.map((n) => {
            const Icon = symbols[sections.indexOf(n)]
            return (
              <button
                key={n}
                aria-label={n}
                title={n}
                aria-current={n === page ? 'page' : undefined}
                className={n === page ? 'current' : ''}
                onClick={() => {
                  change(n)
                  onNavigate?.(n)
                }}
              >
                <Icon />
                <span>{n}</span>
              </button>
            )
          })}
        </Navigation>
        {p.appearance?.whiteLabel === false && <small className="powered">AttendForge</small>}
        <button onClick={logout} title={preview ? 'Exit preview' : 'Sign out'}>
          <LogOut />
          {preview ? 'Exit preview' : 'Sign out'}
        </button>
      </aside>
      <main ref={main}>
        {navigationMode(p) === 'Bottom' && (
          <div className="mobileBrand">
            <Logo p={p} />
          </div>
        )}
        {p.banner && !heading(p, page).style && page === 'Overview' && (
          <img className="banner" src={p.banner} alt="" />
        )}
        <div className="printOnly">
          <Logo p={p} />
          <p>
            {from} – {to} {grouped && (filter || 'All groups')}
          </p>
        </div>
        <div className="row between trackerHeading" {...heading(p, page)}>
          <Drawer mode={p.mode} label="Menu" title={p.title}>
            {nav.map((n) => {
              const Icon = symbols[sections.indexOf(n)]
              return (
                <button
                  key={n}
                  aria-label={n}
                  title={n}
                  aria-current={n === page ? 'page' : undefined}
                  className={n === page ? 'current' : ''}
                  onClick={() => {
                    change(n)
                    onNavigate?.(n)
                  }}
                >
                  <Icon />
                  <span>{n}</span>
                </button>
              )
            })}
          </Drawer>
          <Mode mode={mode} toggle={toggleMode} />
          <div>
            <small className="row" title={role.description}>
              <RoleIcon color={role.color} />
              {role.name} · {state.email}
            </small>
            <h1>{page || 'No pages assigned'}</h1>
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
          <button aria-label="Refresh data" disabled={busy} onClick={reload}>
            <RotateCw />
          </button>
        </div>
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
        {!modal && <Receipt p={p} msg={msg} error={result === 'error'} preview={preview} />}
        {msg && !modal && (
          <div className="note" role="status" data-result={result || undefined}>
            {msg}
          </div>
        )}
        {['Overview', 'Reports'].includes(page) && (
          <div className="row wrap filters">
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
          </div>
        )}
        {content[page]?.()}
      </main>
      {modal && (
        <Modal
          wide={modal === 'QR cards'}
          title={modal}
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
                <div className="row wrap noprint">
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
                        onClick={() =>
                          task(async () => {
                            await save(
                              'Student.png',
                              Uint8Array.from(atob(cards[0].url.split(',')[1]), (x) => x.charCodeAt(0)),
                              'image/png',
                            )
                          })
                        }
                      >
                        Save PNG
                      </button>
                      <button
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
                <div className="cards">
                  {cards.map((x) => (
                    <Badge p={p} record={x} key={x.id} />
                  ))}
                </div>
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
                {['Add student', 'Edit student'].includes(modal) && (
                  <>
                    {modal === 'Add student' && (
                      <>
                        <small>Enter a name or ID. Blank IDs are generated automatically.</small>
                        {f('id', 'Student ID')}
                      </>
                    )}
                    {f('name', 'Student name')}
                    {(groups.length > 1 || groups[0] !== 'Everyone') && f('g', 'Group', gopt)}
                    {(modal === 'Add student' || can('attributes')) &&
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
                {modal === 'Import students' && (
                  <small>
                    Review {form.rows.length} students. Each batch of 100 saves separately. If
                    interrupted, check saved rows before retrying.
                  </small>
                )}
                {modal === 'Import students' && (
                  <Table
                    headers={['ID', 'Name', ...(grouped ? ['Group'] : [])]}
                    rows={form.rows.map((x) => [
                      x.id,
                      x.name,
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
                      'Student',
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
                      case 'Add student':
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
                      case 'Import students':
                        task(async () => {
                          let done = 0
                          try {
                            while (done < form.rows.length) {
                              const rows = form.rows.slice(done, done + 100)
                              await api({ action: 'import', rows })
                              done += rows.length
                              M(done + ' of ' + form.rows.length + ' students added')
                            }
                            D(null)
                            M('Imported ' + done + ' students')
                          } catch (e) {
                            fields({ rows: form.rows.slice(done) })
                            throw Error(done + ' students imported. Check remaining rows. ' + e.message)
                          } finally {
                            reload()
                          }
                        })
                        break
                      case 'Edit student':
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
