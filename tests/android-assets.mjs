import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { writeFileSync, readFileSync } from 'node:fs'

// Exercise the signed APK's web payload with a simulated Java save/print interface.
const apk = await JSZip.loadAsync(readFileSync(process.argv[2] || 'AttendForge-2.0.2-Preview.apk'))
const html = await apk.file('assets/index.html').async('nodebuffer')
assert.deepEqual(html, readFileSync('AttendForge.html'))
const url = 'https://appassets.androidplatform.net/assets/index.html'
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
})
try {
  const p = await b.newPage({ viewport: { width: 320, height: 600 }, isMobile: true, hasTouch: true })
  const issues = []
  p.on('pageerror', (e) => issues.push(e.message))
  p.setDefaultTimeout(12000)
  await p.route('**/*', (r) => {
    if (r.request().url() === url) return r.fulfill({ contentType: 'text/html', body: html })
    issues.push(r.request().url())
    return r.abort()
  })
  await p.addInitScript(() => {
    window.saved = []
    window.AttendForgeFiles = {
      save: (name, type, bytes) => window.saved.push({ name, type, bytes }),
      print: () => (window.printed = true),
    }
  })
  const click = async (name) => {
    if (['Scan', 'Settings', 'Records'].includes(name))
      await p.getByRole('button', { name: 'Menu', exact: true }).click()
    await p.getByRole('button', { name, exact: true }).first().click()
  }
  const see = (s) => p.getByText(s).first().waitFor()
  const save = async (name) => {
    await click(name)
    await p.waitForFunction(() => window.saved.length)
    const f = await p.evaluate(() => window.saved.shift())
    return { name: f.name, mimeType: f.type, buffer: Buffer.from(f.bytes, 'base64') }
  }
  const fill = (name, v) => p.getByLabel(name, { exact: true }).first().fill(v)
  await p.goto(url)
  await click('Test camera')
  await p.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
  const stream = await p.locator('video').evaluateHandle((v) => v.srcObject.getVideoTracks()[0])
  await p.evaluate(() => window.dispatchEvent(new Event('af-stop-camera')))
  await p.waitForFunction((t) => t.readyState === 'ended', stream)
  await click('Finish test')
  await click('Create tracker')
  await see('Ready to scan')
  await p
    .locator('input[accept*="csv"]')
    .first()
    .setInputFiles({
      name: 'roster.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Name\nJosé Cruz\nAna Lee'),
    })
  await click('Import 2 valid rows')
  await see('José Cruz')
  await click('All QR cards')
  assert.equal(Object.keys((await JSZip.loadAsync((await save('Download ZIP')).buffer)).files).length, 2)
  await click('Print / PDF')
  assert.ok(await p.evaluate(() => window.printed))
  await click('Close')
  await click('QR')
  const qr = await save('Download PNG')
  assert.equal(qr.mimeType, 'image/png')
  await click('Close')
  await click('Scan')
  await p.locator('input[accept="image/*"]').setInputFiles(qr)
  await see(/José Cruz · Checked in/)
  const exported = await save('Export CSV')
  assert.match(exported.name, /\.csv$/i)
  assert.match(exported.buffer.toString(), /José Cruz/)
  assert.match(exported.buffer.toString(), /\d{4}-\d\d-\d\d","\d\d:\d\d:\d\d/)
  await click('Settings')
  await click('Backup tracker')
  await fill('Backup password', 'test fixture only')
  const backup = await save('Download backup')
  assert.ok(!backup.buffer.toString().includes('José Cruz'))
  if (process.env.AF_TEST_TRANSFER)
    writeFileSync(process.env.AF_TEST_TRANSFER, backup.buffer, { flag: 'wx', mode: 0o600 })
  await click('Set application lock')
  await fill('Password', 'test fixture only')
  await fill('Confirm password', 'test fixture only')
  await click('Apply lock settings')
  await see('Lock now')
  await p.evaluate(() => window.dispatchEvent(new Event('af-lock')))
  await see('Create tracker')
  await p.reload()
  await p.getByRole('button', { name: /^Restore backup/ }).click()
  await p.locator('dialog input[type=file]').setInputFiles(backup)
  await fill('Password', 'test fixture only')
  await click('Preview restore')
  await click('Confirm')
  await see('José Cruz')
  await click('Records')
  await see('1 unique · 1 scan')
  assert.deepEqual(issues, [])
  console.log(
    'APK asset in Chromium with simulated native bridge passed camera release, CSV import, print dispatch, ZIP and PNG saves, QR decode, timed CSV export, background lock event and encrypted backup restoration.',
  )
} finally {
  await b.close()
}
