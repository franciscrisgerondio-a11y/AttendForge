import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
import { checkTheme, compile } from '../src/theme-engine.js'
import { catalog, buildLook } from '../src/catalog.js'
test('Complete studio library, distinct designs, compilation and locks', () => {
  assert.equal(catalog.length, 120)
  assert.equal(new Set(catalog.map((t) => t.id)).size, 120)
  assert.equal(new Set(catalog.map((t) => t.group)).size, 15)
  const designs = new Set()
  for (const t of catalog) {
    const p = { ...initial(), studio: defaultStudio() }
    const result = buildLook(p, t)
    checkTheme(result)
    for (const mode of ['Light', 'Dark']) assert.ok(compile({ ...result, mode }))
    designs.add(
      JSON.stringify([
        result.layout,
        result.nav,
        result.studio.id,
        result.studio.edits,
        result.studio.advanced.preset,
      ]),
    )
    p.studio.locks = ['brand', 'layout', 'nav', 'motion']
    const locked = buildLook(p, t)
    for (const k of p.studio.locks) assert.equal(locked[k], p[k])
  }
  assert.equal(designs.size, 120)
})
