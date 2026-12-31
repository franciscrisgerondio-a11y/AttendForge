import React, { useState, useEffect } from 'react'
export function SchoolID({ accept }) {
  const [enabled, toggle] = useState(false)
  const commit = (raw) => {
    const value = raw.trim()
    if (value && value.length <= 80) accept(value)
  }
  return (
    <details>
      <summary>School ID & barcode reader</summary>
      <p>Use a reader that types the existing roster ID and sends Enter.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const field = e.target.elements.namedItem('badge')
          commit(field.value)
          field.value = ''
          field.focus()
        }}
      >
        <input name="badge" maxLength={80} required autoComplete="off" aria-label="Scan ID barcode" />
        <button>Record ID</button>
      </form>
      {'BarcodeDetector' in window && (
        <label>
          <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} />
          Read barcodes with the open camera
        </label>
      )}
      {enabled && <Detect accept={commit} />}
    </details>
  )
}
function Detect({ accept }) {
  const cb = React.useRef()
  cb.current = accept
  const [msg, set] = useState('')
  useEffect(() => {
    let stopped = false,
      timer,
      prev = ''
    async function run() {
      try {
        const formats = (await BarcodeDetector.getSupportedFormats()).filter((x) =>
          ['code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'upc_a'].includes(x),
        )
        if (!formats.length) throw Error()
        const detector = new BarcodeDetector({ formats })
        async function scan() {
          if (stopped) return
          const video = document.querySelector('video')
          if (video?.readyState >= 2)
            try {
              const [code] = await detector.detect(video)
              if (!stopped && code && prev !== code.rawValue) cb.current(code.rawValue)
              prev = code?.rawValue || ''
            } catch {
              if (!stopped) set('Use the external reader instead.')
            }
          if (!stopped) timer = setTimeout(scan, 350)
        }
        scan()
      } catch {
        if (!stopped) set('Barcode detection unavailable. Use an external reader.')
      }
    }
    run()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [])
  return <span role="status">{msg}</span>
}
