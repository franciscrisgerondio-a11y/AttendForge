import { ShareQR } from './ShareQR.jsx'
import { ScanResult } from './scanner.jsx'
import { scanCue, scanFailure, scanTiming } from './scan-feedback.js'
import { TrendChart } from './TrendChart.jsx'
import { Emblem, Reel } from './Reel.jsx'
import { GroupAssignment } from './GroupAssignment.jsx'
import { Drawer, Mode, useMode } from './controls.jsx'
import { askUser } from './ask.js'
import { Receipt, heading } from './visuals.jsx'
import { ConfirmRemoval } from './remove.jsx'
import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
  ScanLine,
  Users,
  Settings,
  ClipboardList,
  ArrowLeft,
  Download,
  Plus,
  Upload,
  QrCode,
  LockKeyhole,
  CalendarDays,
  Camera,
  Cloud,
  ArrowRight,
  Palette,
  HardDrive,
  ChevronRight,
  Printer,
  Trash2,
} from 'lucide-react'
import { renderCode, issueCode } from './qr-render.js'
import { workbook } from './workbook.js'
import JSZip from 'jszip'
import { id, initial, check } from './model.js'
import { Field, Toggle, Modal, Mark, save } from './ui.jsx'
import { CameraBox, seal } from './scanner.jsx'
import {
  stamp,
  participant,
  mergePeople,
  mark,
  parseRoster,
  planImport,
  attendanceCsv,
  attendanceMatrix,
  rosterCsv,
  extras,
  columns,
  policies,
} from './quick-data.js'
import { removeLocal, read, write, unlock, recent, blank, fromBackup } from './quick-store.js'
import { Badge } from './design.jsx'
import { snapshot } from './themes.js'
import { catalog, buildLook } from './catalog.js'
import { compile } from './theme-engine.js'
import { useAppearance } from './appearance.js'
import { brandStyle, screenProject } from './tracker.jsx'
const label = (p) => p.name || p.id
const png = async (p, card) => renderCode(p.qr, card)
const sendCSV = (name, data) => save(name + '.csv', data, 'text/csv;charset=utf-8')
function UploadFile({ children, accept, onFile }) {
  return (
    <label className="btn">
      <Upload />
      {children}
      <input
        className="afFileInput"
        type="file"
        accept={accept}
        onChange={(e) => {
          const f = e.target.files[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
    </label>
  )
}
export function ImportReview({ people, source, commit, groups = [], defaultGroup = '' }) {
  const [fallback, choose] = useState(defaultGroup)
  const [file, set] = useState(source),
    [duplicate, mode] = useState('Skip')
  const { changes, issues, failure } = useMemo(
    () => planImport(file, people, duplicate, fallback),
    [file, people, duplicate, fallback],
  )
  return (
    <div className="stack">
      <p>
        Match columns. For school ID barcodes, map the printed code value to ID. Missing IDs are
        generated automatically.
      </p>
      <div className="pair">
        {Object.entries(file.mapping).map(([k, v]) => (
          <Field
            key={k}
            label={
              { name: 'Name', id: 'ID', group: 'Group', email: 'Email', qr: 'Existing QR value' }[k]
            }
            options={[{ value: '', label: k === 'qr' ? 'Generate new codes' : 'Skip' }, ...file.headers]}
            value={v}
            onChange={(value) => set({ ...file, mapping: { ...file.mapping, [k]: value } })}
          />
        ))}
      </div>
      <small>
        Use trusted, unique codes. Unmapped columns are kept as extra fields. QR values are never opened
        as links.
      </small>
      {!!groups.length && (
        <Field
          label="New members without a CSV group"
          options={[{ value: '', label: 'No group' }, ...groups]}
          value={fallback}
          onChange={choose}
        />
      )}
      <Field label="Existing IDs" options={['Skip', 'Update']} value={duplicate} onChange={mode} />
      <strong>
        {changes.length} ready · {issues.length} skipped
      </strong>
      {failure && <div role="alert">{failure}</div>}
      {changes.slice(0, 5).map((p) => (
        <div className="row between" key={p.id}>
          <b>{p.name || 'Unnamed'}</b>
          <small>
            {p.id} {p.group}
          </small>
        </div>
      ))}
      {!!issues.length && (
        <details open>
          <summary>Rows to review</summary>
          {issues.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </details>
      )}
      <button className="primary" disabled={!changes.length} onClick={() => commit(changes)}>
        Import {changes.length} valid rows
      </button>
    </div>
  )
}
function Passes({ people, project, run }) {
  const [codes, set] = useState([])
  useEffect(() => {
    let live = true
    run(async () => {
      const out = []
      for (const person of people) {
        if (!live) return
        if (out.length && out.length % 16 === 0) await new Promise((ok) => setTimeout(ok, 0))
        out.push({
          ...person,
          url: await issueCode(person.qr, project.card, 640, project.logo),
          name: label(person),
          g: person.group,
        })
      }
      if (live) set(out)
    })
    return () => {
      live = false
    }
  }, [])
  async function download() {
    if (codes.length === 1)
      return save(
        'Participant-QR.png',
        Uint8Array.from(atob(codes[0].url.split(',')[1]), (c) => c.charCodeAt(0)),
        'image/png',
      )
    const zip = new JSZip()
    codes.forEach((p, i) =>
      zip.file(i + 1 + '-' + p.id.replace(/[^a-zA-Z0-9_-]/g, '_') + '.png', p.url.split(',')[1], {
        base64: true,
      }),
    )
    await save('QR-cards.zip', await zip.generateAsync({ type: 'blob' }), 'application/zip')
  }
  return (
    <div className="stack">
      <div className="row wrap noPaper passActions">
        {people.length === 1 && <ShareQR url={codes[0]?.url} />}
        <button className="primary" disabled={!codes.length} onClick={() => run(download)}>
          <Download />
          {people.length === 1 ? 'Download PNG' : 'Download ZIP'}
        </button>
        <button
          disabled={!codes.length}
          onClick={() => (window.AttendForgeFiles ? window.AttendForgeFiles.print() : window.print())}
        >
          <Printer />
          Print / PDF
        </button>
      </div>
      {!codes.length && <p>Preparing cards…</p>}
      <div className="quickPasses">
        {codes.map((record) => (
          <Badge key={record.id} record={record} p={project} />
        ))}
      </div>
    </div>
  )
}
export function CameraTest({ close, auto = false }) {
  const [msg, show] = useState(''),
    [url, set] = useState('')
  useEffect(() => {
    png({ qr: 'AttendForge-demo-only' }).then(set)
  }, [])
  return (
    <div className="stack">
      <p>Test with a QR code or school ID barcode. Nothing is saved or sent.</p>
      <CameraBox
        quick
        auto={auto}
        feedback={<div role="status">{msg}</div>}
        onCode={(value, source) =>
          show(
            (source === 'Barcode' ? 'Barcode detected · ' + value : 'QR detected') +
              ' · ' +
              new Date().toLocaleTimeString() +
              ' · No record saved',
          )
        }
        notify={show}
      />
      {url && (
        <a
          href={url}
          onClick={async (e) => {
            if (window.AttendForgeFiles) {
              e.preventDefault()
              await save('Test-QR.png', await (await fetch(url)).blob(), 'image/png')
            }
          }}
          download="Test-QR.png"
        >
          Download a test QR code
        </a>
      )}
      {close && <button onClick={close}>Finish test</button>}
    </div>
  )
}
function PersonForm({ person = {}, commit, scan, groups, defaultGroup = '' }) {
  const [fields, set] = useState(() => ({
    name: '',
    id: '',
    email: '',
    group: defaultGroup,
    qr: '',
    ...person,
  }))
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        commit(fields)
      }}
    >
      {scan && <p>This code is new. Enter a name or save it with an anonymous ID.</p>}
      {['name', 'id', ...(groups.length ? ['group'] : []), 'email', 'qr'].map((k) =>
        k === 'group' ? (
          <Field
            key={k}
            label="Group (optional)"
            options={[{ value: '', label: 'No group' }, ...groups]}
            value={fields.group}
            onChange={(group) => set({ ...fields, group })}
          />
        ) : (
          <Field
            key={k}
            label={
              { name: 'Name', id: 'ID', group: 'Group', email: 'Email', qr: 'Existing QR value' }[k]
            }
            value={fields[k]}
            placeholder={k === 'id' || k === 'qr' ? 'Generated if blank' : 'Optional'}
            disabled={(!!person.id && k === 'id') || (scan && k === 'qr')}
            onChange={(v) => set({ ...fields, [k]: v })}
          />
        ),
      )}
      {fields.extra?.map(([name, value], i) => (
        <Field
          key={i}
          label={name}
          value={value}
          onChange={(v) =>
            set({ ...fields, extra: fields.extra.map((pair, j) => (i === j ? [name, v] : pair)) })
          }
        />
      ))}
      <button className="primary">
        {scan ? 'Register and check in' : person.id ? 'Save changes' : 'Add member'}
      </button>
    </form>
  )
}
function LocalExport({ doc, rows, run }) {
  const [open, show] = useState(false)
  const [page, go] = useState(0)
  const matrix = open ? attendanceMatrix(doc, rows) : []
  const size = 60
  return (
    <>
      <button
        className="primary"
        aria-haspopup="dialog"
        disabled={!rows.length}
        onClick={() => {
          go(0)
          show(true)
        }}
      >
        Export {rows.length} rows
      </button>
      {open && (
        <Modal title="Export preview" wide close={() => show(false)}>
          <div className="stack afExport">
            <strong>
              {rows.length} records · {matrix[0].length} columns · {rows.at(-1)?.date} – {rows[0]?.date}
            </strong>
            <div className="row wrap noprint">
              <button
                className="primary"
                onClick={() => run(() => sendCSV('Attendance', attendanceCsv(doc, rows)))}
              >
                Export CSV
              </button>
              <button
                onClick={() =>
                  run(async () =>
                    save(
                      'Attendance.xlsx',
                      await workbook(matrix),
                      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    ),
                  )
                }
              >
                Export Excel
              </button>
              <button
                onClick={() =>
                  window.AttendForgeFiles ? window.AttendForgeFiles.print() : window.print()
                }
              >
                Print / PDF
              </button>
            </div>
            {rows.length > size && (
              <div className="row noprint">
                <button disabled={!page} onClick={() => go(page - 1)}>
                  Previous
                </button>
                {page + 1} / {Math.ceil(rows.length / size)}
                <button disabled={(page + 1) * size >= rows.length} onClick={() => go(page + 1)}>
                  Next
                </button>
              </div>
            )}
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {matrix[0].map((c, i) => (
                      <th key={i}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.slice(1).map((row, i) => (
                    <tr key={i} className={Math.floor(i / size) === page ? '' : 'printOnlyRow'}>
                      {row.map((value, j) => (
                        <td key={j}>{value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
function Records({ doc, run, change }) {
  const [from, F] = useState(''),
    [to, T] = useState(''),
    [query, Q] = useState(''),
    [limit, L] = useState(60)
  const rows = doc.records.filter(
    (r) =>
      (!from || r.date >= from) &&
      (!to || r.date <= to) &&
      [r.id, r.name, r.group, r.event].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  const unique = new Set(rows.map((r) => r.id)),
    missing = doc.people.filter((p) => !unique.has(p.id)),
    byDay = new Map(),
    hours = new Map()
  for (const r of rows) {
    byDay.set(r.date, (byDay.get(r.date) || 0) + 1)
    const hour = r.time.slice(0, 2)
    hours.set(hour, (hours.get(hour) || 0) + 1)
  }
  const peak = [...hours].sort((a, b) => b[1] - a[1])[0]
  return (
    <div className="stack">
      <div className="card stack">
        <Field
          label="Search records"
          value={query}
          onChange={Q}
          placeholder="Name, ID, event or group"
        />
        <div className="pair">
          <Field label="From" type="date" value={from} onChange={F} />
          <Field label="Through" type="date" value={to} onChange={T} />
        </div>
        <div className="row wrap">
          <button
            onClick={() => {
              F('')
              T('')
              Q('')
            }}
          >
            Clear filters
          </button>
          <LocalExport doc={doc} rows={rows} run={run} />
        </div>
      </div>
      <div className="card stack">
        <div className="row wrap between">
          <h2>
            {unique.size} unique · {rows.length} {rows.length === 1 ? 'scan' : 'scans'}
          </h2>
          <b>
            {doc.people.length
              ? Math.round((unique.size / doc.people.length) * 100) + '% of roster'
              : 'No roster'}
          </b>
        </div>
        {peak && (
          <>
            <small>
              First {rows.at(-1).date} {rows.at(-1).time} · Last {rows[0].date} {rows[0].time} · Peak
              hour {peak[0]}:00
            </small>
            <TrendChart label="Scans by date" points={[...byDay].slice(0, 14).reverse()} />
          </>
        )}
        <details>
          <summary>Missing from these results · {missing.length}</summary>
          {missing.map((x) => (
            <p key={x.id}>{label(x)}</p>
          ))}
        </details>
      </div>
      <div className="card stack">
        <h2>Attendance log</h2>
        {!rows.length && <p>No matching scans.</p>}
        {rows.slice(0, limit).map((r) => (
          <details key={r.key}>
            <summary>
              {r.time} · {r.name || r.id} · {r.action}
            </summary>
            <p>
              {r.date} · {r.zone} · {r.source} · {r.status} {r.event}
            </p>
            <input
              aria-label="Notes"
              maxLength={500}
              placeholder="Optional note"
              defaultValue={r.notes}
              onBlur={(e) => {
                const notes = e.target.value
                if (notes !== r.notes)
                  change(
                    (d) => ({
                      ...d,
                      records: d.records.map((x) => (x.key === r.key ? { ...x, notes } : x)),
                    }),
                    'Note saved',
                  )
              }}
            />
          </details>
        ))}
        {limit < rows.length && <button onClick={() => L(limit + 60)}>Show more</button>}
      </div>
    </div>
  )
}
const tabs = [
  ['Scan', ScanLine, 'Scanner'],
  ['People', Users, 'Students'],
  ['Records', ClipboardList, 'Reports'],
  ['Settings', Settings, 'Settings'],
]
function SettingsPanel({ remove, doc, change, design, backup, download, cloud, lock, restore, locked }) {
  const [o, set] = useState(doc.options)
  const field = (k, label, options, rest) => (
    <Field
      {...rest}
      label={label}
      options={options}
      value={o[k]}
      onChange={(v) => set({ ...o, [k]: v })}
    />
  )
  return (
    <div className="stack">
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault()
          change(
            (d) => ({
              ...d,
              options: {
                ...o,
                title: o.title.trim() || 'My attendance',
                label: o.label.trim() || 'Members',
              },
            }),
            'Settings saved',
          )
        }}
      >
        <h2>Tracker settings</h2>
        {field('title', 'Tracker name', null, { maxLength: 70 })}
        {field('label', 'Participant label', null, { maxLength: 30, list: 'terms' })}
        <datalist id="terms">
          {['People', 'Members', 'Guests', 'Students', 'Employees', 'Participants', 'Attendees'].map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </datalist>
        {field('zone', 'Time zone', [
          ...new Set([o.zone, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || ['Asia/Manila'])]),
        ])}
        {field('policy', 'Recording rule', policies)}
        {field('event', 'Event name', null, { placeholder: 'Optional', maxLength: 100 })}
        {field('unknown', 'Unknown codes', ['Ask', 'Register', 'Anonymous'])}
        <small>
          Ask before adding a new code, register with a name, or save automatically with an anonymous ID.
          Only scan codes you trust.
        </small>
        <details>
          <summary>Feedback and late arrivals</summary>
          <div className="stack">
            {field('late', 'Mark late after', null, { type: 'time' })}
            <small>Leave blank to disable.</small>
            {['sound', 'vibrate'].map((k) => (
              <Toggle key={k} value={o[k]} onChange={(v) => set({ ...o, [k]: v })}>
                {k === 'sound' ? 'Play a sound' : 'Vibrate when supported'}
              </Toggle>
            ))}
          </div>
        </details>
        <details>
          <summary>CSV columns</summary>
          <div className="stack">
            <small>ID, Name, Date and Time are always included.</small>
            {[...columns, ...extras(doc.people).map((k) => 'Extra ·' + k)].map((k) => (
              <Toggle
                key={k}
                value={o.columns.includes(k)}
                onChange={(v) =>
                  set({ ...o, columns: v ? [...o.columns, k] : o.columns.filter((x) => x !== k) })
                }
              >
                {k}
              </Toggle>
            ))}
          </div>
        </details>
        <button className="primary">Save settings</button>
      </form>
      <div className="card stack">
        <h2>Appearance and sharing</h2>
        {design && (
          <button onClick={design}>
            <Palette />
            Brand & layout
          </button>
        )}
        {!design && (
          <Field
            label="Template library"
            options={[
              { label: 'Choose a template', value: '' },
              ...catalog.map((t) => ({ label: t.name, value: t.id })),
            ]}
            value=""
            onChange={(v) => {
              const template = catalog.find((t) => t.id === v)
              if (template)
                change(
                  (d) => ({
                    ...d,
                    design: snapshot(buildLook({ ...initial(), ...d.design }, template)),
                  }),
                  template.name + ' applied',
                )
            }}
          />
        )}
        {download && (
          <>
            <button onClick={() => download(false)}>
              <Download />
              Download tracker
            </button>
            <button onClick={() => download(true)}>Download installable web app</button>
            <small>
              Includes design and settings only. Transfer private records separately with a backup.
            </small>
          </>
        )}
        {cloud && (
          <button onClick={cloud}>
            <Cloud />
            {window.afHosted ? 'Publish & share' : 'Set up shared attendance'}
          </button>
        )}
      </div>
      <div className="card stack">
        <h2>Storage and recovery</h2>
        <small>
          Local .afquick backups contain members, passes, settings and attendance. Open Restore backup to
          verify a file and preview its contents. Cancel at the preview to leave this device unchanged.
          Clearing site data erases local trackers. Save a backup before moving devices or changing the
          app address.
        </small>
        <button onClick={backup}>Backup tracker</button>
        {restore && <button onClick={restore}>Restore backup</button>}
        <button onClick={() => lock(false)}>
          <LockKeyhole />
          {locked ? 'Change or remove lock' : 'Set application lock'}
        </button>
        {locked && <button onClick={() => lock(true)}>Lock now</button>}
        <button
          className="danger"
          onClick={async () => {
            if (await askUser.confirm('Delete all attendance records for this tracker? Back up first.'))
              change((d) => ({ ...d, records: [] }), 'Records cleared')
          }}
        >
          <Trash2 />
          Clear records
        </button>
        {remove && (
          <button className="danger" onClick={remove}>
            <Trash2 />
            Delete tracker
          </button>
        )}
      </div>
    </div>
  )
}

export function QuickBoard({
  remove,
  doc,
  change,
  run,
  home,
  preview,
  start = 0,
  design,
  cloud,
  download,
  lock,
  locked,
  restore,
  opening,
  clearOpening,
  replay,
  replayKind,
}) {
  const o = doc.options
  const [tab, go] = useState(start),
    [modal, open] = useState(opening || null),
    [unknown, setUnknown] = useState(null),
    [query, Q] = useState(''),
    [limit, L] = useState(50),
    [now, tick] = useState(Date.now()),
    [msg, M] = useState(''),
    [warn, W] = useState(false),
    [attempt, bump] = useState(0),
    [low, setLow] = useState(false)
  const groups = [...new Set([...(doc.groups || []), ...doc.people.map((x) => x.group)].filter(Boolean))]
  const defaultGroup = groups.includes(doc.defaultGroup) ? doc.defaultGroup : ''
  const tabId = tabs[tab][2]
  const [mode, toggleMode] = useMode(
    { id: doc.uid || doc.id, title: o.title, mode: doc.design?.mode || 'Light' },
    preview,
  )
  const project = useMemo(() => {
    const p = { ...initial(), ...doc.design, mode, zone: o.zone, title: o.title, school: o.title }
    return { ...p, appearance: compile(p) }
  }, [doc.design, o.zone, o.title, mode])
  const p = screenProject({ ...project, replay, replayKind }, tabId)
  const visual = useAppearance(p, tabId, brandStyle(p))
  const today = stamp(o.zone, now).date
  const rows = doc.records.filter((r) => r.date === today)
  const people = doc.people.filter((x) =>
    [x.name, x.id, x.group, x.email].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  const count = new Set(rows.map((x) => x.id)).size
  const close = () => {
    open(null)
    clearOpening?.()
  }
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 15000)
    navigator.storage
      ?.estimate?.()
      .then(({ usage, quota }) => setLow(usage > quota * 0.9))
      .catch(() => {})
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (preview) go(start)
  }, [start])
  const notify = (msg, err = false) => {
    bump((n) => n + 1)
    if (err && tab === 0 && !modal) scanCue(o, true)
    M(msg)
    W(err)
  }
  const act = (fn) => run(fn, (e) => notify(e.message, true))
  const mutate = (fn, title, after) =>
    act(async () => {
      const start = performance.now()
      const updated = await change(fn)
      if (title === saved) scanTiming('localWrite', start)
      close()
      notify(typeof title === 'function' ? title(updated) : title)
      after?.(updated)
    })
  const saved = (next) => {
    const r = next.records[0]
    return (
      (r.name || r.id) +
      ' · ' +
      (r.action === 'Out' ? 'Checked out' : 'Checked in') +
      ' at ' +
      r.date +
      ' ' +
      r.time +
      (preview ? ' · Preview' : '')
    )
  }
  const [writing, writingNow] = useState(false)
  async function record(person, source = 'Manual', newPerson = false, at = Date.now()) {
    tick(at)
    M('')
    writingNow(true)
    try {
      await mutate(
        (d) => {
          if (newPerson)
            check(
              !d.people.some((x) => x.id === person.id || x.qr === person.qr),
              'ID or code already exists.',
            )
          return mark(newPerson ? { ...d, people: [...d.people, person] } : d, person, at, source)
        },
        saved,
        () => {
          scanCue(o)
        },
      )
    } finally {
      writingNow(false)
    }
  }
  useEffect(() => setUnknown(null), [tab, modal])
  function scan(code, source = 'QR', live = false) {
    if (modal) return
    setUnknown(null)
    if (!code.trim() || code.length > 512 || code.includes('\0'))
      return notify('Choose a QR code with a shorter identifier.', true)
    const badge = source === 'Barcode'
    if (badge && code.length > 50) return notify('The barcode exceeds the 50-character ID limit.', true)
    const person = badge
      ? doc.people.find((x) => x.id === code)
      : doc.people.find((x) => x.qr === code) ||
        (source === 'Manual' ? doc.people.find((x) => x.id === code) : null)
    if (person) return record(person, source)
    const identity = { group: defaultGroup, ...(badge ? { id: code } : { qr: code }) }
    if (o.unknown === 'Anonymous') return record(participant(identity), source, true)
    scanCue(o, true)
    if (live) {
      M('')
      setUnknown({ person: identity, at: Date.now(), source })
      return
    }
    open({
      type:
        o.unknown === 'Register' ? 'Register code' : badge ? 'Unknown ID barcode' : 'Unknown QR code',
      person: identity,
      at: Date.now(),
      source,
    })
  }
  const upload = (f) =>
    act(async () => {
      check(f.size <= 5000000, 'Use a CSV up to 5 MB.')
      open({ type: 'Import participants', file: parseRoster(await f.text()) })
    })
  const importButton = (
    <UploadFile accept=".csv,text/csv" onFile={upload}>
      Import CSV
    </UploadFile>
  )
  const exportToday = (
    <button
      className="primary"
      disabled={!rows.length}
      onClick={() => act(() => sendCSV('Attendance-' + today, attendanceCsv(doc, rows)))}
    >
      <Download />
      Export CSV
    </button>
  )
  const backup = () => open({ type: 'Backup tracker' })
  const current = modal?.person
  const notification = msg && (
    <div
      key={attempt}
      className={'note ' + (warn ? 'warn' : '')}
      role={warn ? 'alert' : 'status'}
      data-result={warn ? 'error' : 'success'}
    >
      {msg}
    </div>
  )
  return (
    <div
      {...visual}
      className={
        'quickBoard track Top ' +
        p.mode +
        ' ' +
        p.buttons +
        ' ' +
        p.table +
        ' inputs' +
        p.inputStyle +
        ' controls' +
        p.density +
        (p.motion ? '' : ' still')
      }
      data-layout-name={p.layout}
    >
      <header className="quickHead">
        <div className="quickInner">
          <Drawer mode={p.mode} label="Menu" title={o.title}>
            {tabs.map(([name, Icon], i) => (
              <button
                key={name}
                className={tab === i ? 'current' : ''}
                aria-current={tab === i ? 'page' : undefined}
                onClick={() => {
                  M('')
                  go(i)
                  Q('')
                  if (!preview) window.scrollTo(0, 0)
                }}
              >
                <Icon />
                {i === 1 ? o.label : name}
              </button>
            ))}
          </Drawer>
          <Mode mode={mode} toggle={toggleMode} />
          {home && (
            <button aria-label="All trackers" onClick={home}>
              <ArrowLeft />
            </button>
          )}
          <div className="org row">
            <Emblem p={p} />
            <strong>{o.title}</strong>
          </div>
          {locked && (
            <button onClick={() => lock(true)} aria-label="Lock tracker">
              <LockKeyhole />
            </button>
          )}
          <small>{preview ? 'Test data only' : 'On this device'}</small>
        </div>
      </header>
      <nav aria-label="Tracker pages">
        {tabs.map(([name, Icon], i) => (
          <button
            key={name}
            className={tab === i ? 'current' : ''}
            aria-current={tab === i ? 'page' : undefined}
            onClick={() => {
              M('')
              go(i)
              Q('')
              if (!preview) window.scrollTo(0, 0)
            }}
          >
            <Icon />
            {i === 1 ? o.label : name}
          </button>
        ))}
      </nav>
      <main className="quickMain">
        <Reel p={p} page={tabId} quick />
        {!modal && <Receipt key={'receipt-' + attempt} p={p} msg={msg} error={warn} preview={preview} />}
        <div
          className="row between wrap quickTitle"
          {...heading(p, ['Scanner', 'Students', 'Reports', 'Settings'][tab])}
        >
          <div>
            <small>
              {today} · {o.zone}
            </small>
            <h1>{[o.event || 'Check in', o.label, 'Records', 'Settings'][tab]}</h1>
          </div>
          {tab === 0 && exportToday}
        </div>
        {low && <div className="note warn">Storage nearly full. Save a backup now.</div>}
        {!modal && tab !== 0 && notification}
        {tab === 0 && (
          <div className="scanGrid">
            <section className="card stack scanCard">
              <CameraBox
                quick
                feedback={
                  !modal &&
                  (writing ? (
                    <ScanResult status="saving" />
                  ) : unknown ? (
                    <div className="stack note warn" data-result="error" key={unknown.at}>
                      <div role="status">
                        {unknown.source === 'Barcode'
                          ? 'Unknown ID barcode · ' + unknown.person.id
                          : 'Unknown QR code'}{' '}
                        · Scan the next card or register this one.
                      </div>
                      <div className="row wrap">
                        <button onClick={() => open({ ...unknown, type: 'Register code' })}>
                          Register with name
                        </button>
                        {o.unknown === 'Ask' && (
                          <button
                            onClick={() => {
                              setUnknown(null)
                              return record(
                                participant(unknown.person),
                                unknown.source,
                                true,
                                unknown.at,
                              )
                            }}
                          >
                            Record anonymously
                          </button>
                        )}
                        <button onClick={() => setUnknown(null)}>Dismiss</button>
                      </div>
                    </div>
                  ) : msg && !warn && !/ · Checked (in|out) at /.test(msg) ? (
                    notification
                  ) : (
                    <ScanResult
                      status={warn ? scanFailure(msg) : msg ? 'success' : 'ready'}
                      message={msg}
                    />
                  ))
                }
                paused={!!modal}
                onCode={scan}
                notify={(m) => notify(m, true)}
              />
              <small>
                {o.policy} ·{' '}
                {preview ? 'Preview only. No attendance saved.' : 'Saved locally after each scan.'}
              </small>
            </section>
            <div className="stack scanSummary">
              <div className="card stack">
                <div className="row between">
                  <h2>Today</h2>
                  <CalendarDays />
                </div>
                <div className="quickTotals">
                  <div>
                    <b>{count}</b>
                    <small>Checked in</small>
                  </div>
                  <div>
                    <b>{rows.length}</b>
                    <small>Total scans</small>
                  </div>
                </div>
                {!doc.people.length ? (
                  <>
                    <p>Have a list? Import names or scan a code to add your first participant.</p>
                    {importButton}
                    <button onClick={() => open({ type: 'Add member' })}>
                      <Plus />
                      Add member
                    </button>
                  </>
                ) : (
                  <button onClick={() => go(1)}>
                    <Users />
                    {doc.people.length} · {o.label}
                    <ChevronRight />
                  </button>
                )}
              </div>
              <div className="card stack">
                <h3>Latest scans</h3>
                {rows.length ? (
                  rows.slice(0, 5).map((r) => (
                    <div key={r.key} className="row between">
                      <b>{r.name || r.id}</b>
                      <small>
                        {r.action} · {r.time}
                      </small>
                    </div>
                  ))
                ) : (
                  <small>Successful scans will appear here.</small>
                )}
                {rows.length > 0 && <button onClick={() => go(2)}>View records</button>}
              </div>
              {!preview && doc.records.length > 0 && (
                <button onClick={backup}>
                  <HardDrive />
                  Backup tracker
                </button>
              )}
            </div>
          </div>
        )}
        {tab === 1 && (
          <div className="card stack">
            <div className="row wrap memberTools">
              <button className="primary" onClick={() => open({ type: 'Add member' })}>
                <Plus />
                Add member
              </button>
              <details className="groupTools">
                <summary>{groups.length ? 'Manage groups' : 'Groups (optional)'}</summary>
                <div className="stack">
                  <button onClick={() => open({ type: 'Add group' })}>Add group</button>
                  {!!groups.length && (
                    <Field
                      label="Default group"
                      value={defaultGroup}
                      options={[{ value: '', label: 'No group' }, ...groups]}
                      help="Used for new members and CSV rows without a group. Existing members stay where they are."
                      onChange={(v) =>
                        mutate((d) => ({ ...d, groups, defaultGroup: v }), 'Default group saved')
                      }
                    />
                  )}
                  {groups.map((g) => (
                    <div className="row wrap" key={g}>
                      <b>{g}</b>
                      <button onClick={() => open({ type: 'Rename group', g })}>Rename</button>
                      <button
                        className="danger"
                        onClick={async () => {
                          if (
                            await askUser.confirm(
                              'Delete “' +
                                g +
                                '”? People will have no group. Previous records stay unchanged.',
                            )
                          )
                            mutate(
                              (d) => ({
                                ...d,
                                defaultGroup: defaultGroup === g ? '' : defaultGroup,
                                groups: groups.filter((x) => x !== g),
                                people: d.people.map((x) => (x.group === g ? { ...x, group: '' } : x)),
                              }),
                              'Group deleted',
                            )
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </details>
              <GroupAssignment
                people={doc.people}
                groups={['', ...groups]}
                save={(items, target) => {
                  const ids = new Set(items.map((x) => x.id))
                  mutate(
                    (d) => ({
                      ...d,
                      groups,
                      people: d.people.map((x) => (ids.has(x.id) ? { ...x, group: target } : x)),
                    }),
                    'Group updated for ' + ids.size + ' members',
                  )
                }}
              />
              {importButton}
              <button onClick={() => sendCSV('Template', '\uFEFFName\r\n')}>CSV template</button>
              {!!doc.people.length && (
                <>
                  <button onClick={() => open({ type: 'QR cards', list: doc.people })}>
                    <QrCode />
                    All QR cards
                  </button>
                  <button onClick={() => sendCSV('Participants', rosterCsv(doc.people))}>
                    Export participants
                  </button>
                </>
              )}
            </div>
            {!groups.length && (
              <small>
                Groups are optional. Open Groups above to add one and assign members after import.
              </small>
            )}
            <Field
              label="Search people"
              placeholder="Name, ID, group or email"
              value={query}
              onChange={Q}
            />
            {!people.length && <p>No members here yet. You can add just a name or import a CSV.</p>}
            {people.slice(0, limit).map((person) => (
              <div className="quickPerson" key={person.id}>
                <div>
                  <strong>{label(person)}</strong>
                  <small>{[person.id, person.group].filter(Boolean).join(' · ')}</small>
                </div>
                <div className="row wrap">
                  <button onClick={() => record(person)}>
                    {o.policy === 'Check in and out' ? 'Record' : 'Check in'}
                  </button>
                  <button onClick={() => open({ type: 'QR cards', list: [person] })}>
                    <QrCode />
                    QR
                  </button>
                  <button onClick={() => open({ type: 'Edit member', person })}>Edit</button>
                </div>
              </div>
            ))}
            {people.length > limit && <button onClick={() => L(limit + 50)}>Show more</button>}
          </div>
        )}
        {tab === 2 && <Records doc={doc} run={act} change={mutate} />}
        {tab === 3 && (
          <SettingsPanel
            remove={remove ? () => open({ type: 'Delete tracker' }) : null}
            {...{ doc, change: mutate, design, backup, download, cloud, lock, restore, locked }}
          />
        )}
      </main>
      {modal && (
        <Modal
          title={modal.list?.length === 1 ? 'Member QR' : modal.type}
          close={close}
          wide={modal.list?.length > 1}
          variant={modal.list?.length === 1 ? 'memberPass' : ''}
        >
          {warn && notification}
          {modal.type === 'Delete tracker' && (
            <ConfirmRemoval title={doc.options.title} local remove={remove} cancel={close} />
          )}
          {['Unknown QR code', 'Unknown ID barcode'].includes(modal.type) && (
            <div className="stack">
              <p>
                {modal.source === 'Barcode'
                  ? 'Member ID ' +
                    current.id +
                    ' is not in your list. Register it or record the ID without a name?'
                  : 'This code is not in your list. Save this scan with a name or an anonymous ID?'}
              </p>
              <button className="primary" onClick={() => open({ ...modal, type: 'Register code' })}>
                Register with name
              </button>
              <button onClick={() => record(participant(current), modal.source, true, modal.at)}>
                Record anonymously
              </button>
              <button onClick={close}>Cancel</button>
            </div>
          )}
          {['Add group', 'Rename group'].includes(modal.type) && (
            <form
              className="stack"
              onSubmit={(ev) => {
                ev.preventDefault()
                const name = ev.currentTarget.elements.namedItem('group').value.trim()
                mutate((d) => {
                  check(
                    name &&
                      name.toLowerCase() !== 'everyone' &&
                      !groups.some((g) => g !== modal.g && g.toLowerCase() === name.toLowerCase()),
                    'Choose a different group name.',
                  )
                  return {
                    ...d,
                    defaultGroup: defaultGroup === modal.g ? name : defaultGroup,
                    groups: [...groups.filter((g) => g !== modal.g), name],
                    people: d.people.map((x) =>
                      modal.g && x.group === modal.g ? { ...x, group: name } : x,
                    ),
                  }
                }, 'Group saved')
              }}
            >
              <label>
                Group name
                <input name="group" maxLength={80} required defaultValue={modal.g || ''} />
              </label>
              <button className="primary" type="submit">
                Save group
              </button>
            </form>
          )}
          {['Register code', 'Add member', 'Edit member'].includes(modal.type) && (
            <>
              <PersonForm
                groups={groups}
                defaultGroup={defaultGroup}
                person={current}
                scan={!!modal.at}
                commit={(data) =>
                  act(() => {
                    const person = participant(data)
                    if (modal.at) return record(person, modal.source, true, modal.at)
                    mutate((d) => {
                      check(current || !d.people.some((x) => x.id === person.id), 'ID already exists.')
                      return { ...d, people: mergePeople(d.people, [person]) }
                    }, 'Member saved')
                  })
                }
              />
              {current?.id && (
                <button
                  onClick={async () => {
                    if (await askUser.confirm('Replace this code? The old code will stop working.'))
                      mutate(
                        (d) => ({
                          ...d,
                          people: mergePeople(d.people, [{ ...current, qr: 'AF1-' + id() }]),
                        }),
                        'QR replaced',
                      )
                  }}
                >
                  Replace QR code
                </button>
              )}
            </>
          )}
          {modal.file && (
            <ImportReview
              people={doc.people}
              groups={groups}
              defaultGroup={defaultGroup}
              source={modal.file}
              commit={(changes) =>
                mutate(
                  (d) => ({ ...d, people: mergePeople(d.people, changes) }),
                  changes.length + ' members imported',
                  () => go(1),
                )
              }
            />
          )}
          {modal.list && <Passes people={modal.list} project={p} run={act} />}
          {modal.type === 'Backup tracker' && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const pass = e.currentTarget.elements.pass.value
                act(async () => {
                  check(!locked || pass, 'Choose a password for the backup of a locked tracker.')
                  const payload = pass ? { encrypted: await seal(pass, doc) } : doc
                  await save('Attendance-' + today + '.afquick', JSON.stringify(payload))
                  close()
                  notify(
                    'Download requested. Open Restore backup to verify the saved file before continuing.',
                  )
                })
              }}
            >
              <p>Includes names, QR credentials, settings and attendance. Keep this file private.</p>
              <Field
                label="Backup password"
                type="password"
                name="pass"
                minLength={12}
                autoComplete="new-password"
                value={modal.pass || ''}
                onChange={(pass) => open({ ...modal, pass })}
                placeholder={locked ? 'Required · 12+ characters' : 'Optional · 12+ characters'}
              />
              <button className="primary">Download backup</button>
            </form>
          )}
        </Modal>
      )}
    </div>
  )
}

export function QuickApp({ seed, advanced, customize, pack, shared }) {
  const [homeMode, homeToggle] = useMode({ id: 'workspace', mode: 'Light' })
  const [doc, D] = useState(null),
    [list, setList] = useState([]),
    [issue, E] = useState(''),
    [modal, open] = useState(null),
    [pass, P] = useState(''),
    [opening, show] = useState(null),
    [styling, style] = useState(false),
    [busy, B] = useState(false)
  const latest = useRef(),
    pending = useRef(false)
  const run = async (
    fn,
    fail = (e) =>
      E(
        e.name === 'SecurityError' || e.name === 'InvalidStateError' || !window.indexedDB
          ? 'Browser storage is unavailable. Open the HTTPS app in a regular browser tab and enable site storage.'
          : e.message,
      ),
  ) => {
    try {
      await fn()
    } catch (e) {
      fail(
        e.name === 'QuotaExceededError'
          ? Error('Storage full. Last operation failed. Export a backup before continuing.')
          : e,
      )
    }
  }
  const load = (next, key = '') => {
    latest.current = next
    D(next)
    P(key)
    E('')
    open(null)
    style(false)
  }
  const change = async (fn, key = pass) => {
    check(!pending.current, 'Saving a previous change. Please retry.')
    pending.current = true
    B(true)
    try {
      const next = await write(fn(latest.current), key, !!seed)
      latest.current = next
      D(next)
      P(key)
      return next
    } finally {
      pending.current = false
      B(false)
    }
  }
  async function enter(uid, previous = false) {
    E('')
    const box = await read(uid, previous)
    if (!box && seed && !previous) return load(await write(blank(seed), '', true))
    check(box, 'No earlier snapshot available yet.')
    if (box.lock) return open({ type: 'Unlock tracker', box, previous })
    const data = await unlock(box)
    load(previous ? await write({ ...data, rev: 0, uid: id() }) : data)
  }
  function home() {
    if (pending.current) return
    load(null)
    show(null)
    if (seed) run(() => enter(seed.uid))
    else run(async () => setList(await recent()))
  }
  useEffect(() => {
    home()
  }, [])
  useEffect(() => {
    if (!pass) return
    const hide = () => {
      if (document.hidden) home()
    }
    if (window.AttendForgeFiles) {
      window.addEventListener('af-lock', home)
      return () => window.removeEventListener('af-lock', home)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [pass])
  async function create(file) {
    if (file) check(file.size <= 5000000, 'Use a CSV up to 5 MB.')
    const imported = file ? parseRoster(await file.text()) : null
    const next = await write(blank())
    load(next)
    if (imported) show({ type: 'Import participants', file: imported })
  }
  const restore = () => open({ type: 'Restore backup' })
  const error = issue && (
    <p className="note warn" role="alert">
      {issue}
    </p>
  )
  const lock = (now) => (now ? home() : open({ type: 'Application lock' }))
  const close = () => {
    open(null)
    E('')
  }
  if (styling && doc)
    return customize(
      doc,
      () => style(false),
      async (design) => {
        await change((d) => ({ ...d, design }))
        style(false)
      },
    )
  return (
    <>
      {doc ? (
        <QuickBoard
          key={doc.uid}
          remove={
            !seed
              ? async () => {
                  check(!pending.current, 'Finish saving first.')
                  await removeLocal(doc)
                  home()
                }
              : null
          }
          {...{ doc, change, run, opening, lock, restore }}
          clearOpening={() => show(null)}
          locked={!!pass}
          home={!seed ? home : undefined}
          design={customize ? () => style(true) : null}
          cloud={shared ? () => shared(doc) : null}
          download={pack ? (web) => run(() => pack(doc, web)) : null}
        />
      ) : (
        !seed && (
          <div className={'quickHome ' + homeMode}>
            <header className="row between">
              <a
                href={window.afHosted ? '#shared' : '#'}
                className="row afHomeLink"
                aria-label="AttendForge home"
                onClick={() => window.scrollTo(0, 0)}
              >
                <Mark />
                <strong>AttendForge</strong>
              </a>
              <Mode mode={homeMode} toggle={homeToggle} />
              <button onClick={() => open({ type: 'Test camera' })}>
                <Camera />
                Test camera
              </button>
            </header>
            <main>
              {window.afHosted && (
                <button onClick={() => (location.hash = 'shared')}>
                  <Cloud />
                  My trackers
                </button>
              )}
              <div className="startHero">
                <div className="introCopy">
                  <small>
                    <HardDrive /> QUICK ATTENDANCE
                  </small>
                  <h1>
                    Scan in.
                    <br />
                    Stay organized.
                  </h1>
                  <p>
                    Scan a QR code, save the time and export a CSV. Works offline without an account.
                  </p>
                </div>
                <div className="startActions stack">
                  <button className="primary" onClick={() => run(() => create())}>
                    <Plus />
                    Create tracker
                    <ArrowRight />
                  </button>
                  <UploadFile accept=".csv,text/csv" onFile={(file) => run(() => create(file))}>
                    Import participants
                  </UploadFile>
                  <small>Start with just a list of names.</small>
                </div>
              </div>
              {list.length > 0 && (
                <section className="stack">
                  <h2>On this device</h2>
                  {list.map((row) => (
                    <div key={row.uid} className="homeProject">
                      <button onClick={() => run(() => enter(row.uid))}>
                        {row.lock ? <LockKeyhole /> : <ScanLine />}
                        <span>
                          <b>{row.title}</b>
                          <small>{new Date(row.at).toLocaleString()}</small>
                        </span>
                        <ChevronRight />
                      </button>
                      <button
                        title="Recover an earlier snapshot as a copy"
                        onClick={() => run(() => enter(row.uid, true))}
                      >
                        Recover copy
                      </button>
                    </div>
                  ))}
                </section>
              )}
              <div className="startChoices">
                <button onClick={restore}>
                  <HardDrive />
                  <b>Restore backup</b>
                  <small>Open a private .afquick file</small>
                </button>
                <button onClick={() => shared()}>
                  <Cloud />
                  <b>Shared attendance</b>
                  <small>One roster across devices</small>
                </button>
                {!window.afHosted && (
                  <button onClick={advanced}>
                    <Settings />
                    <b>Advanced builder</b>
                    <small>Schedules, staff and previous projects</small>
                  </button>
                )}
              </div>
              <small className="homeHint">
                Local records stay in this browser. Back up before clearing site data or switching
                devices.
              </small>
            </main>
          </div>
        )
      )}
      {!modal && issue && (
        <div className="quickError">
          {error}
          <button onClick={() => E('')}>Dismiss</button>
        </div>
      )}
      {busy && (
        <small className="qSaving" role="status">
          Saving…
        </small>
      )}
      {modal && (
        <Modal title={modal.type} close={close}>
          {error}
          {modal.type === 'Test camera' ? (
            <CameraTest close={close} auto />
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget),
                  key = form.get('password')
                run(
                  async () => {
                    E('')
                    if (modal.box) {
                      const data = await unlock(modal.box, key)
                      return load(
                        modal.previous ? await write({ ...data, rev: 0, uid: id() }, key) : data,
                        key,
                      )
                    }
                    if (modal.type === 'Application lock') {
                      check(key === form.get('confirm'), 'Passwords do not match.')
                      if (!key)
                        check(
                          pass && (await askUser.confirm('Remove encryption on this device?')),
                          'Enter a new password.',
                        )
                      await change((d) => d, key)
                      return close()
                    }
                    const file = form.get('backup')
                    check(file?.size, 'Choose a backup first.')
                    const copy = await fromBackup(file, key)
                    const notice = seed
                      ? 'This will replace the open local tracker, including its settings and design.'
                      : 'A separate copy will be created. Existing trackers stay unchanged.'
                    if (
                      !(await askUser.confirm(
                        'Verified Quick backup · ' +
                          copy.options.title +
                          ' · ' +
                          copy.people.length +
                          ' members · ' +
                          copy.records.length +
                          ' records. ' +
                          notice +
                          ' Cancel to finish verification without restoring.',
                      ))
                    )
                      return
                    const password = seed ? pass || key : key
                    if (seed) check(doc, 'Open your tracker first.')
                    const restored = seed
                      ? await change((d) => ({ ...copy, uid: d.uid, rev: d.rev }), password)
                      : await write(copy, password)
                    const stored = await unlock(await read(restored.uid), password)
                    check(
                      stored &&
                        stored.rev === restored.rev &&
                        JSON.stringify(stored.people) === JSON.stringify(copy.people) &&
                        JSON.stringify(stored.records) === JSON.stringify(copy.records),
                      'Could not verify the restored tracker. Reopen and check the records before trying again.',
                    )
                    load(stored, password)
                  },
                  (e) =>
                    E(e.name === 'OperationError' ? 'Incorrect password or damaged backup.' : e.message),
                )
              }}
            >
              {modal.type === 'Restore backup' && (
                <>
                  <p>
                    {seed
                      ? 'Back up this device first. Restore replaces the local tracker.'
                      : 'Restores a separate copy. Existing trackers stay intact.'}
                  </p>
                  <input
                    aria-label="Backup file"
                    type="file"
                    name="backup"
                    accept=".afquick,application/json"
                    required
                  />
                </>
              )}
              {modal.type === 'Application lock' && (
                <p>
                  Use 12 or more characters. Your data is encrypted locally. Keep a backup. Forgotten
                  passwords cannot be recovered.{' '}
                  {pass ? 'Leave both fields empty to remove the lock.' : ''}
                </p>
              )}
              <label className="field">
                Password
                <input
                  name="password"
                  type="password"
                  placeholder={
                    modal.type === 'Restore backup' ? 'Only for encrypted backups' : '12+ characters'
                  }
                  autoComplete="off"
                />
              </label>
              {modal.type === 'Application lock' && (
                <label className="field">
                  Confirm password
                  <input name="confirm" type="password" autoComplete="new-password" />
                </label>
              )}
              <button className="primary" disabled={busy}>
                {modal.box
                  ? 'Unlock'
                  : modal.type === 'Application lock'
                    ? 'Apply lock settings'
                    : 'Preview restore'}
              </button>
            </form>
          )}
        </Modal>
      )}
      {seed && !doc && !modal && (
        <div className="quickError">
          <button onClick={home}>Reopen tracker</button>
        </div>
      )}
    </>
  )
}
