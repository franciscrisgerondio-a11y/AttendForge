import React, { useEffect, useRef, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { Modal, save } from './ui.jsx'

export function ShareReport(props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button disabled={!props.members.length} onClick={() => setOpen(true)}>
        <Share2 />
        Share report
      </button>
      {open && <ReportDialog {...props} close={() => setOpen(false)} />}
    </>
  )
}
function ReportDialog({ members, load, close, title, from, to }) {
  const [id, choose] = useState(''),
    [text, preview] = useState(''),
    [notice, notify] = useState(''),
    [busy, wait] = useState(false)
  const request = useRef(0)
  useEffect(
    () => () => {
      request.current++
    },
    [],
  )
  const member = members.find((x) => x.id === id)
  async function prepare(value) {
    const seq = ++request.current
    choose(value)
    preview('')
    notify('')
    wait(!!value)
    if (!value) return
    try {
      const person = members.find((x) => x.id === value)
      const rows = (await load(value)).filter((x) => x.student === value)
      if (seq !== request.current) return
      if (!rows.length) throw Error('No matching attendance. Check the dates and filters.')
      const lines = rows.map((x) =>
        [x.day, x.session, x.status, x.arrival && 'In ' + x.arrival, x.departure && 'Out ' + x.departure]
          .filter(Boolean)
          .join(' · '),
      )
      preview(
        [
          title,
          'Attendance report',
          person.name + ' · ' + person.id,
          from + ' – ' + to,
          '',
          ...lines,
        ].join('\n'),
      )
    } catch (e) {
      if (seq === request.current) notify(e.message)
    } finally {
      if (seq === request.current) wait(false)
    }
  }
  const filename = 'Attendance-' + from + '-' + to + '.txt'
  const canShare = typeof navigator.share === 'function'
  async function share() {
    // All network work has finished before the click so the browser keeps user activation.
    wait(true)
    notify('')
    try {
      const data = { title: 'Attendance report', text }
      if (navigator.canShare && !navigator.canShare(data)) throw Error()
      await navigator.share(data)
    } catch (e) {
      notify(
        e.name === 'AbortError'
          ? 'Sharing canceled.'
          : 'Sharing unavailable. Download the report and attach it manually.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title="Share report" close={close}>
      <div className="stack">
        <label className="field">
          <span>Member</span>
          <select
            aria-label="Member"
            value={id}
            data-initial-focus
            onChange={(e) => prepare(e.target.value)}
          >
            <option value="">Choose one member</option>
            {members.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.id}
              </option>
            ))}
          </select>
        </label>
        {member && text ? (
          <>
            <div className="reportPreview" tabIndex={0} role="region" aria-label="Report preview">
              {text}
            </div>
            <small>
              {canShare
                ? 'Check the recipient in your chosen app before sending.'
                : 'Sharing is unavailable here. Download the text file and attach it in your preferred app.'}
            </small>
            <div className="row wrap">
              {canShare && (
                <button className="primary" disabled={busy} onClick={share}>
                  <Share2 />
                  Choose app
                </button>
              )}
              <button
                className={canShare ? '' : 'primary'}
                disabled={busy}
                onClick={() =>
                  save(filename, text, 'text/plain;charset=utf-8').catch((e) => notify(e.message))
                }
              >
                <Download />
                Download report
              </button>
            </div>
          </>
        ) : (
          <small>Only the selected member’s records matching your report filters will appear.</small>
        )}
        <div role="status">{busy && !text ? 'Preparing report…' : notice}</div>
      </div>
    </Modal>
  )
}
