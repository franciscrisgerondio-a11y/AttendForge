import { Forecast } from './Forecast.jsx'
import { askUser } from './ask.js'
import React, { useEffect, useState } from 'react'
import { seal, unseal } from './scanner.jsx'
import { Field, Toggle, save } from './ui.jsx'
import { check, summary, id, validRoles } from './model.js'
import { quota } from './policy.js'
export async function allRows(api, body, active = () => true, onRevision) {
  let data = [],
    cursor = 0,
    revision
  do {
    check(active(), 'Selection changed. Open a new preview.')
    const page = await api({ ...body, cursor, revision, export: !!body.export && !cursor })
    check(active(), 'Selection changed. Open a new preview.')
    check(!revision || revision === page.revision, 'Attendance changed. Refresh the report.')
    check(!page.cursor || page.cursor > cursor, 'Report pagination failed. Refresh and retry.')
    data.push(...page.rows)
    revision = page.revision
    cursor = page.cursor
  } while (cursor)
  onRevision?.(revision)
  return data.sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name))
}
export async function archive(api, progress = () => {}) {
  let pages = 0
  let next = {},
    data = {}
  while (next) {
    const r = await api({ action: 'backupPage', revision: data.revision, ...next })
    progress(++pages, r.table)
    Object.assign(data, r.meta)
    ;(data[r.table] ??= []).push(...r.rows)
    next = r.next
  }
  return data
}
export async function inspectBackup(api, data) {
  check(data && [1, 2].includes(data.version), 'Unsupported attendance backup version.')
  check(
    JSON.stringify(data).length <= 20000000,
    'Backup too large for web restore. Use provider recovery.',
  )
  const target = await api({ action: 'recoveryInfo' })
  check(data.project === target.project, 'Backup belongs to another tracker. Open the original tracker.')
  const modern = data.version === 2
  const tables = modern ? Object.keys(target.fields) : ['students', 'sessions', 'marks']
  for (const name of tables) {
    if (
      data[name] === undefined &&
      ['recycle', 'family', 'delayed', 'excuses', 'applicants'].includes(name)
    )
      continue
    check(
      Array.isArray(data[name]) &&
        data[name].every((row) => row && target.fields[name].every((k) => Object.hasOwn(row, k))),
      'Incomplete backup table · ' + name,
    )
  }
  if (modern) {
    check(
      data.owner === target.owner &&
        data.staff.filter((x) => x.role === 'owner').length === 1 &&
        data.staff.find((x) => x.role === 'owner').uid === target.owner,
      'Use the original verified owner account.',
    )
    validRoles(data.roles, target.ownerLabel)
    check(
      data.staff.every((x) => x.role === 'owner' || data.roles.some((r) => r.id === x.role)),
      'Missing staff role.',
    )
    check(
      data.students.every((x) => target.groups.includes(x.g)),
      'Restore the original groups first.',
    )
  }
  const members = new Set(data.students.map((x) => x.id)),
    sessions = new Set(data.sessions.map((x) => x.id))
  check(
    members.size === data.students.length &&
      sessions.size === data.sessions.length &&
      new Set(data.students.map((x) => x.qr)).size === members.size,
    'Duplicate member, QR or session.',
  )
  const seen = new Set()
  for (const r of data.marks) {
    const k = JSON.stringify([r.sid, r.student])
    check(
      !seen.has(k) &&
        sessions.has(r.sid) &&
        (members.has(r.student) || (r.name === 'Removed student' && /^Removed-/.test(r.student))),
      'Duplicate or unmatched attendance.',
    )
    seen.add(k)
  }
  return target
}
const emptyTarget = (t) => !Object.values(t.counts).some(Boolean)
export async function recover(api, data, { signal, progress = () => {}, revision } = {}) {
  const target = await inspectBackup(api, data)
  check(emptyTarget(target), 'Restore requires an empty roster and session history.')
  check(revision === undefined || revision === target.revision, 'Target changed. Verify the file again.')
  const batch = id(),
    json = JSON.stringify(data),
    parts = Math.ceil(json.length / 150000)
  let committed = false
  const stop = () => check(!signal?.aborted, 'Cancelled before commit. No attendance was replaced.')
  try {
    for (let part = 0; part < parts; part++) {
      stop()
      progress(part, parts, 'Uploading')
      await api({
        action: 'restorePart',
        batch,
        part,
        chunk: json.slice(part * 150000, (part + 1) * 150000),
      })
    }
    stop()
    progress(parts, parts, 'Applying and verifying')

    try {
      await api({ action: 'restore', batch, parts, targetRevision: target.revision })
      committed = true
    } catch (error) {
      const info = await api({ action: 'recoveryInfo' }).catch(() => null)
      if (!info)
        throw Error('Restore outcome unknown. Reconnect and check the destination before retrying.')
      if (info.lastRestore !== batch)
        throw Error(error.message + ' Check the destination before retrying.')
      committed = true
    }
    const info = await api({ action: 'recoveryInfo' }).catch(() => null)
    check(
      info?.lastRestore === batch && Object.entries(info.counts).every(([k, n]) => data[k].length === n),
      'Restore submitted. Could not verify the destination counts. Refresh and check the tracker before retrying.',
    )
    return info.counts
  } catch (e) {
    if (!committed) await api({ action: 'restoreCancel', batch }).catch(() => {})
    throw e
  }
}
export function RecoveryPanel({ api, state, connection, reload, hosted, copies, preview }) {
  const [info, setInfo] = useState(null),
    [message, say] = useState(''),
    [progress, setProgress] = useState(null)
  const [requested, request] = useState(state.lastBackup)
  const controller = React.useRef(null)
  const blocked = preview || connection?.offline || connection?.count > 0
  const blockedRef = React.useRef(blocked)
  blockedRef.current = blocked
  useEffect(() => () => controller.current?.abort(), [])
  const run = async (fn) => {
    if (controller.current) return
    const c = new AbortController()
    controller.current = c
    setProgress({ label: 'Checking', cancel: true })
    say('')
    try {
      await fn(c.signal)
    } catch (e) {
      say(
        e.name === 'OperationError' || e instanceof SyntaxError || e.name === 'InvalidCharacterError'
          ? 'Check the passphrase or select an intact backup. The file could not be opened.'
          : e.message,
      )
    } finally {
      controller.current = null
      setProgress(null)
    }
  }
  const ensure = (signal) => {
    check(!signal.aborted, 'Cancelled before commit.')
    check(!blockedRef.current, 'Reconnect and sync outstanding changes first.')
  }
  const inspect = (load) =>
    run(async (signal) => {
      setInfo(null)
      const data = await load()
      if (!data) return
      ensure(signal)
      const target = await inspectBackup(api, data)
      ensure(signal)
      setInfo({ data, target })
      say('File opened and checked. No records have changed.')
    })
  const download = () =>
    run(async (signal) => {
      const pass = await askUser.prompt('Backup passphrase · at least 12 characters')
      if (!pass) return
      check(pass.length >= 12, 'Use at least 12 characters.')
      ensure(signal)
      const data = await archive(api, (n, table) => {
        ensure(signal)
        setProgress({ label: 'Reading ' + table + ' · page ' + n, cancel: true })
      })
      request(Date.now())
      ensure(signal)
      const box = await seal(pass, data)
      ensure(signal)
      await save('Attendance.afbackup', JSON.stringify(box))
      say('Download requested. Reopen the saved file below to verify it.')
    })
  const restore = () =>
    run(async (signal) => {
      if (
        !(await askUser.confirm(
          'Restore the verified backup into this empty tracker? Sync all devices first.',
        ))
      )
        return
      ensure(signal)
      const counts = await recover(api, info.data, {
        signal,
        revision: info.target.revision,
        progress: (n, total, label) => {
          ensure(signal)
          setProgress({ n, total, label, cancel: n < total })
        },
      })
      setInfo(null)
      say(
        'Restored and verified · ' +
          counts.students +
          ' members · ' +
          counts.sessions +
          ' sessions · ' +
          counts.marks +
          ' records. Check staff access and scan a test pass before reopening.',
      )
      reload()
    })
  return (
    <section className="stack afRecovery" aria-label="Backup and recovery">
      <h3>Backup and recovery</h3>
      <strong>Encrypted attendance backup</strong>
      <small>
        Last request · {requested ? new Date(requested).toLocaleString() : 'None recorded'} · A request
        alone does not verify a saved file.
      </small>
      <p>
        Keep the .afbackup file and passphrase separately. It includes attendance, member credentials,
        staff roles and history. Keep your design project and deployment settings separately. Local
        .afquick files open in Local attendance.
      </p>
      {blocked && (
        <p role="status">
          {preview
            ? 'Open the live tracker to manage backups.'
            : 'Reconnect and sync pending changes on this device first.'}
        </p>
      )}
      <div className="row wrap">
        <button className="primary" disabled={blocked || !!progress} onClick={download}>
          Download backup
        </button>
        <label className="btn">
          Verify backup file
          <input
            type="file"
            accept=".afbackup"
            className="afFileInput"
            disabled={blocked || !!progress}
            onChange={(e) => {
              const file = e.target.files[0]
              e.target.value = ''
              if (file)
                inspect(async () => {
                  check(
                    file.size > 0 && file.size <= 50000000,
                    'Choose a nonempty .afbackup file up to 50 MB.',
                  )
                  const pass = await askUser.prompt('Backup passphrase')
                  if (!pass) return
                  const box = JSON.parse(await file.text())
                  check(box?.iv && box.salt && box.text, 'Choose an encrypted attendance backup.')
                  return unseal(pass, box)
                })
            }}
          />
        </label>
      </div>
      {progress && (
        <div className="row wrap" role="status">
          {progress.label}
          {progress.total && <progress value={progress.n} max={progress.total} />}
          {progress.cancel && <button onClick={() => controller.current?.abort()}>Cancel</button>}
        </div>
      )}
      {message && (
        <div className="note" role="status">
          {message}
        </div>
      )}
      {info && (
        <div className="stack recoveryPreview">
          <strong>Restore preview · version {info.data.version}</strong>
          <span>
            {info.data.students.length} members · {info.data.sessions.length} sessions ·{' '}
            {info.data.marks.length} attendance records
          </span>
          <span>
            {info.data.version === 2
              ? info.data.staff.length +
                ' staff assignments · Existing staff and role settings will be replaced. Unused invitations will be cleared.'
              : 'Legacy backup · Only members, sessions and attendance are restored. Staff assignments stay unchanged.'}
          </span>
          <small>The tracker address and Design Studio appearance stay unchanged.</small>
          {!emptyTarget(info.target) && (
            <p>
              This tracker already contains data. Restore is unavailable. Keep this verified file for
              recovery.
            </p>
          )}
          <div className="row wrap">
            <button disabled={blocked || !!progress || !emptyTarget(info.target)} onClick={restore}>
              Restore to empty roster
            </button>
            <button
              disabled={!!progress}
              onClick={() => {
                setInfo(null)
                say('')
              }}
            >
              Close preview
            </button>
          </div>
        </div>
      )}
      {copies && copies(inspect)}
      <small>
        {hosted
          ? 'For provider recovery, contact your Cloud operator with the tracker address and last known good time.'
          : 'Provider restore points require an operator permit. Check Database recovery in Health.'}
      </small>
    </section>
  )
}
export function Year({ state, send }) {
  const [year, Y] = useState(''),
    [map, M] = useState({})
  return (
    <details>
      <summary>Academic years & rollover · {state.year || 'Unassigned'}</summary>
      <div className="stack">
        <small>
          Close open sessions and download an encrypted backup first. Choose each group’s destination.
          Graduates are archived. Closed attendance stays in its original year.
        </small>
        <Field label="New academic year" value={year} onChange={Y} />
        {state.groups.map((g) => (
          <Field
            key={g}
            label={'Move ' + g + ' to'}
            options={[...state.groups, { value: '', label: 'Archive graduates' }]}
            value={map[g] ?? g}
            onChange={(v) => M({ ...map, [g]: v })}
          />
        ))}
        <button
          disabled={!year.trim()}
          onClick={async () => {
            if (await askUser.confirm('Start ' + year + ' and apply these enrollment changes?'))
              send('rollover', { year, mapping: state.groups.map((g) => [g, (map[g] ?? g) || null]) })
          }}
        >
          Start new year
        </button>
        {state.enrollments?.map((x, i) => (
          <small key={i}>
            {x.year || 'Unassigned'} · {x.g} · {x.size} enrolled
          </small>
        ))}
      </div>
    </details>
  )
}
export function Meter({ api, p, state, cache }) {
  const [selected, choose] = useState(''),
    [message, show] = useState('')
  const [, redraw] = React.useReducer((n) => n + 1, 0)
  const refresh = React.useRef()
  const utc = () => new Date().toISOString().slice(0, 10)
  useEffect(() => {
    let done = false,
      timer
    function poll(force = false, details = false) {
      if (done) return
      clearTimeout(timer)
      const day = utc()
      if (cache.day !== day)
        Object.assign(cache, { day, data: null, at: 0, error: '', flight: null, next: 0 })
      cache.offline = !navigator.onLine
      if (
        !document.hidden &&
        !cache.offline &&
        !cache.flight &&
        (Date.now() >= cache.next || (details && !cache.error)) &&
        (force || Date.now() - cache.at >= 60000)
      ) {
        cache.next = Date.now() + 4000
        const full = details || !!cache.data?.usage
        const task = Promise.resolve()
          .then(() => api({ action: 'usage', summary: !full }))
          .then((v) => {
            if (day !== utc() || cache.flight !== task) return
            if (!v.current || v.current.day !== day)
              throw Error('Check the date on this device and refresh.')
            cache.data = v
            cache.at = Date.now()
            cache.error = ''
          })
          .catch((e) => {
            if (cache.flight !== task) return
            cache.error = e.message || 'Refresh failed.'
            cache.next = Date.now() + 5000
            if (/restricted|revoked|sign in|paused|resume publishing/i.test(cache.error))
              cache.data = null
          })
          .finally(() => {
            if (cache.flight === task) cache.flight = null
          })
        cache.flight = task
      }
      redraw()
      if (cache.flight) cache.flight.then(() => poll())
      else if (!document.hidden) {
        const now = Date.now()
        const midnight = Date.parse(day) + 86400000
        const next = cache.offline ? midnight : cache.next > now ? cache.next : cache.at + 60000
        timer = setTimeout(() => poll(), Math.max(50, Math.min(next, midnight) - now))
      }
    }
    refresh.current = (details = false) => poll(true, details)
    const resume = () => poll()
    const events = ['visibilitychange', 'online', 'offline']
    for (const event of events) window.addEventListener(event, resume)
    poll()
    return () => {
      done = true
      clearTimeout(timer)
      for (const event of events) window.removeEventListener(event, resume)
    }
  }, [api, cache])
  const snapshot = cache.day === utc() ? cache.data : null
  const stats = snapshot?.current,
    samples = snapshot?.samples || []
  const recent = (snapshot?.usage || []).filter((row) => row.day !== stats?.day)
  const err = cache.offline ? 'Offline. Reconnect to refresh.' : cache.error
  const waiting = !!cache.flight || cache.offline || Date.now() < cache.next
  return (
    <>
      <h3>Free tier usage · tracker only</h3>
      <div className="row between">
        <small role="status">
          {stats ? 'Updated ' + new Date(cache.at).toLocaleTimeString() : 'Estimated tracker activity'}
          {cache.flight
            ? ' · Updating…'
            : stats && Date.now() - cache.at >= 60000
              ? ' · Out of date'
              : ''}
        </small>
        <button disabled={waiting} onClick={() => refresh.current()}>
          Refresh
        </button>
      </div>
      {stats?.legacy && (
        <small>
          Includes unused allowances reserved before this upgrade. They expire at the daily reset.
        </small>
      )}
      {stats?.resumed && (
        <small>Restored from the last saved totals. Recent read-only activity may be missing.</small>
      )}
      {stats && state.caps?.writes && p.hosted && (
        <div className="card stack" role="status">
          <strong>
            {stats.writes >= state.caps?.writes * 0.85
              ? 'Prioritize pending attendance'
              : 'Today’s attendance capacity'}
          </strong>
          <span>
            About {Math.max(0, Math.floor((state.caps.writes - stats.writes) / 6)).toLocaleString()} more
            standard scans by write budget alone. Imports, other trackers and account limits can reduce
            this estimate.
          </span>
          <small>
            Daily reset at{' '}
            {new Date(Date.parse(stats.day + 'T00:00:00Z') + 86400000).toLocaleTimeString([], {
              hour: 'numeric',
              minute: '2-digit',
            })}{' '}
            local time. Storage carries over.
          </small>
        </div>
      )}
      {stats &&
        (snapshot.usage ? (
          <Forecast stats={stats} samples={samples} caps={state.caps || quota} recent={recent} />
        ) : (
          <button
            disabled={!!cache.flight || cache.offline || (!!cache.error && waiting)}
            onClick={() => refresh.current(true)}
          >
            Load history and forecast
          </button>
        ))}
      {stats ? (
        Object.entries(state.caps || quota).map(([k, max]) => {
          const n = stats[k],
            pc = (n / max) * 100
          return (
            <div className={'meter ' + (pc >= p.warning ? 'high' : '')} key={k}>
              <div className="row between">
                <strong>
                  {
                    {
                      requests: 'Tracker requests',
                      reads: 'SQL rows read',
                      writes: 'SQL rows written',
                      bytes: 'Database bytes',
                    }[k]
                  }
                </strong>
                <span>{pc.toFixed(2)}%</span>
              </div>
              <progress value={n} max={max} aria-label={k} />
              <small>
                {n.toLocaleString()} of {max.toLocaleString()}
                {pc >= p.warning ? ' · Warning threshold exceeded' : ''}
              </small>
            </div>
          )
        })
      ) : (
        <small>{err || 'Loading usage…'}</small>
      )}
      <small>
        Estimated activity across staff and maintenance, updated every minute while visible. Tracker
        requests count operations, not individual SQL queries. Daily counters reset at 00:00 UTC (8 AM
        Philippine time). Storage persists. Check the Cloudflare and Firebase consoles for shared limits,
        retries, other requests, CPU and bandwidth.
      </small>
      {err && stats && <p role="alert">Usage may be out of date. {err}</p>}
      {recent.length > 0 && (
        <details>
          <summary>Previous days of activity</summary>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <caption>Tracker activity by UTC date</caption>
              <thead>
                <tr>
                  {['Date', 'Requests', 'Rows read', 'Rows written'].map((k) => (
                    <th scope="col" key={k}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => (
                  <tr key={row.day}>
                    <th scope="row">
                      {row.day}
                      {row.legacy ? ' · Legacy estimate' : ''}
                    </th>
                    {['requests', 'reads', 'writes'].map((k) => (
                      <td key={k}>{row[k].toLocaleString()}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <h3>Database recovery</h3>
      <p>
        Schema {state.version} · {state.recovery?.length || 0} daily bookmarks
      </p>
      {state.recovery?.length > 0 && (
        <small>
          Latest {new Date(state.recovery[0].t).toLocaleString()} · See the operator guide for
          point-in-time recovery.
        </small>
      )}
      {state.role.id === 'owner' && state.recovery?.length > 0 && (
        <details>
          <summary>Recover the cloud database</summary>
          <div className="stack">
            <div className="note warn">
              Recovery replaces the database, including staff, sessions and audit history. Stop scanning,
              sync all devices, close sessions and download a new encrypted backup. Keep everyone signed
              out during recovery.
            </div>
            <Field
              label="Recovery point"
              value={selected}
              options={[
                { value: '', label: 'Choose a date' },
                ...state.recovery.map((x) => ({
                  value: String(x.t),
                  label: new Date(x.t).toLocaleString(),
                })),
              ]}
              onChange={choose}
            />
            {selected && (
              <>
                <p>
                  Ask the Cloudflare administrator to run <code>node setup.mjs --allow-recovery</code> in
                  the deployed folder and authorize point <strong>{selected}</strong>. The permit expires
                  after ten minutes. Sign in again if prompted.
                </p>
                <button
                  className="danger"
                  onClick={async () => {
                    const code = await askUser.prompt('Enter the temporary recovery code')
                    if (
                      !code ||
                      !(await askUser.confirm(
                        'Replace all tracker records with the selected recovery point? Changes after it will be lost.',
                      ))
                    )
                      return
                    show('Requesting recovery…')
                    try {
                      await api({ action: 'restorePoint', code, t: Number(selected) })
                    } catch (e) {
                      show(e.message)
                      return
                    }
                    show('Reload and verify the recovered records before reopening attendance.')
                  }}
                >
                  Replace database with recovery point
                </button>
              </>
            )}
            <p role="status">{message}</p>
          </div>
        </details>
      )}
    </>
  )
}
export function Insights({ rows, p }) {
  const [which, W] = useState('Status mix')
  const data = Object.create(null),
    fallback = 'Unrecorded'
  for (const r of rows) {
    const key =
      which === 'Arrival hour'
        ? r.arrival?.slice(0, 2) + (r.arrival ? ':00' : '')
        : which === 'Weekly rates'
          ? new Date(Date.parse(r.day) - ((new Date(r.day).getUTCDay() + 6) % 7) * 86400000)
              .toISOString()
              .slice(0, 10)
          : which === 'Time on site'
            ? r.minutes == null
              ? fallback
              : Math.floor(r.minutes / 60) + 'h'
            : r.status
    if (which === 'Arrival hour' && !r.arrival) continue
    ;(data[key] ??= []).push(r)
  }
  const byWeek = which === 'Weekly rates'
  const bars = Object.entries(data)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([key, list]) => [key, byWeek ? summary(list, p.excused).rate : list.length])
  const max = byWeek ? 100 : Math.max(1, ...bars.map((x) => x[1]))
  return (
    <div className="card stack">
      <Field
        label="Explore attendance"
        options={['Status mix', 'Weekly rates', 'Arrival hour', 'Time on site']}
        value={which}
        onChange={W}
      />
      {bars.length ? (
        bars.map(([k, n]) => (
          <div className="hbar" key={k}>
            <span>{k}</span>
            <progress aria-label={k} value={n || 0} max={max} />
            <strong>
              {n ?? '—'}
              {byWeek ? '%' : ''}
            </strong>
          </div>
        ))
      ) : (
        <small>No records match this selection.</small>
      )}
    </div>
  )
}
export const columns = {
  day: 'Date',
  session: 'Session',
  g: 'Group',
  student: 'Member ID',
  name: 'Member name',
  status: 'Status',
  arrival: 'In',
  departure: 'Out',
  start: 'Start',
  finish: 'Cutoff',
  minutes: 'Minutes',
  visits: 'Visits',
  credit: 'Credit %',
  year: 'Year',
  device: 'Device time (ms)',
  received: 'Received (ms)',
}
export function ReportOptions({ rows, options: o, set, showGroup = true }) {
  const filter = (key, label, values) => (
    <Field
      label={label}
      options={[{ value: '', label: 'All' }, ...new Set(values.filter(Boolean))]}
      value={o[key]}
      onChange={(v) => set({ ...o, [key]: v })}
    />
  )
  return (
    <details className="noprint">
      <summary>Report filters & columns</summary>
      <div className="stack">
        <div className="pair">
          {filter(
            'year',
            'Year',
            rows.map((r) => r.year),
          )}
          {filter(
            'status',
            'Status',
            rows.map((r) => r.status),
          )}
          {filter(
            'session',
            'Session',
            rows.map((r) => r.session),
          )}
        </div>
        <div className="row wrap">
          {Object.entries({
            'Daily register': ['day', 'session', 'student', 'name', 'status', 'g'],
            'Time log': [
              'day',
              'student',
              'name',
              'start',
              'finish',
              'arrival',
              'departure',
              'minutes',
              'visits',
            ],
            'Credit report': ['year', 'day', 'session', 'student', 'name', 'status', 'credit'],
          }).map(([name, cols]) => (
            <button key={name} onClick={() => set({ ...o, cols })}>
              {name}
            </button>
          ))}
        </div>
        <div className="pair">
          {Object.entries(columns)
            .filter(([k]) => showGroup || k !== 'g')
            .map(([k, label]) => (
              <Toggle
                key={k}
                disabled={o.cols.length === 1 && o.cols.includes(k)}
                value={o.cols.includes(k)}
                onChange={(on) =>
                  set({ ...o, cols: on ? [...o.cols, k] : o.cols.filter((x) => x !== k) })
                }
              >
                {label}
              </Toggle>
            ))}
        </div>
      </div>
    </details>
  )
}
