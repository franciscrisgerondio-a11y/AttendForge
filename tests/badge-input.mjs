// Optional local regression. Supply a private WebP and EXPECTED_BADGE.
// No contact with a server and no card image or ID in test output.
import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const id = process.env.EXPECTED_BADGE
if (!id || !process.argv[2]) throw Error('Supply EXPECTED_BADGE and a WebP file')
const image = readFileSync(process.argv[2])
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  for (const camera of [false, true]) {
    const p = await browser.newPage({ offline: true, viewport: { width: 390, height: 820 } })
    p.setDefaultTimeout(10000)
    const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
    await p.goto(pathToFileURL('AttendForge.html').href)
    await p
      .locator('input[accept*="csv"]')
      .first()
      .setInputFiles({
        name: 'list.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('ID,Name\n' + id + ',Expected member\n' + id + '0,Other member'),
      })
    await click('Import 2 valid rows')
    await p.getByText('Expected member').first().waitFor()
    if (!(await p.getByRole('button', { name: 'Scan', exact: true }).isVisible())) await click('Menu')
    await click('Scan')
    if (camera) {
      await p.evaluate(
        async (src) => {
          const im = new Image()
          im.src = src
          await im.decode()
          const canvas = document.createElement('canvas')
          canvas.width = 720
          canvas.height = 960
          const ctx = canvas.getContext('2d')
          Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
            configurable: true,
            value: async () => {
              const stream = canvas.captureStream(15)
              const timer = setInterval(() => {
                if (!stream.active) clearInterval(timer)
                else ctx.drawImage(im, 0, 0, 720, 960)
              }, 66)
              return stream
            },
          })
        },
        'data:image/webp;base64,' + image.toString('base64'),
      )
      await click('Start camera')
    } else
      await p
        .locator('input[accept="image/*"]')
        .first()
        .setInputFiles({ name: 'badge.webp', mimeType: 'image/webp', buffer: image })
    await p
      .getByText(/Expected member · Checked in/)
      .first()
      .waitFor()
    if (camera) {
      await p.waitForTimeout(1100)
      assert.doesNotMatch(await p.locator('body').innerText(), /Already recorded/)
      await click('Stop camera')
    }
    const download = p.waitForEvent('download')
    await click('Export CSV')
    const csv = readFileSync(await (await download).path(), 'utf8')
    assert.ok(
      csv.includes(id) &&
        csv.includes('Expected member') &&
        !csv.includes('Other member') &&
        csv.trim().split('\n').length === 2,
    )
    console.log(
      'PASS offline ' + (camera ? 'simulated camera' : 'file input') + ', single exact member, CSV',
    )
    await p.close()
  }
} finally {
  await browser.close()
}
