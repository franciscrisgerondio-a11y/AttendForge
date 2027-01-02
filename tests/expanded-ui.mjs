import { AxeBuilder } from '@axe-core/playwright'
import assert from 'node:assert/strict'
export async function expandedUI(origin, browser, engine) {
  const ctx = await browser.newContext({
    reducedMotion: 'reduce',
    viewport: { width: 360, height: 800 },
  })
  try {
    const p = await ctx.newPage()
    const failures = []
    p.on('pageerror', (e) => failures.push(e.message))
    p.setDefaultTimeout(12000)
    await p.goto(origin + '/lab')
    await p.getByText('Attendance trend').first().waitFor()
    const btn = (name) => p.getByRole('button', { name, exact: true }).first()
    await btn('Menu').click()
    await p.locator('.afDrawer').getByRole('button', { name: 'Sign out' }).waitFor()
    await btn('Close menu').click()
    await p.locator('.filterSwitch').click()
    const start = p.getByLabel('From', { exact: true })
    await start.fill('2099-12-31')
    await p.getByText('Choose an end date on or after the start date.').waitFor()
    await btn('Clear filters').click()
    await p.getByText('Attendance trend').first().waitFor()
    await p.locator('.filterSwitch').click()
    assert.ok(!(await p.getByLabel('From', { exact: true }).isVisible()))
    await btn('Search everything').click()
    const search = p.getByLabel('Find a page, person or session')
    await search.waitFor()
    assert.ok(await search.evaluate((el) => el === document.activeElement))
    await p.keyboard.press('Escape')
    await search.waitFor({ state: 'hidden' })
    await p.keyboard.press('Control+k')
    await search.fill('barcode')
    await search.press('ArrowDown')
    await p.keyboard.press('Enter')
    await p.locator('.trackerHeading h1').getByText('Scanner').waitFor()
    for (const mode of ['Light', 'Dark']) {
      await p.evaluate((m) => window.layout('Classic', m), mode)
      for (const width of [360, 1280, 320, 768]) {
        await p.setViewportSize({ width, height: 800 })
        for (const name of [
          'Overview',
          'Students',
          'Sessions',
          'Scanner',
          'Reports',
          'Team',
          'Settings',
          'Activity',
          'Health',
        ]) {
          const el = p.locator('aside nav button[aria-label="' + name + '"]').first()
          if (!(await el.count())) continue
          await el.evaluate((e) => e.click())
          await p.locator('.trackerHeading h1').getByText(name, { exact: true }).waitFor()
          await p.evaluate(async () => {
            await document.fonts.ready
            await new Promise(requestAnimationFrame)
          })
          if (process.env.SNAPSHOTS && (width === 360 || width === 1280))
            await p.screenshot({ path: process.env.SNAPSHOTS + '/' + mode + name + width + '.png' })
          await p.evaluate(() =>
            document.querySelectorAll('main details').forEach((d) => {
              if (!d.closest('.trackerTools')) d.open = true
            }),
          )
          await p.evaluate(async () => {
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
          })
          const issues = await p.evaluate(() => {
            const out = []
            for (const e of document.querySelectorAll('main *')) {
              if (!e.getClientRects().length || e.closest('.scroll,.dataScroll,svg,table,dialog'))
                continue
              const r = e.getBoundingClientRect()
              if (!r.width) continue
              if (
                e.matches('.chart b') &&
                r.height > 0 &&
                getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)' &&
                getComputedStyle(e).backgroundImage === 'none'
              )
                out.push('Invisible attendance bar')
              if (e.matches('input[type=checkbox]') && r.width > 32) out.push('Oversized checkbox')
              if (e.closest('.chart')) continue
              if (
                r.right > innerWidth + 1 ||
                (e.scrollWidth > e.clientWidth + 3 &&
                  e.clientWidth &&
                  !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName) &&
                  !['auto', 'scroll'].includes(getComputedStyle(e).overflowX))
              )
                out.push([
                  e.tagName,
                  e.className,
                  e.textContent.slice(0, 17),
                  Math.round(r.right),
                  e.scrollWidth - e.clientWidth,
                ])
            }
            return out
          })
          if (issues.length) failures.push([mode, width, name, issues.slice(-5)])
          if (width === 360 && engine === 'chromium') {
            const r = await new AxeBuilder({ page: p })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
              .analyze()
            for (const v of r.violations)
              failures.push([mode, name, v.id, v.nodes[0].target, v.nodes[0].failureSummary])
          }
          await p.evaluate(() =>
            document.querySelectorAll('main details').forEach((d) => (d.open = false)),
          )
        }
      }
      console.log(engine, mode, 'expanded pages', JSON.stringify(failures.slice(0, 6)))
    }
    assert.deepEqual(failures, [])
  } finally {
    await ctx.close()
  }
}
