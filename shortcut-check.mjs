import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const app =
  fs.readFileSync('src/builder.jsx', 'utf8').split('createRoot(document.getElementById')[0] +
  fs.readFileSync('sample-entry.txt', 'utf8').replace('d.view=location.hash.slice(1);', '')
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
  for (const screen of ['Overview'])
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
      assert.match(
        await p.locator('.attendanceSummary small').first().innerText(),
        /110 arrivals · 160 records/,
      )
      await p.getByRole('button', { name: 'Open scanner', exact: true }).click()
      await p.locator('.trackerHeading h1').filter({ hasText: 'Scanner' }).waitFor()
      console.log(width, 'attendance summary and scanner shortcut passed')
      await p.close()
    }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
