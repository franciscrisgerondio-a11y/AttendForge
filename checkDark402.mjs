import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const app =
  fs.readFileSync('src/builder.jsx', 'utf8').split('createRoot(document.getElementById')[0] +
  fs.readFileSync('sample-entry.txt', 'utf8').replace('...initial(),', "...initial(),mode:'Dark',")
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
  for (const screen of ['Studio'])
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

      await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      async function capture(name) {
        await p.waitForTimeout(180)
        await p.screenshot({ path: '../Releases/QA/' + v + '/' + name + width + '.png' })
        const issues = await p.evaluate(async () =>
          (
            await axe.run(document, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
            })
          ).violations.map((x) => [
            x.id,
            x.nodes.slice(0, 5).map((n) => n.target),
            x.nodes[0].failureSummary,
          ]),
        )
        if (issues.length) console.log(name, width, JSON.stringify(issues))
      }
      await capture('DarkStudio')
      const panel = p.locator('.editSide .controls')
      if (width === 390) {
        await panel.evaluate((el) => el.scrollTo(0, 118))
        await p.waitForTimeout(200)
        assert.ok(
          await panel.evaluate((el) => {
            const head = el.querySelector('.studioEditor > .row:first-child')
            return (
              el.scrollTop > 0 &&
              Math.abs(head.getBoundingClientRect().top - el.getBoundingClientRect().top) < 2
            )
          }),
        )
        await panel.screenshot({ path: '../Releases/QA/' + v + '/ScrolledStudio.png' })
        await panel.evaluate((el) => el.scrollTo(0, 0))
      }
      await p.locator('.catalogLaunch').click()
      await capture('DarkGallery')
      await p.locator('.templateDialog').evaluate((el) => el.scrollTo(0, 200))
      await p.waitForTimeout(150)
      assert.ok(
        await p
          .locator('.templateDialog')
          .evaluate(
            (el) =>
              Math.abs(
                el.querySelector('.modalhead').getBoundingClientRect().top -
                  el.getBoundingClientRect().top,
              ) < 3,
          ),
      )
      await p.locator('dialog.templateDialog button[aria-label=Close]').click()
      if (width === 1440) {
        for (const name of [
          'Brand',
          'Layout',
          'Motion',
          'Components',
          'Media',
          'Screens',
          'QR cards',
          'Saved',
          'More',
        ]) {
          await p.locator('.editGroups').getByText(name, { exact: true }).click()
          await capture('Dark' + name.replace(' ', ''))
        }
      }
      await p.close()
    }
  assert.deepEqual(errors, [])
  console.log('Dark Studio and catalog, all tool panels and scrolled headings passed.')
} finally {
  await browser.close()
}
