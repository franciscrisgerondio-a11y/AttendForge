import { chromium, firefox, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
  )
  try {
    const page = await browser.newPage({ offline: true })
    await page.goto(pathToFileURL('AttendForge-0.9.0-Guide.html').href)
    for (const width of [320, 390, 510, 768, 820, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      const { over, loaded, links } = await page.evaluate(() => ({
        over: document.documentElement.scrollWidth - window.innerWidth,
        loaded: Array.from(document.images).filter((i) => i.complete && i.naturalWidth > 100 && i.alt)
          .length,
        links: Array.from(document.links).every((x) => document.getElementById(x.hash.slice(1))),
      }))
      assert.equal(over, 0, name + ' ' + width)
      assert.equal(loaded, 6)
      assert.ok(links)
    }
    console.log(name, 'offline guide, six screenshots, all links and six widths passed')
  } finally {
    await browser.close()
  }
}
