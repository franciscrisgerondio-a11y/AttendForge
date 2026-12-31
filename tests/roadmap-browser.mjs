import { build } from 'esbuild'
import { chromium, firefox, webkit } from '@playwright/test'
const engine = process.env.ENGINE || 'chromium'
const b = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
try {
  const p = await b.newPage({ viewport: { width: 360, height: 800 } })
  await p.route('http://localhost/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>Tests</title><div id="root"></div></html>',
    }),
  )
  await p.goto('http://localhost/')
  const bundle = await build({
    entryPoints: ['tests/roadmap-browser.jsx'],
    bundle: true,
    loader: { '.wasm': 'binary' },
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    globalName: 'checks',
  })
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  const names = await p.evaluate(() => Object.keys(window.checks))
  for (const name of names.filter((x) => !process.argv[2] || x === process.argv[2])) {
    await p.evaluate((n) => window.checks[n](), name)
    console.log('PASS', name)
  }
  if (process.argv[2] && !names.includes(process.argv[2])) throw Error('Missing test')
} finally {
  await b.close()
}
