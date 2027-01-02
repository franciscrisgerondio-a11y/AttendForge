// Read 1D symbols locally, including on browsers without BarcodeDetector.
import Reader from '@zxing/library/esm/core/oned/MultiFormatOneDReader'
import Format from '@zxing/library/esm/core/BarcodeFormat'
import Hint from '@zxing/library/esm/core/DecodeHintType'
import Luminance from '@zxing/library/esm/core/RGBLuminanceSource'
import Binarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer'
import Code39Reader from '@zxing/library/esm/core/oned/Code39Reader'
import BitArray from '@zxing/library/esm/core/common/BitArray'
const hints = new Map([
  [
    Hint.POSSIBLE_FORMATS,
    [
      Format.CODE_128,
      Format.CODE_39,
      Format.ITF,
      Format.EAN_13,
      Format.EAN_8,
      Format.UPC_A,
      Format.CODABAR,
    ],
  ],
])
const reader = new Reader(hints)
const code39 = new Code39Reader()
const fractions = [0.5, 0.52, 0.48, 0.42, 0.58, 0.34, 0.66, 0.25, 0.75, 0.16, 0.84]
export function readBadge(image) {
  return readRows(image, false) ?? readRows(image, true)
}
function readRows({ data, width, height }, recovery) {
  // Two independent scan lines must agree. Sample both orientations for rotated IDs.
  for (const vertical of [false, true]) {
    const length = vertical ? height : width,
      span = vertical ? width : height
    if (length < 64 || span < 4) continue
    const gray = new Uint8ClampedArray(length)
    const bin = recovery ? null : new Binarizer(new Luminance(gray, length, 1))
    const bits = recovery ? new BitArray(length * 4) : null
    const votes = new Map()
    for (const fraction of fractions) {
      const cross = Math.floor(span * fraction)
      let dark = 255,
        light = 0
      for (
        let i = 0, j = 4 * cross * (vertical ? 1 : width);
        i < length;
        i++, j += 4 * (vertical ? width : 1)
      ) {
        const value = (data[j] + 2 * data[j + 1] + data[j + 2]) >> 2
        gray[i] = value
        dark = Math.min(dark, value)
        light = Math.max(light, value)
      }
      if (light - dark < 32) continue
      if (recovery) {
        const value = recover39(gray, dark, light, bits)
        if (!value) continue
        // Code 39 has no mandatory checksum. Require three separate lines,
        // never multiple thresholds or directions from a single line.
        if (!votes.has(value)) votes.set(value, new Set())
        const lines = votes.get(value)
        lines.add(cross)
        if (lines.size >= 3) return value
        continue
      }
      let row
      try {
        row = bin.getBlackRow(0, null)
      } catch {
        continue
      }
      // A barcode needs many transitions. Skip faces, plain backgrounds and large text.
      let edges = 0
      for (let i = 1; i < length; i++) if (row.get(i) !== row.get(i - 1)) edges++
      if (edges < 24) continue
      for (let dir = 0; dir < 2; dir++) {
        if (dir) row.reverse()
        let result
        try {
          result = reader.decodeRow(0, row, hints)
        } catch {
          continue
        }
        const value = result.getText().trim()
        if (!value || value.length > 80 || /[\x00-\x1f]/.test(value)) continue
        if (votes.has(value) && votes.get(value) !== cross) return value
        votes.set(value, cross)
        break
      }
    }
  }
}

// A blurred narrow bar can sit between pixels. Sharpen the luminance signal,
// then estimate the threshold crossings at quarter-pixel intervals. Leave
// symbol widths, quiet zones and start/stop validation to the Code 39 reader.
function recover39(gray, dark, light, bits) {
  let weight = 0,
    sum = 0
  for (let i = 1; i < gray.length; i++) {
    const delta = Math.abs(gray[i] - gray[i - 1])
    weight += delta
    sum += delta * (gray[i] + gray[i - 1])
  }
  if (weight < 12 * (light - dark)) return
  // Weight transitions so broad blank margins do not skew the threshold.
  const middle = sum / (2 * weight)
  for (const radius of [1, 2, 3, 4]) {
    if (radius > gray.length / 95) break
    const text = sharpened(gray, bits, middle, radius)
    if (text) return text
  }
}
function sharpened(gray, bits, threshold, radius) {
  let prev = gray[0],
    edges = 0
  bits.clear()
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i]
    const next = v + (2 * v - (gray[i - radius] ?? v) - (gray[i + radius] ?? v)) * 0.72
    if ((next < threshold) !== (prev < threshold)) edges++
    for (let k = 0; k < 4; k++) {
      if (prev + ((next - prev) * k) / 4 < threshold) bits.set(i * 4 + k)
    }
    prev = next
  }
  if (edges < 28) return
  for (let dir = 0; dir < 2; dir++) {
    if (dir) bits.reverse()
    try {
      const text = code39.decodeRow(0, bits).getText().trim()
      if (text.length >= 3 && text.length <= 80) return text
    } catch {
      /* No complete symbol on this scan line. */
    }
  }
}
