import { chromium, firefox, webkit } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const name = process.argv[2] || 'chromium'
const b = await { chromium, webkit, firefox }[name].launch(
  name === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
const fixture = (
  await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'jsx',
      contents: `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {Workspace} from './src/workspace.jsx'
const root=createRoot(document.getElementById('root'))
const all=[{title:'School of Education and Social Sciences',owner:true,tid:'1',slug:'sample-class'},{title:'Community tutoring',tid:'2',owner:false}]
window.view=(n,mode)=>{localStorage.setItem('af-color-workspace',mode);flushSync(()=>root.render(<Workspace key={n+mode} user={n<0?null:{email:'admin@example.org'}} ready account={{used:n,limit:3,allowed:true,items:n>0?all:[]}}/>))}
`,
    },
    define: { 'process.env.NODE_ENV': '"production"' },
    write: false,
    bundle: true,
  })
).outputFiles[0].text
const ctx = await b.newContext({ reducedMotion: 'no-preference' })
const p = await ctx.newPage()
p.setDefaultTimeout(6000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const v = process.env.V
try {
  await p.route('http://localhost/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>AttendForge</title><div id="root"></div></html>',
    }),
  )
  await p.goto('http://localhost/')
  await p.addStyleTag({ content: readFileSync('operator/site/app.css', 'utf8') })
  await p.addScriptTag({ content: fixture })
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.clock.install({ time: new Date('2026-02-01T12:00:00Z') })
  await p.clock.pauseAt(new Date('2026-02-01T12:00:01Z'))
  await p.evaluate(() => view(-1, 'Light'))
  await p.evaluate(() => document.fonts.ready)
  await p.clock.runFor(60)
  const targets = await p.evaluate(() =>
    Array.from(
      document.querySelectorAll('.storyText article'),
      (el) => el.getBoundingClientRect().top + el.offsetHeight / 2 - innerHeight / 2,
    ),
  )
  const keys = [
    [0, 0],
    [12, 0],
    [14, targets[0]],
    [15, targets[0]],
    [16.5, targets[1]],
    [17.6, targets[1]],
    [19, targets[2]],
    [20.2, targets[2]],
    [21.8, targets[3]],
    [24, targets[3]],
  ]
  for (let i = 0; i < 600; i++) {
    const t = i / 25
    let k = 1
    while (keys[k][0] < t) k++
    const [a, y] = keys[k - 1],
      [z, end] = keys[k]
    const pos = y + (end - y) * (0.5 - 0.5 * Math.cos((Math.PI * (t - a)) / (z - a)))
    await p.evaluate((pos) => window.scrollTo(0, pos), pos)
    await p.clock.runFor(40)
    await p.evaluate(
      (t) => {
        for (const a of document.getAnimations()) {
          if (a.animationName?.startsWith('summit')) {
            a.pause()
            a.currentTime = t
          } else if (a.animationName) {
            if (a._birth == null) {
              a._birth = t
              a.pause()
            }
            a.currentTime = t - a._birth
          }
        }
      },
      i * 40 + 100,
    )
    await p.screenshot({
      type: 'jpeg',
      quality: 94,
      path: '/tmp/attFrames4/' + String(i).padStart(4, '0') + '.jpg',
      timeout: 15000,
    })
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
