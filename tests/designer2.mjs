import { chromium, firefox, webkit } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import JSZip from 'jszip'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const engine = process.env.ENGINE || 'chromium'
const b = await { chromium, firefox, webkit }[engine].launch(
    engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
  ),
  p = await b.newPage({ viewport: { width: 390, height: 850 }, offline: true })
const errors = []
p.on('pageerror', (e) => {
  console.log('Error', e.message)
  errors.push(e.message)
})
p.setDefaultTimeout(20000)
const btn = async (name, root = p) => {
  const target = root.getByRole('button', { name, exact: true }).first()
  if (
    [
      'Settings',
      'Scan',
      'Records',
      'People',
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
const nav = async (name) => {
  if (await p.locator('.editGroups').isVisible()) return btn(name, p.locator('.editGroups'))
  await btn('Design menu')
  await btn(name, p.locator('.afDrawer'))
}
try {
  await p.goto(pathToFileURL('AttendForge.html').href)
  await btn('Create tracker')
  await p.locator('.quickBoard').waitFor()
  await btn('Settings')
  await btn('Brand & layout')
  const jump = p.getByLabel('Find settings')
  await jump.fill('wallpaper')
  await jump.press('Enter')
  await p.locator('[data-group=Brand]').getByText('Whole tracker background').first().waitFor()
  await jump.fill('swatches')
  await jump.press('ArrowDown')
  await p.keyboard.press('Enter')
  await p
    .locator('[data-group=Brand] details[open] > summary')
    .filter({ hasText: 'Brand palette' })
    .waitFor()
  await jump.fill('nonexistent')
  await jump.press('Escape')
  assert.equal(await jump.inputValue(), '')
  await nav('Design')
  assert.equal(await p.getByText('Overview layers').count(), 0)
  await btn('Template library 120 templates')
  await p.getByLabel('Find a template').fill('Playgroup')
  await btn('Use', p.locator('.templateDialog'))
  await p.screenshot({ path: '/tmp/easy2' + engine + '.png' })
  await btn('Pick')
  await p.locator('.previewFrame .quickTitle h1').click()
  assert.equal(await p.getByLabel('Choose a part').inputValue(), 'Page')
  await btn('Only Scanner')
  await btn('Zoom')
  await p.getByLabel('Motion speed', { exact: true }).fill('50')
  await p.getByLabel('Choose a part').selectOption('Buttons')
  await btn('Bounce')
  await btn('Tour')
  await btn('Members', p.locator('.ease2'))
  const examples = p.getByLabel('Animation example')
  assert.equal(await examples.locator('option').count(), 78)
  await examples.selectOption('77')
  await btn('Play all')
  await btn('Pause')
  await btn('Customize Rotate-in for Logo')
  assert.equal(await p.getByLabel('Choose a part').inputValue(), 'Logo')
  await nav('Brand')
  const kit = new JSZip()
  kit.file('ppt/theme/theme1.xml', '<a:srgbClr val="104647"/><a:srgbClr val="6A0F5F"/>')
  kit.file('ppt/media/logo.png', readFileSync('src-tauri/icons/icon.png'))
  const zone = p.locator('[data-group=Brand]')
  await zone.locator('input[accept*="pptx"]').setInputFiles({
    name: 'school.pptx',
    mimeType: 'application/octet-stream',
    buffer: await kit.generateAsync({ type: 'nodebuffer' }),
  })
  await btn('banner', zone)
  await btn('Apply brand kit', zone)
  await zone.locator('input[accept*="image/png"]').last().setInputFiles('src-tauri/icons/icon.png')
  await p.locator('.previewFrame [data-wall=yes]').waitFor()
  await p.locator('.previewFrame [data-photo=yes]').waitFor()
  await nav('QR cards')
  await btn('Use my branding')
  assert.ok(await p.getByLabel('Logo in the center').isChecked())
  await p.getByLabel('Logo size').fill('31')
  await p.getByLabel('Logo shape').selectOption('Circle')
  await p.waitForTimeout(500)
  await p.screenshot({ path: '/tmp/qr2' + engine + '.png' })
  await btn('Apply design')
  await p.locator('.quickBoard').waitFor()
  await btn('Settings')
  await btn('Brand & layout')
  await nav('QR cards')
  assert.equal(await p.getByLabel('Logo size').inputValue(), '31')
  assert.equal(await p.getByLabel('Logo shape').inputValue(), 'Circle')
  await nav('Design')
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 820 })
    assert.ok(
      await p.locator('.editor11').evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      String(width),
    )
  }
  await nav('Brand')
  if (engine === 'chromium') {
    const page = await b.newPage()
    await page.setContent('<h1 style="color:#164085">Test brand #164085</h1>')
    const pdf = await page.pdf()
    await zone
      .locator('input[accept*="pptx"]')
      .setInputFiles({ name: 'test.pdf', mimeType: 'application/pdf', buffer: pdf })
    await zone.getByText('Apply brand kit').waitFor()
  }
  assert.deepEqual(errors, [])
  console.log(
    engine,
    'Easy templates, picking, page motion, tour, brand kit, artwork, QR, persistence and responsive checks passed',
  )
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-850))
  throw e
} finally {
  await b.close()
}
