import jsQR from 'jsqr'
import { webkit, devices } from '@playwright/test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { AxeBuilder } from '@axe-core/playwright'
import { layouts } from '../src/model.js'
const rules = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const button = (p, label) => p.getByRole('button', { name: label, exact: true }).first()
const local = (ctx, url) =>
  ctx.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(url + '/')
      ? r.continue()
      : r.abort(),
  )
export async function mobile(origin, chrome) {
  const safari = await webkit.launch()
  try {
    for (const [browser, device] of [
      [chrome, 'Pixel 7'],
      [safari, 'iPhone 13'],
    ]) {
      const ctx = await browser.newContext({ ...devices[device], reducedMotion: 'reduce' })
      await local(ctx, origin)
      const page = await ctx.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(10000)
      await page.goto(origin + '/lab')
      await page.getByText('Attendance trend').waitFor()
      const navigate = async (name) => {
        if (await button(page, 'Menu').isVisible()) await button(page, 'Menu').tap()
        await button(page, name).tap()
      }
      for (const view of ['Members', 'Scanner', 'Reports', 'Settings']) {
        await navigate(view)
        await page.getByRole('heading', { name: view, exact: true }).first().waitFor()
        assert.ok(
          await page.evaluate(() => document.body.scrollWidth <= innerWidth),
          device + ' ' + view,
        )
      }
      await navigate('Members')
      await page.locator('tr').filter({ hasText: 'S-120' }).getByRole('button', { name: 'QR' }).tap()
      const png = await page.locator('.cards .idbody>img').getAttribute('src')
      await button(page, 'Close').tap()
      await navigate('Scanner')
      await page.locator('.track input[type=file]').setInputFiles({
        name: 'printed.png',
        mimeType: 'image/png',
        buffer: Buffer.from(png.split(',')[1], 'base64'),
      })
      await page
        .locator('[role=status]')
        .filter({ hasText: /Sarah Choi ·/ })
        .waitFor()
      await page.setViewportSize({ width: 812, height: 375 })
      await navigate('Reports')
      if (await page.locator('.filterSwitch').isVisible()) await page.locator('.filterSwitch').tap()
      await page.getByLabel('Search', { exact: true }).fill('Sarah Choi')
      await page.locator('tr').filter({ hasText: 'Sarah Choi' }).first().waitFor()
      assert.equal(await page.locator('tr').filter({ hasText: 'Sarah Choi' }).count(), 7)
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
      assert.deepEqual(errors, [])
      console.log('Touch simulation', device, 'portrait, landscape, QR image and search passed.')
      await ctx.close()
    }
  } finally {
    await safari.close()
  }
}
export async function access(origin, browser) {
  const ctx = await browser.newContext({
    viewport: { width: 1200, height: 850 },
    reducedMotion: 'reduce',
  })
  await local(ctx, origin)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.goto(origin + '/lab')
  await page.getByText('Attendance trend').waitFor()
  const students = button(page, 'Members')
  await students.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Members', exact: true }).waitFor()
  const add = button(page, 'Add member')
  await add.focus()
  assert.ok(await add.evaluate((el) => getComputedStyle(el).transitionDuration === '0s'))
  await page.keyboard.press('Space')
  const dialog = page.getByRole('dialog', { name: 'Add member' })
  await dialog.waitFor()
  assert.ok(await dialog.evaluate((d) => d.contains(document.activeElement)))
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab')
  assert.ok(await dialog.evaluate((d) => d.contains(document.activeElement)))
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  assert.ok(await add.evaluate((el) => el === document.activeElement), 'restore dialog focus')
  await button(page, 'Print cards').click()
  await page.locator('.cards .idbody>img').first().waitFor()
  await page.evaluate(() =>
    Promise.all([...document.querySelectorAll('.cards img')].map((n) => n.decode())),
  )
  const originals = await page.locator('.cards .idbody>img').evaluateAll((images) =>
    images.map((img) => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      const rgba = g.getImageData(0, 0, c.width, c.height).data
      let buffer = ''
      for (let i = 0; i < rgba.length; i += 8000)
        buffer += String.fromCharCode(...rgba.subarray(i, i + 8000))
      return [c.width, c.height, btoa(buffer)]
    }),
  )
  const cards = await page.pdf({ printBackground: true, preferCSSPageSize: true })
  assert.ok(cards.length > 20000)
  await button(page, 'Close').click()
  await button(page, 'Reports').click()
  await page.locator('.reportSummary > div').filter({ hasText: /Records\s*140$/ }).waitFor()
  const report = await page.pdf({ format: 'A4', printBackground: true })
  if (process.env.PDF_CHECKS) {
    for (const [pdf, mode] of [
      [cards, 'cards'],
      [report, 'report'],
    ]) {
      const result = execFileSync('python', ['tests/print_check.py', mode], {
        input: pdf,
        maxBuffer: 30000000,
      })
        .toString()
        .trim()
        .split('\n')
      if (mode === 'cards') {
        const decode = ([w, h, bytes]) =>
          jsQR(new Uint8ClampedArray(Buffer.from(bytes, 'base64')), w, h)?.data
        const printed = JSON.parse(result[0]).map(decode)
        assert.equal(new Set(printed).size, 20)
        assert.ok(printed.every((d) => d?.startsWith('AF1-')))
        assert.deepEqual(printed, originals.map(decode))
        console.log(
          'All 20 rendered PDF codes at 150 dpi decoded in order and matched the original passes.',
        )
      }
      console.log(result.at(-1))
    }
  }
  console.log('Keyboard, dialog focus, reduced motion and PDF rendering passed.')
  await button(page, 'Overview').click()
  await page.getByText('Attendance trend').waitFor()
  for (const layout of layouts) {
    for (const mode of ['Light', 'Dark']) {
      await page.evaluate(([name, mode]) => window.layout(name, mode), [layout, mode])
      await page.locator('.track.' + layout.replaceAll(' ', '_') + '.' + mode).waitFor()
      const result = await new AxeBuilder({ page }).include('.track').withTags(rules).analyze()
      for (const v of result.violations)
        errors.push(
          layout + ' ' + mode + ' ' + v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].failureSummary,
        )
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'All ten dashboard layouts in both light and dark modes passed automated accessibility samples.',
  )
  await ctx.close()
}
