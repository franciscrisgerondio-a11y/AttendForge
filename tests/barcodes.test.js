import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { examples } from './bar-patterns.js'
const bundle = await build({
  entryPoints: ['src/id-barcode.js'],
  platform: 'browser',
  format: 'cjs',
  bundle: true,
  write: false,
})
const output = { exports: {} }
Function('module', 'exports', bundle.outputFiles[0].text)(output, output.exports)
const { readBadge } = output.exports
function image(pattern, rotated, reverse) {
  const length = pattern.length * 3 + 96
  const width = rotated ? 112 : length,
    height = rotated ? length : 112
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const pos = rotated ? y : x,
        index = (x + width * y) * 4
      if (pattern[Math.floor(((reverse ? length - 1 - pos : pos) - 48) / 3)] === '1')
        data.fill(19, index, index + 3)
    }
  return { data, width, height }
}
for (const [type, text, pattern] of examples)
  test(type + ' reads the exact printed value in four orientations', () => {
    for (const rotation of [true, false])
      for (const reverse of [true, false])
        assert.equal(readBadge(image(pattern, rotation, reverse)), text)
  })
test('ignore empty frames and single-row noise', () => {
  const img = image(examples[0][2], false, false)
  img.data.fill(255, 0, img.width * 4 * 56)
  img.data.fill(255, img.width * 4 * 57)
  assert.equal(readBadge(img), undefined)
  assert.equal(readBadge(image('', false, false)), undefined)
})

// Simulate optical blur on a low-resolution badge without storing real card data.
function softBadge(scale, reverse, rotated) {
  const pattern = examples.find(([kind]) => kind === 'code39')[2]
  const n = Math.ceil((pattern.length + 26) * scale),
    width = rotated ? 96 : n,
    height = rotated ? n : 96
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (let i = 0; i < n; i++) {
    const x = (reverse ? n - 1 - i : i) / scale - 13
    let gray = 0,
      weights = 0
    for (let j = -18; j <= 18; j++) {
      const w = Math.exp(-((j / 7) ** 2) / 2)
      gray += w * (pattern[Math.floor(x + j / 10)] === '1' ? 35 : 218)
      weights += w
    }
    for (let row = 24; row < 72; row++) {
      const at = (rotated ? i * width + row : row * width + i) * 4
      data.fill(gray / weights, at, at + 3)
    }
  }
  return { width, height, data }
}
test('blurred Code 39 at fractional module widths, rotations and light margins', () => {
  for (const scale of [1.45, 2, 3, 4]) {
    for (const reverse of [true, false])
      for (const rotated of [true, false])
        assert.equal(readBadge(softBadge(scale, reverse, rotated)), 'AB-00123', String(scale))
  }
})
test('a cropped badge or two isolated soft scan lines do not identify a person', () => {
  const badge = softBadge(1.45, false, false)
  for (let i = 0; i < badge.height; i++)
    if (i !== 48 && i !== 49) badge.data.fill(255, i * badge.width * 4, (i + 1) * badge.width * 4)
  assert.equal(readBadge(badge), undefined)
  const cut = softBadge(2, false, false)
  for (let i = 0; i < cut.height; i++) cut.data.fill(255, i * cut.width * 4, (i * cut.width + 60) * 4)
  assert.equal(readBadge(cut), undefined)
})
test('finds a small blurred badge between fixed scan lines', () => {
  const { width, height, data } = softBadge(1.45, false, false)
  const frame = new Uint8ClampedArray(1280 * 720 * 4).fill(255)
  for (let y = 0; y < height; y++)
    frame.set(data.subarray(y * width * 4, (y + 1) * width * 4), ((226 + y) * 1280 + 420) * 4)
  assert.equal(readBadge({ width: 1280, height: 720, data: frame }), 'AB-00123')
})

// Deterministic optical simulation. No member data or real ID images required.
import { Code39Reader } from '@zxing/library'
const chars = Code39Reader.ALPHABET_STRING + '*'
const values = [...Code39Reader.CHARACTER_ENCODINGS, Code39Reader.ASTERISK_ENCODING]
function stress(seed, valid, count, colored = false) {
  function rnd() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  function badge(text, r, s, blur, damage = 0) {
    let a = [],
      x = 17
    for (const c of '*' + text + '*') {
      let mask = values[chars.indexOf(c)]
      for (let bit = 8; bit >= 0; bit--) {
        a.push(x)
        x += s * ((mask >> bit) & 1 ? r : 1)
      }
      a.push(x)
      x += s
    }
    const width = Math.ceil(x + 17),
      height = 20,
      data = new Uint8ClampedArray(width * height * 4)
    const line = new Float64Array(width).fill(225)
    for (let i = 0; i < a.length; i += 2) {
      const start = a[i],
        end = a[i + 1]
      for (let j = Math.floor(start - 5); j < end + 5; j++)
        for (let k = 0; k < 12; k++) {
          let delta = (j + 0.5 - start - ((end - start) * (k + 0.5)) / 12) / blur
          line[j] -= ((185 * (end - start)) / 12 / (2.506628 * blur)) * Math.exp((-delta * delta) / 2)
        }
    }
    for (let j = 0; j < width * height; j++) {
      let i = j % width
      let v = line[i] + (rnd() - 0.5) * 8
      if ((damage === 1 && i < 17 + 12 * s) || (damage === 2 && i > x - 12 * s)) v = 225
      if (damage === 3) v = rnd() * 255
      data.fill(v, 4 * j, 4 * j + 3)
      if (colored && (i < 17 || i > x))
        data.set(colored === 'dark' ? [50, 50, 50] : [151, 12, 35], 4 * j)
    }
    return { width, height, data }
  }
  let counts = {}
  for (let i = 0; i < count; i++) {
    let id = Array.from(
      { length: 6 + (i % 6) },
      () => chars[Math.floor(rnd() * (i % 2 ? 36 : 10))],
    ).join('')
    let d = i >= valid ? 1 + (i % 3) : 0,
      r = 2 + rnd() * (colored === 'dark' ? 0.04 : colored ? 0.38 : 1),
      s = colored ? 1.6 + rnd() * 1.4 : 1 + rnd(),
      blur = colored === 'dark' ? s * (0.39 + rnd() * 0.2) : 0.85 + rnd() * 0.82
    let result = readBadge(badge(id, r, s, blur, d))
    let name = d ? (result ? 'false' : 'reject') : result === id ? 'correct' : result ? 'wrong' : 'skip'
    counts[name] = (counts[name] || 0) + 1
    assert.ok(!result || (!d && result === id), 'Unsafe decode in generated frame ' + i)
  }
  return counts
}
test('varied blurred IDs, missing guards and noise never produce a different member', () => {
  const full = process.env.BARCODE_STRESS
  const n = full ? 450 : 32
  const stats = stress(123, n, full ? 600 : 48)
  assert.ok(stats.correct >= n * 0.8, JSON.stringify(stats))
  if (full) {
    const extended = stress(342127, 1600, 2400)
    assert.ok(extended.correct >= 1280)
    console.log(stats, extended)
  }
})

test('Code 39 on colored card stock with narrow margins, crops and noise', () => {
  const full = process.env.BARCODE_STRESS
  const n = full ? 1600 : 36
  const stats = stress(8532, n, full ? 2400 : 54, true)
  assert.ok(stats.correct >= 0.6 * n, JSON.stringify(stats))
  assert.equal(stats.reject, full ? 800 : 18)
  if (full) console.log(stats)
})

test('neutral dark backing, missing ends and noise fail closed', () => {
  const full = process.env.BARCODE_STRESS
  const n = full ? 400 : 32
  const stats = stress(48291, n, n * 2, 'dark')
  assert.equal(stats.reject, n)
  assert.ok(stats.correct > n * 0.25, JSON.stringify(stats))
  if (full) console.log(stats)
})
