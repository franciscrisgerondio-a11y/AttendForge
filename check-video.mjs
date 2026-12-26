import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import QRCode from 'qrcode'
import assert from 'node:assert/strict'
const dir = mkdtempSync(tmpdir() + '/afvideo-'),
  source = dir + '/camera.y4m'
const qr = QRCode.create('sample-attendance-35').modules
const frame = Buffer.alloc((640 * 480 * 3) / 2, 128)
frame.fill(235, 0, 640 * 480)
const scale = 12,
  x0 = (640 - qr.size * scale) / 2,
  y0 = (480 - qr.size * scale) / 2
for (let y = 0; y < qr.size; y++)
  for (let x = 0; x < qr.size; x++)
    if (qr.get(y, x))
      for (let i = 0; i < scale; i++) {
        const offset = (y0 + y * scale + i) * 640 + x0 + x * scale
        frame.fill(16, offset, offset + scale)
      }
writeFileSync(
  source,
  Buffer.concat([
    Buffer.from('YUV4MPEG2 W640 H480 F15:1 Ip A1:1 C420\n'),
    ...Array.from({ length: 30 }, () => [Buffer.from('FRAME\n'), frame]).flat(),
  ]),
)
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: [
    '--no-sandbox',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--use-file-for-fake-video-capture=' + source,
  ],
})
try {
  const p = await b.newPage({ offline: true, viewport: { width: 375, height: 765 } })
  p.setDefaultTimeout(9000)
  const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
  const see = (text) => p.getByText(text).first().waitFor()
  await p.goto(pathToFileURL('AttendForge.html').href)
  await click('Test camera')
  await see(/QR detected/)
  const track = await p.locator('video').evaluateHandle((v) => v.srcObject.getVideoTracks()[0])
  assert.equal(await track.evaluate((t) => t.readyState), 'live')
  await click('Finish test')
  await p.waitForFunction((t) => t.readyState === 'ended', track)
  await click('Create tracker')
  await click('Settings')
  await p.getByLabel('Recording rule').selectOption('Every scan')
  await p.getByLabel('Unknown codes').selectOption('Anonymous')
  await click('Save settings')
  await see('Settings saved')
  await click('Scan')
  await click('Start camera')
  await see(/Checked in at/)
  await p.waitForFunction(() => document.querySelector('video').currentTime > 2.1)
  const live = await p.locator('video').evaluateHandle((v) => v.srcObject.getVideoTracks()[0])
  await click('Records')
  await p.waitForFunction((t) => t.readyState === 'ended', live)
  await see('1 unique · 1 scan')
  console.log(
    'Chromium media capture with a virtual Y4M camera passed. Preview decoded a QR, released video and saved no record. Holding a code produced one scan. Navigation released the camera.',
  )
} finally {
  await b.close()
  rmSync(dir, { recursive: true, force: true })
}
