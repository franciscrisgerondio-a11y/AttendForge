import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const app =
  fs.readFileSync('src/builder.jsx', 'utf8').split('createRoot(document.getElementById')[0] +
  fs.readFileSync('sample-entry.txt', 'utf8')
const bundle = await build({
  stdin: { contents: app, resolveDir: process.cwd() + '/src', loader: 'jsx' },
  bundle: true,
  write: false,
  minify: true,
  loader: { '.wasm': 'binary' },
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'templates',
      setup(b) {
        b.onResolve({ filter: /^virtual:/ }, (args) => ({ path: args.path, namespace: 'empty' }))
        b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'export default {}' }))
      },
    },
  ],
})
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const v = process.env.V
const errors = []
try {
  for (const screen of ['Studio', 'Overview', 'Scanner'])
    for (const [width, height] of [
      [390, 844],
      [768, 1024],
      [1440, 900],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height },
        offline: true,
        reducedMotion: 'reduce',
      })
      p.setDefaultTimeout(6000)
      p.on('pageerror', (e) => errors.push(e.message))
      await p.route('http://localhost/**', (r) =>
        r.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><html lang="en"><title>AttendForge</title><div id="root"></div></html>',
        }),
      )
      await p.goto('http://localhost/#' + screen)
      await p.addStyleTag({ path: 'operator/site/app.css' })
      await p.addScriptTag({ content: bundle.outputFiles[0].text })
      await p.locator('.track').first().waitFor()
      await p.evaluate(() => document.fonts.ready)
      await p.waitForTimeout(200)
      await p.screenshot({ path: '../Releases/QA/' + v + '/' + screen + width + '.png' })
      await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      const issues = await p.evaluate(async () => {
        const a = await axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        })
        return [
          ...a.violations.map((x) => x.id + ' ' + x.nodes[0].target + ' ' + x.nodes[0].failureSummary),
          ...[
            ...document.querySelectorAll(
              'html,.quickPreview,.previewTools,.editTop,.viewportinner,.editSide .controls',
            ),
          ]
            .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
            .map((n) => n.className + ' overflow'),
        ]
      })
      assert.deepEqual(issues, [], screen + ' ' + width + ' ' + issues.join())
      if (screen === 'Studio') {
        const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
        assert.equal(await p.getByLabel('Preview screen', { exact: true }).inputValue(), 'Overview')
        if (width < 831) {
          const t = p.locator('.quickPreview')
          const h = (await t.boundingBox()).height
          await click('More editing space')
          assert.ok((await t.boundingBox()).height < h)
          await click('More preview space')
        }
        await click('Template library 120 templates')
        await p.getByLabel('Find a template').fill('University')
        await click('Use')
        await click('Compare original')
        await click('Show edits')
        await click('Cancel')
        await p.locator('dialog[open]').getByRole('button', { name: 'Cancel' }).click()
        assert.ok(!(await p.evaluate(() => window.cancelled)))
        if (v >= '2.5.1') {
          const tab = async (n) => {
            if (width < 761) {
              await click('Design menu')
              await p.locator('.afDrawer').getByText(n, { exact: true }).click()
            } else await p.locator('.editGroups').getByText(n, { exact: true }).click()
          }
          await click('Template library 120 templates')
          await p.getByLabel('Find a template').fill('')
          await p.getByLabel('Collection', { exact: true }).selectOption('Nature')
          await p.screenshot({ path: '../Releases/QA/' + v + '/Collections' + width + '.png' })
          await p.getByLabel('Find a template').fill('Evergreen')
          await click('Use')
          assert.equal(await p.locator('.track').first().getAttribute('data-skin'), 'soft')
          await click('Undo design change')
          if (v >= '2.5.2') {
            await tab('Motion')
            await p.locator('.profileGrid button').filter({ hasText: 'Spring' }).click()
            const replay = p.locator('.benchActions button')
            assert.ok(await replay.isDisabled())
            await p.emulateMedia({ reducedMotion: 'no-preference' })
            await replay.click()
            await p.locator('.motionDesk > .field select').selectOption('None')
            await p.screenshot({ path: '../Releases/QA/' + v + '/Motion' + width + '.png' })
            assert.equal(await p.locator('.track').first().getAttribute('data-bg-still'), 'yes')
            await p.emulateMedia({ reducedMotion: 'reduce' })
          }
        }
        await click('Apply design')
        assert.equal(await p.evaluate(() => window.saved.studio.id), 'swiss')
      }
      await p.close()
    }
  assert.deepEqual(errors, [])
  console.log(
    'Studio, Overview and Scanner passed nine WCAG samples, widths, compare, cancel and apply checks',
  )
} finally {
  await browser.close()
}
