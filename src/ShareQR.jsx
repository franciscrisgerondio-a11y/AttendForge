import React, { useState } from 'react'
import { Share2 } from 'lucide-react'
import { save } from './ui.jsx'

export function ShareQR({ url }) {
  const [message, set] = useState('')
  async function share() {
    set('')
    try {
      const bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0))
      const file = new File([bytes], 'Member-QR.png', { type: 'image/png' })
      const data = { files: [file] }
      if (navigator.share && navigator.canShare?.(data)) await navigator.share(data)
      else {
        await save(file.name, bytes, file.type)
        set('Sharing is unavailable here. Send the downloaded PNG privately to this member.')
      }
    } catch (e) {
      if (e.name !== 'AbortError') set('Could not share. Save the PNG and send it privately.')
    }
  }
  return (
    <>
      <button disabled={!url} className="shareCard" onClick={share}>
        <Share2 />
        Share QR
      </button>
      {message && (
        <small style={{ gridColumn: '1/-1' }} role="status">
          {message}
        </small>
      )}
    </>
  )
}
