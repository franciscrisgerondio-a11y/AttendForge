// UI regression with a private local badge. Do not save images or IDs.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import QRCode from 'qrcode'
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await browser.newPage({ offline: true, viewport: { width: 320, height: 800 } })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
  await p.goto(pathToFileURL('AttendForge.html').href)
  await click('Test camera')
  const upload = async (buffer, type = 'png') =>
    p
      .locator('input[accept="image/*"]')
      .first()
      .setInputFiles({ name: 'test.' + type, mimeType: 'image/' + type, buffer })
  const badge = Buffer.from(
    await p.evaluate(
      async (url) => {
        const img = new Image()
        img.src = url
        await img.decode()
        const c = document.createElement('canvas')
        c.width = 420
        c.height = 560
        const g = c.getContext('2d')
        g.filter = 'grayscale(1)'
        g.drawImage(img, 0, 0, 420, 560)
        return c.toDataURL('image/jpeg', 0.8).split(',')[1]
      },
      'data:image/webp;base64,' + readFileSync(process.argv[2]).toString('base64'),
    ),
    'base64',
  )
  const qr = await QRCode.toBuffer('separate-credential')
  const check = async (phrase) => {
    await p.waitForFunction((s) => document.body.innerText.includes(s), phrase)
  }
  const expected = process.env.EXPECTED_BADGE
  assert.ok(expected)
  await upload(badge, 'jpeg')
  await check('Barcode detected · ' + expected)
  await click('QR')
  await upload(badge, 'jpeg')
  await check('QR code not found')
  await upload(qr)
  await check('QR detected')
  await click('Barcode')
  await upload(qr)
  await check('No barcode found')
  await upload(badge, 'jpeg')
  await check('Barcode detected · ' + expected)
  await click('Auto')
  await upload(qr)
  await check('QR detected')
  assert.ok(
    await p
      .locator('.afScanMode')
      .evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth,
      ),
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS 320px offline Auto, QR and Barcode modes including cross-type rejection and grayscale JPEG',
  )
} finally {
  await browser.close()
}
