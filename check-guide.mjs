import { chromium, firefox, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  if(process.env.ENGINE&&process.env.ENGINE!==name)continue
  const browser = await engine.launch(
    name === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
  )
  try {
    const page = await browser.newPage({ offline: true })
    await page.goto(pathToFileURL('AttendForge-2.2.4-Guide.html').href)
    for (const width of [320, 390, 510, 768, 820, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      if (name === 'chromium' && width === 1280) await page.screenshot({ path: '/tmp/guide110.png' })
      const { over, loaded, links, marked, steps } = await page.evaluate(() => ({
        over: document.documentElement.scrollWidth - window.innerWidth,
        loaded: Array.from(document.images).filter((i) => i.complete && i.naturalWidth > 100 && i.alt)
          .length,
        steps: document.querySelectorAll('article figure').length,
        marked: [...document.querySelectorAll('.mark')].filter((el) => {
          const m = el.getBoundingClientRect(),
            p = el.parentNode.getBoundingClientRect()
          return (
            m.width > 0 &&
            m.height > 0 &&
            m.x >= p.x - 1 &&
            m.y >= p.y - 1 &&
            m.right <= p.right + 1 &&
            m.bottom <= p.bottom + 1
          )
        }).length,
        links: Array.from(document.links)
          .filter((a) => a.getAttribute('href').startsWith('#'))
          .every((x) => document.getElementById(x.hash.slice(1))),
      }))
      assert.equal(over, 0, name + ' ' + width)
      assert.equal(loaded, 36)
      assert.equal(marked, 34)
      assert.equal(steps, 50)
      assert.ok(links)
    }
    console.log(
      name,
      'offline guide, 50 steps, 34 aligned screenshots, all internal links and six widths passed',
    )
  } finally {
    await browser.close()
  }
}
