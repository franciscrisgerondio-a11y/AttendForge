import { chromium, webkit, firefox } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
const engine = process.env.ENGINE || 'chromium'
const b = await (engine === 'chromium'
  ? chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  : { firefox, webkit }[engine].launch())
const ctx = await b.newContext({ viewport: { width: 1680, height: 900 }, offline: true })
const p = await ctx.newPage(),
  errors = []
p.setDefaultTimeout(12000)
const listen = (page) => page.on('pageerror', (e) => errors.push(e.message))
listen(p)
const modal = p.locator('dialog[open]')
const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
const val = (label, root = p) =>
  root
    .getByRole(
      ['Find designs'].includes(label)
        ? 'searchbox'
        : ['Institution', 'Full name', 'Google account', 'Saved design name'].includes(label)
          ? 'textbox'
          : 'combobox',
      { name: label, exact: true },
    )
    .first()
const expand = (x) => p.locator('.controls summary').filter({ hasText: x }).first().click()
const browse = () => click('Template library 120 templates')
const download = async (name) => {
  const result = p.waitForEvent('download')
  await click(name)
  return readFileSync(await (await result).path())
}
import { initial, sections } from '../src/model.js'
import { defaultStudio, screens, presets } from '../src/themes.js'
import { applyPreset, compile, edit } from '../src/theme-engine.js'
import { emptyDesign, allSlots } from '../src/palette-engine.js'
import { build } from 'esbuild'
import { testShell } from './test-shell.mjs'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
const temp = mkdtempSync(resolve(tmpdir(), 'af-compare-'))
const seed = applyPreset(
  {
    ...initial(),
    school: 'Sample Academy',
    owner: 'director@example.org',
    ownerName: 'Example Owner',
    studio: { ...defaultStudio(), quality: 'Full quality' },
  },
  'glass',
)
const colors = [
  '#482cb3',
  '#155938',
  '#f6c44a',
  '#d9dafe',
  '#14233b',
  '#d7f6f0',
  '#ffffff',
  '#ffe1cb',
].map((hex, i) => ({ hex, id: 'c' + i, name: 'Custom ' + i, alpha: 100, locked: false }))
const advanced = {
  ...emptyDesign(),
  colors,
  links: { Both: Object.fromEntries(allSlots.map((k, i) => [k, 'c' + (i % 8)])) },
  devices: {
    Phone: { radius: 6, scale: 105, reduce: true },
    Tablet: { spacing: 'Spacious', radius: 9 },
    Desktop: { scale: 110, radius: 15 },
  },
  pages: Object.fromEntries(
    screens.map((name, i) => [
      name,
      {
        style: { radius: i + 1, buttons: i % 2 ? 'Soft' : 'Outline' },
        links: { Both: { Action: 'c' + (i % 8) } },
        motion: {
          Buttons: { effect: 'Bounce', duration: 100 + i * 20 },
          Page: { effect: 'Curtain', delay: i * 20 },
        },
      },
    ]),
  ),
}
const project = edit(seed, {
  advanced,
  screens: Object.fromEntries(screens.map((name, i) => [name, presets[i * 2].id])),
})
const expected = JSON.parse(JSON.stringify(compile(project)))
const live = await ctx.newPage()
listen(live)
live.setDefaultTimeout(12000)
const issues = []
const sample = async (root) =>
  root.evaluate(async (el) => {
    await document.fonts.ready
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    const out = {}
    for (const k of [
      'data-area',
      'data-skin',
      'data-picks',
      'data-quality',
      'data-reduce',
      'data-layout',
      'data-navlabel',
      'data-shape',
      'class',
    ])
      out[k] = el.getAttribute(k)
    for (const k of el.style)
      if (k.startsWith('--')) out[k] = getComputedStyle(el).getPropertyValue(k).trim()
    for (const sel of [
      '&',
      '.org',
      'h1',
      '.card',
      'button.primary',
      'nav button.current',
      '.chart b',
      'table thead th',
      '.field input',
    ]) {
      const n = sel === '&' ? el : el.querySelector(sel)
      if (!n) continue
      const c = getComputedStyle(n)
      for (const key of [
        'fontFamily',
        'fontSize',
        'color',
        'backgroundColor',
        'borderTopColor',
        'borderTopWidth',
        'borderRadius',
        'boxShadow',
        'padding',
        'textTransform',
        'fontWeight',
      ])
        out[sel + ' ' + key] = c[key]
    }
    return out
  })
try {
  await ctx.setOffline(true)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await live.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto(pathToFileURL(resolve('AttendForge.html')).href + '#advanced')
  await p.getByText('Attendance trend').waitFor()
  await click('Projects')
  await p.locator('dialog input[accept*="attendforge"]').setInputFiles({
    name: 'Parity.attendforge',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  })
  await p.locator('dialog').waitFor({ state: 'detached' })
  await click('Export')
  const zip = await JSZip.loadAsync(await download('Generate tracker ZIP'))
  const pub = JSON.parse(await zip.file('dist/school.json').async('text'))
  assert.deepEqual(pub.appearance, expected)
  const css = await zip.file('dist/app.css').async('text')
  const js = (
    await build({
      stdin: { contents: testShell, loader: 'jsx', resolveDir: process.cwd() },
      define: { 'process.env.NODE_ENV': '"production"' },
      bundle: true,
      write: false,
      minify: true,
      loader: { '.wasm': 'binary' },
    })
  ).outputFiles[0].text
  writeFileSync(
    resolve(temp, 'tracker.html'),
    '<!doctype html><meta charset="utf-8"><style>' +
      css +
      '</style><div id="root"></div><script>' +
      js.replaceAll('</script', '<\\/script') +
      '</script>',
  )
  await live.goto(pathToFileURL(resolve(temp, 'tracker.html')).href)
  await live.evaluate(async (data) => window.boot([data]), { ...project, ...pub, studio: undefined })
  await click('Brand & layout')
  let count = 0
  for (const [device, width] of [
    ['Desktop', 1080],
    ['Tablet', 760],
    ['Phone', 390],
  ]) {
    await click(device + ' preview')
    // WebKit may deliver the ResizeObserver updates after a fixed timeout.
    // Measure both dimensions together after the preview has settled.
    const [actual, height] = await p.locator('.stage .viewportinner').evaluate(async (pane) => {
      await document.fonts.ready
      const start = performance.now()
      let stable = 0,
        previous = ''
      for (let i = 0; i < 150; i++) {
        await new Promise(requestAnimationFrame)
        const dimensions = [pane.clientWidth, pane.offsetHeight]
        const key = dimensions.join(',') + ':' + pane.style.transform
        stable = key === previous ? stable + 1 : 0
        if (stable >= 6 && performance.now() - start > 350) return dimensions
        previous = key
      }
      throw Error('Preview dimensions did not settle')
    })
    console.log(device, actual)
    assert.ok(device === 'Phone' ? actual <= 390 && actual >= 300 : actual === width)
    await live.setViewportSize({ width: actual, height })
    for (const view of [...screens.filter((v) => !sections.includes(v)), ...sections]) {
      const screen = '[data-area="' + view + '"][data-skin="' + project.studio.screens[view] + '"]'
      await val('Preview screen').selectOption(view)
      const preview = p.locator('.stage ' + screen)
      await preview.waitFor()
      await live.evaluate((v) => window.renderView(0, v), view)
      if (sections.includes(view)) await click(view, live.locator('nav'))
      const exported = live.locator('#root > ' + screen)
      await exported.waitFor()
      if (view === 'Overview')
        await Promise.all([
          preview.locator('.chart b').first().waitFor(),
          exported.locator('.chart b').first().waitFor(),
        ])
      await live.mouse.move(0, 0)
      await p.mouse.move(0, 0)
      const [a, b] = await Promise.all([sample(preview), sample(exported)])
      assert.equal(a['--curve'], advanced.devices[device].radius + 'px', device + ' ' + view)
      assert.equal(a['data-reduce'], device === 'Phone' ? 'yes' : null)
      const mismatch = Object.keys(b)
        .filter(
          (k) =>
            a[k] !== b[k] &&
            !(
              k === '& padding' &&
              Math.abs(parseFloat(a[k]) - parseFloat(b[k])) < 0.08 &&
              a[k].split(' ').slice(1).join(' ') === b[k].split(' ').slice(1).join(' ')
            ) &&
            (k in a || !k.includes(' ')),
        )
        .map((k) => [k, a[k], b[k]])
      if (mismatch.length) issues.push([device, view, mismatch.slice(0, 4)])
      count++
    }
  }
  console.log('checked', count, 'mismatches', issues.length)
  assert.deepEqual(issues.slice(0, 6), [])
  assert.deepEqual(errors, [])
  console.log(engine, count, 'preview and export comparisons passed')
} finally {
  await b.close()
  rmSync(temp, { recursive: true, force: true })
}
