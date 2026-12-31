import React, { useState } from 'react'
export async function googleCall(url, token, body, method = 'POST') {
  const r = await fetch(url, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
  })
  if (!r.ok) throw Error('Google request failed (' + r.status + '). Check API access and permissions.')
  return r.json()
}
export function Sheets({ scope, load }) {
  const key = 'af-sheet:' + scope
  const [msg, set] = useState(''),
    [busy, wait] = useState(false),
    [link, L] = useState('')
  if (!window.afHosted?.grant) return null
  async function sync() {
    wait(true)
    set('')
    try {
      const token = await window.afHosted.grant('drive.file'),
        rows = await load()
      if (!rows.length) throw Error('Empty report.')
      const url = 'https://sheets.googleapis.com/v4/spreadsheets'
      let id = localStorage.getItem(key)
      if (!id) {
        const r = await googleCall(url, token, {
          properties: { title: 'AttendForge report' },
          sheets: [{ properties: { sheetId: 0, title: 'Attendance' } }],
        })
        id = r.spreadsheetId
        localStorage.setItem(key, id)
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw Error('Invalid sheet reference.')
      const data = rows.map((row) => ({
        values: row.map((v) => ({
          userEnteredValue: Number.isFinite(v) ? { numberValue: v } : { stringValue: String(v ?? '') },
        })),
      }))
      const gridProperties = {
        rowCount: Math.max(1000, data.length),
        columnCount: Math.max(26, rows[0].length),
      }
      await googleCall(url + '/' + id + ':batchUpdate', token, {
        requests: [
          {
            updateSheetProperties: {
              properties: { sheetId: 0, gridProperties },
              fields: 'gridProperties.rowCount,gridProperties.columnCount',
            },
          },
          { updateCells: { range: { sheetId: 0 }, rows: data, fields: 'userEnteredValue' } },
        ],
      })
      L('https://docs.google.com/spreadsheets/d/' + id)
      set('Report synchronized.')
    } catch (e) {
      set(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <details className="noprint">
      <summary>Google Sheets</summary>
      <p>
        One-way sync. Replaces the Attendance tab of your linked report with the current selection. Keep
        personal edits elsewhere.
      </p>
      <button disabled={busy} onClick={sync}>
        Sync report to Google Sheets
      </button>
      <button
        disabled={busy}
        onClick={() => {
          localStorage.removeItem(key)
          L('')
          set('Unlinked. The file stays in Drive.')
        }}
      >
        Unlink
      </button>
      <p role="status">{msg}</p>
      {link && (
        <a target="_blank" rel="noreferrer" href={link}>
          Open report
        </a>
      )}
    </details>
  )
}
