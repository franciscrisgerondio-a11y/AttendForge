import React, { useState, useEffect } from 'react'
import QRCode from 'qrcode'
export function JoinCode({ value }) {
  const [png, set] = useState('')
  useEffect(() => {
    let active = true
    QRCode.toDataURL(value, { width: 384, margin: 4 }).then((s) => {
      if (active) set(s)
    })
    return () => {
      active = false
    }
  }, [value])
  return png ? (
    <img className="joinCode" alt="Scan to open the shared tracker" width="180" height="180" src={png} />
  ) : null
}
