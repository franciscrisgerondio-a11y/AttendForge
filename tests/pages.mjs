// End-to-end view matrix. Only synthetic records and local assets are used.
import { chromium, firefox, webkit } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { initial, sections } from '../src/model.js'
import { presets, defaultStudio } from '../src/themes.js'
import { applyPreset, compile } from '../src/theme-engine.js'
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
const seed = {
  ...initial(),
  school: 'Westbridge Academy',
  title: 'Student Attendance',
  owner: 'owner@example.org',
  ownerName: 'School staff',
  privacy: 'For authorized school staff only.',
  studio: { ...defaultStudio(), quality: 'Full quality' },
}
async function navigate(page, name) {
  if (name==='Students') name='Members'
  const menu = page.locator('.afMenu').first()
  const mobile = await menu.isVisible()
  if (mobile) await menu.click()
  await page
    .locator(mobile ? '.afDrawer' : 'nav')
    .getByRole('button', { name, exact: true })
    .click()
}
const variants = presets.flatMap((t) => ['Light', 'Dark'].map((mode) => ({ ...t, mode })))
const themes = variants.map((t) => {
  const project = { ...applyPreset(seed, t.id), mode: t.mode }
  return { ...project, appearance: compile(project) }
})
import { testShell as code } from './test-shell.mjs'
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
const shots = process.env.SNAPSHOTS
if (shots) fs.mkdirSync(shots, { recursive: true })
const problems = new Map()
function problem(message, sample) {
  if (!problems.has(message)) console.log(message, sample)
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
      reducedMotion: 'reduce',
    })
    const p = await ctx.newPage()
    p.setDefaultTimeout(15000)
    p.on('pageerror', (err) => problem(err.message, screen))
    await p.goto(pathToFileURL(file).href)
    await p.evaluate(
      async (themes) => {
        await window.boot(themes)
        await Promise.all(
          ['Inter', 'AFPixel', 'AFMono', 'AFEditorial'].map((font) =>
            document.fonts.load('16px ' + font),
          ),
        )
        window.renderView(0, 'Overview')
      },
      themes.map((t) => ({ ...t, groups: screen === 'tablet' ? ['Grade 10'] : ['Everyone'] })),
    )
    await p.getByText('Attendance trend').waitFor()
    for (const [j, view] of views.entries()) {
      if (sections.includes(view)) {
        await navigate(p, view)
        await p.locator('.track[data-area="' + view + '"]').waitFor()
        if (view === 'Reports') await p.locator('.reportSummary > div').filter({ hasText: /Records\s*140$/ }).waitFor()
      } else {
        await p.evaluate((v) => window.renderView(0, v), view)
        await p.locator('.entry[data-area="' + view + '"]').waitFor()
      }
      await p.evaluate(async () => {
        for (let k = 0; k < 3; k++) await new Promise(requestAnimationFrame)
      })
      for (const [i, t] of variants.entries()) {
        const sample = screen + ' ' + view + ' ' + t.id + ' ' + t.mode
        const result = await p.evaluate(
          async ({ i, view, id, mode, grouped, accent }) => {
            window.renderView(i, view)
            await document.fonts.ready
            const root = document.querySelector('#root > :is(.track,.entry)')
            const bad = []
            if (
              !root ||
              !root.classList.contains(mode) ||
              root.dataset.skin !== id ||
              root.dataset.area !== view
            )
              return ['View mismatch']
            if (root.dataset.camera === 'on' && root.dataset.quality !== 'Performance')
              bad.push('scanner effects')
            if (getComputedStyle(root).getPropertyValue('--accent').trim() !== accent)
              bad.push('wrong color')
            const art = root.querySelector('.trackerHeading,.gate .org')
            if (!art) bad.push('missing page heading')
            else if (
              getComputedStyle(art, '::after').content !== 'none' &&
              getComputedStyle(art, '::after').display !== 'none'
            )
              bad.push('extra header decoration')
            if (view === 'Scanner') {
              const summary = root.querySelector('.sessionSummary')
              const sel = root.querySelector('.sessionChoice select')
              if (
                !summary?.clientHeight ||
                !sel?.clientHeight ||
                summary.textContent.includes('Everyone') ||
                summary.textContent.includes('Grade 10') !== grouped ||
                !summary.textContent.includes(sel.selectedOptions[0]?.textContent.split(' · ').at(-1))
              )
                bad.push('session details missing')
            }
            if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('window overflow')
            const active = root.querySelector('[aria-current=page]')
            if (active) {
              const item = active.getBoundingClientRect(),
                nav = active.parentElement.getBoundingClientRect()
              if (item.left < nav.left - 2 || item.right > nav.right + 2) bad.push('clipped tab')
            }
            const fields = root.querySelectorAll(
              'main,aside,header,button,.sessionSummary,.navStrip,.card,.row,.pair,.stack,.field,.stats,.org,.trackerHeading,.gate,.note,summary,h1,h2,h3,.btn,.dataScroll tr,.chip,.pagination,.filters,dialog',
            )
            for (const el of [root, ...fields]) {
              if (!el.clientWidth || !el.clientHeight) continue
              if (el.scrollWidth > el.clientWidth + 2)
                bad.push(
                  'overflow ' +
                    el.tagName +
                    '.' +
                    el.className +
                    ' ' +
                    el.textContent.trim().slice(0, 24),
                )
              if (el.matches('button,.btn') && el.scrollHeight > el.clientHeight + 3)
                bad.push('clipped control ' + el.textContent.slice(0, 25))
            }
            if (root.querySelector('nav') && !root.querySelector('.trackerHeading h1'))
              bad.push('title missing')
            return [...new Set(bad)]
          },
          {
            i,
            view,
            id: t.id,
            mode: t.mode,
            grouped: screen === 'tablet',
            accent: themes[i].appearance.base.vars['--accent'],
          },
        )
        if (i === 2 && view === 'Students') {
          const label = p.locator('label.btn').filter({ hasText: 'Import CSV' }).first()
          const [chooser] = await Promise.all([p.waitForEvent('filechooser'), label.click()])
          assert.equal(await chooser.element().getAttribute('accept'), '.csv')
          await chooser.setFiles([])
          // Use a fresh tab so Chromium has no pending native dialog from the pointer check.
          const keyPage = await ctx.newPage()
          keyPage.on('pageerror', (err) => problem(err.message, screen))
          await keyPage.goto(pathToFileURL(file).href)
          await keyPage.evaluate(
            async (themes) => {
              await window.boot(themes)
              window.renderView(0, 'Overview')
            },
            [themes[i]],
          )
          await navigate(keyPage, 'Students')
          const upload = keyPage.locator('label.btn').filter({ hasText: 'Import CSV' }).locator('input')
          await upload.focus()
          await keyPage.waitForFunction(() => document.activeElement?.type === 'file')
          const [keyboard] = await Promise.all([
            keyPage.waitForEvent('filechooser', { timeout: 8000 }),
            upload.press('Enter'),
          ])
          assert.equal(await keyboard.element().getAttribute('accept'), '.csv')
          await keyboard.setFiles([])
          await keyPage.close()
          await p.bringToFront()
        }
        total++
        for (const msg of result) problem(msg, sample)
        if (
          shots &&
          (process.env.ALL_SHOTS || ['Overview', 'Sign in', 'Students', 'Scanner'].includes(view))
        )
          await p.screenshot({
            path: join(
              shots,
              [screen, view.replaceAll(' ', ''), String(i).padStart(2, '0'), t.id].join('-') + '.jpg',
            ),
            quality: 82,
            type: 'jpeg',
          })
        if (
          engine === 'chromium' &&
          process.env.AUDIT_VIEWS &&
          j === (i + (screen === 'phone' ? 3 : screen === 'tablet' ? 8 : 0)) % views.length
        ) {
          const r = await new AxeBuilder({ page: p })
            .include('#root')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
          for (const a of r.violations)
            problem(a.id + ' ' + a.nodes[0].target + ' ' + a.nodes[0].failureSummary, sample)
          audits++
        }
      }
    }
    console.log(screen, total, 'rendered pages,', problems.size, 'issue types')
    await ctx.close()
  }
  for (const [key, v] of problems) console.log(key, v.length, v.slice(0, 4))
  assert.equal(total, 2856)
  assert.equal(problems.size, 0)
  console.log(engine, total, 'page checks and', audits, 'accessibility samples passed')
} finally {
  await browser.close()
  fs.rmSync(dir, { recursive: true, force: true })
}
