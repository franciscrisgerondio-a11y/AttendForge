import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/model.js'
import { defaultStudio, snapshot, presets } from '../src/themes.js'
import { applyPreset, compile, edit, contrast, checkTheme, importDesign } from '../src/theme-engine.js'
import { impact } from '../src/screen-registry.js'
import { timeline, collections, effects, channels, recommended } from '../src/motion-presets.js'
import {
  emptyDesign,
  unlink,
  validateDesign,
  hsl,
  fromHsl,
  methods,
  harmony,
  allSlots,
} from '../src/palette-engine.js'
const seed = () => applyPreset({ ...initial(), studio: defaultStudio() }, 'clay')
const setup = (changes = {}) => ({
  ...emptyDesign(),
  colors: ['#ffe839', '#081734', '#ce3758'].map((hex, i) => ({
    hex,
    name: 'Custom ' + i,
    id: 'c' + i,
    alpha: 100,
    locked: false,
  })),
  ...changes,
})
const styled = (c) => edit(seed(), { advanced: c })
test('Old themes and advanced projects round trip, including device preferences', () => {
  const old = seed()
  assert.deepEqual(importDesign(snapshot(old), old), snapshot(old))
  const p = styled(setup({ devices: { Phone: { reduce: true, spacing: 'Compact', scale: 105 } } }))
  assert.deepEqual(importDesign(JSON.parse(JSON.stringify(snapshot(p))), old), snapshot(p))
  assert.equal(compile(p).devices.Phone.reduce, true)
  assert.equal(compile(old).base.id, 'clay')
})
test('Every preset and category maps to checked keyframes, including None', () => {
  assert.equal(collections.length, 12)
  assert.equal(channels.length, 15)
  for (const t of presets) assert.ok(collections.includes(recommended(t.id)))
  for (const [k, names] of Object.entries(effects))
    for (const effect of [...names, 'None']) {
      const c = setup({ motion: { [k]: { effect } } })
      validateDesign(c)
      const fx = timeline('flat', c)
      if (effect === 'None') {
        assert.equal(fx[k], undefined)
        continue
      }
      assert.equal(fx[k].name, effect)
      assert.ok(fx[k].frames.length > 1)
      assert.doesNotMatch(JSON.stringify(fx), /undefined|NaN|url\(/)
    }
  assert.deepEqual(timeline('liquid', { preset: 'Static' }), {})
  assert.deepEqual(timeline('liquid', {}, false), {})
})
test('Overridden screens inherit unaffected settings and stay isolated', () => {
  const c = setup({
    preset: 'Luxury',
    motion: { Forms: { effect: 'Shake' } },
    pages: {
      Reports: {
        style: { layout: 'Campus', nav: 'Top', table: 'Grid', font: 'Pixel', scale: 115 },
        motion: { Forms: { effect: 'Focus glow' } },
      },
    },
  })
  const r = compile(styled(c))
  assert.equal(r.screens.Reports.vars['--af-scale'], '1.15')
  assert.equal(r.screens.Reports.fx.Forms.name, 'Focus glow')
  assert.equal(r.screens.Reports.shell.nav, 'Top')
  assert.equal(r.base.fx.Forms.name, 'Shake')
  assert.equal(r.base.shell.layout, 'Academy')
  assert.ok(!JSON.stringify(r).includes('Custom 0'))
})
test('Modes, overrides, automatic foreground, deletion and gradients', () => {
  const c = setup({
    links: { Both: { Action: 'c0', 'Action text': 'c0' }, Dark: { Action: 'c2' } },
    gradient: ['c1', 'c2', 'c0'],
    pages: { Students: { links: { Both: { Action: 'c1' } } } },
  })
  for (const mode of ['Light', 'Dark']) {
    const r = compile({ ...styled(c), mode })
    assert.equal(r.base.vars['--pick-action'], mode === 'Light' ? '#ffe839' : '#ce3758')
    assert.match(r.base.vars['--af-bg'], /^linear-gradient/)
    assert.equal(r.screens.Students.vars['--pick-action'], '#081734')
    for (const a of [r.base, r.screens.Students])
      assert.ok(contrast(a.vars['--pick-action'], a.vars['--pick-action-text']) >= 4.5)
  }
  assert.deepEqual(unlink(c, 'c1').gradient, ['c2', 'c0'])
  assert.deepEqual(unlink(c, 'c1').pages.Students.links.Both, {})
})
test('Linked colors report affected screens and honor screen-specific overrides', () => {
  const c = setup({
    links: { Both: { Present: 'c0' } },
    pages: { Reports: { links: { Both: { Present: 'c1' } } } },
  })
  const a = styled(c),
    b = structuredClone(a)
  b.studio.advanced.colors[0].hex = '#162530'
  assert.deepEqual(impact(a, b).list, [])
  const d = structuredClone(a)
  d.studio.advanced.colors[1].hex = '#ffffff'
  assert.deepEqual(impact(a, d).list, ['Reports'])
  const p = seed()
  assert.deepEqual(impact(p, { ...p, banner: 'data:image/png;base64,AAAA' }, { key: 'banner' }).list, [
    'Sign in',
    'Overview',
  ])
  assert.deepEqual(impact(p, edit(p, { chart: 'Striped' }), { key: 'chart' }).list, ['Overview'])
  const custom = styled(setup({ pages: { Students: { style: { layout: 'Campus' } } } }))
  assert.ok(
    !impact(custom, { ...custom, layout: 'Classic' }, { key: 'layout' }).list.includes('Students'),
  )
})
test('Palette conversion, accessible bright colors and large linked palettes', () => {
  for (const h of ['#000000', '#ffffff', '#00ff00', '#0000ff', '#ff0000'])
    assert.equal(fromHsl(hsl(h)), h)
  for (const method of methods.slice(0, -2))
    for (const h of harmony('#ffabcc', method)) assert.match(h, /^#[0-9a-f]{6}$/)
  const c = setup({ links: { Both: Object.fromEntries(allSlots.map((k) => [k, 'c0'])) } })
  for (let i = 3; i < 1250; i++) c.colors.push({ ...c.colors[0], id: 'c' + i })
  const a = compile(styled(c))
  assert.ok(contrast(a.base.vars['--pick-action-text'], '#ffe839') >= 4.5)
  assert.ok(!JSON.stringify(a).includes('c1249'))
})
test('Reject imported CSS, unknown scopes, invalid timings and dangling links', () => {
  for (const bad of [
    { links: { Both: { Action: 'unknown' } } },
    { gradient: ['missing'] },
    { motion: { Forms: { effect: 'url(evil)' } } },
    { motion: { Forms: { repeat: 7 } } },
    { preset: 'unknown' },
    { devices: { Phone: { scale: 250 } } },
    { pages: { Reports: { style: { background: 'Image' } } } },
    { pages: { Other: {} } },
    { colors: [{ name: 'test', id: 'id', hex: 'red', alpha: 10, locked: false }] },
    { pages: { Students: { style: { layout: 'evil' } } } },
  ])
    assert.throws(() => checkTheme(styled(setup(bad))))
})
test('All 78 motion choices compile to distinct sequences in every design', () => {
  for (const { id } of presets) {
    const seen = new Map()
    for (const [kind, names] of Object.entries(effects))
      for (const effect of names) {
        const fx = timeline(id, { motion: { [kind]: { effect } } })[kind]
        const key = JSON.stringify(fx.frames)
        assert.ok(!seen.has(key), id + ' ' + kind + ' ' + effect + ' duplicate of ' + seen.get(key))
        seen.set(key, kind + ' ' + effect)
        assert.equal(timeline(id, { motion: { [kind]: { effect, intensity: 0 } } })[kind], undefined)
        const max = timeline(id, {
          motion: {
            [kind]: {
              effect,
              duration: 2400,
              delay: 800,
              repeat: 3,
              distance: 80,
              rotation: 90,
              scale: 50,
              intensity: 100,
              bounce: 40,
            },
          },
        })[kind]
        assert.equal(max.repeat, 3)
        assert.equal(max.duration, 2400)
        assert.doesNotMatch(JSON.stringify(max.frames), /null|NaN|undefined|Infinity/)
      }
    assert.equal(seen.size, 78)
  }
})
test('Copy targets and feedback previews follow the affected pages', () => {
  const a = styled(setup()),
    b = styled(
      setup({ pages: { Reports: { style: { radius: 5 } }, Settings: { style: { radius: 12 } } } }),
    )
  assert.deepEqual(impact(a, b, { targets: ['Reports', 'Team', 'Settings'] }).list, [
    'Reports',
    'Settings',
  ])
  const next = styled(setup({ motion: { Success: { effect: 'Confetti' } } }))
  assert.equal(impact(a, next, { key: 'fx/Success' }).view, 'Reports')
  assert.equal(impact(a, next, { key: 'fx/Success' }).scenario, 'Successful export')
})
