import QRCode from 'qrcode'
import { chromium, firefox, webkit } from '@playwright/test'
import { pathToFileURL as localURL } from 'node:url'
const pathToFileURL = (path) =>
  process.env.AF_FIXTURE
    ? { href: 'http://localhost/' + (path.endsWith('site.html') ? 'site.html' : 'AttendForge.html') }
    : localURL(path)
import { readFileSync } from 'node:fs'
import { examples } from './bar-patterns.js'
import assert from 'node:assert/strict'
const engine = process.env.ENGINE || 'chromium'
const b = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { args: ['--no-sandbox'], executablePath: process.env.CHROME } : {},
)
const p = await b.newPage({ offline: true, viewport: { width: 360, height: 830 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(8500)
const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
const draw = async (pattern) =>
  p.evaluate((pattern) => {
    const c = document.createElement('canvas')
    c.width = 1280
    c.height = 720
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.translate(640, 360)
    ctx.rotate(0.055)
    ctx.fillStyle = '#151a25'
    for (let i = 0; i < pattern.length; i++)
      if (pattern[i] === '1') ctx.fillRect(4 * i - 2 * pattern.length, -90, 4, 180)
    const png = c.toDataURL()
    if (c.captureStream) {
      window.tracks = []
      window.replaceCard = async (src) => {
        const image = new Image()
        image.src = src
        await image.decode()
        ctx.save()
        ctx.resetTransform()
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, c.width, c.height)
        ctx.drawImage(image, (c.width - image.width) / 2, (c.height - image.height) / 2)
        ctx.restore()
      }
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: async () => {
          const stream = c.captureStream(10),
            track = stream.getVideoTracks()[0]
          window.tracks.push(track)
          const timer = setInterval(() => {
            if (track.readyState === 'ended') clearInterval(timer)
            else ctx.fillRect(-630, -300, 1, 1)
          }, 75)
          return stream
        },
      })
    }
    return png.split(',')[1]
  }, pattern)
try {
  await p.addInitScript(() =>
    Object.defineProperty(window, 'BarcodeDetector', { value: undefined, configurable: true }),
  )
  if (process.env.AF_FIXTURE)
    await p.route('http://localhost/AttendForge.html', (r) =>
      r.fulfill({ contentType: 'text/html', path: 'AttendForge.html' }),
    )
  await p.goto(pathToFileURL('AttendForge.html').href)
  if (engine === 'chromium') {
    await draw(examples[0][2])
    await click('Test camera')
    await p
      .getByText(/Barcode detected · 001-2026-047/)
      .first()
      .waitFor()
    await click('Finish test')
    await p.waitForFunction(() => tracks.every((t) => t.readyState === 'ended'))
  }
  await p
    .locator('input[accept*="csv"]')
    .first()
    .setInputFiles({
      name: 'people.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('ID,Name\n' + examples.map(([, text], i) => text + ',Ava ' + i).join('\n')),
    })
  await click('Import ' + examples.length + ' valid rows')
  await p.getByText('Ava 0').first().waitFor()
  if (!(await p.getByRole('button', { name: 'Scan', exact: true }).isVisible())) await click('Menu')
  await click('Scan')
  for (const [i, [type, text, pattern]] of examples.entries()) {
    if (engine === 'chromium' && i === 1) continue
    const second = engine === 'chromium' && i === 0 ? await draw(examples[1][2]) : null
    const bars = examples[1][2]
    const invalidBarcode =
      !i && engine === 'chromium' ? await draw(bars.slice(0, 16) + bars.slice(32)) : null
    const image = await draw(pattern)
    if (!i && engine === 'chromium') {
      await click('Start camera')
      await p
        .getByText(/Ava 0 · Checked in/)
        .first()
        .waitFor()
      await p.waitForTimeout(1200)
      assert.doesNotMatch(await p.locator('body').innerText(), /Already recorded/)
      await p.evaluate(
        (src) => window.replaceCard(src),
        await QRCode.toDataURL('unrecognized', { width: 480 }),
      )
      await p
        .getByText(/Unknown QR code/)
        .first()
        .waitFor()
      const blank = await p.evaluate(() => document.createElement('canvas').toDataURL())
      const show = (src) => p.evaluate((src) => window.replaceCard(src), src)
      async function repeat(label, src) {
        const notice = p.getByText(label).first()
        await notice.waitFor()
        const previous = await notice.elementHandle()
        await p.waitForTimeout(500)
        assert.ok(await previous.evaluate((e) => e.isConnected), 'held code emitted twice')
        await show(blank)
        await p.waitForTimeout(480)
        await show(src)
        await previous.waitForElementState('hidden')
        await notice.waitFor()
      }
      await repeat(/Unknown QR code/, await QRCode.toDataURL('unrecognized', { width: 480 }))
      const badge = 'data:image/png;base64,' + invalidBarcode
      await show(badge)
      await repeat(/Unknown ID barcode/, badge)
      console.log('PASS repeated rejected QR and barcode without successful intervening scans')
      await p.evaluate((src) => window.replaceCard(src), 'data:image/png;base64,' + second)
      await p
        .getByText(/Ava 1 · Checked in/)
        .first()
        .waitFor()
      assert.equal(await p.evaluate(() => tracks.length), 1)
      console.log('PASS continuous Code 128 → unknown QR → Code 39')
      await click('Stop camera')
      await p.waitForFunction(() => tracks.every((x) => x.readyState === 'ended'))
    } else {
      await p
        .locator('input[accept="image/*"]')
        .first()
        .setInputFiles({
          name: 'badge.png',
          mimeType: 'image/png',
          buffer: Buffer.from(image, 'base64'),
        })
      await p
        .getByText(new RegExp('Ava ' + i + ' · Checked in'))
        .first()
        .waitFor()
    }
    console.log('PASS', engine, type)
  }
  const download = p.waitForEvent('download')
  await click('Export CSV')
  const csv = readFileSync(await (await download).path(), 'utf8')
  for (const [, text] of examples) assert.ok(csv.includes(text))
  assert.equal(csv.trim().split('\n').length, examples.length + 1)
  assert.match(csv, /[0-9]{4}-[0-9]{2}-[0-9]{2}.*[0-9]{2}:[0-9]{2}:[0-9]{2}/)
  assert.deepEqual(errors, [])
  console.log('PASS offline CSV, exact student IDs and count')
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-500), errors)
  throw e
} finally {
  await b.close()
}
