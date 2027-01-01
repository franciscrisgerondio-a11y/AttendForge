import { chromium } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import JSZip from 'jszip'
import QRCode from 'qrcode'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 375, height: 815 }, hasTouch: true, isMobile: true })
const p = await ctx.newPage()
p.setDefaultTimeout(7000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const click = async (name, root = p) => {
  const target = root.getByRole('button', { name, exact: true }).first()
  if (
    [
      'Settings',
      'Scan',
      'Records',
      'People',
      'Students',
      'Overview',
      'Scanner',
      'Sessions',
      'Team',
      'Reports',
      'Health',
      'Activity',
      'Sign out',
      'Exit preview',
    ].includes(name) &&
    !(await target.isVisible())
  ) {
    const menu = root.getByRole('button', { name: 'Menu', exact: true }).first()
    if (await menu.isVisible()) await menu.click()
  }
  await target.click()
}
const see = (t) => p.getByText(t).first().waitFor()
let srv
try {
  await p.addInitScript(
    (url) => {
      window.tracks = []
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: async (opts) => {
          if (window.failure) throw new DOMException('', window.failure)
          const c = document.createElement('canvas')
          c.width = 480
          c.height = 480
          const image = new Image()
          image.src = url
          await image.decode()
          const stream = c.captureStream(10)
          const track = stream.getVideoTracks()[0]
          window.tracks.push(track)
          const t = setInterval(() => {
            if (track.readyState === 'ended') return clearInterval(t)
            c.getContext('2d').drawImage(image, 0, 0, 480, 480)
          }, 70)
          return stream
        },
      })
    },
    await QRCode.toDataURL('FOUR-SEVEN', { width: 480, margin: 4 }),
  )
  await p.goto(pathToFileURL('AttendForge.html').href)
  async function axe() {
    // Check final colors once finite screen transitions have settled.
    await p.evaluate(async () => {
      await new Promise(requestAnimationFrame)
      await Promise.allSettled(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().endTime < Infinity)
          .map((a) => a.finished),
      )
    })
    const result = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    for (const v of result.violations)
      console.log('accessibility', v.id, v.nodes[0].target, v.nodes[0].failureSummary?.slice(0, 200))
    assert.equal(result.violations.length, 0)
  }
  await axe()
  await click('Test camera')
  await see(/QR detected/)
  await click('Use front camera')
  await p.waitForFunction(() => tracks.length === 2 && tracks[0].readyState === 'ended')
  await click('Finish test')
  await p.waitForFunction(() => tracks.every((t) => t.readyState === 'ended'))
  for (const [failure, message] of [
    ['NotAllowedError', /permission blocked/],
    ['NotReadableError', /Camera busy/],
    ['NotFoundError', /No camera detected/],
  ]) {
    await p.evaluate((f) => (window.failure = f), failure)
    await click('Test camera')
    await see(message)
    await click('Finish test')
  }
  await p.evaluate(() => (window.failure = null))
  await click('Create tracker')
  await see('Ready to scan')
  await axe()
  await click('Start camera')
  await click('Record anonymously')
  await see(/Checked in at/)
  await click('Stop camera')
  await click('Records')
  await see('1 unique · 1 scan')
  await axe()
  await p.waitForFunction(() => tracks.every((t) => t.readyState === 'ended'))
  await click('Settings')
  await axe()
  await click('Brand & layout')
  await see('Design Studio')
  await click('Start camera')
  await click('Record anonymously')
  await see(/Checked in at/)
  await click('Cancel')
  await click('Records')
  await see('1 unique · 1 scan')
  await click('All trackers')
  await p.getByRole('button', { name: /^Shared attendance/ }).click()
  await p.getByLabel('Owner Google account').fill('test.person@gmail.com')
  const request = p.waitForEvent('download')
  await click('Download deployment ZIP')
  const z = await JSZip.loadAsync(readFileSync(await (await request).path()))
  const settings = JSON.parse(await z.file('private/settings.json').async('text'))
  assert.equal(settings.shared, true)
  assert.equal(settings.grace, 1439)
  assert.deepEqual(settings.groups, ['Everyone'])
  assert.ok(!(await z.file('dist/school.json').async('text')).includes('test.person@gmail.com'))
  await click('Close')
  await p.getByRole('button', { name: /^Advanced builder/ }).click()
  await p.getByText('Attendance trend').first().waitFor({ state: 'attached' })
  if (await p.locator('.builder .top .afMenu').isVisible()) await click('Setup menu')
  await click('Brand & layout')
  await click('Open preview')
  await p.getByLabel('Preview screen').selectOption('Offline scanner')
  await click('Start camera')
  await see(/QR detected/)
  await click('Close preview')
  await p.waitForFunction(() => tracks.every((t) => t.readyState === 'ended'), null, { timeout: 1500 })
  console.log(
    'Live simulated camera QR decode, stop, flip, errors, isolated previews and personal Google export passed.',
  )
  const web = await JSZip.loadAsync(readFileSync(tmpdir() + '/quickWeb8.zip'))
  srv = createServer(async (req, res) => {
    const path = req.url === '/' ? 'index.html' : req.url.slice(1)
    const entry = web.file(path)
    if (!entry) {
      res.writeHead(404)
      return res.end()
    }
    res.setHeader(
      'Content-Type',
      path.endsWith('html')
        ? 'text/html'
        : path.endsWith('.js')
          ? 'text/javascript'
          : path.endsWith('.png')
            ? 'image/png'
            : 'application/manifest+json',
    )
    res.end(await entry.async('nodebuffer'))
  })
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + srv.address().port + '/'
  await p.goto(origin)
  await see('Ready to scan')
  await p.evaluate(() => navigator.serviceWorker.ready)
  await p.waitForFunction(() => navigator.serviceWorker.controller)
  await ctx.setOffline(true)
  await p.reload()
  await see('Ready to scan')
  await click('Start camera')
  await click('Record anonymously')
  await see(/Checked in at/)
  await p.reload()
  await click('Records')
  await see('1 unique · 1 scan')
  assert.deepEqual(errors, [])
  console.log('Offline installed web app, capture, restart and persistence passed.')
} catch (e) {
  console.log(
    (
      await p
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(-420),
    errors,
  )
  throw e
} finally {
  srv?.close()
  await b.close()
}
