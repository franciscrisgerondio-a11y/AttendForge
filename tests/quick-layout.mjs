import { chromium, firefox, webkit } from '@playwright/test'
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const n = process.argv[2] || 'chromium',
  b = await { chromium, firefox, webkit }[n].launch(
    n === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
  ),
  dir = mkdtempSync(tmpdir() + '/aflayout-')
try {
  const js = (
    await build({
      stdin: {
        contents: `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {QuickBoard} from './src/quick.jsx'
import {blank} from './src/quick-store.js'
import {participant,mark} from './src/quick-data.js'
import {initial} from './src/model.js'
import {presets,snapshot} from './src/themes.js'
import {catalog,buildLook} from './src/catalog.js'
import {applyPreset} from './src/theme-engine.js'
const root=createRoot(document.querySelector('#root')),base=blank()
const people=[participant({name:'Lopez, Ana Monica',id:'001'}),participant({name:'Maria Santos',id:'002'})]
const designs=[...presets.map(({id})=>applyPreset({...initial(),...base.design},id)), ...catalog.map(t=>buildLook({...initial(),...base.design},t))]
const docs=designs.map(d=>mark({...base,design:snapshot(d),people},people[0]))
window.looks=docs.length
window.render=(i,tab,mode)=>flushSync(()=>root.render(<QuickBoard key={i+'-'+tab+'-'+mode} start={tab} doc={{...docs[i],design:{...docs[i].design,mode}}} home={()=>{}} cloud={()=>{}} download={()=>{}} design={()=>{}} restore={()=>{}}/>))
`,
        loader: 'jsx',
        resolveDir: process.cwd(),
      },
      define: { 'process.env.NODE_ENV': '"production"' },
      bundle: true,
      write: false,
      minify: true,
    })
  ).outputFiles[0].text
  const css = readFileSync('AttendForge.html', 'utf8').split('<style>')[1].split('</style>')[0]
  const path = dir + '/test.html'
  writeFileSync(
    path,
    '<!doctype html><meta charset="utf-8"><style>' +
      css +
      '</style><div id="root"></div><script>' +
      js.replaceAll('</script', '<\\/script') +
      '</script>',
  )
  const p = await b.newPage({ offline: true, reducedMotion: 'reduce' }),
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(pathToFileURL(path).href)
  let count = 0
  for (const width of [320, 768, 1366]) {
    await p.setViewportSize({ width, height: 860 })
    const result = await p.evaluate(async () => {
      const bad = []
      for (const mode of ['Light', 'Dark'])
        for (let t = 0; t < 4; t++)
          for (let i = 0; i < window.looks; i++) {
            window.render(i, t, mode)
            await document.fonts.ready
            const root = document.querySelector('.quickBoard')
            if (
              !root ||
              !root.classList.contains(mode) ||
              getComputedStyle(root).colorScheme !== mode.toLowerCase() ||
              root.dataset.area !== ['Scanner', 'Students', 'Reports', 'Settings'][t]
            )
              throw Error('Wrong page')
            const clipped = [
              document.documentElement,
              root,
              ...root.querySelectorAll(
                'main,button,.btn,nav,.card,.quickHead,.quickPerson,form,.field,summary,.scanGrid',
              ),
            ].filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 3)
            if (clipped.length)
              bad.push([
                root.dataset.skin,
                mode,
                t,
                clipped
                  .map((el) => [
                    el.tagName,
                    el.className,
                    el.textContent.slice(0, 14),
                    el.scrollWidth,
                    el.clientWidth,
                  ])
                  .slice(-3),
              ])
            if (i % 8 === 0) await new Promise(requestAnimationFrame)
          }
      return bad
    })
    count += 8 * (await p.evaluate(() => window.looks))
    console.log(n, width, result.length, 'screens with issues', JSON.stringify(result.slice(0, 4)))
    errors.push(...result)
  }
  assert.deepEqual(errors.slice(0, 2), [])
  console.log(n, count, 'quick layout checks passed')
} finally {
  await b.close()
  rmSync(dir, { recursive: true, force: true })
}
