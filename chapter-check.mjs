import { chromium, firefox, webkit } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const name = process.argv[3] || 'chromium'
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
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 844 })
    await click('Cobalt')
    assert.equal(
      await p
        .locator('.sessionStory')
        .evaluate((e) => getComputedStyle(e).getPropertyValue('--deep').trim()),
      '#163875',
    )
    await p.locator('.storyHeading .storyLinks button').last().focus()
    await p.keyboard.press('Enter')
    await p.waitForFunction(
      () => document.activeElement === document.querySelectorAll('.storyText article')[3],
    )
    await p.locator('.storyEnd button').click()
    assert.equal(
      await p
        .locator('.afActions button')
        .first()
        .evaluate((el) => el === document.activeElement),
      true,
    )
    await p.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
  assert.deepEqual(errors, [])
  console.log(
    'Palette handoff, keyboard chapter focus, sign-in focus return and reduced layouts passed at four widths.',
  )
} finally {
  await b.close()
}
