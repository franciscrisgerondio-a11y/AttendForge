import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const app =
  fs.readFileSync('src/builder.jsx', 'utf8').split('createRoot(document.getElementById')[0] +
  fs
    .readFileSync('sample-entry.txt', 'utf8')
    .replace('...initial(),', "...initial(),mode:sessionStorage.getItem('tone')||'Light',")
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

      for (const mode of ['Light', 'Dark']) {
        if (mode === 'Dark') {
          await p.evaluate(() => sessionStorage.setItem('tone', 'Dark'))
          await p.reload()
          await p.addStyleTag({ path: 'operator/site/app.css' })
          await p.addScriptTag({ content: bundle.outputFiles[0].text })
          await p.locator('.track').first().waitFor()
        }
        await p.waitForTimeout(200)
        const dialog = p.locator('.templateDialog')
        const launch = p.getByRole('button', { name: 'Template library 120 templates', exact: true })
        await launch.waitFor()
        assert.equal(await p.locator('.catalogLaunch').count(), 1)
        assert.equal(await p.locator('.templates2,.collectionShelf,.designShelf').count(), 0)
        assert.equal(await p.locator('.qDesign').getAttribute('data-tone'), mode)
        await p.screenshot({ path: '../Releases/QA/' + v + '/' + mode + 'Studio' + width + '.png' })
        await launch.click()
        await p.waitForTimeout(180)
        await p.screenshot({ path: '../Releases/QA/' + v + '/' + mode + 'Gallery' + width + '.png' })
        await dialog.getByRole('button', { name: 'Close' }).click()
      }
      await p.close()
    }
  assert.deepEqual(errors, [])
  console.log('One library in both modes across three widths')
} finally {
  await browser.close()
}
