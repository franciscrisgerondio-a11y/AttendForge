import React from 'react'
import { renderCode } from './qr-render.js'
export function JoinCode({ value, card }) {
  const png = React.useMemo(() => renderCode(value, card), [value, card])
  return png ? (
    <img className="joinCode" alt="Scan to open the shared tracker" width="180" height="180" src={png} />
  ) : null
}
