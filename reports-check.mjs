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
  for (const screen of ['Reports', 'Activity'])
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
      if (screen === 'Reports') {
        assert.match(await p.innerText('.reportSummary'), /160/)
        await p.getByText('Report tools and layouts').click()
        await p.getByText('Import attendance history').waitFor()
      } else {
        await p.getByLabel('Search activity').fill('never-matches-here')
        await p.getByText(/^0 of .* events/).waitFor()
        await p.getByText('Clear activity search').click()
      }
      await p.close()
    }
  assert.deepEqual(errors, [])
  console.log('Reports and activity passed six WCAG samples and report tools and activity filter checks')
} finally {
  await browser.close()
}
