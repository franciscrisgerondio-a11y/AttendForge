import { chromium, webkit, firefox } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
const engine = process.env.ENGINE || 'chromium'
const b = await (engine === 'chromium'
  ? chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  : { firefox, webkit }[engine].launch())
const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, offline: true })
const p = await ctx.newPage(),
  errors = []
p.setDefaultTimeout(12000)
const listen = (page) => page.on('pageerror', (e) => errors.push(e.message))
listen(p)
const modal = p.locator('dialog[open]')
const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
const val = (label, root = p) =>
  root
    .getByRole(
      ['Find designs'].includes(label)
        ? 'searchbox'
        : ['Institution', 'Full name', 'Google account', 'Saved design name'].includes(label)
          ? 'textbox'
          : 'combobox',
      { name: label, exact: true },
    )
    .first()
const expand = (x) => p.locator('.controls summary').filter({ hasText: x }).first().click()
const browse = () => click('Template library 120 templates')
const download = async (name) => {
  const result = p.waitForEvent('download')
  await click(name)
  return readFileSync(await (await result).path())
}
const axe = async (page, selector) => {
  const result = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  assert.deepEqual(
    result.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
    [],
  )
}
let server
try {
  await p.goto(pathToFileURL(resolve('AttendForge.html')).href + '#advanced')
  await p.getByText('Attendance trend').waitFor()
  await val('Institution').fill('Design School')
  await val('Google account').fill('director@example.org')
  await val('Full name').fill('Test Owner')
  await click('Brand & layout')
  const change = async (label, value, root = p) => val(label, root).selectOption(value)
  const view = (name) =>
    p
      .locator('.stage [data-area="' + name + '"]')
      .first()
      .waitFor()
  const pal = p.locator('#palette7'),
    fx = p.locator('#motion7')
  await expand('Brand palette')
  await click('Use brand pair')
  await click('+ Add color')
  await p.getByLabel('Swatch name').fill('School gold')
  await p.getByLabel('Hex value').fill('#ffcc22')
  await change('Action', { index: 3 }, pal)
  await view('Overview')
  assert.equal(
    await p.locator('.stage .track').evaluate((el) => el.style.getPropertyValue('--pick-action')),
    '#ffcc22',
  )
  await click('Move color earlier')
  await click('Lock swatch')
  assert.ok(await pal.getByRole('button', { name: 'Delete color' }).isDisabled())
  await click('Lock swatch')
  await expand('Background gradient')
  await click('Add selected color as stop')
  await pal.locator('.swatches7 button').first().click()
  await click('Add selected color as stop')
  await p.locator('.stage [data-bg=Gradient]').waitFor()
  await expand('Generate or extract')
  await change('Palette method', 'Triadic')
  await click('Suggest colors')
  await click('Append colors')
  assert.equal(await pal.locator('.swatches7 button').count(), 6)
  await expand('Palette files')
  const file = await download('Export palette')
  await pal
    .locator('input[type=file]')
    .setInputFiles({ name: 'Palette.json', mimeType: 'application/json', buffer: file })
  await click('Append colors')
  assert.equal(await pal.locator('.swatches7 button').count(), 12)
  await expand('Brand palette')
  await expand('Animations & motion')
  await change('Animation preset', 'Playful', fx)
  await change('Animation category', 'Buttons', fx)
  await change('Animation effect', 'Bounce', fx)
  await click('Replay animation', fx)
  await expand('Timing, movement')
  await change('Trigger', 'Hover', fx)
  await change('Easing', 'Spring', fx)
  await expand('Per-screen styles')
  await change('Customize screen', 'Reports')
  await change('Screen design', 'af-gilded')
  await view('Reports')
  await change('Screen property', 'layout')
  await change('Screen Layout', 'Campus')
  await p.locator('.stage .track.Campus[data-skin=deco]').waitFor()
  await change('Preview mode', 'Pinned')
  await change('Screen design', 'af-evergreen')
  await p.locator('.stage .track.Campus[data-skin=soft]').waitFor()
  await change('Preview mode', 'Before and after')
  await p.locator('.compareFrames .track[data-skin=deco]').waitFor()
  await p.locator('.compareFrames .track[data-skin=soft]').waitFor()
  await change('Preview mode', 'Multi-device')
  await p.locator('.compareFrames .track').nth(2).waitFor()
  await change('Preview mode', 'Affected screens')
  await p.locator('.compareFrames .track').first().waitFor()
  await change('Preview mode', 'Automatic')
  await change('Customize screen', 'Sign in')
  await change('Screen design', 'af-arcade')
  await view('Sign in')
  await p.getByText('Sign in with Google').first().waitFor()
  await change('Customize screen', 'Error')
  await view('Error')
  await click('Simulate')
  for (const s of [
    'Empty roster',
    'Large roster',
    'Duplicate scan',
    'Offline mode',
    'Sync pending',
    'Loading',
    'Successful export',
    'QR card',
    'Student form',
    'Notification',
    'Status examples',
    'Normal',
  ]) {
    await change('Sample state', s)
    await p.waitForTimeout(60)
    assert.equal(await p.locator('.stage .entry,.stage .track').count(), 1, s)
  }
  for (const width of [320, 390, 768, 1024, 1366]) {
    await p.setViewportSize({ width, height: 860 })
    await p.waitForTimeout(120)
    const bad = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.advanced7,.directorRow,.assignment7,.swatchEdit,.wizard,.studio,.controls,.studioEditor,.advanced7 button,.advanced7 .field,.advanced7 summary,.jump7',
        ),
      ]
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 3)
        .map((el) => [
          el.className || el.tagName,
          el.textContent.slice(0, 15),
          el.scrollWidth,
          el.clientWidth,
        ]),
    )
    assert.deepEqual(bad, [], width + 'px')
    if (process.env.PICS) await p.screenshot({ path: '/tmp/editor' + width + '.png' })
  }
  if (engine === 'chromium') await axe(p, '.studioEditor')
  await p.setViewportSize({ width: 390, height: 844 })
  await click('Preview', p.locator('.wizard footer'))
  await click('Edit design')
  await p.locator('.editingDrawer').waitFor()
  await change('Customize screen', 'Team')
  await view('Team')
  await click('Hide editing panel')
  await click('Close preview')
  await p.setViewportSize({ width: 1366, height: 860 })
  const theme = JSON.parse(await download('Save theme'))
  assert.equal(theme.studio.advanced.colors.length, 12)
  await click('Export')
  const z = await JSZip.loadAsync(await download('Generate tracker ZIP'))
  const a = JSON.parse(await z.file('dist/school.json').async('text')).appearance
  assert.equal(a.base.fx.Buttons.event, 'Hover')
  assert.equal(a.base.fx.Buttons.name, 'Bounce')
  assert.equal(a.screens.Reports.shell.layout, 'Campus')
  assert.equal(a.base.vars['--pick-action'], '#ffcc22')
  assert.ok(!JSON.stringify(a).includes('School gold'))
  assert.deepEqual(errors, [])
  console.log(engine, 'palette, motion, screen edits, comparison, samples, sizes and export passed.')
} finally {
  if (errors.length) console.log(errors)
  await b.close()
}
