import jsQR from 'jsqr'
import { readBadge } from './id-barcode.js'

// Look for the same alternating edges in three parallel lines. This is a
// scheduling and framing hint only. It never supplies digits to a decoder.
export function stripeHint({ data, width, height }) {
  const peaks = new Int32Array(Math.max(width, height))
  let likely = false
  for (const vertical of [false, true]) {
    const length = vertical ? height : width,
      span = vertical ? width : height
    const stride = vertical ? width * 4 : 4,
      row = vertical ? 4 : width * 4
    const scan = (y, out) => {
      let j = y * row + 1,
        extreme = data[j],
        dir = 0,
        n = 0,
        at = 0
      for (let x = 1; x < length; x++) {
        j += stride
        const v = data[j],
          d = v - extreme
        if (!dir) {
          if (Math.abs(d) < 24) continue
          dir = Math.sign(d)
        } else if (dir * d <= -24) {
          out[n++] = at
          dir = -dir
        } else if (dir * d < 0) continue
        extreme = v
        at = x
      }
      return n
    }
    // Reject text reaching the edge. A true stripe train continues along
    // one common slope on both sides of the sampled line.
    function continuous(y, first, end) {
      if (y < 8 || y >= span - 8) return false
      for (const shift of [0, 1, -1, 2, -2]) {
        const offset = row * 8 + stride * shift
        let contrast = 0,
          error = 0
        for (let i = first + 1; i < end - 1; i++) {
          if (peaks[i] < 2 || peaks[i] >= length - 2) continue
          const j = y * row + 1 + peaks[i] * stride
          contrast += Math.abs(data[j] - data[y * row + 1 + peaks[i - 1] * stride])
          error += Math.abs(data[j] - data[j - offset]) + Math.abs(data[j] - data[j + offset])
        }
        if (error < contrast * 0.62) return true
      }
      return false
    }
    if (span < 9 || length < 48) continue
    const step = Math.max(3, Math.floor(span / 72))
    let low = 0,
      high = 0
    for (let y = 4; y < span - 4; y += step) {
      const n = scan(y, peaks)
      if (n < 18) continue
      // Adjacent line differences distinguish long bars from text and noise.
      let across = 0,
        along = 0,
        last = 0,
        first = 0
      for (let i = 0; i < n; i++) {
        const j = peaks[i] * stride + y * row + 1
        const v = data[j]
        across += Math.abs(v - data[j - row * 4]) + Math.abs(v - data[j + row * 4])
        if (i) along += Math.abs(v - last)
        last = v
      }
      if (across > along * 0.85) continue
      for (let end = 1; end <= n; end++) {
        if (end < n && peaks[end] - peaks[end - 1] <= 23) continue
        const count = end - first
        if (count >= 18) {
          const start = peaks[first],
            finish = peaks[end - 1]
          const pitch = (finish - start) / (count - 1)
          if (pitch >= 1.5 && pitch < 15) {
            let near = 0,
              wide = 0,
              varied = 0
            for (let i = first + 1; i < end; i++) {
              const gap = peaks[i] - peaks[i - 1]
              // Periodic railings can alternate thick and thin stripes after
              // camera resampling. Check variation across complete bar pairs.
              if (i >= first + 2 && Math.abs(peaks[i] - peaks[i - 2] - 2 * pitch) > 0.48 * pitch)
                varied++
              if (gap < 0.85 * pitch) near++
              if (gap > 1.15 * pitch) wide++
            }
            if (varied >= count * 0.12 && near >= count * 0.1 && wide >= count * 0.1) {
              if (count >= 36) likely = true
              // The first extremum follows the first ink/paper transition.
              const threshold = Math.min(21, Math.max(4, pitch * 2.2))
              const left = start <= threshold,
                right = length - 1 - finish <= threshold
              if ((left || right) && continuous(y, first, end)) {
                if (left) low++
                if (right) high++
              }
            }
          }
        }
        first = end
      }
      if (low >= 2 && high >= 2) return 'back'
    }
    if (low >= 2) return vertical ? 'down' : 'right'
    if (high >= 2) return vertical ? 'up' : 'left'
  }
  return likely ? 'bars' : ''
}

export function scanFramePixels(image, full, barcodes, live, mode = 'auto') {
  const onlyBadge = barcodes && mode === 'barcode'
  barcodes = barcodes && mode !== 'qr'
  const hint = barcodes ? stripeHint(image) : ''
  const first = onlyBadge || (live && !!hint)
  if (first) {
    const value = readBadge(full())
    if (value) return { value, barcode: true }
  }
  const qr =
    !onlyBadge && jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data
  if (qr) return { value: qr, barcode: false }
  if (barcodes && !first) {
    const value = readBadge(full())
    if (value) return { value, barcode: true }
  }
  return { hint: hint === 'bars' ? '' : hint }
}
