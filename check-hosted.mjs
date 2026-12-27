// Exercise the shipped authentication code and headers without Google credentials.
import { chromium } from '@playwright/test'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'operator/site/'
const headers = Object.fromEntries(
  readFileSync(dir + '_headers', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((s) => s.trim().split(/: (.*)/)),
)
const srv = createServer((req, res) => {
  const path = req.url === '/' ? 'index.html' : req.url.slice(1)
  if (path === 'config.js' || path === 'sw.js') {
    res.writeHead(200, { ...headers, 'content-type': 'text/javascript' })
    return res.end(
      path === 'sw.js'
        ? readFileSync('operator/sw-template.js')
        : 'window.AF_CONFIGURATION={projectId:"attendance-test",apiKey:"sample",appId:"1:222:web:333",authDomain:"attendance-test.firebaseapp.com"}',
    )
  }
  if (!/^[\w.-]+$/.test(path) || !existsSync(dir + path)) {
    res.writeHead(404)
    return res.end()
  }
  const type = {
    html: 'text/html',
    css: 'text/css',
    js: 'text/javascript',
    png: 'image/png',
    webmanifest: 'application/manifest+json',
  }[path.split('.').at(-1)]
  res.writeHead(200, { ...headers, 'content-type': type || 'text/plain' })
  res.end(readFileSync(dir + path))
})
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  await new Promise((done) => srv.listen(0, '127.0.0.1', done))
  const url = 'http://127.0.0.1:' + srv.address().port
  const p = await b.newPage({ viewport: { width: 360, height: 760 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(url + '/')
      ? route.continue()
      : route.abort(),
  )
  p.setDefaultTimeout(15000)
  await p.goto(url)
  await p.getByRole('button', { name: 'Shared trackers', exact: true }).click()
  await p.getByRole('button', { name: 'Continue with Google' }).waitFor()
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.getByRole('button', { name: 'Home' }).click()
  await p.context().setOffline(true)
  await p.reload()
  await p.getByRole('button', { name: 'Create tracker' }).click()
  await p.getByText('Ready to scan').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Hosted application boot with real Firebase SDK, sign-in screen, mobile width and offline local mode passed with external traffic blocked.',
  )
} finally {
  srv.close()
  await b.close()
}
