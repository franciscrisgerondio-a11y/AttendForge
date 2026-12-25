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
const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, offline: true })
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
import { effects, timeline } from '../src/motion-presets.js'
import { initial } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
import { applyPreset } from '../src/theme-engine.js'
const project = applyPreset(
  { ...initial(), studio: { ...defaultStudio(), quality: 'Full quality' } },
  'flat2',
)
try {
  await p.addInitScript(() => {
    window.observed = []
    const raw = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      const job = raw.call(this, frames, options)
      if (this.closest('.stage'))
        window.observed.push({
          frames,
          options,
          view: this.closest('[data-area]')?.dataset.area,
          tag: this.tagName,
        })
      return job
    }
  })
  await p.goto(pathToFileURL(resolve('AttendForge.html')).href)
  await p.getByText('Attendance trend').waitFor()
  await click('Projects')
  await p
    .locator('dialog input[accept*="attendforge"]')
    .setInputFiles({
      name: 'Replay.attendforge',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(project)),
    })
  await p.locator('dialog').waitFor({ state: 'detached' })
  await click('Brand & layout')
  await expand('Animations & motion')
  const fx = p.locator('#motion7')
  await val('Animation preset', fx).selectOption('Professional')
  const issues = []
  let n = 0
  for (const [kind, names] of Object.entries(effects)) {
    await val('Animation category', fx).selectOption(kind)
    for (const name of names) {
      await val('Animation effect', fx).selectOption(name)
      await fx.getByRole('button', { name: 'Replay animation' }).evaluate((el) => {
        window.observed = []
        el.click()
      })
      const expected = timeline('flat2', {
        preset: 'Professional',
        motion: { [kind]: { effect: name } },
      })[kind]
      const read = () => p.evaluate(() => window.observed)
      const has = (rows) =>
        rows.some(
          (t) =>
            JSON.stringify(t.frames) === JSON.stringify(expected.frames) &&
            t.options.duration === (kind === 'Scanner' ? 230 : expected.duration),
        )
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      if (!has(await read())) {
        await p.waitForTimeout(350)
        if (!has(await read()))
          issues.push([
            kind,
            name,
            await val('Preview screen').inputValue(),
            (await read()).map((x) => x.tag),
          ])
      }
      n++
    }
  }
  console.log('replays', n, 'issues', issues)
  assert.deepEqual(issues, [])
  assert.deepEqual(errors, [])
  console.log(engine, n, 'live preview replays passed')
} finally {
  await b.close()
}
