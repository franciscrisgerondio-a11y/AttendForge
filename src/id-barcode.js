// Read 1D symbols locally, including on browsers without BarcodeDetector.
import Reader from '@zxing/library/esm/core/oned/MultiFormatOneDReader'
import Format from '@zxing/library/esm/core/BarcodeFormat'
import Hint from '@zxing/library/esm/core/DecodeHintType'
import Luminance from '@zxing/library/esm/core/RGBLuminanceSource'
import Binarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer'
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
export function readBadge({ data, width, height }) {
  // Two independent scan lines must agree. Sample both orientations for rotated IDs.
  for (const vertical of [false, true]) {
    const length = vertical ? height : width,
      span = vertical ? width : height
    if (length < 64 || span < 4) continue
    const gray = new Uint8ClampedArray(length)
    const bin = new Binarizer(new Luminance(gray, length, 1))
    const votes = new Map()
    for (const fraction of [0.5, 0.52, 0.48, 0.42, 0.58, 0.34, 0.66, 0.25, 0.75, 0.16, 0.84]) {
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
