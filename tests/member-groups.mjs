import { chromium, firefox, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const engine = process.env.ENGINE || 'chromium'
const b = await { chromium, firefox, webkit }[engine].launch(
    engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
  ),
  p = await b.newPage({ offline: true, viewport: { width: 360, height: 820 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('dialog', (d) => {
  errors.push(d.type())
  d.dismiss()
})
const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
const open = async (name) => {
  await click('Menu')
  await click(name, p.locator('.afDrawer'))
}
const group = p.locator('.groupTools')
const modal = p.locator('dialog:not(.afAsk)')
p.setDefaultTimeout(9000)
try {
  await p.goto(pathToFileURL('AttendForge.html').href)
  await p
    .locator('input[accept*="csv"]')
    .first()
    .setInputFiles({
      name: 'roster.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Member ID,Name\n001,Alex\n002,Jo'),
    })
  await click('Import 2 valid rows')
  await p.locator('.quickPerson').first().waitFor()
  await group.locator('summary').click()
  for (const name of ['Blue', 'Gold']) {
    await click('Add group')
    await modal.getByLabel('Group name').fill(name)
    await click('Save group')
    await group.locator('b').filter({ hasText: name }).waitFor()
  }
  await group.getByLabel('Default group').selectOption('Gold')
  await p.getByText('Default group saved').first().waitFor()
  await click('Assign groups')
  await modal.getByLabel('Move selected members to').selectOption({ label: 'Blue' })
  await modal.getByText('Only members without a group').click()
  await click('Select all matching')
  await modal.getByText(/2 selected · 2 to move/).waitFor()
  assert.ok(await modal.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await click('Apply group')
  await click('Confirm', p.locator('.afAsk'))
  for (const id of ['001', '002']) await p.getByText(id + ' · Blue').waitFor()
  await click('Add member')
  assert.equal(await modal.getByLabel('Group (optional)').inputValue(), 'Gold')
  assert.deepEqual(errors, [])
  console.log('Mobile offline CSV to bulk group assignment and default passed')
} catch (e) {
  console.log(await p.locator('body').innerText(), errors)
  throw e
} finally {
  await b.close()
}
