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
let count=0
window.demo=(mode,uid)=>{
 const items=['Robotics Club','Grade 12 • STEM','Faculty meetings','Campus volunteers','Science fair','Sailing Club'].map((title,i)=>({tid:String(i+1),slug:'group-'+(i+1),title,owner:![2,4].includes(i),brand:['#16547e','#006856','#8b4435','#993867','#644080','#16547e'][i]}))
 const key='af-library/'+uid
 if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({pins:['1','2','3'],recent:['2'],scene:mode==='Dark'?'Night':'Morning'}))
 else if(uid==='francis'&&count===1)localStorage.setItem(key,JSON.stringify({pins:['1','2','3'],recent:['2'],scene:'Night'}))
 localStorage.setItem('af-color-workspace',mode)
 flushSync(()=>root.render(<Workspace key={++count} user={{uid,email:'demo@example.org',displayName:uid==='francis'?'Francis G':'Maria S'}} ready account={{used:4,limit:5,allowed:true,items}}/>))
}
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
  if (process.env.HORIZON) {
    await p.clock.setFixedTime(new Date(2026, 11, 22, 8, 30))
    const button = (name) => p.getByRole('button', { name, exact: true })
    const path = '../Releases/QA/' + v + '/'
    for (const mode of ['Light', 'Dark']) {
      await p.clock.setFixedTime(new Date(2026, 11, 22, mode === 'Dark' ? 20 : 8, 30))
      await p.evaluate((mode) => demo(mode, 'francis'), mode)
      for (const width of [1440, 768, 390, 320]) {
        await p.setViewportSize({ width, height: width === 1440 ? 940 : width === 768 ? 1024 : 844 })
        await p.evaluate(() => document.fonts.ready)
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
        assert.equal(
          await p.locator('.afHorizon').evaluate((e) => e.getAnimations({ subtree: true }).length),
          0,
        )
        await p.screenshot({ path: path + 'Personal' + mode + width + '.png' })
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
    }
    await p.setViewportSize({ width: 390, height: 844 })
    await button('Next pin').click()
    await p.locator('.afTicket').getByText('Grade 12 • STEM').waitFor()
    await p.locator('.afTicket').press('ArrowLeft')
    await p.locator('.afTicket').getByText('Robotics Club').waitFor()
    await p.locator('.afFan').evaluate((el) => {
      for (const [type, x] of [
        ['touchstart', 220],
        ['touchend', 32],
      ]) {
        const t = new Touch({ identifier: 2, target: el, clientX: x, clientY: 160 })
        el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: [t], changedTouches: [t] }))
      }
    })
    await p.locator('.afTicket').getByText('Grade 12 • STEM').waitFor()
    await button('Pin Grade 12 • STEM').click()
    await p.locator('.afTicket').getByText('Robotics Club').waitFor()
    await button('Personalize workspace').click()
    await p.getByLabel('Preferred name').fill('Alex')
    await p.getByLabel('Landscape').selectOption('Sunset')
    await p.getByLabel('Profile picture').setInputFiles(path + 'PersonalLight390.png')
    await p.locator('dialog img').waitFor()
    await button('Save preferences').click()
    await p.locator('.afHorizon.Sunset h1').getByText('Alex.').waitFor()
    await p.evaluate(() => demo('Light', 'francis'))
    await p.locator('.afProfile img').waitFor()
    await p.locator('.afHorizon.Sunset').waitFor()
    await button('Personalize workspace').click()
    await p.getByLabel('Compact workspace').check()
    await button('Save preferences').click()
    await p.locator('.afHorizon.condensed').waitFor()
    assert.equal(await p.locator('.afTicket').count(), 0)
    await p.clock.setFixedTime(new Date(2026, 11, 22, 8, 30))
    await p.evaluate(() => demo('Light', 'other'))
    assert.equal(await p.locator('.afProfile img').count(), 0)
    await p.locator('.afHorizon.Morning h1').getByText('Maria.').waitFor()
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await p.waitForFunction(
      () => document.querySelector('.afHorizon').getAnimations({ subtree: true }).length > 0,
    )
    await button('Pause motion').click()
    await p.waitForFunction(
      () => !document.querySelector('.afHorizon').getAnimations({ subtree: true }).length,
    )
    await button('Play motion').click()
    await p.evaluate(() => scrollTo(0, 280))
    await p.waitForFunction(
      () => parseFloat(document.querySelector('.afHorizon').style.getPropertyValue('--ridgeY')) > 0,
    )
    await p.locator('.afResume').click()
    assert.equal(await p.evaluate(() => location.hash), '#t=group-2')
    console.log(
      'PASS Horizon themes, motion, pins, swipes, keyboard, profile, compact, isolation, resume and axe',
    )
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
