import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
let b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  for (const width of [390, 1440]) {
    const p = await b.newPage({ viewport: { width, height: 900 }, offline: true })
    p.setDefaultTimeout(5000)
    await p.goto('file:///workspace/Releases/Preview-4.0.2.html')
    assert.equal(await p.locator('figure:visible').count(), 6)
    for (const size of [390, 768, 1440]) {
      await p.getByRole('button', { name: size + ' px', exact: true }).click()
      assert.equal(await p.locator('figure:visible img').count(), 12)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
      await p.locator('figure:visible img').first().click()
      await p.getByRole('button', { name: 'Close', exact: true }).click()
    }
    await p.close()
  }
  console.log('Offline comparison gallery verified on desktop and phone')
} finally {
  await b.close()
}
