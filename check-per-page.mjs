import { initial, sections } from './src/model.js'
import { defaultStudio } from './src/themes.js'
import { applyPreset, edit } from './src/theme-engine.js'
import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const p = await b.newPage({ offline: true, viewport: { width: 1440, height: 890 } })
const issues = []
p.on('pageerror', (e) => issues.push(e.message))
p.setDefaultTimeout(10000)
const ids = ['deco', 'liquid', 'glass', 'brutal', 'soft', 'pixel', 'bauhaus', 'riso', 'cyber']
const project = edit(
  applyPreset(
    { ...initial(), school: 'Demonstration school for science and the arts', studio: defaultStudio() },
    'material',
  ),
  {
    screens: Object.fromEntries(sections.map((k, i) => [k, ids[i]])),
    whiteLabel: false,
    mode: 'Dark',
    nav: 'Bottom',
    navIcons: 'Icons only',
  },
)
const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
try {
  await p.goto(pathToFileURL(resolve('AttendForge.html')).href)
  await p.getByText('Attendance trend').waitFor()
  await click('Projects')
  await p
    .locator('dialog input[accept*="attendforge"]')
    .setInputFiles({
      name: 'Trial.attendforge',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(project)),
    })
  await p.locator('dialog').waitFor({ state: 'detached' })
  await click('Open preview')
  for (const width of [1440, 320, 820]) {
    await p.setViewportSize({ width, height: 880 })
    const root = p.locator('.expanded .track')
    for (const [i, n] of sections.entries()) {
      await click(n, root.locator('nav'))
      await p.locator('.expanded .track[data-skin="' + ids[i] + '"][data-area="' + n + '"]').waitFor()
      await root.locator('main h1').first().waitFor()
      await p.evaluate(async () => {
        for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r))
      })
      const problems = await root.evaluate((el) =>
        [
          el,
          ...el.querySelectorAll('main,aside,.navStrip,.card,.trackerHeading,.field,.row,h1,h2,button'),
        ]
          .filter((e) => e.clientWidth && e.clientHeight && e.scrollWidth > e.clientWidth + 2)
          .map((e) => e.tagName + '.' + e.className + ' ' + e.scrollWidth + '/' + e.clientWidth),
      )
      if (problems.length) issues.push([width, n, problems])
      if (n === 'Scanner') assert.equal(await root.getAttribute('data-quality'), 'Performance')
    }
  }
  assert.deepEqual(issues, [])
  console.log(
    '27 page changes with distinct screen overrides, dark appearance, bottom icon navigation and optional credits passed in the offline owner preview.',
  )
} finally {
  await b.close()
}
