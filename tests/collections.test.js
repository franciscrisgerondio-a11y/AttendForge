import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
import { compile } from '../src/theme-engine.js'
import { compose, collections } from '../src/collections.js'
test('Every collection compiles in both modes and respects brand and layout locks', () => {
  const p = { ...initial(), studio: defaultStudio() }
  for (const row of collections) {
    const next = compose(p, row, false)
    assert.equal(next.brand, row[4])
    assert.equal(next.layout, row[3])
    assert.equal(compose(p, row).brand, p.brand)
    for (const mode of ['Light', 'Dark']) assert.ok(compile({ ...next, mode }).base)
    const saved = { ...next, studio: { ...next.studio, manual: ['brand'], locks: ['layout'] } }
    const restored = compose(saved, collections[0], false)
    assert.equal(restored.brand, next.brand)
    assert.equal(restored.layout, next.layout)
  }
})
