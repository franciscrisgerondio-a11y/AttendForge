import QRCode from 'qrcode'
import { mobile, access } from './interaction.mjs'
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { chromium, firefox, webkit } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { layouts } from '../src/model.js'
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
        "const api=async b=>{if(b.action==='scan' && window.reads){window.reads.push(b.value);await new Promise(resolve=>setTimeout(resolve,550))}const r=await sim(b); if(b.action==='prepare')r.tokens=await Promise.all(r.tokens.map(digest));return r};",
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
const designEngine =
  process.env.DESIGN_ENGINE ||
  (process.argv.includes('--skins')
    ? process.argv[process.argv.indexOf('--skins') + 1] || 'chromium'
    : null)
if (designEngine) assert.ok(['chromium', 'firefox', 'webkit'].includes(designEngine))
const browser =
  designEngine === 'firefox'
    ? await firefox.launch()
    : designEngine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const matrixEngine =
    process.env.UI_ENGINE ||
    (process.argv.includes('--responsive')
      ? process.argv[process.argv.indexOf('--responsive') + 1] || 'chromium'
      : null)
  if (process.env.EXPANDED_UI) {
    const { expandedUI } = await import('./expanded-ui.mjs')
    await expandedUI(origin, browser, designEngine || 'chromium')
  } else if (designEngine) {
    const { skins } = await import('./skins.mjs')
    await skins(origin, browser, designEngine, config)
  } else if (matrixEngine) {
    const { responsive } = await import('./responsive.mjs')
    await responsive(origin, browser, matrixEngine)
  }
  if (!designEngine && (!matrixEngine || process.env.EXTENDED_UI)) {
    if (process.env.EXTENDED_UI) {
      await mobile(origin, browser)
      await access(origin, browser)
    }
    const ctx = await browser.newContext()
    await ctx.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(origin + '/')
        ? route.continue()
        : route.abort(),
    )
    const p = await ctx.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(8000)
    const click = (label) => p.getByRole('button', { name: label, exact: true }).first().click()
    const pass = 'local test passphrase'
    const vault = async (page) => {
      await page.getByLabel('Offline passphrase').fill(pass)
      await page.getByRole('button', { name: 'Unlock' }).click()
    }
    await p.goto(origin)
    await p.getByText('Sign in with Google').waitFor()
    await p.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await p.goto(origin + '/lab')
    await p.getByText('Attendance trend').waitFor()
    for (const width of [1280, 390, 320]) {
      await p.setViewportSize({ width, height: 844 })
      for (const [i, layout] of layouts.entries()) {
        await p.evaluate(([name, dark]) => window.layout(name, dark ? 'Dark' : 'Light'), [layout, i % 2])
        await p.locator('.track.' + layout.replaceAll(' ', '_')).waitFor()
        assert.ok(
          await p.evaluate(() => document.body.scrollWidth <= innerWidth),
          layout + ' width ' + width,
        )
      }
    }
    console.log('Ten layouts fit three viewports.')
    await p.setViewportSize({ width: 1240, height: 860 })
    await p.evaluate(() => window.layout('Academy', 'Light'))
    await p.locator('.track.Academy').waitFor()
    for (const page of [
      'Overview',
      'Members',
      'Scanner',
      'Sessions',
      'Reports',
      'Team',
      'Activity',
      'Health',
      'Settings',
    ]) {
      await click(page)
      await p.getByRole('heading', { name: page, exact: true }).first().waitFor()
      const result = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      for (const v of result.violations)
        errors.push(page + ' ' + v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].failureSummary)
    }
    for (const width of [390, 768, 1440]) {
      await p.setViewportSize({ width, height: 900 })
      const heights = await p
        .locator(
          '.trackerTools > :is(select,.toolTour,.toolSearch),.trackerTools > .toolInbox > summary',
        )
        .evaluateAll((items) => items.map((el) => el.getBoundingClientRect().height))
      console.log(width, heights)
      assert.equal(heights.length, 4)
      assert.equal(new Set(heights).size, 1)
      if (width === 1440 && process.env.HEADER_SHOT)
        await p.locator('.trackerTools').screenshot({ path: process.env.HEADER_SHOT })
    }
    await click('Members')
    async function card(id) {
      await p.locator('tr').filter({ hasText: id }).getByRole('button', { name: 'QR' }).click()
      const url = await p.locator('.cards .idbody>img').getAttribute('src')
      await click('Close')
      return url
    }
    const first = await card('S-118'),
      second = await card('S-119')
    const invalid = await QRCode.toDataURL('not-a-member', { width: 480 })
    await p.locator('tr').filter({ hasText: 'S-120' }).getByRole('button', { name: 'QR' }).click()
    const png = await p.locator('.cards .idbody>img').getAttribute('src')
    await click('Close')
    await click('Scanner')
    const respond = (d) => d.accept(d.type() === 'prompt' ? pass : undefined)

    await p.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = c.height = 480
      const qr = new Image()
      window.showCard = async (src) => {
        qr.src = src
        await qr.decode()
      }
      window.opens = 0
      window.reads = []
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: async () => {
          window.opens++
          window.synthetic = c.captureStream(12)
          window.pump = setInterval(() => c.getContext('2d').drawImage(qr, 0, 0, 480, 480), 75)
          return window.synthetic
        },
      })
    })
    const showCard = (src) => p.evaluate((src) => window.showCard(src), src)
    await showCard(first)
    await click('Start camera')
    await p.waitForFunction(() => window.reads.length === 1)
    await showCard(invalid)
    await p.waitForFunction(() => window.reads.length === 2)
    await showCard(await p.evaluate(() => {
      const c = document.createElement('canvas')
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
      return c.toDataURL()
    }))
    await p.waitForTimeout(450)
    await showCard(invalid)
    await p.waitForFunction(() => window.reads.length === 3)
    await p.waitForTimeout(800)
    assert.deepEqual(await p.evaluate(() => window.reads.slice(1)), ['not-a-member', 'not-a-member'])
    await p.evaluate(() => document.querySelector('.captureDesk video').pause())
    await showCard(second)
    await p.waitForFunction(() => window.reads.length === 4)
    await p.waitForTimeout(1100)
    assert.equal(await p.evaluate(() => window.reads.length), 4)
    assert.equal(await p.evaluate(() => window.opens), 1)
    assert.equal(await p.evaluate(() => window.reads[1]), 'not-a-member')
    assert.notEqual(await p.evaluate(() => window.reads[0]), await p.evaluate(() => window.reads[3]))
    await click('Stop camera')
    await p.evaluate(() => clearInterval(window.pump))
    console.log(
      'One live camera handled consecutive scans across delayed saves, a rejected QR and playback interruption.',
    )
    await click('Prepare offline session')
    await p.locator('.afAsk input').fill(pass)
    await click('Continue')
    await click('Got it')
    await p.waitForFunction(() => !document.querySelector('[aria-label="Refresh data"]').disabled)
    await click('Open offline scanner')
    await vault(p)
    await p.getByText(/0 pending/).waitFor()
    await ctx.setOffline(true)
    await showCard(invalid)
    await click('Start camera')
    await p.getByText('Unrecognized QR').waitFor()
    await showCard(png)
    await p.getByText(/1 pending/).waitFor()
    await showCard(invalid)
    await p.getByText('Unrecognized QR').waitFor()
    await showCard(png)
    await p.getByText('Already queued.').waitFor()
    assert.equal(await p.evaluate(() => window.opens), 2)
    await click('Stop camera')
    await p.waitForFunction(() => window.synthetic.getTracks().every((t) => t.readyState === 'ended'))
    await p.evaluate(() => clearInterval(window.pump))
    await click('Lock & return')
    const cold = await ctx.newPage()
    await cold.goto(origin + '/')
    await vault(cold)
    await cold.getByText(/1 pending/).waitFor()
    await cold.close()
    await ctx.setOffline(false)
    await click('Open offline scanner')
    await vault(p)
    await p.getByText('All scans synchronized.').waitFor()
    await p.getByText(/0 pending/).waitFor()
    await click('Clear local session')
    await click('Confirm')
    await click('Reports')
    await p.getByLabel('Search', { exact: true }).fill('Sarah Choi')
    await p.locator('tr').filter({ hasText: 'Sarah Choi' }).first().waitFor()
    assert.equal(await p.locator('tr').filter({ hasText: 'Sarah Choi' }).count(), 7)
    assert.equal(
      await p.locator('tr').filter({ hasText: 'Sarah Choi' }).filter({ hasText: 'Pending' }).count(),
      0,
    )
    console.log(
      'Generated PWA cold launch, simulated camera, encrypted queue recovery and reconnect passed.',
    )
    assert.deepEqual(errors, [])
    console.log('Nine tracker accessibility samples passed.')
  }
} finally {
  await browser.close()
  srv.closeAllConnections()
  srv.close()
}
