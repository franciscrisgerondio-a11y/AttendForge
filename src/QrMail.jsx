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
  const view = letter(brand, person, draft, qr, true)
  function insert(k) {
    const el = editor.current
    el.setRangeText('{{' + k + '}}', el.selectionStart, el.selectionEnd, 'end')
    D({ ...draft, [el.name]: el.value })
    el.focus()
  }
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
    <Modal wide title="Email QR codes" close={close} variant="qrMail">
      <div ref={root} className="mailStack">
        <strong>{['1 of 3 · Recipients', '2 of 3 · Message', '3 of 3 · Review and send'][step]}</strong>
        {note && <div role="status">{note}</div>}
        {step === 0 ? (
          <>
            <label>
              Send to
              <select
                value={mode}
                onChange={(e) => {
                  M(e.target.value)
                  A([])
                }}
              >
                {['All', 'Selected members', 'Groups', ...(sent.length ? ['Unsent'] : [])].map((m) => (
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
            <button className="primary" disabled={!ready.length} onClick={() => S(1)}>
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
                  N('')
                  S(step - 1)
                }}
              >
                Back
              </button>
              {step === 2 && (
                <button disabled={testing || !valid} onClick={test}>
                  Send sample to myself
                </button>
              )}
              {step === 1 && (
                <button className="primary" disabled={!valid} onClick={() => S(2)}>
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
