import { chromium } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import JSZip from 'jszip'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1420, height: 920 }, offline: true })
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e))
p.setDefaultTimeout(6000)
const click = (s, root = p) => root.getByRole('button', { name: s, exact: true }).first().click()
const field = (s, v) => p.getByLabel(s, { exact: true }).first().fill(v)
const zipPath = process.env.AF_ZIP || 'smoke.zip'
try {
  await p.goto(pathToFileURL(resolve('AttendForge.html')).href)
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
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    assert.deepEqual(
      report.violations.map((v) => [v.id, v.nodes[0].target]),
      [],
      step,
    )
    console.log(step, 'automated accessibility sample passed')
  }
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
  assert.equal(await p.locator('.track nav').getByText('Students').count(), 0)
  await click('Close preview')
  await p.getByLabel('Preview role').selectOption('owner')
  await click('Brand & layout')
  await click('Campus', p.locator('.controls'))
  await p.getByRole('combobox', { name: 'Shape' }).selectOption('Pill')
  await click('Open preview')
  await click('Students', p.locator('.track'))
  await click('Add student')
  await field('Student ID', 'A-123')
  await field('Student name', 'Ada Example')
  await click('Save', p.locator('dialog'))
  await p.getByText('Ada Example').waitFor()
  const student = p.locator('tr').filter({ hasText: 'S-120' })
  await click('QR', student)
  const png = await p.locator('.pass>img').getAttribute('src')
  await click('Close', p.locator('dialog'))
  await click('Scanner', p.locator('.track'))
  await p
    .locator('.track input[type=file]')
    .setInputFiles({
      name: 'qr.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png.split(',')[1], 'base64'),
    })
  await p.getByText(/Sarah Choi ·/).waitFor()
  await click('Reports', p.locator('.track'))
  const csv = p.waitForEvent('download')
  await click('Export CSV')
  const file = await csv
  assert.ok(fs.readFileSync(await file.path(), 'utf8').includes('Sarah Choi'))
  await click('Close preview')
  await click('Export')
  let report = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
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
  await p.reload()
  await p.getByText('Attendance trend').waitFor()
  assert.equal(await p.getByLabel('Institution', { exact: true }).inputValue(), 'Luna Academy')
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
