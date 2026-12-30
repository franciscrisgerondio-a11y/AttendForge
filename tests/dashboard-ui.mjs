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
const faults = new Set()
let count = 0
try {
  const context = await b.newContext({ reducedMotion: 'reduce' }),
    p = await context.newPage()
  p.on('pageerror', (e) => faults.add(e.message))
  await p.route('http://localhost/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>My trackers</title><meta name="viewport" content="width=device-width"><div id="root"></div>',
    }),
  )
  await p.goto('http://localhost/')
  await p.addStyleTag({ content: readFileSync('operator/site/app.css', 'utf8') })
  await p.addScriptTag({ content: fixture })
  for (const mode of ['Dark', 'Light'])
    for (const n of [0, 1, 3, -1]) {
      await p.evaluate(([n, m]) => window.view(n, m), [n, mode])
      for (const width of [1280, 320, 360, 390, 600, 660, 720, 750, 751, 768, 820, 1024, 1440]) {
        await p.setViewportSize({ width, height: 880 })
        const errors = await p.evaluate(async () => {
          await document.fonts.ready
          const issues = []
          for (const el of document.querySelectorAll('.afShelf > *'))
            if (
              el.clientHeight < 42 ||
              el.clientWidth < 42 ||
              getComputedStyle(el).whiteSpace !== 'nowrap' ||
              el.getBoundingClientRect().top > 25
            )
              issues.push('header sizing ' + el.className)
          for (const el of [
            document.documentElement,
            ...document.querySelectorAll(
              '.afShelf,.afTools,.afTools label,.afFilter,.afHero,.afMeter,.afExtras,.projectTile,.afEmpty,button,a,main,header,footer',
            ),
          ]) {
            if (el.clientWidth && el.scrollWidth > el.clientWidth + 1)
              issues.push(
                (el.className || el.tagName) + ' overflow ' + el.scrollWidth + '/' + el.clientWidth,
              )
          }
          const box = document.querySelector('.afFilter')
          if (box) {
            const outer = box.getBoundingClientRect(),
              cs = getComputedStyle(box)
            if (parseFloat(cs.borderRadius) < 12) issues.push('square filter tray')
            for (const btn of box.children) {
              const r = btn.getBoundingClientRect()
              if (
                Math.min(r.x - outer.x, r.y - outer.y, outer.right - r.right, outer.bottom - r.bottom) <
                3
              )
                issues.push('pill outside safe inset')
              if (r.height < 44) issues.push('small target')
            }
            const search = document.querySelector('.afTools input')
            if (getComputedStyle(search).backgroundColor !== 'rgba(0, 0, 0, 0)')
              issues.push('opaque inner search field')
          }
          return issues
        })
        for (const e of errors) faults.add([mode, n, width, e].join(' '))
        count++
        if ([1280, 320].includes(width) && n !== 3 && name === 'chromium') {
          await p.screenshot({
            path: '/tmp/' + (process.env.BEFORE ? 'before' : 'after') + mode + n + '-' + width + '.png',
          })
          if (!process.env.BEFORE) {
            const result = await new AxeBuilder({ page: p })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
              .analyze()
            for (const v of result.violations)
              faults.add([mode, n, width, v.id, v.nodes[0].target, v.nodes[0].failureSummary].join(' '))
          }
        }
        if (n === 1 && [320, 768, 1280].includes(width) && !process.env.BEFORE) {
          const search = p.getByRole('searchbox', { name: 'Find tracker' })
          await search.fill('tutoring')
          assert.equal(await p.locator('.projectTile').count(), 1)
          assert.ok(
            await p
              .locator('.afTools label')
              .evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth) >= 2),
          )
          await search.fill('')
          const joined = p.getByRole('button', { name: 'Joined', exact: true })
          await joined.hover()
          const color = (el) => getComputedStyle(el).backgroundColor
          assert.notEqual(
            await joined.evaluate(color),
            await p.locator('.afFilter [aria-pressed=true]').evaluate(color),
          )
          await joined.focus()
          await p.keyboard.press('Enter')
          assert.equal(await joined.getAttribute('aria-pressed'), 'true')
          assert.equal(await p.locator('.projectTile').count(), 1)
          await p.keyboard.press('Shift+Tab')
          assert.ok(
            await p
              .locator('.afFilter :focus')
              .evaluate((el) => parseFloat(getComputedStyle(el).outlineOffset) <= -2),
          )
          await p.getByRole('button', { name: 'All', exact: true }).click()
          await p.mouse.move(0, 0)
        }
        if (process.env.BEFORE) break
      }
      if (n === 1)
        for (const tab of ['Owned', 'Joined', 'All']) {
          const btn = p.getByRole('button', { name: tab, exact: true })
          await btn.click()
          assert.equal(await btn.getAttribute('aria-pressed'), 'true')
          assert.equal(await p.locator('.projectTile').count(), tab === 'All' ? 2 : 1)
        }
      if (process.env.BEFORE) break
    }
  console.log(name, count, 'dashboard screens', faults.size, 'issues', Array.from(faults).slice(0, 16))
  assert.equal(faults.size, 0)
} finally {
  await b.close()
}
