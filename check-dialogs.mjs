// End-to-end view matrix. Only synthetic records and local assets are used.
import { chromium, firefox, webkit } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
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
    ['phone landscape', 844, 390],
    ['tablet', 768, 1024],
    ['desktop', 1440, 880],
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

    const nav = (name) => p.locator('nav').getByRole('button', { name, exact: true }).click()
    await nav('Students')
    for (const label of ['Add student', 'QR']) {
      await p.getByRole('button', { name: label, exact: true }).first().click()
      await p.locator('dialog[open]').waitFor()
      if (label === 'QR') await p.locator('dialog .cards img').first().waitFor()
      for (const [i, t] of presets.entries()) {
        const r = await p.evaluate(
          async ({ i, label, id }) => {
            window.renderView(i, 'Students')
            await new Promise(requestAnimationFrame)
            const d = document.querySelector('dialog[open]'),
              bad = []
            if (!d || d.closest('.track').dataset.skin !== id) return ['wrong theme']
            const b = d.getBoundingClientRect()
            if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1)
              bad.push('dialog outside viewport')
            for (const node of [
              d,
              ...d.querySelectorAll('h2,.row,button,.field,.stack,.modalhead,.pair'),
            ]) {
              if (node.clientWidth && node.scrollWidth > node.clientWidth + 2)
                bad.push(node.className + ' clipped')
            }
            if (
              label !== 'QR' &&
              getComputedStyle(d.querySelector('.modalhead'), '::after').backgroundImage === 'none'
            )
              bad.push('no design')
            if (label === 'QR') {
              const img = d.querySelector('.idbody>img')
              if (!img?.naturalWidth) bad.push('missing QR code')
            }
            return bad
          },
          { i, id: t.id, label },
        )
        total++
        for (const msg of r) problem(msg, screen + ' ' + label + ' ' + t.id)
      }
      await p.getByRole('button', { name: 'Close', exact: true }).first().click()
      await p.locator('dialog').waitFor({ state: 'hidden' })
    }
    console.log(screen, total, 'dialog checks', problems.size, 'issue types')
    await ctx.close()
  }
  for (const [key, v] of problems) console.log(key, v.length, v.slice(0, 4))
  assert.equal(total, 272)
  assert.equal(problems.size, 0)
  console.log(engine, total, 'dialog views passed')
} finally {
  await browser.close()
  fs.rmSync(dir, { recursive: true, force: true })
}
