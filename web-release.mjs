import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import JSZip from 'jszip'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const builder = 'AttendForge.html',
  quick = 'Attendance-Quick-2.3.2.html',
  archive = 'AttendForge-2.3.2-Web.zip'
let server
try {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 805 },
    timezoneId: 'Asia/Manila',
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(15000)
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const get = async (name) => {
    const pending = page.waitForEvent('download')
    await click(name)
    return readFileSync(await (await pending).path())
  }
  await page.goto(pathToFileURL(builder).href)
  await click('Create tracker')
  await click('Settings')
  const empty = (await get('Download tracker')).toString()
  const cfg = /<script id="configuration" type="application\/json">([^<]*)<\/script>/
  const seed = JSON.parse(empty.match(cfg)[1])
  delete seed.options.zone
  assert.ok(!seed.people && !seed.records)
  writeFileSync(
    quick,
    empty.replace(
      cfg,
      () => '<script id="configuration" type="application/json">' + JSON.stringify(seed) + '</script>',
    ),
  )
  const zip = await JSZip.loadAsync(await get('Download installable web app'))
  const manifest = JSON.parse(await zip.file('manifest.webmanifest').async('text'))
  zip.file(
    'manifest.webmanifest',
    JSON.stringify({ ...manifest, name: 'AttendForge', short_name: 'AttendForge' }),
  )
  const html = readFileSync(builder, 'utf8')
    .replace('img-src data:', "img-src 'self' data:")
    .replace(
      'connect-src data: blob: ipc: http://ipc.localhost;',
      "connect-src 'self' data: blob:; worker-src 'self'; manifest-src 'self';",
    )
    .replace(
      '</head>',
      '<link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./small.png"></head>',
    )
  const end = html.lastIndexOf('</body>')
  assert.ok(end > 1000000)
  zip.file(
    'index.html',
    html.slice(0, end) +
      "<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>alert('Offline installation failed. Open the HTTPS address in a browser and retry.'))</script>" +
      html.slice(end),
  )
  zip.file(
    'START.txt',
    'Upload this ZIP to a separate Cloudflare Pages Free project with Direct Upload. Open the HTTPS site in your browser, allow camera access and select Test camera. Then Create tracker or Import participants. Install the app if offered and check offline access. Records are saved on this device only. Keep personal data and backups out of this folder.',
  )
  zip.file('THIRD-PARTY.txt', readFileSync('THIRD-PARTY.txt'))
  writeFileSync(archive, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
  await page.goto(pathToFileURL(quick).href)
  await page.getByText('Ready to scan').waitFor()
  await page.getByLabel('QR credential').fill('demo')
  await click('Submit')
  await click('Record anonymously')
  await page.getByText(/Checked in at/).waitFor()
  await page.reload()
  assert.match((await get('Export CSV')).toString(), /"Date","Time"/)
  console.log('Standalone release started without setup, recorded a code, reloaded and exported CSV.')
  const actual = await JSZip.loadAsync(readFileSync(archive), { checkCRC32: true })
  server = createServer(async (req, res) => {
    const path = req.url === '/' ? 'index.html' : req.url.slice(1)
    const file = actual.file(path)
    if (!file) {
      res.writeHead(404)
      return res.end()
    }
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
    res.setHeader(
      'Content-Type',
      path.endsWith('html')
        ? 'text/html; charset=utf-8'
        : path.endsWith('.js')
          ? 'text/javascript'
          : path.endsWith('.png')
            ? 'image/png'
            : 'application/manifest+json',
    )
    res.end(await file.async('nodebuffer'))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  await ctx.setOffline(true)
  await page.reload()
  await page.evaluate(() =>
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => Promise.reject(new DOMException('', 'NotAllowedError')),
    }),
  )
  await click('Test camera')
  await page.getByText(/Camera permission blocked/).waitFor()
  await click('Finish test')
  await click('Create tracker')
  await page.getByText('Ready to scan').waitFor()
  await page.reload()
  await page.getByText('My attendance').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Web release integrity, offline builder, camera permission handling and local save passed.',
  )
} finally {
  server?.close()
  await browser.close()
}
