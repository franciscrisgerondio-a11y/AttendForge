import { deliver } from './deliver.js'
import { gmail, prepareMail } from './gmail.js'
import React, { useRef, useState, useEffect, useMemo } from 'react'
import { Modal } from './ui.jsx'
import { useCode } from './qr-render.js'
import { classify } from './recipient.js'
import { draftDefault, fields, letter, sample } from './qr-letter.js'
import { Mail } from 'lucide-react'

export function QrMail(props) {
  const [open, set] = useState(false)
  if (!window.afHosted?.grant) return null
  return (
    <>
      <button onClick={() => set(true)}>
        <Mail />
        Email QR codes
      </button>
      {open && <Composer {...props} close={() => set(false)} />}
    </>
  )
}
function Composer({ students, p, api, email, close }) {
  const [step, S] = useState(0),
    [mode, M] = useState('All'),
    [selection, A] = useState([]),
    [draft, D] = useState(draftDefault),
    [who, W] = useState(''),
    [note, N] = useState(''),
    [sent, H] = useState([]),
    [theme, T] = useState({})
  const root = useRef(),
    editor = useRef()
  useEffect(() => {
    const style = getComputedStyle(root.current)
    T(
      Object.fromEntries([
        ['font', style.fontFamily],
        ...['--ink', '--paper', '--af-link', '--accent', '--af-alt'].map((k) => [
          k,
          style.getPropertyValue(k).trim(),
        ]),
      ]),
    )
  }, [])
  const brand = { ...p, mailTheme: theme }
  const rows = useMemo(() => classify(students), [students, step])
  const pool = rows.filter(
    (x) =>
      mode === 'All' ||
      (mode === 'Unsent' ? !sent.includes(x.id) : selection.includes(mode === 'Groups' ? x.g : x.id)),
  )
  const ready = pool.filter((x) => x.reason === 'Ready'),
    person = ready.find((x) => x.id === who) || ready[0] || sample
  const qr = useCode(person.qr, p.card, p.logo)
  const view = useMemo(
    () => letter({ ...p, mailTheme: theme }, person, draft, qr, true),
    [p, theme, person, draft, qr],
  )
  function insert(k) {
    const el = editor.current
    el.setRangeText('{{' + k + '}}', el.selectionStart, el.selectionEnd, 'end')
    D({ ...draft, [el.name]: el.value })
    el.focus()
  }
  const [batches, L] = useState([]),
    [busy, U] = useState(false),
    [loaded, R] = useState(false),
    [confirmed, C] = useState(false)
  const stop = useRef(false),
    locked = useRef(false)
  const current = batches.find((x) => !x.closed)
  const call = (op, data) => api({ action: 'qrMail', op, ...data })
  async function load(first = false) {
    const r = await call('load')
    L(r.batches)
    H(r.sent)
    if (first && r.draft) D(r.draft)
    R(true)
  }
  useEffect(() => {
    load(true).catch((e) => N(e.message))
    return () => {
      stop.current = true
    }
  }, [])
  async function action(fn) {
    if (locked.current) return
    locked.current = true
    U(true)
    N('')
    try {
      await fn()
    } catch (e) {
      N(e.message)
    } finally {
      try {
        await load()
      } catch {
        N('Reconnect and reopen Email QR codes to check progress.')
        R(false)
      }
      U(false)
      locked.current = false
    }
  }
  function run(retry = false) {
    action(async () => {
      stop.current = false
      const token = await window.afHosted.grant('gmail.send')
      if (stop.current) return
      let batch = current
      if (!batch) {
        const targets = ready.map((x) => [x.id, x.mailStamp])
        const r = await call('start', { draft, targets, repeats: confirmed ? sent : [] })
        batch = {
          batch: r.batch,
          draft,
          created: Date.now(),
          targets: targets.map(([student, stamp]) => ({ student, stamp, status: 'Pending' })),
        }
        L([batch, ...batches])
        S(0)
        C(false)
      }
      const reason = await deliver({
        call,
        brand,
        batch,
        students,
        token,
        retry,
        stop,
        update: (student, status) =>
          L((list) =>
            list.map((v) =>
              v.batch !== batch.batch
                ? v
                : {
                    ...v,
                    targets: v.targets.map((x) =>
                      x.student !== student ? x : { ...x, status, updated: Date.now() },
                    ),
                  },
            ),
          ),
      })
      N(reason || (stop.current ? 'Paused.' : 'Check the results below.'))
    })
  }
  const count = (k) => current.targets.filter((x) => x.status === k).length
  const [reviewed, review] = useState('')
  const snapshot = JSON.stringify(ready.map((x) => [x.id, x.mailStamp, x.contactEmail]))
  const repeats = ready.filter((x) => sent.includes(x.id)).length
  const history = (
    <details>
      <summary>Sending history · latest 20 batches</summary>
      {batches.map((v) => (
        <details key={v.batch}>
          <summary>
            {new Date(v.created).toLocaleString()} · {v.draft.subject} ·{' '}
            {v.targets.filter((t) => t.status === 'Sent').length}/{v.targets.length} sent
          </summary>
          <div className="mailList">
            {v.targets.map((x) => (
              <div key={x.student}>
                {x.student} · {x.status} {x.updated && new Date(x.updated).toLocaleString()}
              </div>
            ))}
          </div>
        </details>
      ))}
    </details>
  )
  const [testing, B] = useState(false)
  async function test() {
    B(true)
    N('Preparing a sample for ' + email)
    try {
      const token = await window.afHosted.grant('gmail.send')
      const raw = await prepareMail(
        brand,
        { ...sample, contactEmail: email },
        { ...draft, subject: '[Test] ' + draft.subject },
      )
      const result = await gmail(token, raw)
      N(result.reason || 'Sample sent to ' + email)
    } catch (e) {
      N(e.message)
    } finally {
      B(false)
    }
  }
  const valid =
    ready.length &&
    draft.subject.trim() &&
    draft.message.trim() &&
    !/[{}]/.test(
      (draft.subject + draft.message).replace(/{{(\w+)}}/g, (s, k) =>
        Object.hasOwn(fields(p, sample), k) ? '' : s,
      ),
    )
  return (
    <Modal
      wide
      title="Email QR codes"
      close={() => {
        if (busy) {
          stop.current = true
          N('Pausing before closing…')
        } else if (!testing) close()
      }}
      variant="qrMail"
    >
      <div ref={root} className="mailStack">
        <strong>
          {current
            ? 'Delivery progress'
            : ['1 of 3 · Recipients', '2 of 3 · Message', '3 of 3 · Review and send'][step]}
        </strong>
        {note && <div role="status">{note}</div>}
        {current ? (
          <>
            <h3>{current.draft.subject}</h3>
            <progress
              aria-label="Batch progress"
              style={{ width: '100%' }}
              value={current.targets.length - count('Pending')}
              max={current.targets.length}
            />
            <div role="status">
              Sent {count('Sent')} · Remaining {count('Pending')} · Failed {count('Failed')} · Uncertain{' '}
              {count('Uncertain')} · Skipped {count('Skipped')} · Total {current.targets.length}
            </div>
            <small>
              Keep AttendForge open. Changed, shared or expired records are skipped. Check Gmail Sent for
              uncertain results before marking them sent or failed. Review unlocks after one minute.
            </small>
            <div className="row wrap">
              {busy ? (
                <button
                  onClick={() => {
                    stop.current = true
                    N('Pausing after the current email…')
                  }}
                >
                  Pause
                </button>
              ) : (
                <>
                  {count('Pending') > 0 && (
                    <button disabled={!loaded} className="primary" onClick={() => run()}>
                      Resume {count('Pending')} emails
                    </button>
                  )}
                  {count('Failed') > 0 && (
                    <button disabled={!loaded} onClick={() => run(true)}>
                      Retry failed ({count('Failed')})
                    </button>
                  )}
                  <button
                    disabled={!!count('Uncertain')}
                    onClick={() => {
                      if (!count('Pending') || window.confirm('Cancel all remaining emails?'))
                        action(() => call('cancel', { batch: current.batch }))
                    }}
                  >
                    {count('Pending') ? 'Cancel batch' : 'Finish batch'}
                  </button>
                </>
              )}
            </div>
            <details open={!!count('Uncertain') && !busy}>
              <summary>View details</summary>
              <div className="mailList">
                {current.targets.map((x) => (
                  <div key={x.student}>
                    {x.student} · {x.status}
                    {!busy &&
                      x.status === 'Uncertain' &&
                      ['Sent', 'Failed'].map((status) => (
                        <button
                          key={status}
                          onClick={() => {
                            if (
                              window.confirm(
                                'Verified in Gmail Sent? Mark ' + x.student + ' as ' + status + '?',
                              )
                            )
                              action(() =>
                                call('review', { batch: current.batch, student: x.student, status }),
                              )
                          }}
                        >
                          Mark {status}
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            </details>
            {history}
          </>
        ) : step === 0 ? (
          <>
            {history}

            <label>
              Send to
              <select
                value={mode}
                onChange={(e) => {
                  M(e.target.value)
                  A([])
                }}
              >
                {['All', 'Selected members', 'Groups', 'Unsent'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            {['Selected members', 'Groups'].includes(mode) && (
              <div className="mailList">
                {(mode === 'Groups' ? [...new Set(rows.map((x) => x.g))] : rows.map((x) => x.id)).map(
                  (k, i) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={selection.includes(k)}
                        onChange={(e) =>
                          A(e.target.checked ? [...selection, k] : selection.filter((v) => v !== k))
                        }
                      />
                      {mode === 'Groups' ? k : rows[i].name + ' · ' + k}
                    </label>
                  ),
                )}
              </div>
            )}
            <div className="row wrap">
              {['Total', 'Ready', 'Missing', 'Invalid', 'Shared', 'Expired', 'Archived', 'No QR'].map(
                (k) => (
                  <span key={k}>
                    {k} <b>{k === 'Total' ? pool.length : pool.filter((x) => x.reason === k).length}</b>
                  </span>
                ),
              )}
            </div>
            <small>
              Only ready members are included. Correct missing, invalid or shared addresses in Members →
              Edit → QR email. Each member needs a unique address.
            </small>
            <div className="mailList">
              {pool.map((x) => (
                <div key={x.id}>
                  <b>{x.name}</b> · {x.id} · {x.contactEmail || '—'} · {x.reason}
                  {sent.includes(x.id) ? ' · Previously sent' : ''}
                </div>
              ))}
            </div>
            <button className="primary" disabled={!loaded || busy || !ready.length} onClick={() => S(1)}>
              Customize message
            </button>
          </>
        ) : (
          <>
            <div className="mailCols">
              <div className="mailStack">
                {step === 1 ? (
                  <>
                    <label>
                      Subject
                      <input
                        name="subject"
                        maxLength={160}
                        value={draft.subject}
                        onFocus={(e) => (editor.current = e.target)}
                        onChange={(e) => D({ ...draft, subject: e.target.value })}
                      />
                    </label>
                    <label>
                      Message
                      <textarea
                        rows={9}
                        name="message"
                        maxLength={4000}
                        ref={(el) => {
                          if (el && !editor.current?.isConnected) editor.current = el
                        }}
                        value={draft.message}
                        onFocus={(e) => (editor.current = e.target)}
                        onChange={(e) => D({ ...draft, message: e.target.value })}
                      />
                    </label>
                    <small>Insert at cursor</small>
                    <div className="row wrap">
                      {Object.keys(fields(p, sample)).map((k) => (
                        <button key={k} onClick={() => insert(k)}>
                          {k}
                        </button>
                      ))}
                    </div>
                    {!valid && <small>Enter a subject and message using the listed fields.</small>}
                  </>
                ) : (
                  <>
                    {snapshot !== reviewed && (
                      <p role="alert">Roster changed. Go back and review the recipients again.</p>
                    )}
                    <h3>{ready.length} individual emails</h3>
                    <p>
                      From {email}. Each person receives only their own QR, inline and attached as a PNG.
                      Gmail limits apply.
                    </p>
                    <details>
                      <summary>Check addresses</summary>
                      <div className="mailList">
                        {ready.map((x) => (
                          <div key={x.id}>
                            {x.name} · {x.contactEmail}
                          </div>
                        ))}
                      </div>
                    </details>
                  </>
                )}
                <label>
                  Preview as
                  <select value={person.id} onChange={(e) => W(e.target.value)}>
                    {ready.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} · {x.id}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <p>
                  <b>{view.subject}</b>
                </p>
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={
                    '<meta name="viewport" content="width=device-width"><style>body{margin:0}</style>' +
                    view.html
                  }
                />
              </div>
            </div>
            <div className="row wrap">
              <button
                onClick={() => {
                  if (busy || testing) return
                  N('')
                  S(step - 1)
                }}
              >
                Back
              </button>
              {step === 2 && (
                <>
                  {repeats > 0 && (
                    <label>
                      <input type="checkbox" checked={confirmed} onChange={(e) => C(e.target.checked)} />{' '}
                      Include {repeats} previously sent members again
                    </label>
                  )}
                  <button
                    className="primary"
                    disabled={
                      snapshot !== reviewed ||
                      busy ||
                      testing ||
                      !valid ||
                      !loaded ||
                      (repeats > 0 && !confirmed)
                    }
                    onClick={() => run()}
                  >
                    Send all {ready.length} emails
                  </button>
                </>
              )}
              {step === 1 && (
                <button
                  disabled={!valid || busy}
                  onClick={() =>
                    action(async () => {
                      await call('save', { draft })
                      N('Template saved.')
                    })
                  }
                >
                  Save template
                </button>
              )}
              {step === 2 && (
                <button disabled={busy || testing || !valid} onClick={test}>
                  Send sample to myself
                </button>
              )}
              {step === 1 && (
                <button
                  className="primary"
                  disabled={!valid}
                  onClick={() => {
                    C(false)
                    review(snapshot)
                    S(2)
                  }}
                >
                  Review emails
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
