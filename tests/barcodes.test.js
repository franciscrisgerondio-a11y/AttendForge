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
