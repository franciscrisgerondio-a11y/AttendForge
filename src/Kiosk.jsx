import { flushSync } from 'react-dom'
import React, { useState, useEffect } from 'react'
import { scanFailure, scanOutcome } from './scan-feedback.js'
import { CameraBox, ScanResult } from './scanner.jsx'
import { id } from './model.js'
export function Kiosk({ barcodes, sid, api, out, title }) {
  const dlg = React.useRef(),
    [pin, lock] = useState(''),
    [msg, set] = useState(''),
    [status, outcome] = useState('ready'),
    [busy, wait] = useState(false)
  const toggle = (e) => {
    e.preventDefault()
    const field = e.currentTarget.elements.namedItem('pin'),
      v = field.value
    field.value = ''
    if (pin && pin !== v) return set('Incorrect PIN')
    set('')
    if (!pin) flushSync(() => lock(v))
    if (pin) {
      dlg.current.close()
      if (document.fullscreenElement === dlg.current) document.exitFullscreen().catch(() => {})
      lock('')
    } else {
      window.dispatchEvent(new Event('af-stop-camera'))
      dlg.current.showModal()
      dlg.current.requestFullscreen?.().catch(() => {})
    }
  }
  const form = (
    <form className="row" onSubmit={toggle}>
      <input
        name="pin"
        type="password"
        autoComplete="off"
        placeholder="4–8 digit PIN"
        aria-label="Kiosk PIN"
        inputMode="numeric"
        pattern="[0-9]{4,8}"
        required
      />
      <button>{pin ? 'Exit station' : 'Start station'}</button>
    </form>
  )
  async function scan(value, source) {
    if (busy) return
    wait(true)
    outcome('saving')
    try {
      const r = await api(
        source === 'Barcode'
          ? { action: 'manual', sid, out, value }
          : { action: 'scan', sid, out, value, event: id() },
      )
      outcome(scanOutcome(r))
      set(r.message || 'Attendance recorded')
    } catch (e) {
      outcome(scanFailure(e))
      set(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <details>
      <summary>Kiosk mode</summary>
      <small>
        Supervised use only. Reloading the page exits this view. Use device app pinning for unattended
        use.
      </small>
      {!pin && form}
      {pin && (
        <dialog
          ref={dlg}
          aria-label="Kiosk mode"
          style={{
            width: '100%',
            height: '100%',
            maxWidth: '100%',
            maxHeight: '100%',
            color: 'var(--ink, CanvasText)',
            background: 'var(--paper, Canvas)',
          }}
          onCancel={(e) => e.preventDefault()}
        >
          {pin && (
            <div className="stack" style={{ maxWidth: 580, margin: 'auto' }}>
              <h1>
                {title} · Check-{out ? 'out' : 'in'}
              </h1>
              <ScanResult status={status} message={busy ? null : msg} />
              <CameraBox
                barcodes={barcodes}
                auto
                isBusy={() => busy}
                notify={(m) => {
                  outcome('error')
                  set(m)
                }}
                onCode={scan}
              />
              {form}
            </div>
          )}
        </dialog>
      )}
    </details>
  )
}
