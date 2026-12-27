import { chromium, webkit, firefox } from '@playwright/test'
import { readFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
export async function test(mf, origin, token) {
  const name = process.env.ENGINE || 'chromium'
  const browser = await { chromium, webkit, firefox }[name].launch(
    name === 'chromium' ? { args: ['--no-sandbox'], executablePath: process.env.CHROME } : {},
  )
  const dir = 'operator/site/'
  const creds = await Promise.all(
    ['owner@example.org', 'guest@example.org'].map(async (email) => ({
      uid: email,
      email,
      token: await token(email),
    })),
  )
  const headers = Object.fromEntries(
    readFileSync(dir + '_headers', 'utf8')
      .trim()
      .split('\n')
      .slice(1)
      .map((s) => s.trim().split(/: (.*)/)),
  )
  const server = createServer(async (req, res) => {
    const path = req.url === '/' ? 'index.html' : req.url.slice(1)
    if (path === 'api') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const response = await mf.dispatchFetch(origin + '/api', {
        method: 'POST',
        headers: {
          Origin: origin,
          Authorization: req.headers.authorization,
          'Content-Type': 'application/json',
        },
        body: Buffer.concat(chunks).toString(),
      })
      res.writeHead(response.status, { 'Content-Type': 'application/json' })
      res.end(await response.text())
      return
    }
    if (path === 'config.js' || path === 'sw.js') {
      res.writeHead(200, { ...headers, 'content-type': 'text/javascript' })
      return res.end(
        path === 'sw.js' ? readFileSync('operator/sw-template.js') : 'window.AF_CONFIGURATION={}',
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
    if (path === 'auth.js')
      return res.end(
        'const u=' +
          JSON.stringify(creds) +
          '[Number(localStorage.actor||0)];u.getIdToken=async()=>u.token;window.afHosted={auth:{currentUser:u},ready:async()=>{},login:async()=>u,logout:async()=>{window.afHosted.auth.currentUser=null}}',
      )
    res.end(readFileSync(dir + path))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  const errors = []
  const make = async (actor) => {
    const ctx = await browser.newContext({ viewport: { width: actor ? 360 : 1280, height: 850 } })
    await ctx.addInitScript((i) => (localStorage.actor = i), actor)
    const p = await ctx.newPage()
    p.setDefaultTimeout(16000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error') console.log('console', e.text().slice(0, 128))
    })
    return p
  }
  const p = await make(0),
    g = await make(1)
  const click = (name, page = p) => page.getByRole('button', { name, exact: true }).first().click()
  const see = (re, page = p) => page.getByText(re).first().waitFor()
  try {
    if (process.env.AF_TEST_TRANSFER) {
      const other = await make(0)
      await other.goto(url)
      await other.getByRole('button', { name: /^Restore backup/ }).click()
      await other.locator('dialog input[type=file]').setInputFiles(process.env.AF_TEST_TRANSFER)
      await other.getByLabel('Password', { exact: true }).fill('test fixture only')
      await click('Restore', other)
      await see('José Cruz', other)
      await click('Settings', other)
      await click('Publish & share', other)
      await click('Publish & share', other.locator('dialog'))
      await see('Device access', other)
      await click('Open tracker', other)
      await click('Reports', other)
      await see('José Cruz', other)
      await other.context().close()
      console.log(
        name,
        'APK asset backup restored on separate origin, published and historical scan visible in reports.',
      )
    }
    await p.goto(url)
    await p
      .locator('input[accept*="csv"]')
      .first()
      .setInputFiles({
        name: 'names.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('ID,Name,Code\n15,Kai,MYCODE\n16,Lia,OTHER'),
      })
    await p.getByLabel('Existing QR value').selectOption('Code')
    await click('Import 2 valid rows')
    await see('Kai')
    await click('Settings')
    await click('Publish & share')
    await click('Publish & share', p.locator('dialog'))
    await see('Device access')
    const tracker = await p.getByLabel('Shared tracker address').inputValue()
    assert.ok(tracker.startsWith(url + '#t='))
    await click('Open tracker')
    await click('Team')
    await click('Invite staff')
    const modal = p.locator('dialog')
    await modal.getByLabel('Recipient Google email').fill('guest@example.org')
    await modal.locator('select').first().selectOption({ label: 'Scanner' })
    await modal.getByText('Everyone', { exact: true }).last().click()
    await click('Generate invitation')
    const invite = await modal
      .getByLabel('Invitation link', { exact: true })
      .inputValue()
      .catch(() => modal.locator('input[readonly]').inputValue())
    assert.ok(invite.startsWith(tracker + '&invite='))
    await click('Close', modal)
    await g.goto(invite)
    await see('Start camera', g)
    assert.equal(await g.getByText('Team', { exact: true }).count(), 0)
    await g.getByLabel('QR credential').fill('MYCODE')
    await click('Submit', g)
    await see(/Kai · Present/, g)
    await click('Reports')
    await see('Kai')
    await g.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await g.waitForFunction(() => !!navigator.serviceWorker.controller)
    g.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('sample-password-99') : d.accept()))
    const ready = g.waitForEvent('dialog', (d) => d.type() === 'alert')
    await click('Prepare offline session', g)
    await ready
    await g.waitForFunction(() => !document.querySelector('button[disabled].primary'))
    await g.context().setOffline(true)
    await g.reload()
    await g.getByLabel('Offline passphrase').fill('sample-password-99')
    await click('Unlock', g)
    await g.getByLabel('QR credential').fill('OTHER')
    await click('Submit', g)
    await see(/1 pending/, g)
    await g.context().setOffline(false)
    await g
      .getByText(/All scans synchronized/)
      .first()
      .waitFor({ timeout: 16000 })
    await click('Share & manage')
    await see('guest@example.org')
    p.once('dialog', (d) => d.accept())
    await click('Revoke')
    await see(/Revoked/)
    await g.goto(tracker)
    await g.reload()
    await see(/revoked/, g)
    assert.deepEqual(errors, [])
    console.log(
      name,
      'Published a local roster, joined via invitation, enforced scanner permissions, scanned across two devices, reloaded offline, queued, auto-synced and revoked access.',
    )
  } catch (e) {
    console.log('connected', await g.evaluate(() => navigator.onLine).catch(() => false))
    for (const t of [p, g])
      console.log(
        (
          await t
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-650),
        errors.slice(0, 3),
      )
    throw e
  } finally {
    server.close()
    await browser.close()
  }
}
