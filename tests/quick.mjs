import { chromium, firefox, webkit } from '@playwright/test'
import { pathToFileURL as localURL } from 'node:url'
const pathToFileURL = (path) =>
  process.env.AF_FIXTURE
    ? { href: 'http://localhost/' + (path.endsWith('site.html') ? 'site.html' : 'AttendForge.html') }
    : localURL(path)
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import JSZip from 'jszip'
import QRCode from 'qrcode'
const name = process.argv[2] || 'chromium',
  b = await { chromium, firefox, webkit }[name].launch(
    name === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
  ),
  p = await b.newPage({ viewport: { width: 390, height: 850 }, offline: true })
const tmp = mkdtempSync(tmpdir() + '/af-'),
  issues = []
p.on('pageerror', (e) => {
  console.log('ERROR', e.message, e.stack?.slice(0, 180))
  issues.push(e.message)
})
p.on('request', (r) => {
  if (
    process.env.AF_FIXTURE &&
    r.isNavigationRequest() &&
    ['http://localhost/AttendForge.html', 'http://localhost/site.html'].includes(r.url().split('#')[0])
  )
    return
  if (/^https?:/.test(r.url())) issues.push(r.url())
})
p.setDefaultTimeout(process.env.AF_FIXTURE ? 24000 : 5000)
const click = async (name, root = p) => {
  const target = root.getByRole('button', { name, exact: true }).first()
  if (
    [
      'Settings',
      'Scan',
      'Records',
      'Members',
      'Overview',
      'Scanner',
      'Sessions',
      'Team',
      'Reports',
      'Health',
      'Activity',
      'Sign out',
      'Exit preview',
    ].includes(name) &&
    !(await target.isVisible())
  ) {
    const menu = root.getByRole('button', { name: 'Menu', exact: true }).first()
    if (await menu.isVisible()) await menu.click()
  }
  await target.click()
}
const fill = (n, v) => p.getByLabel(n, { exact: true }).first().fill(v)
const see = (n) => p.getByText(n).first().waitFor()
const file = (name, data, type = 'text/csv') => ({ name, mimeType: type, buffer: Buffer.from(data) })
const download = async (n) => {
  const r = p.waitForEvent('download')
  await click(n)
  return readFileSync(await (await r).path())
}
const shot = async (n) => {
  if (process.env.PICS) await p.screenshot({ path: '/tmp/' + n + '8.png', fullPage: true })
}
const home = pathToFileURL('AttendForge.html').href
try {
  if (process.env.AF_FIXTURE)
    await p.route('http://localhost/AttendForge.html', (r) =>
      r.fulfill({ contentType: 'text/html', path: 'AttendForge.html' }),
    )
  await p.goto(home)
  await shot('home')
  await p.locator('input[accept*="csv"]').first().setInputFiles(file('first.csv', 'Name\nGuest 1'))
  await click('Import 1 valid rows')
  await see('Guest 1')
  await click('All trackers')
  await click('Create tracker')
  await see('Ready to scan')
  await shot('scan')
  await p
    .locator('input[accept*="csv"]')
    .first()
    .setInputFiles(file('people.csv', 'Name\nJosé Cruz\nAna Lee'))
  await click('Import 2 valid rows')
  await see('José Cruz')
  await shot('people')
  await click('All QR cards')
  const cards = await JSZip.loadAsync(await download('Download ZIP'))
  assert.equal(Object.keys(cards.files).length, 2)
  await click('Close')
  await click('QR')
  const qr = await download('Download PNG')
  if (name === 'chromium' && process.env.PRINT_QR)
    await p.pdf({ path: process.env.PRINT_QR, format: 'A4' })
  await click('Close')
  await click('Scan')
  await p.locator('input[accept="image/*"]').setInputFiles(file('q.png', qr, 'image/png'))
  await see(/José Cruz · Checked in/)
  const log = (await download('Export CSV')).toString()
  assert.match(log, /José Cruz/)
  assert.match(log, /\d{4}-\d\d-\d\d","\d\d:\d\d:\d\d/)
  await p.locator('input[accept="image/*"]').setInputFiles(file('q.png', qr, 'image/png'))
  await see(/Already recorded/)
  await fill('QR credential', 'X0044')
  await click('Submit')
  await click('Record anonymously')
  await see(/Total scans/)
  await click('Records')
  await see('2 unique · 2 scans')
  await click('Settings')
  await fill('Tracker name', 'Sunrise Club')
  await click('Save settings')
  await see('Settings saved')
  const standalone = await download('Download tracker')
  assert.ok(!standalone.toString().includes('José Cruz'))
  const web = await download('Download installable web app')
  const zip = await JSZip.loadAsync(web)
  assert.ok(zip.file('sw.js') && zip.file('manifest.webmanifest'))
  if (name === 'chromium') writeFileSync(tmpdir() + '/quickWeb8.zip', web)
  await click('Backup tracker')
  await fill('Backup password', 'this is a test pass')
  const backup = await download('Download backup')
  assert.ok(!backup.toString().includes('José Cruz'))
  await click('Brand & layout')
  await see('Design Studio')
  await shot('studio')
  await click('Design menu')
  await click('QR cards', p.locator('.afDrawer'))
  await click('Iris')
  assert.equal(await p.getByLabel('QR pattern').inputValue(), 'Dots')
  await click('Apply design')
  await p.locator('.quickBoard').waitFor()
  await click('Settings')
  await click('Set application lock')
  await fill('Password', 'this is a test pass')
  await fill('Confirm password', 'this is a test pass')
  await click('Apply lock settings')
  await click('Lock now')
  await see('Locked tracker')
  await click('Locked tracker', { getByRole: () => p.locator('.homeProject button') })
  await fill('Password', 'this is a test pass')
  await click('Unlock')
  await see('Sunrise Club')
  await p.reload()
  await see('Locked tracker')
  await p.getByRole('button', { name: /^Restore backup/ }).click()
  await p
    .locator('dialog input[type=file]')
    .setInputFiles(file('test.afquick', backup, 'application/json'))
  await fill('Password', 'this is a test pass')
  await click('Preview restore')
  await click('Confirm', p.locator('.afAsk'))
  await see('José Cruz')
  await click('Settings')
  await click('Delete tracker')
  await p.getByLabel('Confirm tracker name').fill('Sunrise Club')
  await click('Permanently delete')
  await see('Locked tracker')
  await p.reload()
  await see('Locked tracker')
  assert.equal(await p.locator('.homeProject').filter({ hasText: 'Sunrise Club' }).count(), 0)
  console.log('Local deletion with backup and locked sibling passed')
  writeFileSync(tmp + '/site.html', standalone)
  if (process.env.AF_FIXTURE)
    await p.route('http://localhost/site.html', (r) =>
      r.fulfill({ contentType: 'text/html', body: standalone }),
    )
  await p.goto(pathToFileURL(tmp + '/site.html').href)
  await see('Sunrise Club')
  assert.equal(await p.getByText('José Cruz').count(), 0)
  await click('Settings')
  await click('Restore backup')

  await p
    .locator('dialog input[type=file]')
    .setInputFiles(file('test.afquick', backup, 'application/json'))
  await fill('Password', 'this is a test pass')
  await click('Preview restore')
  await click('Confirm', p.locator('.afAsk'))
  await p.locator('dialog').first().waitFor({ state: 'detached' })
  await click('Records')
  await see('2 unique · 2 scans')
  assert.deepEqual(issues, [])
  console.log(
    name,
    'quick workflow, real QR image, duplicate, CSV, package separation, design, lock and encrypted restore passed',
  )
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-680))
  throw e
} finally {
  await b.close()
  rmSync(tmp, { recursive: true, force: true })
}
