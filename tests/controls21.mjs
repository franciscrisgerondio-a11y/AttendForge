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
  await p.getByRole('button', { name: /^Advanced builder/ }).click()
  await p.getByRole('button', { name: 'AttendForge home' }).click()
  await p.locator('.quickHome').waitFor()
  await p.getByRole('link', { name: 'AttendForge home' }).click()
  await click('Create tracker')
  await p.locator('.quickBoard').waitFor()
  assert.equal(await p.locator('.quickBoard>nav').isVisible(), false)
  await click('Dark mode')
  await p.locator('.quickBoard.Dark').waitFor()
  await p.screenshot({ path: '/tmp/mobile21' + engine + '.png' })
  await open('Members')
  await click('Add member')
  assert.equal(await modal.getByText(/group/i).count(), 0)
  await click('Close', modal)
  await group.locator('summary').click()
  await click('Add group')
  await modal.getByLabel('Group name').fill('A')
  await click('Save group')
  await click('Add member')
  await modal.getByLabel('Name', { exact: true }).fill('Mika')
  await modal.getByLabel('Group (optional)').selectOption('A')
  await click('Add member', modal)
  await click('Rename', group)
  await modal.getByLabel('Group name').fill('B')
  await click('Save group')
  await group.locator('b').filter({ hasText: /^B$/ }).waitFor()
  await click('Delete', group)
  await p.locator('.afAsk').waitFor()
  await p.screenshot({ path: '/tmp/confirm21' + engine + '.png' })
  await click('Cancel', p.locator('.afAsk'))
  await click('Delete', group)
  await click('Confirm', p.locator('.afAsk'))
  await group.getByText('Groups (optional)').waitFor()
  await p.getByText('Mika', { exact: true }).first().waitFor()
  await open('Records')
  await click('Light mode')
  for (const width of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 800 })
    assert.equal(await p.locator('.quickBoard>nav').isVisible(), width > 760)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  assert.deepEqual(errors, [])
  console.log(
    engine,
    'drawer, mode, local group lifecycle, retained person, dialog cancel/confirm, phone & desktop passed',
  )
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-400), errors)
  throw e
} finally {
  await b.close()
}
