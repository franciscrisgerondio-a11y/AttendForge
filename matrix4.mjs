import { mobile, access } from './tests/interaction.mjs'
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { chromium, firefox, webkit } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { layouts, colors } from './src/model.js'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
const zip = await JSZip.loadAsync(readFileSync(process.env.AF_ZIP || 'smoke.zip'))
const headers = Object.fromEntries(
  JSON.parse(await zip.file('firebase.json').async('text')).hosting.headers[0].headers.map((x) => [
    x.key,
    x.value,
  ]),
)
const config = JSON.parse(await zip.file('private/project.attendforge').async('text'))
const service = {
  projectId: 'demo-test',
  appId: '1:111:web:abc',
  apiKey: 'local-fixture-only',
  authDomain: '127.0.0.1',
  endpoint: 'http://127.0.0.1',
}
const lab = (
  await build({
    stdin: {
      contents: [
        "import React from 'react'",
        "import {flushSync} from 'react-dom'",
        "import {createRoot} from 'react-dom/client'",
        "import {simulate} from './src/preview.js'",
        "import {Tracker} from './src/tracker.jsx'",
        "import {digest} from './src/model.js'",
        "const root=createRoot(document.getElementById('root'))",
        "async function start(){const p=await fetch('/fixture').then(r=>r.json()); const sim=await simulate(p,'owner');",
        "const api=async b=>{const r=await sim(b); if(b.action==='prepare')r.tokens=await Promise.all(r.tokens.map(digest));return r};",
        "window.layout=(layout,mode,changes={})=>flushSync(()=>root.render(<Tracker p={{...p,layout,mode,nav:'Automatic',...changes}} api={api} logout={()=>{}}/>)); window.layout(p.layout,'Light')}",
        'start()',
      ].join('\n'),
      loader: 'jsx',
      resolveDir: process.cwd(),
    },
    write: false,
    loader: { '.wasm': 'binary' },
    bundle: true,
    minify: true,
  })
).outputFiles[0].contents
const mime = {
  html: 'text/html',
  js: 'application/javascript',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  css: 'text/css',
  png: 'image/png',
}
const srv = createServer(async (req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url
  const send = (type, bytes, extra = {}) => {
    res.writeHead(200, { 'Content-Type': mime[type] + '; charset=utf-8', ...extra })
    res.end(bytes)
  }
  if (path === '/fixture') return send('json', JSON.stringify(config))
  if (path === '/lab')
    return send(
      'html',
      '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Local fixture</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/lab.js"></script></html>',
    )
  if (path === '/lab.js') return send('js', lab)
  if (path === '/service.json') return send('json', JSON.stringify(service), headers)
  if (path === '/app.css') return send('css', readFileSync('operator/site/app.css'))
  const entry = zip.file('dist' + path)
  if (!entry) {
    res.writeHead(404)
    res.end()
    return
  }
  send(path.split('.').at(-1), await entry.async('nodebuffer'), headers)
})
srv.listen(0, '127.0.0.1')
await once(srv, 'listening')
const origin = 'http://127.0.0.1:' + srv.address().port
import { catalog, buildLook } from './src/catalog.js'
import { compile } from './src/theme-engine.js'
import { defaultStudio } from './src/themes.js'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const ctx = await b.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto(origin + '/lab')
  await page.getByText('Attendance trend').waitFor()
  let n = 0
  for (const [i, t] of catalog.entries()) {
    const design = buildLook(
      {
        ...config,
        logo: '',
        banner: '',
        brand: colors[0],
        school: 'Summit Club',
        title: 'Morning session',
        studio: defaultStudio(),
      },
      t,
    )
    design.appearance = compile(design)
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const problem = await page.evaluate(async (d) => {
        window.layout(d.layout, d.mode, d)
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const main = document.querySelector('.track main')
        return (
          !main ||
          document.documentElement.scrollWidth > innerWidth + 2 ||
          !document.querySelector('.chart')
        )
      }, design)
      if (problem) issues.push([t.name, width])
      if (width === 1440)
        await page.screenshot({ type: 'jpeg', quality: 78, path: '/tmp/atlas/' + t.id + '.jpg' })
      n++
      if (width === 390 && i % 6 === 0) {
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
        for (const v of axe.violations)
          issues.push([t.name, v.id, v.nodes[0].target, v.nodes[0].failureSummary])
      }
    }
  }
  console.log(n, JSON.stringify(issues))
  assert.equal(issues.length, 0)
} finally {
  await b.close()
  srv.close()
}
