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
const themes = presets.map((t) => {
  const project = applyPreset(seed, t.id)
  return { ...project, appearance: compile(project) }
})
const code = `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {simulate} from './src/preview.js'
import {Tracker,Entry} from './src/tracker.jsx'
import {Startup,SetupFailure,Welcome} from './src/welcome.jsx'
import {Offline} from './src/scanner.jsx'
const root=createRoot(document.querySelector('#root'))
const noop=()=>{},locked=async()=>({locked:true})
window.boot=async list=>{
 const api=await simulate(list[0],'owner')
 window.renderView=(index,view)=>{
  const p=list[index]
  let el
  switch(view){
  case 'Loading':el=<Startup p={p}/>;break
  case 'Error':el=<SetupFailure p={p}/>;break
  case 'Sign in':el=<Welcome p={p} signIn={noop} offline={noop}/>;break
  case 'Offline scanner':el=<Entry p={p} screen={view}><Offline p={p} api={api} close={noop}/></Entry>;break
  case 'Activation':el=<Tracker key="locked" p={p} api={locked} logout={noop}/>;break
  default:el=<Tracker key="owner" p={p} api={api} logout={noop}/>
  }
  flushSync(()=>root.render(el))
 }
}
`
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
    await p.evaluate(async (themes) => {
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
            window.renderView(i, view)
            await new Promise(requestAnimationFrame)
            const root = document.querySelector('#root > :is(.track,.entry)')
            const bad = []
            if (!root || root.dataset.skin !== id || root.dataset.area !== view) return ['View mismatch']
            if (root.dataset.camera === 'on' && root.dataset.quality !== 'Performance')
              bad.push('scanner effects')
            if (getComputedStyle(root).getPropertyValue('--accent').trim() !== accent)
              bad.push('wrong color')
            const art = root.querySelector('.trackerHeading,.gate .org')
            if (!art || getComputedStyle(art, '::after').backgroundImage === 'none')
              bad.push('missing motif')
            if (view === 'Overview') {
              const img = new Image()
              img.src = getComputedStyle(art, '::after').backgroundImage.slice(5, -2)
              try {
                await img.decode()
                if (img.naturalWidth !== 216 || img.naturalHeight !== 68)
                  bad.push('wrong motif dimensions')
              } catch {
                bad.push('invalid motif')
              }
            }
            if (view === 'Scanner') {
              const summary = root.querySelector('.sessionSummary')
              const sel = root.querySelector('.sessionChoice select')
              if (
                !summary?.clientHeight ||
                !sel?.clientHeight ||
                !summary.textContent.includes('Grade 10') ||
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
          { i, view, id: t.id, accent: themes[i].appearance.base.vars['--accent'] },
        )
        if (i === 2 && view === 'Students') {
          const label = p.locator('label.btn').filter({ hasText: 'Import CSV' }).first()
          const field = label.locator('input')
          const [chooser] = await Promise.all([p.waitForEvent('filechooser'), label.click()])
          assert.equal(await chooser.element().getAttribute('accept'), '.csv')
          await chooser.setFiles([])
          await field.focus()
          await p.waitForFunction(() => document.activeElement?.type === 'file')
          await p.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          )
          const [keyboard] = await Promise.all([
            p.waitForEvent('filechooser'),
            p.keyboard.press('Enter'),
          ])
          assert.equal(await keyboard.element().getAttribute('accept'), '.csv')
          await keyboard.setFiles([])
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
  assert.equal(total, 1428)
  assert.equal(problems.size, 0)
  console.log(engine, total, 'page checks and', audits, 'accessibility samples passed')
} finally {
  await browser.close()
  fs.rmSync(dir, { recursive: true, force: true })
}
