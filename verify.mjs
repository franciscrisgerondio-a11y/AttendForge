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
const ctx = await b.newContext({ reducedMotion: 'reduce' })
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
  for (const n of [-1, 1])
    for (const width of [390, 768, 1440, 320]) {
      await p.setViewportSize({ width, height: width === 768 ? 1024 : width === 1440 ? 900 : 844 })
      await p.evaluate((n) => view(n, 'Light'), n)
      await p.evaluate(() => document.fonts.ready)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
      if (width !== 320)
        await p.screenshot({
          path: '../Releases/QA/' + v + '/' + (n < 0 ? 'Home' : 'Workspace') + width + '.png',
        })
      if (width === 390) {
        const a = await new AxeBuilder({ page: p })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
        assert.deepEqual(
          a.violations.map((x) => [x.id, x.nodes[0].target, x.nodes[0].failureSummary]),
          [],
        )
      }
    }
  await p.goto('file://' + process.cwd() + '/AttendForge.html#advanced')
  await p.getByText('Attendance trend').first().waitFor({ state: 'attached' })
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  console.log('Chromium workspace, home and builder passed at 320/390/768/1440. Mobile axe passed.')
} finally {
  await b.close()
}
