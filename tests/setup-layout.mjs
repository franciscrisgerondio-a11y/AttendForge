import { chromium, webkit, firefox } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const engine = process.argv[2] || 'chromium'
const b = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
try {
  const p = await b.newPage({ offline: true, reducedMotion: 'reduce' })
  const errors = new Set()
  p.on('pageerror', (e) => errors.add(e.message))
  await p.goto(pathToFileURL('AttendForge.html').href + '#advanced')
  await p.locator('.builder .wizard').waitFor()
  const names = await p.locator('.steps nav button').allTextContents()
  assert.equal(names.length, 6)
  for (const width of [320, 360, 390, 600, 760, 768, 820, 1024, 1280, 1440]) {
    await p.setViewportSize({ width, height: 800 })
    for (const name of names) {
      const menu = p.getByRole('button', { name: 'Setup menu', exact: true })
      const mobile = await menu.isVisible()
      if (mobile) await menu.click()
      await p
        .locator(mobile ? '.afDrawer' : '.steps nav')
        .getByRole('button', { name, exact: true })
        .click()
      const issues = await p.evaluate(async () => {
        await document.fonts.ready
        return [
          ...document.querySelectorAll(
            'html,.builder,.builder>.top,.top .row,.wizard,.controls,.controls .row,.controls input:not([type=file]),.controls button,.wizard footer,.wizard footer button,.top button,.studiobar,.device,.steps2,.steps2 button',
          ),
        ]
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2 && !el.matches('input'))
          .map((el) =>
            [el.tagName, el.className, el.innerText.slice(0, 28), el.scrollWidth, el.clientWidth].join(
              ' ',
            ),
          )
      })
      for (const issue of issues) errors.add([width, name, issue].join(' '))
    }
  }
  console.log(engine, 60, 'setup screens', errors.size, [...errors].slice(0, 10))
  assert.equal(errors.size, 0)
} finally {
  await b.close()
}
