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
        "import {TrendChart} from './src/TrendChart.jsx'",
        "import {Tracker} from './src/tracker.jsx'",
        "import {digest} from './src/model.js'",
        "const root=createRoot(document.getElementById('root'))",
        "window.showChart=percentage=>root.render(<div className='track Dark' style={{width:280}}><TrendChart key={String(percentage)} percentage={percentage} label='Trend' points={Array.from({length:14},(_,i)=>['2026-12-'+(10+i),percentage?[null,0,100,50][i%4]:12345-i])}/></div>)",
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
    await p.evaluate((card) => (window.card = card), config.card)
    await p.getByText('Attendance trend').waitFor()

    for (const mode of ['Dark', 'Light']) {
      await p.evaluate((mode) => window.layout('Academy', mode), mode)
      for (const width of [390, 768, 1440]) {
        await p.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        const chart = p.locator('.trendPlot').first()
        await chart.scrollIntoViewIfNeeded()
        await p.waitForTimeout(350)
        const path = '../Releases/QA/' + (process.env.V || '4.0.3') + '/' + mode
        await chart
          .locator('xpath=ancestor::div[contains(@class,"card")][1]')
          .screenshot({ path: path + 'Trend' + width + '.png' })
        assert.deepEqual(await chart.locator('.trendTick').allTextContents(), [
          '0%',
          '25%',
          '50%',
          '75%',
          '100%',
        ])
        assert.ok(
          await chart.evaluate(
            (el) =>
              el.scrollHeight <= el.clientHeight &&
              el.scrollWidth <= el.clientWidth + 1 &&
              getComputedStyle(el).overflow === 'visible',
          ),
        )
        await p.keyboard.press('Control+k')
        const dialog = p.locator('.finderDialog[open]')
        await dialog.waitFor()
        await p.waitForTimeout(350)
        const field = dialog.locator('input')
        const y = (await field.boundingBox()).y
        await field.press('ArrowUp')
        await p.waitForTimeout(300)
        await dialog.screenshot({ path: path + 'Search' + width + '.png' })
        assert.ok(
          await dialog
            .locator('.searchResults')
            .evaluate((el) => el.scrollTop > 0 && document.activeElement === el.lastElementChild),
        )
        assert.equal((await field.boundingBox()).y, y)
        assert.ok(
          await dialog.evaluate((el) => el.scrollTop === 0 && el.scrollHeight <= el.clientHeight + 1),
        )
        await field.fill('overview')
        assert.equal(await dialog.locator('.searchResults').evaluate((el) => el.scrollTop), 0)
        await field.fill('')
        await p.keyboard.press('Escape')
        await dialog.waitFor({ state: 'hidden' })
      }
    }
    console.log('Trend and scrolled search passed at 390, 768 and 1440 in both modes')
    await p.setViewportSize({ width: 1440, height: 900 })
    await click('Members')
    for (const tone of ['Dark', 'Light']) {
      await p.evaluate(
        (mode) =>
          window.layout('Academy', mode, { card: { ...window.card, landscape: mode === 'Light' } }),
        tone,
      )
      for (const width of [390, 768, 1440]) {
        await p.setViewportSize({ width, height: 900 })
        const tools = p.locator('.memberTools')
        await tools.waitFor()
        const heights = await tools.evaluate((el) =>
          Array.from(el.children)
            .filter((x) => x.offsetHeight)
            .map((x) => [x.innerText.trim(), x.offsetHeight]),
        )
        assert.ok(
          heights.every((x) => x[1] === 48),
          JSON.stringify(heights),
        )
        if (process.env.V)
          await tools.screenshot({
            path: '../Releases/QA/' + process.env.V + '/' + tone + 'Members' + width + '.png',
          })
      }
      await p.locator('tr').filter({ hasText: 'S-106' }).getByRole('button', { name: 'QR' }).click()
      await p.locator('.memberPass .pass').waitFor()
      for (const width of [390, 768, 1440]) {
        await p.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        await p.waitForTimeout(250)
        await p.screenshot({
          path: '../Releases/QA/' + (process.env.V || '4.0.2') + '/' + tone + 'QR' + width + '.png',
        })
        assert.ok(
          await p.locator('.memberPass').evaluate((el) => {
            const a = el.getBoundingClientRect(),
              b = el.querySelector('.pass').getBoundingClientRect()
            return (
              el.scrollWidth <= el.clientWidth + 1 &&
              Math.abs(a.left + a.width / 2 - b.left - b.width / 2) < 2 &&
              a.width < 440
            )
          }),
        )
        const a = await new AxeBuilder({ page: p })
          .include('.memberPass')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze()
        assert.equal(a.violations.length, 0, JSON.stringify(a.violations.map((x) => x.id)))
        if (a.violations.length)
          console.log(
            JSON.stringify(
              a.violations.map((x) => [x.id, x.nodes[0].target, x.nodes[0].failureSummary]),
            ),
          )
      }
      const download = p.waitForEvent('download')
      await p.evaluate(() => {
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async (data) => {
            if (data.files.length === 1)
              window.sharedQR = await new Promise((resolve) => {
                const reader = new FileReader()
                reader.onload = () => resolve(reader.result)
                reader.readAsDataURL(data.files[0])
              })
          },
        })
        window.sharedQR = null
      })
      await click('Share QR')
      await p.waitForFunction(() => window.sharedQR)
      assert.equal(
        await p.evaluate(() => window.sharedQR),
        await p.locator('.memberPass .idbody img').getAttribute('src'),
      )
      await click('Save PNG')
      assert.equal((await download).suggestedFilename(), 'Member.png')
      await p.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }))
      const fallback = p.waitForEvent('download')
      await click('Share QR')
      const png = await fallback
      assert.equal(png.suggestedFilename(), 'Member-QR.png')
      assert.equal(readFileSync(await png.path()).toString('base64'), await p.evaluate(() => window.sharedQR.split(',')[1]))
      await click('Close')
      await click('Print cards')
      await p.locator('dialog.wide .pass').first().waitFor()
      assert.equal(await p.locator('dialog.wide .pass').count(), 20)
      await p.screenshot({
        path: '../Releases/QA/' + (process.env.V || '4.0.2') + '/' + tone + 'Batch.png',
      })
      const batch = p.locator('dialog.wide')
      await batch.evaluate((el) => (el.scrollTop = 150))
      await p.waitForTimeout(300)
      assert.ok(
        await batch.evaluate((el) => {
          const heading = el.querySelector('.modalhead')
          return (
            el.scrollTop > 0 &&
            Math.abs(
              heading.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientTop,
            ) < 2
          )
        }),
      )
      await click('Close')
    }
    await p.setViewportSize({ width: 320, height: 640 })
    for (const percentage of [true, false]) {
      await p.evaluate((percentage) => window.showChart(percentage), percentage)
      const chart = p.locator('.trendPlot')
      await p.waitForTimeout(250)
      const ticks = await chart.locator('.trendTick').allTextContents()
      assert.deepEqual(
        ticks,
        percentage ? ['0%', '25%', '50%', '75%', '100%'] : ['0', '5000', '10000', '15000'],
      )
      const seen = new Set()
      for (let i = 0; i < 14; i++) {
        for (const date of await chart.locator('time').allTextContents()) seen.add(date)
        assert.ok(
          await chart.evaluate(
            (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight,
          ),
        )
        if (await p.getByLabel('Earlier dates').isDisabled()) break
        await click('Earlier dates')
      }
      assert.equal(seen.size, 14)
      if (percentage)
        assert.deepEqual(
          await chart
            .locator('div > small:first-child')
            .allTextContents()
            .then((a) => a.slice(0, 3)),
          ['—', '0%', '100%'],
        )
      await click('Later dates')
      assert.deepEqual(await chart.locator('.trendTick').allTextContents(), ticks)
    }
    console.log('Paged percentages, missing values, zero, and large scan counts passed')
    assert.deepEqual(errors, [])
    console.log('Single QR centering, PNG download and batch grid passed in light and dark.')
  }
} finally {
  await browser.close()
  srv.close()
}
