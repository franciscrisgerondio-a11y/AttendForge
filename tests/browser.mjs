import { defaults } from '../src/policy.js'
import { chromium, firefox, webkit } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL as localURL } from 'node:url'
const pathToFileURL = (path) =>
  process.env.AF_FIXTURE
    ? { href: 'http://localhost/' + (path.endsWith('site.html') ? 'site.html' : 'AttendForge.html') }
    : localURL(path)
import fs from 'node:fs'
import JSZip from 'jszip'
const b =
  process.env.ENGINE === 'webkit'
    ? await webkit.launch()
    : process.env.ENGINE === 'firefox'
      ? await firefox.launch()
      : await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1420, height: 920 }, offline: true })
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e))
p.setDefaultTimeout(process.env.AF_FIXTURE ? 24000 : 6000)
const click = (s, root = p) => root.getByRole('button', { name: s, exact: true }).first().click()
const field = (s, v) => p.getByLabel(s, { exact: true }).first().fill(v)
const zipPath = process.env.AF_ZIP || 'smoke.zip'
try {
  if (process.env.AF_FIXTURE)
    await p.route('http://localhost/AttendForge.html', (r) =>
      r.fulfill({ contentType: 'text/html', path: 'AttendForge.html' }),
    )
  await p.goto(pathToFileURL(resolve('AttendForge.html')).href + '#advanced')
  await p.getByText('Attendance trend').waitFor()
  await field('Institution', 'Luna Academy')
  await field('Google account', 'owner@example.org')
  await field('Full name', 'Sample Director')
  for (const step of [
    'Project setup',
    'Attendance',
    'Roles & access',
    'Brand & layout',
    'Maintenance',
    'Review & export',
  ]) {
    await click(step, p.locator('.steps'))
    const report = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    assert.deepEqual(
      report.violations.map((v) => [v.id, v.nodes[0].target]),
      [],
      step,
    )
    console.log(step, 'automated accessibility sample passed')
  }
  await click('Maintenance', p.locator('.steps'))
  await field('Expected members per day', '1200')
  await field('Sessions per member per day', '8')
  await p.getByText(/reaches or exceeds a free limit/).waitFor()
  await field('Expected members per day', '500')
  await field('Sessions per member per day', '1')
  await p.getByText(/reaches or exceeds a free limit/).waitFor({ state: 'detached' })
  await click('Attendance', p.locator('.steps'))
  const expand = async (name) => p.locator('.controls summary').filter({ hasText: name }).click()
  await expand('Academic year')
  await field('Academic year', '2026–27')
  await expand('Member fields')
  await click('+ Add field')
  await field('Field name', 'House')
  await expand('Attendance rules')
  await click('+ Add status')
  await field('Custom status', 'Field trip')
  await expand('Recurring sessions')
  await click('+ Add schedule')
  await field('Session name', 'Laboratory')
  await click('Roles & access')
  await click('+ Add role')
  await field('Role name', 'Gate attendant')
  await p.getByText('Scan QR codes', { exact: true }).click()
  await click('Compare permissions')
  assert.equal(await p.getByLabel('Scan QR codes for Gate attendant').isChecked(), true)
  await click('Close', p.locator('dialog'))
  await click('Preview as Gate attendant')
  await p.locator('.track nav').getByText('Scanner').waitFor()
  await p.waitForTimeout(150)
  assert.equal(await p.locator('.track nav').getByText('Members').count(), 0)
  await click('Close preview')
  await p.getByLabel('Preview role').selectOption('owner')
  await click('Brand & layout')
  await click('Campus', p.locator('.controls'))
  await p.getByRole('combobox', { name: 'Shape' }).selectOption('Pill')
  await expand('Design QR')
  await p.getByRole('combobox', { name: 'Orientation' }).selectOption('Landscape')
  await field('Card caption', 'Return to office')
  await click('Open preview')
  await click('Members', p.locator('.track'))
  await click('Add member')
  await field('Member ID', 'A-123')
  await field('Member name', 'Ada Example')
  await field('House', 'North')

  await click('Save', p.locator('dialog'))
  await p.getByText('Ada Example').waitFor()
  await p.getByText('North', { exact: true }).waitFor()
  const student = p.locator('tr').filter({ hasText: 'S-120' })
  await click('QR', student)
  await p.locator('.cards .pass.land').getByText('Return to office').waitFor()
  const picture = p.waitForEvent('download')
  await click('Save PNG', p.locator('dialog'))
  assert.ok(fs.statSync(await (await picture).path()).size > 300)
  const png = await p.locator('.cards .pass .idbody>img').getAttribute('src')
  await click('Close', p.locator('dialog'))
  await click('Scanner', p.locator('.track'))
  await p.locator('.track input[type=file]').setInputFiles({
    name: 'qr.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png.split(',')[1], 'base64'),
  })
  await p
    .getByRole('status')
    .filter({ hasText: /Sarah Choi ·/ })
    .waitFor()
  await click('Reports', p.locator('.track'))
  await p.getByText('Report filters & columns', { exact: true }).click()
  await p.locator('.track details').getByText('Credit %', { exact: true }).click()
  await click('Export report')
  const csv = p.waitForEvent('download')
  await click('Export CSV')
  const file = await csv
  assert.ok(fs.readFileSync(await file.path(), 'utf8').includes('Sarah Choi'))
  assert.ok(fs.readFileSync(await file.path(), 'utf8').includes('Credit %'))
  await click('Close preview')
  await click('Export')
  let report = await new AxeBuilder({ page: p })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  assert.deepEqual(
    report.violations.map((v) => [v.id, v.nodes[0].target]),
    [],
  )
  const result = p.waitForEvent('download')
  await click('Generate tracker ZIP')
  await (await result).saveAs(zipPath)
  const z = await JSZip.loadAsync(fs.readFileSync(zipPath))
  assert.ok(
    JSON.parse(await z.file('private/settings.json').async('text')).roles.some(
      (r) => r.name === 'Gate attendant',
    ),
  )
  for (const f of Object.keys(z.files).filter((f) => f.startsWith('dist/') && !f.endsWith('/'))) {
    const data = await z.file(f).async('text')
    assert.ok(
      !data.includes('owner@example.org') &&
        !data.includes('Sample Director') &&
        !data.includes('Sarah Choi'),
      f,
    )
  }
  assert.ok((await z.file('templates/student-import.csv').async('text')).includes('House'))
  assert.ok(z.file('Monitor-Windows.cmd') && z.file('Verify-Windows.cmd'))
  assert.ok((await z.file('START-HERE.html').async('text')).includes('installMonitor'))
  assert.ok(z.file('Update-Windows.cmd') && z.file('Check-Windows.cmd'))
  await p
    .locator('.toast')
    .getByText(/ZIP generated/)
    .or(p.getByText(/ZIP generated/))
    .first()
    .waitFor()
  await click('Projects')
  await p.locator('dialog summary').filter({ hasText: 'Updates' }).click()
  await p.getByRole('button', { name: /Restore My attendance/ }).waitFor()
  await click('Close', p.locator('dialog'))
  await p.reload()
  await p.getByText('Attendance trend').waitFor()
  assert.equal(await p.getByLabel('Institution', { exact: true }).inputValue(), 'Luna Academy')
  const legacy = JSON.parse(await z.file('private/project.attendforge').async('text'))
  for (const key of Object.keys(defaults())) delete legacy[key]
  delete legacy.studio
  legacy.id = crypto.randomUUID()
  legacy.school = 'Imported School'
  await click('Projects')
  await p.locator('dialog input[accept*="attendforge"]').setInputFiles({
    name: 'Legacy.attendforge',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(legacy)),
  })
  await p.locator('dialog').waitFor({ state: 'detached' })
  assert.equal(await p.getByLabel('Institution', { exact: true }).inputValue(), 'Imported School')
  await click('Brand & layout')
  await expand('Design QR')
  await p.locator('.cardview .idbody>img').waitFor()
  console.log('Legacy project import with new card defaults passed.')
  await p.setViewportSize({ width: 390, height: 844 })
  await click('Phone preview')
  await p.waitForTimeout(250)
  assert.equal(await p.evaluate(() => document.body.scrollWidth <= innerWidth), true)
  assert.deepEqual(errors, [])
  console.log(
    'Offline workflow, roles, styles, QR image scan, CSV, ZIP isolation, autosave and mobile width passed.',
  )
} finally {
  console.log(errors)
  await b.close()
}
