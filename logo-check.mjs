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
      if (width < 761) {
        await p.getByRole('button', { name: 'Design menu' }).click()
        await p.locator('.afDrawer').getByText('Media', { exact: true }).click()
      } else await p.locator('.editGroups').getByText('Media', { exact: true }).click()
      const data = {
        v: '5.8.0',
        fr: 24,
        ip: 0,
        op: 24,
        w: 96,
        h: 96,
        assets: [],
        layers: [
          {
            ty: 1,
            ind: 1,
            sw: 96,
            sh: 96,
            sc: '#006856',
            ks: {
              o: { a: 0, k: 100 },
              r: { a: 0, k: 0 },
              p: { a: 0, k: [48, 48, 0] },
              a: { a: 0, k: [48, 48, 0] },
              s: { a: 0, k: [100, 100, 100] },
            },
            ip: 0,
            op: 24,
            st: 0,
            sr: 1,
            bm: 0,
          },
        ],
      }
      await p
        .locator('.mediaDesk input[type=file]')
        .first()
        .setInputFiles({
          name: 'example.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(data)),
        })
      await p.getByText('Keep still logo').waitFor()
      await p.locator('.mediaDesk input[type=file]').last().setInputFiles('/tmp/banner.webm')
      await p.getByText('Use frame and video').click()
      await p.locator('.motionBanner img').first().waitFor()
      await p.emulateMedia({ reducedMotion: 'no-preference' })
      await p.waitForFunction(() => document.querySelector('.motionBanner video')?.currentTime > 0)
      await p.screenshot({ path: '../Releases/QA/' + v + '/Media' + width + '.png' })
      await p.getByText('Pause banner').first().click()
      await p.locator('.motionBanner img').first().waitFor()
      await p.getByRole('button', { name: 'Apply design', exact: true }).click()
      assert.ok(await p.evaluate(() => window.saved.studio.easy.film.startsWith('data:video/webm')))
      assert.ok(await p.evaluate(() => window.saved.studio.easy.strip.startsWith('data:image/')))
      await p.close()
    }
  assert.deepEqual(errors, [])
  console.log('Video upload, poster, motion preference, playback, pause and save passed at three widths')
} finally {
  await browser.close()
}
