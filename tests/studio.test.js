import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, layouts, themeRatio } from '../src/model.js'
import {
  presets,
  defaultStudio,
  options,
  ranges,
  extras,
  screens,
  institutions,
  snapshot,
  keys,
} from '../src/themes.js'
import {
  applyPreset,
  compile,
  checkTheme,
  edit,
  institutionDesign,
  importDesign,
  report,
  resetKey,
  shuffle,
  contrast,
  readable,
  suggested,
} from '../src/theme-engine.js'
import { ornaments } from '../src/ornaments.js'
import { budget } from '../src/appearance.js'
const seed = () => ({ ...initial(), studio: defaultStudio() })
test('All 34 designs compile across ten templates in both modes with readable base colors', () => {
  assert.equal(new Set(presets.map((p) => p.id)).size, 34)
  const unique = new Set()
  let count = 0
  const p = seed()
  for (const t of presets) {
    const styled = applyPreset(p, t.id)
    unique.add(JSON.stringify(compile(styled).base.vars))
    for (const layout of layouts)
      for (const mode of options.mode) {
        const q = { ...styled, mode, layout }
        const r = compile(q)
        assert.equal(r.base.legacy, false)
        assert.equal(r.base.id, t.id)
        assert.deepEqual(r.screens, {})
        assert.equal(report(q).passed, true, t.id)
        assert.ok(contrast(r.base.vars['--af-link'], r.base.vars['--paper']) >= 4.5)
        assert.doesNotMatch(JSON.stringify(r), /undefined|NaN|javascript:|url\(https?:/)
        count++
      }
  }
  assert.equal(unique.size, 34)
  assert.equal(count, 680)
  assert.equal(p.studio.id, 'original')
})
test('Allowlisted components and both endpoints of every slider serialize and reset', () => {
  const p = applyPreset(seed(), 'glass')
  for (const [k, v] of Object.entries({ ...options, ...extras, ...ranges })) {
    for (const opt of Object.hasOwn(ranges, k) ? v.slice(0, 2) : v) {
      const q = edit(p, {
        [k]: opt,
        ...(opt === 'Image' ? { image: 'data:image/png;base64,QQ==' } : {}),
      })
      checkTheme(q)
      const r = compile(q)
      assert.doesNotMatch(JSON.stringify(r), /undefined|NaN/)
      const restored = importDesign(JSON.parse(JSON.stringify(snapshot(q))), p)
      assert.deepEqual(restored, snapshot(q))
      if (keys.includes(k)) assert.ok(!resetKey(q, k).studio.manual.includes(k))
    }
  }
})
test('Locks persist through preset, institution and random changes without touching access', () => {
  const p = edit(applyPreset(seed(), 'glass'), {
    locks: ['layout', 'font', 'brand', 'secondary', 'chart'],
    font: 'Pixel',
    chart: 'Striped',
    buttons: 'Neon',
    layout: 'Campus',
  })
  const copy = structuredClone(p)
  for (const q of [
    applyPreset(p, 'clay'),
    shuffle(p, () => 0.4),
    ...Object.keys(institutions).map((k) => institutionDesign(p, k)),
  ]) {
    assert.equal(q.font, 'Pixel')
    assert.equal(q.studio.edits.chart, 'Striped')
    assert.equal(q.layout, 'Campus')
    assert.equal(q.brand, p.brand)
    assert.equal(q.studio.secondary, presets.find((t) => t.id === 'glass').secondary)
    assert.deepEqual(q.roles, p.roles)
    assert.equal(q.owner, p.owner)
    assert.equal(suggested(q).length, 5)
    checkTheme(q)
  }
  assert.equal(applyPreset(p, 'soft').buttons, 'Neon')
  assert.notEqual(applyPreset(p, 'soft', 'reset').buttons, 'Neon')
  assert.deepEqual(copy, p)
})
test('Legacy imports retain their original style. Theme files exclude school and access data', () => {
  const p = initial()
  assert.equal(compile(p).base.legacy, true)
  const old = snapshot(p)
  delete old.studio
  const q = importDesign(old, p)
  assert.equal(compile(q).base.legacy, true)
  for (const k of ['id', 'owner', 'roles', 'title', 'groups', 'schedules', 'privacy', 'maintenance'])
    assert.ok(!Object.hasOwn(q, k))
})
test('Reject invalid editions, foreign keys, scripts, unsafe images and style values', () => {
  const p = seed(),
    t = snapshot(p)
  for (const studio of [
    null,
    { ...p.studio, id: 'x' },
    { ...p.studio, screens: { Owner: 'neo' } },
    { ...p.studio, screens: { Overview: 'x' } },
    { ...p.studio, v: 7 },
    { ...p.studio, manual: ['owner'] },
    { ...p.studio, locks: ['brand', 'brand'] },
    { ...p.studio, edits: { opacity: 1 } },
    { ...p.studio, edits: { speed: 123 } },
    { ...p.studio, edits: { background: 'url(https://invalid)' } },
    { ...p.studio, edits: { background: 'Image' } },
    { ...p.studio, image: 'data:image/svg+xml;base64,QQ==' },
    { ...p.studio, css: 'body{}' },
  ])
    assert.throws(() => importDesign({ ...t, studio }, p))
  for (const fields of [
    { owner: 'hijack' },
    { logo: 'javascript:alert(1)' },
    { brand: '#000000);display:none' },
    { card: { ...t.card, script: 'x' } },
    { radius: 27 },
    { buttons: 'Other' },
    { motion: 'true' },
  ])
    assert.throws(() => importDesign({ ...t, ...fields }, p))
})
test('Per-screen changes preserve global branding, override fonts and omit unused assets', () => {
  const q = edit(applyPreset(seed(), 'clay'), {
    screens: Object.fromEntries(screens.map((s) => [s, 'pixel'])),
    image: 'data:image/png;base64,QQ==',
    whiteLabel: false,
  })
  const r = compile(q)
  assert.equal(r.whiteLabel, false)
  assert.equal(r.image, '')
  for (const s of screens) {
    assert.equal(r.screens[s].font, 'Pixel')
    assert.equal(r.screens[s].vars['--accent'], q.brand)
  }
  assert.equal(compile(edit(q, { background: 'Image' })).image, q.studio.image)
  assert.equal(compile(edit(q, { screens: {} })).base.id, 'clay')
})
test('Forced scanner budget, limited devices, unsupported effects and contrast corrections', () => {
  for (const mode of ['Performance', 'Full quality', 'Automatic', 'Balanced'])
    assert.equal(budget(mode, true, false, false, true), 'Performance')
  assert.equal(budget('Automatic', false, false, true, true), 'Performance')
  assert.equal(budget('Automatic', false, true, false, true), 'Performance')
  assert.equal(budget('Automatic', false, false, false, false), 'Balanced')
  assert.equal(budget('Full quality', false, true, true, true), 'Full')
  assert.equal(budget('Balanced', false, false, false, true), 'Balanced')
  for (const c of ['#fffaaa', '#ffeedd', '#222222', '#828282', '#ffffff', '#000000'])
    assert.ok(themeRatio(readable(c)) >= 4.5)
})

test('All presets retain distinct inline artwork and readable navigation with one locked school color', () => {
  const p = seed()
  p.studio.locks = ['brand']
  for (const mode of options.mode) {
    const art = new Set()
    for (const t of presets) {
      const v = compile({ ...applyPreset(p, t.id), mode }).base.vars
      const drawing = v['--af-art']
      assert.ok(drawing.startsWith('url("data:image/svg+xml,%3Csvg'))
      const svg = decodeURIComponent(drawing)
      assert.doesNotMatch(svg, /script|<image|href=|foreignObject|onload=/i)
      art.add(drawing)
      assert.ok(contrast(v['--af-rail'], v['--af-rail-text']) >= 4.5, t.id)
      assert.ok(contrast(v['--af-current'], v['--af-current-text']) >= 4.5, t.id)
      const ids = [...ornaments([t.id]).matchAll(/data-skin="([^"]+)"/g)].map((m) => m[1])
      assert.deepEqual([...new Set(ids)], [t.id])
    }
    assert.equal(art.size, 34)
  }
})
