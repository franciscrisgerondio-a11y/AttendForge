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
  await p.evaluate(() => view(-1, 'Light'))
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  assert.equal(
    await p
      .locator('.passFace > svg')
      .first()
      .evaluate((el) => el.clientWidth),
    230,
  )
  for (const width of [390, 768, 1440]) {
    await p.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 })
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    for (const i of [0, 1, 2, 3, 2, 1, 0]) {
      await p
        .locator('.storyText article')
        .nth(i)
        .evaluate((el) => {
          const r = el.getBoundingClientRect()
          window.scrollBy(0, r.top + r.height / 2 - innerHeight * (innerWidth <= 760 ? 0.69 : 0.5))
        })
      await p.waitForTimeout(650)
      assert.equal(
        await p.innerText('.storyStage strong'),
        ['50 members', '1 pending', '48 of 50', 'Design Studio'][i],
        width + ' step ' + i,
      )
      await p.screenshot({ path: '../Releases/QA/' + v + '/Stage' + i + '-' + width + '.png' })
    }
    await p.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await p.locator('.inlineProof:visible').count(), 4)
    await p.evaluate(() => window.scrollTo(0, 0))
  }
  assert.deepEqual(errors, [])
  console.log('Scroll progression, reverse, static chapters passed at all three widths')
} finally {
  await b.close()
}
