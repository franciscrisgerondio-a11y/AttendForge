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
      ['Find a template'].includes(label)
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
  await browse()
  await modal.getByText(/120 templates/).waitFor()
  for (let i = 0; i < 9; i++) await click('Load more', modal)
  assert.equal(await modal.locator('.catalogTile').count(), 120)
  await val('Find a template').fill('Playgroup')
  assert.equal(await modal.locator('.catalogTile').count(), 1)
  await click('Favorite Playgroup')
  await val('Find a template').fill('')
  await val('Template filter').selectOption('Favorites')
  assert.equal(await modal.locator('.catalogTile').count(), 1)
  await axe(p, 'dialog')
  await click('Preview Playgroup')
  await click('Compare current')
  await modal.locator('.track[data-skin="clay"]').waitFor()
  assert.equal(await modal.locator('.track').count(), 2)
  await val('Preview device').selectOption('2')
  await click('Show sign-in')
  await modal.locator('.entry[data-skin="clay"]').waitFor()
  await val('Template 2').selectOption('af-boardroom')
  await val('Preview appearance').selectOption('Dark')
  await modal.locator('.entry.Dark[data-skin="luxe"]').waitFor()
  await click('Show tracker')
  await modal.locator('.track.Dark[data-skin="luxe"]').waitFor()
  for (const width of [320, 390, 768, 1360]) {
    await p.setViewportSize({ width, height: 800 })
    assert.ok(await modal.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), width + ' comparison')
  }
  await click('Library', modal)
  await click('Use', modal)
  await p.locator('.track[data-skin="clay"]').waitFor()
  await click('Undo design change')
  await p.locator('.track:not([data-skin])').waitFor()
  await click('Redo design change')
  await p.locator('.track[data-skin="clay"]').waitFor()
  await val('Shape').selectOption('Pill')
  await expand('Design locks')
  await p.locator('.lockPanel').getByRole('checkbox', { name: 'Shape', exact: true }).check()
  await click('Surprise me')
  assert.equal(await val('Shape').inputValue(), 'Pill')
  await click('Undo design change')
  await expand('Design locks')
  const logo = await p.evaluate(() => {
    const c = document.createElement('canvas'),
      g = c.getContext('2d')
    g.fillStyle = '#112277'
    g.fillRect(0, 0, 300, 150)
    g.fillStyle = '#cc4455'
    g.fillRect(0, 0, 120, 150)
    return c.toDataURL().split(',')[1]
  })
  const photo = { name: 'Test.png', mimeType: 'image/png', buffer: Buffer.from(logo, 'base64') }
  await p.locator('.upload').filter({ hasText: 'Upload logo' }).locator('input').setInputFiles(photo)
  await p.getByText('#112277', { exact: true }).waitFor()
  await p.getByText('#CC4455', { exact: true }).waitFor()
  await expand('Surfaces, charts')
  await p
    .locator('.upload')
    .filter({ hasText: 'Upload background' })
    .locator('input')
    .setInputFiles(photo)
  await p.locator('.track[data-bg="Image"]').waitFor()
  await val('Chart').selectOption('Striped')
  await val('Background').selectOption('Mesh')
  await expand('Per-screen')
  await val('Screen design').selectOption('af-refraction')
  await val('Customize screen').selectOption('Sign in')
  await val('Screen design').selectOption('af-arcade')
  await val('Customize screen').selectOption('Error')
  await val('Screen design').selectOption('af-audit')
  await val('Rendering quality').selectOption('Full quality')
  await click('Scanner', p.locator('.track'))
  await p.locator('.track[data-skin="liquid"][data-quality="Performance"]').waitFor()
  await click('Overview', p.locator('.track'))
  await p.locator('.track[data-skin="clay"]').waitFor()
  await val('Saved design name').fill('Studio backup')
  await click('Save locally')
  const theme = await download('Save theme')
  const json = JSON.parse(theme)
  assert.equal(json.studio.screens.Scanner, 'liquid')
  assert.ok(!json.roles && !json.owner && !json.school)
  await click('Surprise me')
  await p
    .locator('.studioEditor input[accept=".json"]')
    .setInputFiles({ name: 'Theme.json', mimeType: 'application/json', buffer: theme })
  await p.locator('.track[data-skin="clay"]').waitFor()
  await p.reload()
  await p.getByText('Attendance trend').waitFor()
  await click('Brand & layout')
  await click('Studio backup')
  await browse()
  await val('Template filter').selectOption('Favorites')
  assert.equal(await modal.locator('.catalogTile').count(), 1)
  await val('Template filter').selectOption('Any')
  for (const width of [320, 390, 768, 1360]) {
    await p.setViewportSize({ width, height: 785 })
    assert.ok(
      await modal.evaluate(
        (d) =>
          d.scrollWidth <= d.clientWidth + 1 &&
          [...d.querySelectorAll('.catalogTile,.catalogTools,.modalhead,button')].every(
            (b) => b.scrollWidth <= b.clientWidth + 2,
          ),
      ),
      width + ' gallery',
    )
  }
  await click('Close', modal)
  await click('Export')
  const z = await JSZip.loadAsync(await download('Generate tracker ZIP'))
  const read = (path) => z.file(path).async('text')
  const data = JSON.parse(await read('dist/school.json')),
    css = await read('dist/app.css')
  assert.equal(data.appearance.base.id, 'clay')
  assert.equal(data.appearance.screens['Sign in'].font, 'Pixel')
  assert.equal(data.appearance.image, '')
  assert.ok(!data.studio && !data.owner && !data.roles)
  assert.ok(
    css.includes('[data-skin="pixel"]') &&
      css.includes('[data-skin="liquid"]') &&
      !css.includes('[data-skin="deco"]'),
  )
  assert.match(css, /@font-face\{font-family:AFPixel/)
  assert.doesNotMatch(css, /@font-face\{font-family:AFMono/)
  assert.doesNotMatch(await read('dist/app.js'), /Design gallery|Surprise me|Studio backup/)
  assert.ok(!Object.keys(z.files).some((s) => s.startsWith('editorFonts/')))
  assert.equal(JSON.parse(await read('private/project.attendforge')).studio.edits.chart, 'Striped')
  const headers = Object.fromEntries(
    JSON.parse(await read('firebase.json')).hosting.headers[0].headers.map((x) => [x.key, x.value]),
  )
  let fail = false
  server = createServer(async (req, res) => {
    const file = req.url === '/' ? 'index.html' : req.url.slice(1)
    const resource = z.file('dist/' + file),
      service = file === 'service.json'
    if (file === 'school.json' && fail) await new Promise((r) => setTimeout(r, 150))
    if ((!resource && !service) || (service && fail)) {
      res.writeHead(404)
      return res.end('missing')
    }
    const mime = {
      js: 'text/javascript',
      html: 'text/html',
      css: 'text/css',
      json: 'application/json',
      png: 'image/png',
      webmanifest: 'application/manifest+json',
    }
    res.writeHead(200, { ...headers, 'Content-Type': mime[file.split('.').pop()] })
    res.end(
      service
        ? JSON.stringify({
            projectId: 'demo-test',
            appId: '1:111:web:abc',
            authDomain: '127.0.0.1',
            apiKey: 'fixture-only',
            endpoint: 'http://127.0.0.1',
          })
        : await resource.async('nodebuffer'),
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const site = await b.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 740 } })
  await site.route('**/*', (route) =>
    route.request().url().startsWith('http://127.0.0.1:') ? route.continue() : route.abort(),
  )
  const live = await site.newPage()
  listen(live)
  live.setDefaultTimeout(12000)
  await live.goto('http://127.0.0.1:' + server.address().port)
  await live.locator('.entry[data-skin="pixel"] .google').waitFor()
  assert.ok(await live.evaluate(async () => !!(await document.fonts.load('14px AFPixel')).length))
  await axe(live, '.entry')
  await click('Offline scanner', live)
  await live.locator('.entry[data-camera="on"][data-quality="Performance"]').waitFor()
  fail = true
  await live.reload()
  await live.locator('.entry[data-area="Error"][data-skin="swiss"]').waitFor()
  fail = false
  await click('Retry', live)
  await live.locator('.entry[data-skin="pixel"] .google').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    engine +
      ' gallery, comparison, overrides, locks, palette, uploads, favorites, persistence, undo/redo, selected fonts, tracker ZIP, local sign-in, offline scanner and setup recovery passed.',
  )
} finally {
  await b.close()
  server?.close()
}
