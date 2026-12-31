import React, { useState, useEffect } from 'react'
export function TapPass({ accept }) {
  const ctrl = React.useRef(),
    cb = React.useRef()
  cb.current = accept
  const [msg, set] = useState(''),
    [on, toggle] = useState(false)
  useEffect(() => () => ctrl.current?.abort(), [])
  if (!window.NDEFReader) return null
  async function start() {
    if (on) {
      ctrl.current.abort()
      toggle(false)
      set('')
      return
    }
    const c = (ctrl.current = new AbortController())
    try {
      const reader = new NDEFReader()
      reader.onreading = (e) => {
        if (c.signal.aborted) return
        const rec = e.message.records.find((r) => r.recordType === 'text')
        const v = rec && new TextDecoder().decode(rec.data).trim()
        if (!/^AF1-[a-f0-9-]{36}$/i.test(v))
          return set('Use an NFC tag containing your AttendForge pass as text.')
        set('')
        cb.current(v)
      }
      reader.onreadingerror = () => set('Could not read tag. Try again.')
      await reader.scan({ signal: c.signal })
      if (!c.signal.aborted) toggle(true)
    } catch {
      if (!c.signal.aborted) set('Enable NFC and grant permission, or scan the QR.')
    }
  }
  return (
    <div>
      <button onClick={start}>{on ? 'Stop NFC' : 'Read NFC pass'}</button>
      <span role="status">{msg}</span>
    </div>
  )
}
