import { Forecast } from './Forecast.jsx'
import { askUser } from './ask.js'
import React, { useEffect, useState } from 'react'
import { Field, Toggle } from './ui.jsx'
import { check, summary, id } from './model.js'
import { quota } from './policy.js'
export async function allRows(api, body, active = () => true) {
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
export function Meter({ api, p, state }) {
  const [stats, S] = useState(null),
    [samples, sample] = useState([]),
    [recent, historyRows] = useState([]),
    [err, E] = useState(''),
    [selected, choose] = useState(''),
    [message, show] = useState('')
  useEffect(() => {
    let done = false
    async function poll() {
      if (document.hidden) return
      try {
        let v = await api({ action: 'usage' })
        if (!done) {
          sample(v.samples || [])
          S(v.current)
          historyRows((v.usage || []).filter((row) => row.day !== v.current?.day))
          E('')
        }
      } catch (e) {
        if (!done) E(e.message)
      }
    }
    poll()
    let t = setInterval(poll, 60000)
    return () => {
      done = true
      clearInterval(t)
    }
  }, [api])
  return (
    <>
      <h3>Free tier usage · tracker only</h3>
      <Forecast stats={stats} samples={samples} caps={state.caps || quota} recent={recent} />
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
                      requests: 'Measured database calls',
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
        <small>{err || 'Only available after deployment.'}</small>
      )}
      <small>
        Measured application activity, refreshed every minute. Daily counters reset at midnight UTC.
        Storage persists. Check the Cloudflare and Firebase consoles for shared limits, retries, other
        requests, CPU and bandwidth.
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
                  {['Date', 'Calls', 'Rows read', 'Rows written'].map((k) => (
                    <th scope="col" key={k}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => (
                  <tr key={row.day}>
                    <th scope="row">{row.day}</th>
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
