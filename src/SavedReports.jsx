import React, { useState } from 'react'
import Papa from 'papaparse'
import { flushSync } from 'react-dom'
import { Modal, save } from './ui.jsx'
import { check, summary, csvSafe } from './model.js'
import { workbook } from './workbook.js'
import { allRows, columns } from './management.jsx'
export function SavedReports({ scope, op, apply }) {
  const key = 'report:' + scope
  const [items, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) || []
    } catch {
      return []
    }
  })
  const [msg, M] = useState('')
  function update(next) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      set(next)
      M(next.length < items.length ? 'Layout removed.' : 'Layout saved.')
    } catch {
      M('Cannot save. Check device storage.')
    }
  }
  return (
    <details className="noprint">
      <summary>My report layouts · Save and reuse columns and filters</summary>
      <div className="stack">
        <p>
          Choose columns, year, session and status in Report filters &amp; columns, then save this view
          on this device. Applying it keeps your current dates, group and search.
        </p>
        <small>
          Current view · {op.cols.map((k) => columns[k]).join(', ')} ·{' '}
          {[op.year, op.session, op.status].filter(Boolean).join(' · ') ||
            'All years, sessions and statuses'}
        </small>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const name = e.target.elements.namedItem('title').value.trim()
            if (name) update([{ name, op }, ...items.filter((x) => x.name !== name)].slice(0, 30))
          }}
        >
          <input
            aria-label="Layout name"
            required
            name="title"
            placeholder="e.g. Late arrivals"
            maxLength="48"
          />
          <button>Save layout</button>
        </form>
        {!items.length && <small>No saved layouts yet. Save one above to reuse it here.</small>}
        {items.map((x) => (
          <div className="row wrap" key={x.name}>
            <button
              onClick={() => {
                apply(x.op)
                M('Applied “' + x.name + '”.')
              }}
            >
              Apply {x.name}
            </button>
            <button aria-label={'Remove ' + x.name} onClick={() => update(items.filter((v) => x !== v))}>
              Remove
            </button>
          </div>
        ))}
        <span role="status">{msg}</span>
      </div>
    </details>
  )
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

function totals(rows, key, p) {
  return Object.entries(Object.groupBy(rows, (r) => r[key])).map(([k, list]) => {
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
  })
}
export function ReportSummary({ tr, report, p, from, to, filter, q, op, connection }) {
  const pending = report.filter((x) => x.status === 'Pending sync').length
  const scored = summary(
    report.filter((x) => x.status !== 'Pending sync'),
    p.excused,
  )
  const scope = [
    from + ' – ' + to,
    p.zone,
    filter,
    op.year,
    op.session,
    op.status,
    q.trim() && '“' + q.trim() + '”',
  ].filter(Boolean)
  return (
    <section className="afScope" aria-label="Filtered totals">
      <div className="row wrap">
        {scope.map((item, i) => (
          <span key={i}>{item}</span>
        ))}
      </div>
      <div className="reportSummary">
        {[
          ['Records', report.length],
          ['Members', new Set(report.map((r) => r.student)).size],
          ['Sessions', new Set(report.map((r) => r.sid)).size],
        ].map(([k, n]) => (
          <div key={k}>
            <small>{tr(k)}</small>
            <strong>{n.toLocaleString()}</strong>
          </div>
        ))}
      </div>
      <div className="row wrap">
        {[
          ['Present', scored.present],
          ['Late', scored.late],
          ['Absent', scored.absent],
          ['Excused', scored.exc],
        ].map(([k, n]) => (
          <span key={k}>
            {tr(k)} <b>{n}</b>
          </span>
        ))}
        <span>
          Attendance rate <b>{scored.rate == null ? '—' : scored.rate + '%'}</b>
        </span>
      </div>
      {!!(pending || connection?.count || connection?.offline) && (
        <div role="status" className="note">
          {connection?.offline ? 'Offline · This view may be incomplete. ' : ''}
          {connection?.count || 0} changes waiting to sync on this device · {pending} unsynced rows
          visible. Pending changes are excluded from server exports. Sync and refresh before exporting.
        </div>
      )}
    </section>
  )
}
export function ReportExport({
  tr,
  Table,
  p,
  report,
  api,
  from,
  to,
  narrow,
  visibleCols,
  showGroup,
  connection,
}) {
  const [open, show] = useState(false)
  const [group, choose] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const live = React.useRef(true)
  React.useLayoutEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const seq = React.useRef(0)
  const close = () => {
    seq.current++
    show(false)
    setBusy(false)
    fail('')
  }
  const project = (rows) =>
    group
      ? totals(rows, group, p)
      : rows.map((row) => Object.fromEntries(visibleCols.map((k) => [columns[k], row[k]])))
  const preview = open ? project(report) : []
  const headers = Object.keys(preview[0] || {})
  const blocked =
    connection?.offline || connection?.count > 0 || report.some((x) => x.status === 'Pending sync')
  async function output(type) {
    const request = ++seq.current
    const active = () => live.current && seq.current === request
    setBusy(true)
    fail('')
    try {
      check(!blocked && report.length, 'Sync and refresh before exporting.')
      const data = narrow(await allRows(api, { action: 'report', from, to, export: true }, active))
      check(
        JSON.stringify(data) === JSON.stringify(report),
        'Attendance changed. Close the preview and refresh the report.',
      )
      if (!active()) return
      if (type === 'print') {
        flushSync(close)
        if (window.AttendForgeFiles) window.AttendForgeFiles.print()
        else window.print()
        return
      }
      if (type === 'csv') await toFile(preview)
      else {
        const blob = await workbook([headers, ...preview.map((row) => headers.map((k) => row[k]))])
        if (active())
          await save(
            'Attendance.xlsx',
            blob,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          )
      }
      if (active()) close()
    } catch (e) {
      if (active()) fail(e.message)
    } finally {
      if (active()) setBusy(false)
    }
  }
  return (
    <>
      <button
        className="primary"
        aria-haspopup="dialog"
        disabled={!report.length || blocked}
        onClick={() => show(true)}
      >
        Export report
      </button>
      {open && (
        <Modal wide title="Export preview" close={close}>
          <div className="stack afExport">
            <div className="row wrap between">
              <label className="field">
                <span>Include</span>
                <select disabled={busy} value={group} onChange={(e) => choose(e.target.value)}>
                  <option value="">Individual records</option>
                  {['student', ...(showGroup ? ['g'] : []), 'session'].map((k) => (
                    <option key={k} value={k}>
                      {k === 'student' ? 'Member' : columns[k]} totals
                    </option>
                  ))}
                </select>
              </label>
              <strong role="status">
                {preview.length} {group ? 'totals' : 'records'} · {headers.length} columns
              </strong>
            </div>
            <small>
              {from} – {to} · {p.zone} · {report.length} matching records across all pages
            </small>
            <div className="row wrap">
              <button className="primary" disabled={busy} onClick={() => output('csv')}>
                {group
                  ? (group === 'student' ? 'Member' : columns[group]) + ' totals CSV'
                  : tr('Export CSV')}
              </button>
              {!group && (
                <>
                  <button disabled={busy} onClick={() => output('xlsx')}>
                    Export Excel
                  </button>
                  <button disabled={busy} onClick={() => output('print')}>
                    Print / PDF
                  </button>
                </>
              )}
            </div>
            {busy && <p role="status">Checking access and matching all pages…</p>}
            {error && <p role="alert">{error}</p>}
            <Table
              key={group}
              headers={headers}
              rows={preview.map((row) => headers.map((k) => row[k]))}
            />
          </div>
        </Modal>
      )}
    </>
  )
}
