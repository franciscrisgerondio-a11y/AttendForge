import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  await p.setViewportSize({ width: 1440, height: 900 })
  p.on('pageerror', (e) => console.log(e.message))
  await p.goto('file://' + process.cwd() + '/AttendForge.html#advanced')
  p.setDefaultTimeout(6000)
  await p.locator('.starter summary').click()
  await p.locator('.starter').getByText('Workplace').click()
  await p.locator('.steps').getByText('Attendance', { exact: true }).click()
  assert.equal(await p.getByRole('combobox', { name: 'Attendance type' }).inputValue(), 'Time in / out')
  await p.getByLabel('Grace (minutes)').fill('30')
  assert.match(await p.innerText('.hours'), /08:00/)
  console.log('Workplace defaults and grace calculation passed')
} finally {
  await b.close()
}
