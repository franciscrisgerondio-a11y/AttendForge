import { firefox, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { layouts, sections } from '../src/model.js'
import { AxeBuilder } from '@axe-core/playwright'

const sizes = [
  [320, 693],
  [390, 844],
  [600, 800],
  [660, 850],
  [661, 840],
  [768, 1024],
  [844, 390],
  [1024, 768],
  [1131, 720],
  [1440, 900],
  [1920, 1080],
]
const button = (root, text) => root.getByRole('button', { name: text, exact: true }).first()
const frames = (p) =>
  p.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
  })
export async function responsive(origin, chrome, engine) {
  assert.ok(['chromium', 'firefox', 'webkit'].includes(engine))
  const browser = engine === 'chromium' ? chrome : await { firefox, webkit }[engine].launch()
  const ctx = await browser.newContext({
    viewport: { width: 320, height: 693 },
    reducedMotion: 'reduce',
  })
  const errors = new Set()
  let count = 0
  try {
    const p = await ctx.newPage()
    p.setDefaultTimeout(12000)
    p.on('pageerror', (err) => errors.add(err.message))
    const size = ([width, height]) => p.setViewportSize({ width, height })
    const check = async (tag) => {
      await frames(p)
      const issues = await p.evaluate(() => {
        const res = []
        const record = (name, node) =>
          res.push(
            name +
              ' ' +
              (node?.className || node?.localName || '') +
              ' ' +
              (node?.textContent || '').trim().slice(0, 24),
          )
        if (document.documentElement.scrollWidth > innerWidth + 1) record('whole page overflow')
        const scope =
          document.querySelector('dialog[open]') ||
          document.querySelector('.studio.expanded') ||
          document
        for (const el of scope.querySelectorAll(
          '.track,aside,.navStrip,header,main,footer,.controls,.card,.wizard,.studiobar,.row,.pair,.field,.stack,button,summary,h1,h2,.btn,.note,.pass,.dataScroll tr',
        )) {
          if (!el.clientWidth || !el.clientHeight) continue
          if (el.scrollWidth > el.clientWidth + 2) record('overflow', el)
        }
        for (const nav of scope.querySelectorAll('.navStrip nav')) {
          const current = nav.querySelector('[aria-current]')
          if (!current || !nav.clientWidth) continue
          const outer = nav.getBoundingClientRect(),
            item = current.getBoundingClientRect()
          if (item.left < outer.left - 2 || item.right > outer.right + 2)
            record('selected label clipped', current)
          if (getComputedStyle(nav).flexDirection === 'row') {
            const chips = [...nav.children]
            for (let i = 1; i < chips.length; i++)
              if (chips[i - 1].getBoundingClientRect().right > chips[i].getBoundingClientRect().left + 1)
                record('overlap', chips[i])
            if (nav.scrollWidth > nav.clientWidth + 2 && !nav.parentNode.hasAttribute('data-pages'))
              record('no arrow controls', nav)
          }
        }
        const modal = document.querySelector('dialog[open]')
        if (
          modal &&
          (modal.scrollWidth > modal.clientWidth + 1 ||
            modal.getBoundingClientRect().bottom > innerHeight + 1)
        )
          record('modal boundary', modal)
        const bottom = document.querySelector('#root>.track.Bottom aside')
        if (bottom && bottom.getBoundingClientRect().bottom > innerHeight + 1)
          record('bottom navigation off screen', bottom)
        return [...new Set(res)]
      })
      for (const issue of issues) errors.add(tag + ' at ' + p.viewportSize().width + 'px ' + issue)
      count++
    }
    const inspect = async (tag, dimensions = sizes) => {
      for (const pair of dimensions) {
        await size(pair)
        await check(tag)
      }
    }
    async function arrows(locator) {
      const strip = p.locator(locator)
      const next = strip.locator('.stripArrow').last()
      const previous = strip.locator('.stripArrow').first()
      const nav = strip.locator('nav')
      for (const [control, sign] of [
        [next, 1],
        [previous, -1],
      ]) {
        let attempts = 0
        while (await control.isEnabled()) {
          assert.ok(++attempts <= 10, 'navigation paging did not reach the edge')
          const start = await nav.evaluate((n) => n.scrollLeft)
          await control.click()
          await frames(p)
          const end = await nav.evaluate((n) => n.scrollLeft)
          assert.ok((end - start) * sign > 0, 'arrow moves in the correct direction')
        }
        assert.ok(attempts >= 1)
      }
    }
    async function axe(tag) {
      if (engine !== 'chromium') return
      const result = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      for (const v of result.violations)
        errors.add(tag + ' ' + v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].failureSummary)
    }
    await ctx.setOffline(true)
    await p.goto(pathToFileURL(resolve('docs/START-HERE.html')).href)
    await p.locator('details').evaluateAll((list) => list.forEach((d) => (d.open = true)))
    await inspect('deploy guide', [sizes[0], sizes[5], sizes[9]])
    await size(sizes[0])
    await p.goto(pathToFileURL(resolve('AttendForge.html')).href + '#advanced')
    await p.getByText('Attendance trend').waitFor()
    await frames(p)
    const drawer = async (name) => {
      await button(p, name).click()
      const panel = p.locator('dialog.afDrawer[open]')
      await panel.waitFor()
      return panel
    }
    const setupMenu = await drawer('Setup menu')
    assert.equal(await setupMenu.locator('section button').count(), 6)
    await button(setupMenu, 'Close menu').click()
    await size(sizes[5])
    await frames(p)
    if (await p.locator('.steps .stripArrow').last().isVisible()) await arrows('.steps .navStrip')
    await size(sizes[0])
    const steps = p.locator('.steps nav')
    for (const name of [
      'Project setup',
      'Attendance',
      'Roles & access',
      'Brand & layout',
      'Maintenance',
      'Review & export',
    ]) {
      await button((await steps.isVisible()) ? steps : await drawer('Setup menu'), name).click()
      if (name === 'Project setup') {
        await p
          .getByLabel('Institution', { exact: true })
          .fill('Westbridge International Academy of the Arts and Sciences')
        await p
          .getByLabel('Tracker name', { exact: true })
          .fill('My attendance tracker for first and second term')
      }
      await p.locator('.controls details').evaluateAll((list) => list.forEach((d) => (d.open = true)))
      await inspect('builder ' + name)
      if (name === 'Roles & access') {
        await size(sizes[0])
        await button(p, 'Compare permissions').click()
        await check('role comparison')
        await p.locator('dialog .comparison').evaluate((el) => {
          el.scrollTop = 200
          el.scrollLeft = 100
        })
        await button(p.locator('dialog'), 'Close').click()
      }
    }
    await size(sizes[0])
    await frames(p)
    await button(p, 'Projects').click()
    await check('projects')
    await button(p.locator('dialog'), 'Close').click()
    await button(p, 'Expand preview').click()
    await frames(p)
    assert.equal(await button(p, 'Phone preview').getAttribute('aria-pressed'), 'true')
    await check('expanded')
    await size([844, 390])
    await check('expanded landscape')
    await p.keyboard.press('Escape')
    await p.locator('.studio.expanded').waitFor({ state: 'detached' })
    console.log(engine, 'six setup steps, preview, dialogs and navigation checked.')
    await ctx.setOffline(false)
    await ctx.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(origin + '/')
        ? route.continue()
        : route.abort(),
    )
    await p.goto(origin)
    await p.getByText('Sign in with Google').waitFor()
    await inspect('sign-in', [sizes[0], sizes[6], sizes.at(-1)])
    await button(p, 'Offline scanner').click()
    await p.getByLabel('Offline passphrase').waitFor()
    await inspect('offline unlock', [sizes[0], sizes[6], sizes[5]])
    await p.goto(origin + '/lab')
    await p.getByText('Attendance trend').waitFor()
    await size(sizes[0])
    await frames(p)
    const menu = await drawer('Menu')
    assert.ok((await menu.locator('section button').count()) >= sections.length)
    await button(menu, 'Close menu').click()
    await p.evaluate(() => window.layout('Academy', 'Light', { nav: 'Top' }))
    await size(sizes[5])
    await frames(p)
    if (await p.locator('.track .stripArrow').last().isVisible()) await arrows('.track .navStrip')
    await p.evaluate(() => window.layout('Academy', 'Light'))
    await size(sizes[0])
    const open = async (n) => {
      if (n === 'Students') n = 'Members'
      const nav = p.locator('.track nav')
      await button((await nav.isVisible()) ? nav : await drawer('Menu'), n).click()
      await p.getByRole('heading', { name: n, exact: true }).first().waitFor()
    }
    for (const section of sections) {
      await open(section)
      if (section === 'Reports') await p.locator('.reportSummary > div').filter({ hasText: /Records\s*140$/ }).waitFor()
      await p.locator('main details').evaluateAll((list) => list.forEach((d) => (d.open = true)))
      await inspect('tracker ' + section)
      if (['Students', 'Sessions', 'Team', 'Reports'].includes(section)) {
        await size(sizes[0])
        await frames(p)
        assert.equal(await p.locator('.dataScroll .columnLabel').first().isVisible(), true, section)
        if (section === 'Students') {
          await button(p, 'Add member').click()
          await check('new student')
          await button(p.locator('dialog'), 'Close').click()
          await button(p.locator('tr').filter({ hasText: 'S-120' }), 'QR').click()
          await p.locator('.pass img').first().waitFor()
          await inspect('QR modal', [sizes[0], sizes[6]])
          await button(p.locator('dialog'), 'Close').click()
        }
      }
    }
    console.log(engine, 'nine tracker pages, sign-in and offline unlock checked.')
    await open('Overview')
    for (const [i, layout] of layouts.entries()) {
      await p.evaluate(
        ([layout, i]) =>
          window.layout(layout, i % 2 ? 'Dark' : 'Light', {
            density: 'Large',
            spacing: 'Spacious',
            inputStyle: 'Filled',
            school: 'Westbridge International Academy of the Arts and Sciences',
            buttons: i % 2 ? 'Outline' : 'Soft',
          }),
        [layout, i],
      )
      await p.locator('.track.' + layout.replaceAll(' ', '_')).waitFor()
      await inspect(layout, [sizes[0], sizes[3], sizes[4], sizes[5], sizes[6], sizes[9]])
    }
    await p.evaluate(() => window.layout('Academy', 'Dark', { buttons: 'Soft', inputStyle: 'Filled' }))
    await size([390, 844])
    await open('Students')
    await axe('dark student list')
    await open('Settings')
    await axe('dark settings')
    await open('Reports')
    await p.locator('.reportSummary > div').filter({ hasText: /Records\s*140$/ }).waitFor()
    await button(p, 'Next').click()
    await p.getByText('2 of 2').waitFor()
    await button(p, 'Previous').click()
    await p.getByText('1 of 2').waitFor()
    if (engine === 'chromium') {
      await p.emulateMedia({ forcedColors: 'active' })
      await open('Settings')
      await inspect('forced colors', [sizes[0], sizes[5], sizes[9]])
      await p.emulateMedia({ forcedColors: 'none' })
    }
    assert.deepEqual([...errors], [])
    console.log(
      engine,
      count,
      'responsive view checks passed across 320–1920 px, portrait and landscape.',
    )
  } finally {
    await ctx.close()
    if (browser !== chrome) await browser.close()
  }
}
