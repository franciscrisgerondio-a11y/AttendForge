// End-to-end view matrix. Only synthetic records and local assets are used.
import { chromium, firefox, webkit } from '@playwright/test'
import { initial, sections } from './src/model.js'
import { presets, defaultStudio } from './src/themes.js'
import { applyPreset, compile } from './src/theme-engine.js'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const engine = process.argv[2] || 'chromium'
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
import { emptyDesign } from './src/palette-engine.js'
const seed = {
  ...initial(),
  school: 'Westbridge Academy',
  title: 'Student Attendance',
  owner: 'owner@example.org',
  ownerName: 'School staff',
  privacy: 'For authorized school staff only.',
  studio: {
    ...defaultStudio(),
    quality: 'Full quality',
    advanced: {
      ...emptyDesign(),
      preset: 'Professional',
      motion: {
        Page: { effect: 'Slide' },
        Logo: { effect: 'Rotate-in' },
        Navigation: { effect: 'Morph' },
      },
    },
  },
}
const themes = presets.map((t) => {
  const project = applyPreset(seed, t.id)
  return { ...project, appearance: compile(project) }
})
import { testShell as code } from './tests/test-shell.mjs'
const js = (
  await build({
    stdin: { contents: code, resolveDir: process.cwd(), loader: 'jsx' },
    define: { 'process.env.NODE_ENV': '"production"' },
    bundle: true,
    loader: { '.wasm': 'binary' },
    write: false,
    minify: true,
  })
).outputFiles[0].text
const css = fs.readFileSync('AttendForge.html', 'utf8').split('<style>')[1].split('</style>')[0]
const dir = fs.mkdtempSync(join(tmpdir(), 'view-test-')),
  file = join(dir, 'lab.html')
fs.writeFileSync(
  file,
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>QA</title><style>' +
    css +
    '</style><div id="root"></div><script>' +
    js.replaceAll('</script', '<\\/script') +
    '</script></html>',
)
const problems = new Map()
function problem(message, sample) {
  problems.set(message, [...(problems.get(message) || []), sample])
}
const views = [...sections, 'Sign in', 'Offline scanner', 'Loading', 'Error', 'Activation']
let total = 0,
  audits = 0
try {
  for (const [screen, width, height] of [
    ['phone', 320, 710],
    ['tablet', 768, 1024],
    ['desktop', 1366, 840],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      hasTouch: screen !== 'desktop',
      isMobile: screen !== 'desktop' && engine !== 'firefox',
      offline: true,
      reducedMotion: 'no-preference',
    })
    const p = await ctx.newPage()
    p.setDefaultTimeout(15000)
    p.on('pageerror', (err) => problem(err.message, screen))
    await p.goto(pathToFileURL(file).href)
    await p.evaluate(async (themes) => {
      const original = Element.prototype.animate
      window.observed = []
      Element.prototype.animate = function (...args) {
        window.observed.push({
          node: this,
          area: this.closest('[data-area]')?.dataset.area,
          skin: this.closest('[data-skin]')?.dataset.skin,
        })
        return original.apply(this, args)
      }
      await window.boot(themes)
      await Promise.all(
        ['Inter', 'AFPixel', 'AFMono', 'AFEditorial'].map((font) => document.fonts.load('16px ' + font)),
      )
      window.renderView(0, 'Overview')
    }, themes)
    await p.getByText('Attendance trend').waitFor()
    for (const [j, view] of views.entries()) {
      if (sections.includes(view)) {
        await p.locator('nav').getByRole('button', { name: view, exact: true }).click()
        await p.locator('.track[data-area="' + view + '"]').waitFor()
        if (view === 'Reports') await p.getByText('140 records').waitFor()
      } else {
        await p.evaluate((v) => window.renderView(0, v), view)
        await p.locator('.entry[data-area="' + view + '"]').waitFor()
      }
      await p.evaluate(async () => {
        for (let k = 0; k < 3; k++) await new Promise(requestAnimationFrame)
      })
      for (const [i, t] of presets.entries()) {
        const sample = screen + ' ' + view + ' ' + t.id
        const result = await p.evaluate(
          async ({ i, view, id, accent }) => {
            if (i) window.observed = []
            window.renderView(i, view)
            await new Promise(requestAnimationFrame)
            const root = document.querySelector('#root > :is(.track,.entry)')
            const bad = []
            if (!root || root.dataset.skin !== id || root.dataset.area !== view) return ['View mismatch']
            if (root.dataset.camera === 'on' && root.dataset.quality !== 'Performance')
              bad.push('scanner effects')
            const find = (sel) =>
              window.observed.some(
                ({ node, area, skin }) =>
                  area === view && skin === id && root.contains(node) && node.matches(sel),
              )
            if (root.dataset.camera === 'on') {
              if (find('main,.gate,.org,.card,nav button')) bad.push('Motion during scan')
            } else {
              if (!find('main,.gate')) bad.push('Page did not play')
              if (!find('.org')) bad.push('Logo did not play')
              if (root.querySelector('nav') && !find('nav .current')) bad.push('Active tab did not play')
            }
            return bad
          },
          { i, view, id: t.id },
        )
        for (const msg of result) problem(msg, sample)
        total++
      }
    }
    console.log(engine, screen, total, 'screen motion checks')
    await ctx.close()
  }
  for (const [issue, list] of problems) console.log(issue, list.length, list.slice(0, 3))
  assert.equal(problems.size, 0)
  assert.equal(total, 1428)
  console.log(engine, total, 'screen motion checks passed')
} finally {
  await browser.close()
  fs.rmSync(dir, { recursive: true, force: true })
}
