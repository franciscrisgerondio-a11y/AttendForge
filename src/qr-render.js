import QRCode from 'qrcode'
import { codeSettings, codeDefaults } from './qr-style.js'
export function renderCode(raw, card, width = 640, high = false) {
  const c = codeSettings(card) || codeDefaults
  const { modules } = QRCode.create(raw, { errorCorrectionLevel: high ? 'H' : 'M' })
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

import jsQR from 'jsqr'
import { useState, useEffect, useMemo } from 'react'
export async function issueCode(raw, card, width = 640, logo, onSize) {
  if (!card?.center || !logo) return renderCode(raw, card, width)
  const load = async (src) => {
    const i = new Image()
    i.src = src
    await i.decode()
    return i
  }
  const [qr, art] = await Promise.all([load(renderCode(raw, card, width, true)), load(logo)])
  const canvas = document.createElement('canvas'),
    size = (canvas.width = canvas.height = qr.width)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  for (let ratio = codeSettings(card)?.logoSize || 15; ratio >= 5; ratio -= ratio > 20 ? 3 : 2) {
    ctx.drawImage(qr, 0, 0)
    const d = Math.round((size * ratio) / 100),
      l = (size - d) / 2
    ctx.save()
    ctx.beginPath()
    if (card.logoShape === 'Circle') ctx.arc(size / 2, size / 2, d / 2, 0, Math.PI * 2)
    else ctx.roundRect(l, l, d, d, card.logoShape === 'Square' ? 0 : d * 0.18)
    ctx.clip()
    ctx.fillStyle = '#fff'
    ctx.fillRect(l, l, d, d)
    const r = (d * 0.84) / Math.max(art.width, art.height)
    ctx.translate(size / 2, size / 2)
    ctx.scale(r, r)
    ctx.drawImage(art, -art.width / 2, -art.height / 2)
    ctx.restore()
    if (
      jsQR(ctx.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' })
        ?.data === raw
    ) {
      onSize?.(ratio)
      return canvas.toDataURL()
    }
  }
  onSize?.(0)
  return renderCode(raw, card, width)
}
export function useCode(raw, card, logo, onSize) {
  const plain = useMemo(() => (raw ? renderCode(raw, card) : null), [raw, card])
  const [result, set] = useState(null)
  useEffect(() => {
    let alive = true
    onSize?.(null)
    if (raw && logo && card?.center)
      issueCode(raw, card, 640, logo, (n) => {
        if (alive) onSize?.(n)
      })
        .then((url) => {
          if (alive) set({ url, plain, logo })
        })
        .catch(() => {
          if (alive) onSize?.(0)
        })
    return () => {
      alive = false
    }
  }, [raw, card, logo, plain])
  return result && result.plain === plain && logo === result.logo && card?.center ? result.url : plain
}
