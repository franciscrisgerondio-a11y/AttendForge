import { chromium, webkit, firefox } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { effects } from './src/motion-presets.js'
const n = process.argv[2] || 'chromium'
const b = await { chromium, webkit, firefox }[n].launch(
  n === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
try {
  const p = await b.newPage({ offline: true, viewport: { width: 1360, height: 900 } })
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.setDefaultTimeout(6500)
  await p.goto(pathToFileURL('AttendForge-0.9.0-Gallery.html').href)
  await p.locator('.artbox .track').waitFor()
  assert.equal(await p.locator('.catalog button').count(), 34)
  const val = (key, v) => p.getByLabel(key, { exact: true }).selectOption(v)
  for (const w of [1360, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width: w, height: 830 })
    // A zoom can extend beyond its own box mid-frame. Check the document during
    // playback, then inspect each component once the finite effects settle.
    await p.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(requestAnimationFrame)
      if(document.documentElement.scrollWidth>innerWidth+2)throw Error('Horizontal page overflow')
      await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect.getTiming().iterations)).map(a=>a.finished))
      await new Promise(requestAnimationFrame)
    })
    if (n === 'chromium') await p.screenshot({ path: '/tmp/gal' + w + '.png' })
    const bad = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          'body,.artbox,.exhibitGrid,.track,main,section,.field,.catalog,button,.chart,.card',
        ),
      ]
        .filter((x) => x.clientWidth && x.scrollWidth > x.clientWidth + 2)
        .map((x) => [x.className, x.scrollWidth, x.clientWidth]),
    )
    assert.deepEqual(bad, [], String(w))
  }
  for (let i = 0; i < 34; i++) {
    await val('Design', { index: i })
    assert.equal(
      await p
        .locator('.artbox h1')
        .innerText()
        .then((x) => x.toLowerCase()),
      (await p.locator('.catalog button').nth(i).innerText()).toLowerCase(),
    )
  }
  for (const [category, choices] of Object.entries(effects)) {
    await val('Category', category)
    for (const v of choices) {
      await val('Effect', v)
      assert.equal(await p.locator('.scene small').first().textContent(), v)
      await p.getByRole('button', { name: 'Replay animation' }).evaluate((el) => el.click())
    }
  }
  await val('Motion preset', 'Static')
  assert.ok(await p.getByRole('button', { name: 'Replay animation' }).isDisabled())
  assert.deepEqual(errs, [])
  console.log(n, '34 designs, 78 effects, 5 viewport sizes and static mode passed')
} finally {
  await b.close()
}
