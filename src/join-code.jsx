import React from 'react'
import { useCode } from './qr-render.js'
export function JoinCode({ value, card, logo }) {
  const png = useCode(value, card, logo)
  return png ? (
    <img className="joinCode" alt="Scan to open the shared tracker" width="180" height="180" src={png} />
  ) : null
}
