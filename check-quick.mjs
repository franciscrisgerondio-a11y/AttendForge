import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import QRCode from 'qrcode'
import { readFileSync } from 'node:fs'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const c = await b.newContext({ viewport: { width: 320, height: 650 }, offline: true })
  const p = await c.newPage()
  const home = pathToFileURL('AttendForge.html').href
  const click = (name, page = p) =>
    page.getByRole('button', { name, exact: true }).first().click({ timeout: 7000 })
  const see = (text, page = p) => page.getByText(text).first().waitFor({ timeout: 7000 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined })
    Object.defineProperty(crypto, 'randomUUID', { value: undefined })
  })
  await p.goto(home)
  await click('Test camera')
  await see(/Live camera unavailable/)
  await click('Finish test')
  await p
    .locator('input[accept*="csv"]')
    .first()
    .setInputFiles({
      name: 'test.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Full Name,Member ID,Code\nLee,001,a0123\nPaul,002,b0123\nSam,001,b0345'),
    })
  await p.getByLabel('Existing QR value').selectOption('Code')
  await see('2 ready · 1 skipped')
  await click('Import 2 valid rows')
  await see('Lee')
  await click('Scan')
  const t = await c.newPage()
  await t.goto(home)
  await t.locator('.homeProject button').first().click()
  await see('Ready to scan', t)
  await p
    .locator('input[accept="image/*"]')
    .setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: await QRCode.toBuffer('a0123') })
  await see(/Lee · Checked in/)
  await t.getByLabel('QR credential').fill('002')
  await click('Submit', t)
  await see(/another tab/, t)
  await t.close()
  await click('Settings')
  await p.getByLabel('Recording rule').selectOption('Check in and out')
  await click('Save settings')
  await see('Settings saved')
  await click('Scan')
  for (const action of ['in', 'out']) {
    await p.getByLabel('QR credential').fill('002')
    await click('Submit')
    await see(new RegExp('Paul · Checked ' + action))
  }
  await click('Records')
  await see('2 unique · 3 scans')
  await p.getByLabel('Search records').fill('Paul')
  await see('1 unique · 2 scans')
  const d = p.waitForEvent('download')
  await click('Export 2 rows')
  const csv = readFileSync(await (await d).path(), 'utf8')
  assert.ok(csv.includes('002') && !csv.includes('b0123') && !csv.includes('Lee'))
  await click('Settings')
  p.once('dialog', (d) => d.accept())
  await click('Clear records')
  await see('Records cleared')
  await click('All trackers')
  await click('Recover copy')
  await click('Records')
  await see('2 unique · 3 scans')
  await click('All trackers')
  await p.getByRole('button', { name: /^Restore backup/ }).click()
  await p
    .locator('dialog input[type=file]')
    .setInputFiles({ name: 'invalid.afquick', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await click('Restore')
  await see('Choose an AttendForge Quick backup.')
  assert.deepEqual(errors, [])
  console.log(
    'Camera unavailable fallback, existing QR mapping, duplicate IDs, concurrent tab protection, paired scans, filtered export, snapshot recovery and malformed backup checks passed.',
  )
} finally {
  await b.close()
}
