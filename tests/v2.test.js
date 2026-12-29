import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/model.js'
import { presets, defaultStudio, snapshot } from '../src/themes.js'
import { compile, applyPreset, edit, importDesign } from '../src/theme-engine.js'
import { emptyDesign } from '../src/palette-engine.js'
import { effects } from '../src/motion-presets.js'
import { sampleWindow, validWindow, windowWarning } from '../src/windows.js'
test('All 2652 design and animation combinations resolve the selected effect', () => {
  let n = 0
  for (const theme of presets) {
    const p = applyPreset({ ...initial(), studio: defaultStudio() }, theme.id)
    for (const [channel, names] of Object.entries(effects))
      for (const effect of names) {
        const app = compile(
          edit(p, { advanced: { ...emptyDesign(), motion: { [channel]: { effect } } }, motion: true }),
        )
        assert.equal(app.base.fx[channel].name, effect)
        assert.ok(app.base.fx[channel].duration > 0)
        n++
      }
  }
  assert.equal(n, 2652)
})
test('Existing studio accepts new controls and rejects unsafe styles', () => {
  const p = { ...initial(), studio: defaultStudio() }
  const v = edit(p, { easy: { header: true, wall: true, pages: ['Scanner'], speed: 60 } })
  assert.equal(compile(importDesign(snapshot(v), p)).easy.speed, 60)
  for (const easy of [
    { speed: 0 },
    { fit: 'url(evil)' },
    { shade: Infinity },
    { pages: ['x'] },
    { unknown: true },
  ])
    assert.throws(() => compile(edit(p, { easy })))
})
test('Check-in and check-out windows are optional and inclusive', () => {
  assert.equal(windowWarning(null, '20:00', false), '')
  for (const pm of [true, false]) {
    const w = validWindow(sampleWindow(pm))
    for (const k of ['inStart', 'inEnd', 'outStart', 'outEnd'])
      assert.equal(windowWarning(w, w[k], k.startsWith('out')), '')
    assert.throws(() => windowWarning(w, '03:00', false))
    assert.match(windowWarning({ ...w, mode: 'Warn' }, '21:00', true), /sign-out/)
    assert.throws(() => validWindow({ ...w, inStart: '23:59' }))
  }
})
