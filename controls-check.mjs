import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  await p.goto('file://' + process.cwd() + '/AttendForge.html#advanced')
  p.setDefaultTimeout(4500)
  const menu = p.getByRole('button', { name: 'Setup menu' })
  for (const reduce of ['no-preference', 'reduce']) {
    await p.emulateMedia({ reducedMotion: reduce })
    await menu.click()
    const drawer = p.locator('dialog.afDrawer[open]')
    assert.equal(
      await drawer.evaluate((el) => getComputedStyle(el).animationName),
      reduce === 'reduce' ? 'none' : 'afEnterSheet',
    )
    await p.keyboard.press('Escape')
    await drawer.waitFor({ state: 'hidden' })
    await menu.click()
    await drawer.getByRole('button', { name: 'Attendance', exact: true }).click()
    const box = p.locator('.controls .toggle input:visible:not(:disabled)').first()
    const old = await box.isChecked()
    await box.focus()
    await p.keyboard.press('Space')
    assert.equal(await box.isChecked(), !old)
    await p.keyboard.press('Space')
    assert.equal(await box.isChecked(), old)
  }
  console.log('Drawer, Escape, reduced motion and keyboard switch checks passed')
} finally {
  await b.close()
}
