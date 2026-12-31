import React, { useState } from 'react'
import { googleCall } from './Sheets.jsx'
const encode = (s) => {
  let binary = ''
  for (const i of new TextEncoder().encode(s)) binary += String.fromCharCode(i)
  return btoa(binary)
}
export function EmailReport({ members, load }) {
  const [msg, M] = useState(''),
    [busy, B] = useState(false)
  if (!members?.length || !window.afHosted?.grant) return null
  async function send(e) {
    e.preventDefault()
    B(true)
    try {
      const { student, account } = members[e.target.recipient.value]
      if (!/^[^\s@<>,;]+@[^\s@<>,;]+$/.test(account)) throw Error('Invalid recipient')
      const token = await window.afHosted.grant('gmail.send')
      const rows = await load(student, account)
      if (!rows.length) throw Error('No matching records.')
      const body = rows
        .map((x) =>
          [x.day, x.session, x.name, x.status, x.arrival, x.departure].filter(Boolean).join(' · '),
        )
        .join('\n')
      const msg = [
        'To: ' + account,
        'Subject: Attendance report',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        encode(body)
          .match(/.{1,76}/g)
          .join('\r\n'),
      ].join('\r\n')
      const raw = encode(msg).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
      await googleCall('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', token, { raw })
      M('Report sent to ' + account)
    } catch (e) {
      M(e.message)
    } finally {
      B(false)
    }
  }
  return (
    <details className="noprint">
      <summary>Email a participant report</summary>
      <p>Send the selected student’s filtered records to one linked address via Gmail.</p>
      <form onSubmit={send}>
        <select aria-label="Recipient" name="recipient">
          {members.map((x, i) => (
            <option value={i} key={i}>
              {x.student} · {x.account}
            </option>
          ))}
        </select>
        <button disabled={busy}>Send report now</button>
      </form>
      <p role="status">{msg}</p>
    </details>
  )
}
