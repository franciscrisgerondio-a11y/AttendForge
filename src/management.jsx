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
const metricNames = {
  writes: 'SQL rows written',
  reads: 'SQL rows read',
  requests: 'Tracker requests',
  bytes: 'Database storage',
}
function level(pc) {
  return pc >= 100
    ? 'Limit reached'
    : pc >= 95
      ? 'Critical'
      : pc >= 85
        ? 'High usage'
        : pc >= 70
          ? 'Monitor'
          : 'Within budget'
}
function Resource({ name, amount, limit, warning }) {
  const pc = (amount * 100) / limit
  const format = (n) =>
    name === 'bytes'
      ? (n / 1000000).toLocaleString(undefined, { maximumFractionDigits: 3 }) + ' MB'
      : n.toLocaleString()
  return (
    <div className={'afResource ' + (pc >= 85 || pc >= warning ? 'afLimit' : '')}>
      <div>
        <strong>{metricNames[name]}</strong>
        <span>{pc.toFixed(2)}%</span>
      </div>
      <progress value={Math.min(amount, limit)} max={limit} aria-label={metricNames[name]} />
      <div>
        <small title={amount.toLocaleString() + ' of ' + limit.toLocaleString()}>
          {format(amount)} of {format(limit)}
        </small>
        <small>
          {format(Math.abs(limit - amount))} {amount > limit ? 'over' : 'left'}
        </small>
      </div>
      {pc >= 70 && <small>{level(pc)}</small>}
      {pc >= warning && <small>Warning threshold exceeded</small>}
    </div>
  )
}
function PreviousComparison({ report, history }) {
  const date = report.dates?.[1]
  if (!date || report.unavailable) return null
  const saved = history?.find((row) => row.day === date && !row.legacy)
  return (
    <details>
      <summary>Compare this tracker · {date} UTC</summary>
      {!report.tracker ? (
        <p>
          {report.issues?.objects ||
            'Cloudflare returned no matching object for this tracker. Account totals cannot replace it.'}
        </p>
      ) : !history ? (
        <p>Select Load history and forecast above to compare the same tracker and day.</p>
      ) : !saved ? (
        <p>No matching daily tracker record is available.</p>
      ) : (
        <>
          {['writes', 'reads'].map((key) => {
            const n = report.tracker[key],
              local = saved[key]
            if (n == null || !Number.isFinite(local))
              return <p key={key}>{metricNames[key]} · Unavailable</p>
            const difference = n - local
            return (
              <div className="afResource" key={key}>
                <strong>{metricNames[key]}</strong>
                <span>
                  Cloudflare {n.toLocaleString()} · AttendForge {local.toLocaleString()}
                </span>
                <small>
                  Cloudflare minus tracker · {difference.toLocaleString()}
                  {local > 0 ? ' (' + ((difference * 100) / local).toFixed(2) + '%)' : ''}
                </small>
              </div>
            )
          })}
          <small>
            Only this tracker’s SQL for the previous UTC day is compared. Provider delays and unsaved
            reads after restarts can affect the difference.
          </small>
        </>
      )}
    </details>
  )
}
function AccountMetrics({ report, load, waiting, history }) {
  const [ref, set] = useState({})
  return (
    <details className="afAccount">
      <summary>Cloudflare account · administrator</summary>
      <p>
        Compare account totals only with an independent record covering the same Durable Objects and UTC
        period. Tracker totals cover a smaller scope.
      </p>
      <button onClick={load} disabled={waiting}>
        Check account metrics
      </button>
      {report?.unavailable && (
        <p role="status">
          Provider unavailable. {report.reason || 'Check the analytics permissions and configuration.'}{' '}
          {report.staleAt && 'The last successful sample below is stale.'}
        </p>
      )}
      {report?.directory && (
        <p>
          Directory activity since {new Date(report.directory.since).toLocaleString()} ·{' '}
          {report.directory.reads.toLocaleString()} SQL reads and{' '}
          {report.directory.writes.toLocaleString()} writes. About{' '}
          {(report.directory.admissions + report.directory.routes).toLocaleString()} admission and
          routing calls. Other RPCs, alarms, retries and sockets are outside this estimate. These samples
          reset on directory restart.
        </p>
      )}
      {report?.metrics && (
        <>
          <p>
            Sampled {new Date(report.staleAt || report.at).toUTCString()}. Analytics can lag or use
            sampling. Account requests are an estimate. Storage is the reported SQL peak. Warm directory
            results are cached for up to one hour.
          </p>
          <PreviousComparison report={report} history={history} />
          {['Partial day', 'Previous UTC day'].map((period, i) => (
            <details key={period}>
              <summary>
                {period} · {new Date(report.at - i * 86400000).toISOString().slice(0, 10)}
              </summary>
              {Object.entries(report.metrics).map(([k, pair]) => {
                const n = pair[i],
                  key = report.at + '-' + i + k,
                  label =
                    k === 'requests'
                      ? 'Durable Object requests'
                      : k === 'bytes'
                        ? 'Peak SQL storage (bytes)'
                        : k === 'duration'
                          ? 'Duration (GB-seconds)'
                          : metricNames[k]
                const entered = ref[key] ?? ''
                const compare =
                  !report.unavailable &&
                  entered !== '' &&
                  (k === 'duration' ? Number.isFinite(+entered) : Number.isSafeInteger(+entered)) &&
                  +entered >= 0
                return (
                  <div className="stack afResource" key={key}>
                    <strong>
                      {label} ·{' '}
                      {n == null
                        ? 'Unavailable'
                        : k === 'duration'
                          ? n.toLocaleString(undefined, { maximumSignificantDigits: 10 })
                          : n.toLocaleString()}
                    </strong>
                    {n == null && <small>{report.issues?.[k] || 'No data returned.'}</small>}
                    {n != null && !report.unavailable && (
                      <>
                        <label>
                          Matching account total
                          <input
                            type="number"
                            min="0"
                            step={k === 'duration' ? 'any' : 1}
                            aria-label={'Matching account total for ' + label + ' · ' + period}
                            value={entered}
                            onChange={(e) => set({ ...ref, [key]: e.target.value })}
                          />
                        </label>
                        {compare && (
                          <small>
                            Provider minus reference · {(n - entered).toLocaleString()}{' '}
                            {+entered > 0
                              ? '(' + (((n - entered) * 100) / entered).toFixed(2) + '%)'
                              : ''}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                )
              })}
            </details>
          ))}
        </>
      )}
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
      timer,
      channel
    const scope = state.healthScope
    // Only active signed-in peers with a matching tracker and role can reuse a summary.
    if (scope && navigator.locks && window.BroadcastChannel) {
      try {
        channel = new BroadcastChannel('af-health-' + scope)
      } catch {}
    }
    const fresh = () =>
      cache.data && cache.day === utc() && !cache.error && Date.now() - cache.at < 60000
    if (channel)
      channel.onmessage = ({ data }) => {
        if (data === 'ask' && fresh() && !cache.offline) {
          const { current, caps, sharedHigh, maintenance, scanSample, admin } = cache.data
          channel.postMessage({
            at: cache.at,
            value: { current, caps, sharedHigh, maintenance, scanSample, admin },
          })
        }
      }
    async function read(force, details, provider) {
      const fetchSummary = async () => ({
        value: await api({
          action: 'usage',
          summary: !details,
          ...(provider ? { provider: true } : {}),
        }),
        at: Date.now(),
      })
      if (force || !channel || cache.error) return fetchSummary()
      return navigator.locks.request('af-health-' + scope, async () => {
        if (done || document.hidden) return null
        const peer = await new Promise((resolve) => {
          const end = (result) => {
            clearTimeout(timeout)
            channel.removeEventListener('message', receive)
            resolve(result)
          }
          const receive = ({ data }) => {
            if (
              data?.value?.current?.day === utc() &&
              Date.now() >= data.at &&
              Date.now() - data.at < 60000
            )
              end(data)
          }
          const timeout = setTimeout(() => end(null), 100)
          channel.addEventListener('message', receive)
          channel.postMessage('ask')
        })
        if (done) return null
        return peer || fetchSummary()
      })
    }
    function poll(force = false, details = false, provider = false) {
      if (done) return
      clearTimeout(timer)
      const day = utc()
      if (cache.day !== day)
        Object.assign(cache, {
          day,
          data: null,
          at: 0,
          error: '',
          flight: null,
          next: 0,
          history: null,
          provider: null,
        })
      cache.offline = !navigator.onLine
      if (
        !document.hidden &&
        !cache.offline &&
        !cache.flight &&
        (Date.now() >= cache.next || (details && !cache.error)) &&
        (force || Date.now() - cache.at >= 60000)
      ) {
        cache.next = Date.now() + 4000
        const task = read(force, details, provider)
          .then((result) => {
            if (!result || day !== utc() || cache.flight !== task) return
            const { value: v, at } = result
            if (v.current?.day !== day) throw Error('Check the date on this device and refresh.')
            if (details && v.usage) cache.history = { usage: v.usage, samples: v.samples }
            if (!v.admin) cache.provider = null
            else if (v.provider) cache.provider = v.provider
            cache.data = v
            cache.at = at
            cache.error = ''
          })
          .catch((e) => {
            if (cache.flight !== task) return
            cache.error = e.message || 'Refresh failed.'
            cache.next = Date.now() + 5000
            if (
              /restricted|revoked|sign in|paused|resume publishing|no active assignment|unavailable|permission/i.test(
                cache.error,
              )
            )
              cache.data = cache.history = cache.provider = null
          })
          .finally(() => {
            if (cache.flight === task) cache.flight = null
          })
        cache.flight = task
      }
      redraw()
      if (cache.flight) cache.flight.then(() => poll())
      else if (!document.hidden) {
        const now = Date.now(),
          midnight = Date.parse(day) + 86400000
        const next = cache.offline ? midnight : cache.next > now ? cache.next : cache.at + 60000
        timer = setTimeout(() => poll(), Math.max(50, Math.min(next, midnight) - now))
      }
    }
    refresh.current = (details = false, provider = false) => poll(true, details, provider)
    const resume = () => poll()
    const events = ['visibilitychange', 'online', 'offline']
    for (const event of events) window.addEventListener(event, resume)
    poll()
    return () => {
      done = true
      clearTimeout(timer)
      channel?.close()
      for (const event of events) window.removeEventListener(event, resume)
    }
  }, [api, cache, state.healthScope])
  const snapshot = cache.day === utc() ? cache.data : null
  const stats = snapshot?.current,
    caps = snapshot?.caps || state.caps || quota
  const samples = cache.history?.samples || []
  const recent = (cache.history?.usage || []).filter((row) => row.day !== stats?.day)
  const err = cache.offline ? 'Offline. Reconnect to refresh.' : cache.error
  const waiting = !!cache.flight || cache.offline || Date.now() < cache.next
  const sample = snapshot?.scanSample
  const remaining = stats ? Math.max(0, caps.writes - stats.writes) : 0
  const peak = stats ? Math.max(...Object.keys(metricNames).map((k) => (100 * stats[k]) / caps[k])) : 0
  const cost = sample?.count >= 10 && sample.writes ? sample.writes / sample.count : 0
  return (
    <>
      <section className="afHealth">
        <div className="row between">
          <div>
            <h3>Tracker usage</h3>
            <small role="status">
              {stats
                ? 'Updated ' + new Date(cache.at).toLocaleTimeString()
                : 'Estimated tracker activity'}
              {cache.flight
                ? ' · Updating…'
                : stats && (err || Date.now() - cache.at >= 60000)
                  ? ' · Cached'
                  : ''}
            </small>
          </div>
          <button disabled={waiting} onClick={() => refresh.current()}>
            Refresh
          </button>
        </div>
        {stats ? (
          <>
            <div className={'afBalance ' + (peak >= 85 ? 'afLimit' : '')}>
              <div className="afLine">
                <strong>{err ? 'Cached estimate' : level(peak)}</strong>
                <small>
                  Daily reset ·{' '}
                  {new Date(Date.parse(stats.day) + 86400000).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}{' '}
                  local
                </small>
              </div>
              <Resource name="writes" amount={stats.writes} limit={caps.writes} warning={p.warning} />
              {peak >= 85 && (
                <strong>Prioritize pending attendance. Sync before starting large imports.</strong>
              )}
              {p.hosted && (
                <small>
                  {cost
                    ? 'About ' +
                      Math.floor(remaining / cost).toLocaleString() +
                      ' more attendance entries at the average of the last ' +
                      sample.count +
                      ' successful entries.'
                    : 'Planning estimate · ' +
                      Math.floor(remaining / 6).toLocaleString() +
                      ' standard scans at six writes each. Waiting for 10 measured entries.'}{' '}
                  Based on writes alone. Other activity can reduce capacity.
                </small>
              )}
            </div>
            {snapshot.sharedHigh && (
              <p role="status">
                Shared write reservations have reached 85% or more. These are allocations across
                trackers, not actual usage.
              </p>
            )}
            <div className="afResources">
              {['reads', 'requests', 'bytes'].map((k) => (
                <Resource key={k} name={k} amount={stats[k]} limit={caps[k]} warning={p.warning} />
              ))}
            </div>
            {stats.legacy && (
              <small>
                Includes unused allowances reserved before this upgrade. They expire at the daily reset.
              </small>
            )}
            {stats.resumed && (
              <small>Restored from saved totals. Recent read-only activity may be missing.</small>
            )}
            {err && <p role="alert">Usage may be out of date. {err}</p>}
            <details>
              <summary>How usage is measured</summary>
              <p>
                These are tracker estimates, including staff and maintenance. SQL counts use database
                cursor measurements. Requests count tracker operations. Cloudflare also measures
                directory activity, retries and other services separately. Daily usage resets at 00:00
                UTC (8 AM Philippine time). Storage carries over.
              </p>
              {snapshot.maintenance && (
                <p>
                  Scheduled maintenance · {snapshot.maintenance.writes.toLocaleString()} writes observed
                  today since this tracker last started. Included above.
                </p>
              )}
              <p>
                Summary refreshes every minute while visible. History loads on demand. Check the
                operator’s Cloudflare account for provider totals.
              </p>
            </details>
            {cache.history ? (
              <Forecast stats={stats} samples={samples} caps={caps} recent={recent} />
            ) : (
              <button
                disabled={!!cache.flight || cache.offline || (!!cache.error && waiting)}
                onClick={() => refresh.current(true)}
              >
                Load history and forecast
              </button>
            )}
            {snapshot.admin && (
              <AccountMetrics
                history={cache.history?.usage}
                report={cache.provider}
                load={() => refresh.current(false, true)}
                waiting={waiting}
              />
            )}
          </>
        ) : (
          <small>{err || 'Loading usage…'}</small>
        )}
      </section>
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
