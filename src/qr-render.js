import QRCode from 'qrcode'
import { codeSettings, codeDefaults } from './qr-style.js'
export function renderCode(raw, card, width = 640) {
  const c = codeSettings(card) || codeDefaults
  const { modules } = QRCode.create(raw, { errorCorrectionLevel: 'M' })
  const n = modules.size,
    step = Math.max(4, Math.floor(width / (n + 8)))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.max(width, (n + 8) * step)
  const ctx = canvas.getContext('2d'),
    edge = Math.floor((canvas.width - n * step) / 2)
  ctx.fillStyle = c.paperColor
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!modules.get(y, x)) continue
      const eye = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (y >= n - 7 && x < 7)
      ctx.fillStyle = eye ? c.eyes : c.ink
      const left = edge + step * x,
        top = edge + step * y
      if (c.pattern === 'Square' || modules.isReserved(y, x) || !ctx.roundRect)
        ctx.fillRect(left, top, step, step)
      else {
        ctx.beginPath()
        ctx.roundRect(left, top, step, step, step * (c.pattern === 'Dots' ? 0.5 : 0.24))
        ctx.fill()
      }
    }
  const out = canvas.toDataURL('image/png')
  canvas.width = canvas.height = 1
  return out
}
