import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { catalog, buildLook } from '../src/catalog.js'
import { initial } from '../src/model.js'
import { compile } from '../src/theme-engine.js'
import { defaultStudio } from '../src/themes.js'
const app = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: 'jsx',
    contents: `
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import {flushSync} from 'react-dom'
 import {PassView} from './src/pass-portal.jsx'
 import {brandStyle} from './src/tracker.jsx'
 import {renderCode} from './src/qr-render.js'
 const root=createRoot(document.querySelector('#root'))
 const member={name:'Alex Li',id:'S-002',g:'Gold',url:renderCode('sample')}
 window.view=p=>flushSync(()=>root.render(<PassView {...{member,p,brandStyle}} email="member@example.org" message="Welcome, {{FirstName}}!" />))
`,
  },
  loader: { '.wasm': 'binary' },
  write: false,
  bundle: true,
})
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const page = await b.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setContent('<html lang="en"><title>Pass</title><body><div id="root"></div></body></html>')
  await page.addStyleTag({ path: 'operator/site/app.css' })
  await page.addScriptTag({ content: app.outputFiles[0].text })
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  assert.equal(catalog.length, 120)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    for (const [i, t] of catalog.entries())
      for (const mode of ['Light', 'Dark']) {
        const p = { ...buildLook({ ...initial(), studio: defaultStudio() }, t), mode }
        p.appearance = compile(p)
        const issues = await page.evaluate(
          async ({ p, audit }) => {
            window.view(p)
            const badge = document.querySelector('.pass .idbody img')
            const issues = []
            if (
              document.documentElement.scrollWidth > innerWidth ||
              !badge ||
              badge.offsetWidth < 95 ||
              !document.body.innerText.includes('Welcome, Alex!')
            )
              issues.push('pass layout')
            if (audit)
              for (const v of (
                await axe.run(document, {
                  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
                })
              ).violations)
                issues.push([v.id, v.nodes[0].target])
            return issues
          },
          { p, audit: width === 390 && i % 10 === 0 },
        )
        if (issues.length) errors.push([width, t.name, mode, issues])
      }
  }
  assert.deepEqual(errors.slice(0, 5), [])
  console.log('120 portal templates × two modes × desktop and phone passed, with 24 axe samples.')
} finally {
  await b.close()
}
