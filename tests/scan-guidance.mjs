// Drive the real mobile camera UI through a local, synthetic live stream.
import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { examples } from './bar-patterns.js'
const [, id, bars] = examples[1]
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ offline: true, viewport: { width: 320, height: 800 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(7000)
  const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
  await p.goto(pathToFileURL('AttendForge.html').href)
  await p
    .locator('input[accept*="csv"]')
    .first()
    .setInputFiles({
      name: 'list.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('ID,Name\n' + id + ',Alex\n' + id + '1,Jo'),
    })
  await click('Import 2 valid rows')
  await p.getByText('Alex').first().waitFor()
  if (!(await p.getByRole('button', { name: 'Scan', exact: true }).isVisible())) await click('Menu')
  await click('Scan')
  await p.evaluate((pattern) => {
    const c = document.createElement('canvas')
    c.width = 800
    c.height = 600
    const g = c.getContext('2d')
    window.draw = (where) => {
      g.fillStyle = '#eee'
      g.fillRect(0, 0, c.width, c.height)
      if (where === 'blank') return
      g.fillStyle = '#222'
      if (where === 'fence') {
        for (let i = 0; i < 800; i += 10) g.fillRect(i, 0, 5, 600)
        return
      }
      if (where === 'noise') {
        let seed = 42
        for (let i = 0; i < 3200; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
          g.fillRect(seed % 800, (seed >>> 14) % 600, 3, 3)
        }
        return
      }
      if (where === 'text') {
        g.font = '18px Arial'
        for (let j = 0; j < 25; j++) g.fillText('Hello world   1234567890   '.repeat(6), 0, 22 * j)
        return
      }
      const [x, y, angle, size] = {
        tilted: [222, 300, 7, 4],
        left: [222, 300, 0, 4],
        right: [578, 300, 0, 4],
        top: [400, 186, 90, 3],
        bottom: [400, 414, 90, 3],
        both: [400, 300, 0, 7],
        full: [400, 300, 0, 4],
      }[where]
      g.save()
      g.translate(x, y)
      g.rotate((angle * Math.PI) / 180)
      for (let i = 0; i < pattern.length; i++)
        if (pattern[i] === '1') g.fillRect((i - pattern.length / 2) * size, -64, size, 128)
      g.restore()
    }
    window.where = 'blank'
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: async () => {
        window.stream = c.captureStream(25)
        const t = setInterval(() => (stream.active ? draw(where) : clearInterval(t)), 40)
        return stream
      },
    })
  }, bars)
  await click('Start camera')
  const guide = p.locator('.frameGuide')
  const show = (v) => p.evaluate((v) => (window.where = v), v)
  await p.locator('video').waitFor()
  for (const [at, direction] of Object.entries({
    blank: '',
    text: '',
    fence: '',
    noise: '',
    left: 'right',
    right: 'left',
    tilted: 'right',
    top: 'down',
    bottom: 'up',
    both: 'back',
    blank2: '',
    left2: 'right',
  })) {
    await show(at.replace('2', ''))
    if (direction) {
      await p.locator('[data-move="' + direction + '"]').waitFor()
      assert.ok(
        await guide.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight < el.parentElement.clientHeight,
        ),
      )
      if (at === 'left') await p.screenshot({ path: '/tmp/af-framing.png' })
    } else {
      await p.waitForTimeout(1150)
      assert.equal(await guide.count(), 0, at + ' ' + (await guide.allTextContents()))
    }
    assert.doesNotMatch(
      await p.locator('body').innerText(),
      /Checked in ·|Alex · Checked in|Unknown ID barcode/,
    )
  }
  await show('full')
  await p
    .getByText(/Alex · Checked in/)
    .first()
    .waitFor()
  await guide.waitFor({ state: 'detached' })
  await show('top')
  await p.locator('[data-move="down"]').waitFor()
  await p.waitForTimeout(950)
  await show('full')
  await p.waitForTimeout(500)
  assert.doesNotMatch(await p.locator('body').innerText(), /Already recorded/)
  await click('Stop camera')
  await guide.waitFor({ state: 'detached' })
  await p.waitForFunction(() => !window.stream.active)
  const download = p.waitForEvent('download')
  await click('Export CSV')
  const csv = readFileSync(await (await download).path(), 'utf8')
  assert.ok(
    csv.includes(id) &&
      csv.includes('Alex') &&
      !csv.includes('Jo') &&
      csv.trim().split('\n').length === 2,
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS mobile four edges, move back, blank and text, recenter, cleanup and single CSV record',
  )
} finally {
  await b.close()
}
