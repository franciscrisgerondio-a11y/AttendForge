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
