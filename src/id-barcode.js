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
  const lines = []
  for (const vertical of [false, true]) {
    const rows = findStripes(image, vertical)
    const fast = edgePass(image, rows, vertical)
    if (fast) return fast
    lines.push(rows)
  }
  // Try the strongest rows first, preserving the full search for difficult frames.
  const votes = Array.from({ length: 4 }, () => new Map())
  for (const early of [true, false]) {
    const code =
      readRows(image, false, lines, early, votes) ?? readRows(image, true, lines, early, votes)
    if (code) return code
    if (early) {
      const symbol = blurred(image, lines)
      if (symbol && votes.every((tally) => [...tally.keys()].every((value) => value === symbol)))
        return symbol
    }
  }
  for (const vertical of [false, true]) {
    const value = darkStock(image, lines[+vertical], vertical)
    if (value && votes.every((t) => [...t.keys()].every((x) => x === value))) return value
  }
}
// Find narrow bands even when a small card falls between the usual scan lines.
// Count alternating changes rather than brightness so blank margins do not matter.
function findStripes({ data, width, height }, vertical) {
  const span = vertical ? width : height,
    length = vertical ? height : width,
    step = vertical ? 4 * width : 4
  const scores = []
  for (let y = 2; y < span; y += Math.max(4, Math.floor(span / 120))) {
    let last = 0,
      count = 0,
      strength = 0
    for (let x = 1, j = 4 * y * (vertical ? 1 : width) + step + 1; x < length; x++, j += step) {
      const d = data[j] - data[j - step]
      if (Math.abs(d) < 7) continue
      if (last * d < 0) count++
      strength += Math.abs(d)
      last = d
    }
    if (count >= 24) scores.push({ y, score: Math.min(200, count) * strength })
  }
  const rows = []
  for (const { y } of scores.sort((a, b) => b.score - a.score).slice(0, 8)) {
    rows.push(y, y - 1, y + 1)
  }
  return rows
}
function readRows({ data, width, height }, recovery, lines, early, tallies) {
  // Two independent scan lines must agree. Sample both orientations for rotated IDs.
  for (const vertical of [false, true]) {
    const length = vertical ? height : width,
      span = vertical ? width : height
    if (length < 64 || span < 4) continue
    const gray = new Uint8ClampedArray(length)
    const bin = recovery ? null : new Binarizer(new Luminance(gray, length, 1))
    const bits = recovery ? new BitArray(length * 4) : null
    const votes = tallies[+vertical + 2 * recovery]
    const usual = fractions.map((f) => Math.floor(span * f))
    const extra = lines[+vertical]
    const candidates = [...new Set([...extra, ...usual])]
    for (const cross of early ? candidates.slice(0, 4) : candidates.slice(4)) {
      if (cross >= span) continue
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
    if (next < threshold !== prev < threshold) edges++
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
// Compare the grayscale signal with Code 39 symbols before thresholding can erase
// thin spaces. Use the same alphabet and widths as the standard decoder.
// Include one adjacent bar on either side of internal characters to account
// for optical blur. Start and stop have a clear margin at their outer edge.
const bins = 32
const sentinel = Code39Reader.ALPHABET_STRING.length
function alphabet(ratio, spread, edge = 0) {
  return [...Code39Reader.CHARACTER_ENCODINGS, Code39Reader.ASTERISK_ENCODING].map((mask) => {
    const row = new Float32Array(bins)
    let x = -2 / (7 + 3 * ratio)
    for (let bit = 10; bit >= -2; bit--) {
      const end = x + (bit >= 0 && bit < 9 && (mask >> bit) & 1 ? ratio : 1) / (7 + 3 * ratio)
      if (!(bit & 1) && !(edge === 1 && bit === 10) && !(edge === 2 && bit === -2))
        for (let j = 0; j < bins; j++) {
          for (let k = 0; k < 8; k++) {
            const d = ((j + 0.5) / bins - x - ((end - x) * (k + 0.5)) / 8) / spread
            row[j] -= Math.exp((-d * d) / 2) * (end - x)
          }
        }
      x = end
    }
    let sum = 0,
      norm = 0
    for (let v of row) sum += v
    for (let j = 0; j < bins; j++) {
      row[j] -= sum / bins
      norm += row[j] * row[j]
    }
    for (let j = 0; j < bins; j++) row[j] /= Math.sqrt(norm)
    return row
  })
}
const models = new Map()
// The scorer is synchronous and never returns the scratch arrays.
const scores = new Float32Array(sentinel + 1),
  sample = new Float32Array(bins)
function match(gray, start, step, table, guard, fine = false) {
  if (!guard) scores.fill(0)
  let top = 0,
    choice = -1,
    shift = 0
  for (
    let offset = guard ? -6 : -2;
    offset <= (guard ? 6 : 2);
    offset += fine || Math.abs(step) < 18 ? 0.5 : 1
  ) {
    let sum = 0,
      sq = 0
    for (let j = 0; j < bins; j++) {
      const x = start + (step * (j + 0.5 + offset)) / bins,
        i = Math.floor(x)
      const v = gray[i] + (gray[i + 1] - gray[i]) * (x - i)
      sample[j] = v
      sum += v
      sq += v * v
    }
    const norm = Math.sqrt(sq - (sum * sum) / bins)
    if (!(norm > bins)) continue
    for (let c = guard ? sentinel : 0; c < table.length; c++) {
      let dot = 0
      const ref = table[c]
      for (let j = 0; j < bins; j++) dot += sample[j] * ref[j]
      const sim = dot / norm - (guard ? 0.001 : 0.03) * offset * offset
      if (!guard && sim > scores[c]) scores[c] = sim
      if (sim > top) {
        top = sim
        choice = c
        shift = offset
      }
    }
  }
  if (guard) return [choice, top, 0, shift]
  let other = 0
  for (let c = 0; c < table.length; c++) if (c !== choice) other = Math.max(other, scores[c])
  return [choice, top, top - other, shift]
}
// A Code 39 character has six narrow and three wide elements followed by
// a narrow gap. Require both asterisks and a consistent character pitch.
// Below 15 pixels per character similar patterns became indistinguishable.
function fit(raw, left, right, sharpened) {
  const width = right - left
  if (left < 7 || right > raw.length - 8) return
  for (const dir of [1, -1]) {
    const origin = dir === 1 ? left : right
    for (
      let count = Math.max(5, Math.ceil(width / 32));
      count <= Math.min(30, width / 15 + 0.07);
      count++
    ) {
      const pitch = width / (count - 1 / 14.5)
      // Sharpening helps merged bars. Also retain the raw fit for already sharp
      // symbols, without letting multiple fits count as separate votes.
      for (let pass = 0; pass < (pitch < 17 ? 2 : 1); pass++) {
        const gray = pass === 1 ? sharpened : raw
        const spread =
          pitch < 17 ? (pass === 1 ? 0.075 : 0.084) : pitch < 18 ? 0.083 : pitch < 23 ? 0.075 : 0.06
        if (!models.has(spread))
          models.set(
            spread,
            [0, 1, 2].map((edge) => alphabet(2.5, spread, edge)),
          )
        const [table, startTable, stopTable] = models.get(spread)
        const step = pitch * dir
        const first = match(gray, origin, step, startTable, true)
        if (first[1] < 0.9) continue
        const last = match(gray, origin + (count - 1) * step, step, stopTable, true)
        if (last[1] < 0.9) continue
        // The guard patterns must beat every data character too. A cropped ID
        // can otherwise look like a shorter symbol ending on a similar digit.
        const start = match(gray, origin + (step * first[3]) / bins, step, startTable, false)
        const stop = match(gray, origin + step * (count - 1 + last[3] / bins), step, stopTable, false)
        if (start[0] !== sentinel || stop[0] !== sentinel || start[2] < 0.035 || stop[2] < 0.035)
          continue
        // Allow slight perspective distortion across the card. A competing symbol
        // close to the winner disqualifies the entire reading.
        curves: for (const curve of [0, -0.11, 0.11, -0.15, 0.15, -0.075, 0.075, -0.13, 0.13]) {
          let text = '',
            total = 0,
            confidence = 1
          for (let i = 1; i < count - 1; i++) {
            const fraction = i / (count - 1)
            const shift =
              (first[3] * (1 - fraction) + last[3] * fraction) / bins +
              curve * 4 * fraction * (1 - fraction)
            const [ch, score, margin] = match(gray, origin + step * (i + shift), step, table, false)
            if (ch === sentinel || ch < 0 || score < 0.91 || margin < 0.035) continue curves
            text += Code39Reader.ALPHABET_STRING[ch]
            total += score
            confidence = Math.min(confidence, margin)
          }
          if (total / (count - 2) > (pitch < 17 ? 0.973 : 0.965) && text === text.trim())
            return { text, confidence }
        }
      }
    }
  }
}
// Locate alternating runs bounded by quiet margins on the scan line.
function soft(gray, sharpened) {
  let start = -1,
    last = -1,
    changes = 0,
    prev = 0
  for (let i = 1; i <= gray.length; i++) {
    const d = gray[i] - gray[i - 1]
    if (i === gray.length || i - last > 9) {
      if (changes >= 28 && last - start >= 66 && last - start < 700) {
        let l = start,
          r = last
        let low = 255,
          high = 0
        for (let i = l; i <= r; i++) {
          low = Math.min(low, gray[i])
          high = Math.max(high, gray[i])
        }
        const cutoff = low + 0.56 * (high - low)
        while (l + 4 < r && !(gray[l + 4] < cutoff && gray[l] - gray[l + 4] > 42)) l++
        while (r - 4 > l && !(gray[r - 4] < cutoff && gray[r] - gray[r - 4] > 42)) r--
        if (r - l > 65) {
          const left = l + 2,
            right = r - 2

          const value = fit(gray, left, right, sharpened)
          if (value) return value
        }
      }
      start = -1
      changes = prev = 0
    }
    if (Math.abs(d) >= 5) {
      if (start < 0) start = i
      if (d * prev < 0) changes++
      prev = d
      last = i
    }
  }
}
// Code 39 does not require a checksum. Demand agreement on separate rows,
// including two high-margin reads. Do not use a roster to infer missing bars.
function blurred(image, lines) {
  const { width, height, data } = image
  for (const vertical of [false, true]) {
    const length = vertical ? height : width,
      step = vertical ? 4 * width : 4
    const gray = new Uint8ClampedArray(length),
      sharp = new Uint8ClampedArray(length),
      votes = new Map()
    for (const y of lines[+vertical]) {
      for (let i = 0, j = 4 * y * (vertical ? 1 : width); i < length; i++, j += step)
        gray[i] = (data[j] + 2 * data[j + 1] + data[j + 2]) >> 2
      // Restore small transitions lost to optical blur before symbol matching.
      for (let i = 1; i < length - 1; i++) {
        const v = gray[i]
        sharp[i] = v + 0.4 * (2 * v - gray[i - 1] - gray[i + 1])
      }
      sharp[0] = gray[0]
      sharp[length - 1] = gray[length - 1]
      const value = soft(gray, sharp)
      if (value) {
        const tally = votes.get(value.text) || { rows: 0, strong: 0 }
        tally.rows++
        if (value.confidence >= 0.045) tally.strong++
        votes.set(value.text, tally)
        if (votes.size > 1) return
      }
    }
    for (const [value, n] of votes) if (n.rows >= 3 && n.strong >= 2) return value
  }
}

const patterns = [...Code39Reader.CHARACTER_ENCODINGS, Code39Reader.ASTERISK_ENCODING]
// Measure transitions locally. A dark colored card border can merge with
// the first bar in grayscale, even though one color channel separates them.
function edgeRow(signal, includeMargin) {
  const edges = [],
    n = signal.length
  let turn = 0,
    direction = 0
  for (let i = 1; i < n; i++) {
    const delta = signal[i] - signal[turn]
    if (!direction) {
      if (Math.abs(delta) < 16) continue
      if (includeMargin) edges.push(turn)
      direction = Math.sign(delta)
    }
    if ((signal[i] - signal[turn]) * direction >= 0) {
      turn = i
      continue
    }
    if (Math.abs(signal[i] - signal[turn]) < 16) continue
    edges.push(turn)
    direction = -direction
    turn = i
  }
  edges.push(turn)
  if (edges.length < 51) return
  const position = []
  for (let i = 0; i + 1 < edges.length; i++) {
    const a = edges[i],
      b = edges[i + 1],
      lo = Math.max(0, i - 5),
      hi = Math.min(edges.length - 1, lo + 11)
    let mid = 0
    for (let m = lo; m <= hi; m++) mid += signal[edges[m]]
    mid = Math.max(
      Math.min(signal[a], signal[b]) + 2,
      Math.min(Math.max(signal[a], signal[b]) - 2, mid / (hi - lo + 1)),
    )
    const down = signal[a] > signal[b]
    let j = a
    while (j < b && (down ? signal[j] > mid : signal[j] < mid)) j++
    position.push(j - 1 + (mid - signal[j - 1]) / (signal[j] - signal[j - 1]))
  }
  for (let start = 0; start + 49 < position.length; start++) {
    if (signal[edges[start]] <= signal[edges[start + 1]]) continue
    const pitch = (position[start + 9] - position[start]) / 12
    if (pitch < 1.4 || position[start] - (position[start - 1] ?? 0) < 5 * pitch) continue
    let text = '',
      prev = 0
    for (let k = start; k + 9 < position.length; k += 10) {
      const width = position[k + 9] - position[k]
      if (prev && (width < 0.82 * prev || width > 1.2 * prev)) break
      prev = width
      // Printed ink spread can narrow bars while widening spaces. Fit that
      // opposite bias to the nine runs, separately for each legal pattern.
      const module = width / 12
      let mask = 0,
        best = Infinity,
        runner = Infinity
      for (const pattern of patterns) {
        let bias = 0,
          sq = 0
        for (let j = 0; j < 9; j++) {
          const error = (position[k + j + 1] - position[k + j]) / module - 1 - ((pattern >> (8 - j)) & 1)
          bias += j % 2 ? -error : error
          sq += error * error
        }
        const cost = sq - (bias * bias) / 9
        if (Math.abs(bias) > 5.4) continue
        if (cost < best) {
          runner = best
          best = cost
          mask = pattern
        } else runner = Math.min(runner, cost)
      }
      if (best > 0.93 || runner - best < 0.42) break
      const gap = (position[k + 10] ?? n) - position[k + 9]
      if (k === start) {
        if (mask !== Code39Reader.ASTERISK_ENCODING) break
      } else if (mask === Code39Reader.ASTERISK_ENCODING) {
        if (text.length >= 3 && text.length <= 80 && text === text.trim() && gap >= width * 0.42)
          return text
        break
      } else {
        const index = Code39Reader.CHARACTER_ENCODINGS.indexOf(mask)
        if (index < 0) break
        text += Code39Reader.ALPHABET_STRING[index]
      }
      if (gap < width / 36 || gap > width / 6) break
    }
  }
}
function edgePass({ width, height, data }, lines, vertical) {
  if (!lines.length) return
  const length = vertical ? height : width
  const signal = new Float32Array(length)
  let colored = false
  const votes = new Map()
  const sharpened = new Float32Array(length)
  // Each stripe contributes a primary row followed by its two neighbors.
  // Check neighboring rows only if the primary pass is inconclusive.
  for (let line = 0; line < lines.length; line++) {
    const primary = lines.length / 3
    if (line >= primary && (!votes.size || votes.values().next().value >= 3)) break
    const y =
      lines[
        line < primary ? line * 3 : 1 + Math.floor((line - primary) / 2) * 3 + ((line - primary) % 2)
      ]
    let color = 0
    const step = vertical ? 4 * width : 4
    const base = 4 * y * (vertical ? 1 : width)
    for (let x = 0, j = base; x < length; x += 5, j += step * 5) {
      if (Math.abs(data[j] - data[j + 1]) > 50 || Math.abs(data[j + 2] - data[j + 1]) > 50) {
        color++
        if (color >= 2) break
      }
    }
    if (color < 2) continue
    colored = true
    let v
    // Try a stronger separation for highly saturated stock flush with the ink.
    for (const flush of [false, true]) {
      for (let x = 0, j = base; x < length; x++, j += step) {
        const r = data[j],
          g = data[j + 1],
          b = data[j + 2]
        const high = Math.max(r, g, b)
        const saturation = high - Math.min(r, g, b)

        signal[x] = flush ? Math.min(236, high + 0.54 * saturation) : high + 0.3 * saturation
      }

      v = edgeRow(signal, flush) ?? edgeRow(signal.reverse(), flush)
      if (!v) {
        for (const radius of [1, 2]) {
          for (let i = 0; i < length; i++) {
            const old = signal[i]
            sharpened[i] =
              old +
              (radius === 1 ? 0.64 : 0.75) *
                (2 * old - (signal[i - radius] ?? old) - (signal[i + radius] ?? old))
          }
          v = edgeRow(sharpened, flush) ?? edgeRow(sharpened.reverse(), flush)
          if (v) break
        }
      }
      if (v) break
    }
    if (!v) continue
    votes.set(v, 1 + (votes.get(v) || 0))
    if (votes.size > 1) return
  }
  for (const [v, n] of votes) if (n >= 3) return v
  if (colored) {
    const value = readColorBand({ data, width, height }, lines, vertical)
    if (!votes.size || votes.has(value)) return value
  }
}
// Recover a neutral symbol printed against colored stock when blur merges
// narrow runs. Chroma locates the paper boundaries, not any individual digit.
function colorFit(signal, left, right, spaces = 0) {
  const width = right - left
  for (const dir of [1, -1]) {
    const boundary = dir === 1 ? left : right
    for (
      let count = Math.max(5, Math.ceil(width / (spaces ? 120 : 34)));
      count <= Math.min(32, width / 16 + (spaces ? 0.3 : 0.2));
      count++
    ) {
      if (spaces && Math.abs(spaces - (5 * count - 1)) > 6) continue
      const pitch = width / (count + (spaces ? 0 : 1) / 13)
      const origin = boundary - (spaces ? (dir * pitch) / 13 : 0)
      const step = pitch * dir
      const spread = spaces ? 0.044 : pitch < 20 ? 0.081 : pitch < 24 ? 0.068 : 0.054
      const key = 'ink' + spread
      if (!models.has(key))
        models.set(
          key,
          [0, 1, 2].map((edge) => alphabet(2, spread, edge)),
        )
      const [table, a, b] = models.get(key)
      // Estimate character width at each end, then follow a smooth change
      // in width across the label. Both guards must beat all data symbols.
      for (const slope of [0.07, 0, -0.07]) {
        const p0 = step * (1 + slope),
          p1 = step * (1 - slope)
        const first = match(signal, origin, p0, a, true, true)
        if (first[1] < 0.9) continue
        const end = origin + step * (count - 1 / 13) - (p1 * 12) / 13
        const last = match(signal, end, p1, b, true, true)
        if (last[1] < 0.9) continue
        const x0 = origin + (p0 * first[3]) / bins,
          x1 = end + (p1 * last[3]) / bins
        const start = match(signal, x0, p0, a, false, true),
          stop = match(signal, x1, p1, b, false, true)
        if (start[0] !== sentinel || stop[0] !== sentinel || start[2] < 0.035 || stop[2] < 0.035)
          continue
        const avg = (x1 - x0) / (count - 1)
        curves: for (const bend of [slope, slope + 0.015, slope - 0.015]) {
          let margin = 1
          let text = '',
            total = 0
          for (let i = 1; i < count - 1; i++) {
            const t = i / (count - 1)
            const x = x0 + avg * i * (1 + bend * (1 - t))
            const dx = avg * (1 + bend * (1 - 2 * t - 1 / (count - 1)))
            const [ch, score, d] = match(signal, x, dx, table, false, true)
            if (ch < 0 || ch === sentinel || score < 0.91 || d < 0.04) continue curves

            margin = Math.min(margin, d)
            text += Code39Reader.ALPHABET_STRING[ch]
            total += score
          }
          if (total / (count - 2) > (spaces && margin > 0.13 ? 0.942 : 0.965) && text === text.trim())
            return text
        }
      }
    }
  }
}
function readColorBand(image, lines, vertical) {
  const { data, width, height } = image
  const length = vertical ? height : width,
    step = vertical ? 4 * width : 4
  const signal = new Float32Array(length)
  const votes = new Map()
  for (let i = 0; i < lines.length; i += 3) {
    let last = -1,
      bounds = [],
      flips = 0,
      prev = 0
    for (let x = 0, j = lines[i] * 4 * (vertical ? 1 : width); x < length; x++, j += step) {
      const hi = Math.max(data[j], data[j + 1], data[j + 2]),
        sat = hi - Math.min(data[j], data[j + 1], data[j + 2])
      signal[x] = hi + 0.3 * sat
      const d = signal[x] - signal[x - 1]
      if (Math.abs(d) > 4) {
        if (d * prev < 0) flips++
        prev = d
      }
      if (sat > 65) {
        if (flips >= 28 && last >= 6 && x - last > 80 && x - last < 450 && x < length - 6) {
          bounds.push([last, x])
        }
        last = x
        flips = 0
      }
    }
    for (const [l, r] of bounds) {
      const v = colorFit(signal, l, r)
      if (v) {
        votes.set(v, 1 + (votes.get(v) || 0))
        if (votes.size > 1) return
        break
      }
    }
  }
  for (const [v, n] of votes) if (n >= 3) return v
}

// On dark stock the outer bars can be indistinguishable from the card.
// Locate runs of light spaces instead. Still require both Code 39 guards,
// a decisive template match for every character and three distinct rows.
function darkStock({ width, height, data }, rows, vertical) {
  const length = vertical ? height : width,
    stride = vertical ? 4 * width : 4
  if (rows.length < 9) return
  const offset = vertical ? 4 : 4 * width,
    span = vertical ? width : height
  // Estimate bar tilt from the common direction of strong local gradients.
  // Only try a second pass when those gradients support a slanted barcode.
  let xy = 0,
    xx = 0,
    yy = 0
  for (let k = 0; k < rows.length; k += 3) {
    if (rows[k] >= span - 1) continue
    for (let i = 1, j = offset * rows[k] + stride + 1; i < length - 1; i++, j += stride) {
      const dx = data[j + stride] - data[j - stride],
        dy = data[j + offset] - data[j - offset]
      xx += dx * dx
      xy += dx * dy
      yy += dy * dy
    }
  }
  if (xx <= yy) return
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy)
  const gray = new Float32Array(length)
  let candidate
  for (const tilt of Math.abs(angle) > 0.075 && Math.abs(angle) < 0.48 ? [0, Math.tan(angle)] : [0]) {
    const votes = new Map()
    const centers = rows.filter((_, i) => i % 3 === 0)
    if (tilt) {
      const center = centers.reduce((a, b) => a + b, 0) / centers.length
      for (let i = -5; i <= 5; i++) {
        const line = Math.round(center + i * Math.max(4, length / 45))
        if (line > 0 && line < span - 1 && centers.every((c) => Math.abs(c - line) >= 3))
          centers.push(line)
      }
    }
    for (const line of centers) {
      if (line >= span - 1) continue
      let lo = 255,
        hi = 0
      for (let i = 0; i < length; i++) {
        const y = line + Math.round((i - length / 2) * tilt)
        if (y < 1 || y >= span - 1) {
          gray[i] = NaN
          continue
        }
        const j = y * offset + i * stride
        const v =
          (data[j] +
            2 * data[j + 1] +
            data[j + 2] +
            data[j - offset] +
            2 * data[j - offset + 1] +
            data[j - offset + 2] +
            data[j + offset] +
            2 * data[j + offset + 1] +
            data[j + offset + 2]) /
          12
        gray[i] = v
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
      if (hi - lo < 42) continue
      let value
      for (const ratio of [0.48, 0.38, 0.59]) {
        const threshold = lo + (hi - lo) * ratio
        let left = -1,
          right = -1,
          spaces = 0
        for (let i = 1; i < length; i++) {
          if (gray[i] >= threshold && gray[i - 1] < threshold) {
            if (left < 0) left = i - 0.5
            spaces++
          }
          if (gray[i] < threshold && gray[i - 1] >= threshold) right = i - 0.5
          if (
            gray[i] < threshold &&
            left >= 0 &&
            right > left &&
            i - right >= Math.max(12, ((right - left) / Math.max(1, spaces)) * 2.5)
          ) {
            if (spaces >= 22 && left >= 9 && right - left >= 80) {
              value = colorFit(gray, left, right, spaces)
              if (value) break
            }
            left = right = -1
            spaces = 0
          }
        }
        if (value) break
      }
      if (value) {
        if (candidate && candidate !== value) return
        candidate = value
        votes.set(value, 1 + (votes.get(value) || 0))
        if (votes.size > 1) return
      }
    }
    for (const [value, n] of votes) if (n >= 3) return value
    // A near miss must agree with the angled pass. Never pool votes across angles.
  }
}
