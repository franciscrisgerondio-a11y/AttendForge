import { ornaments } from '../src/ornaments.js'
import assert from 'node:assert/strict'
import { layouts } from '../src/model.js'
import { presets, defaultStudio, options } from '../src/themes.js'
import { applyPreset, compile } from '../src/theme-engine.js'
import { AxeBuilder } from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
export async function skins(origin, browser, engine, config) {
  const ctx = await browser.newContext({
    viewport: { width: 340, height: 840 },
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage(),
    errors = new Set()
  let n = 0,
    audits = 0
  try {
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.add(e.message))
    await p.goto(origin + '/lab')
    await p.getByText('Attendance trend').waitFor()
    await p.addStyleTag({ content: ornaments() })
    for (const [name, file] of Object.entries({
      AFPixel: '@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2',
      AFMono: '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
      AFEditorial: '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2',
    })) {
      const font = readFileSync('node_modules/' + file).toString('base64')
      await p.addStyleTag({
        content: '@font-face{font-family:' + name + ';src:url(data:font/woff2;base64,' + font + ')} ',
      })
      await p.evaluate((name) => document.fonts.load('16px ' + name), name)
    }
    for (const [index, t] of presets.entries()) {
      const d = applyPreset({ ...config, studio: defaultStudio() }, t.id)
      const width = [320, 390, 768, 1280, 661, 1024, 360, 1440, 660, 820]
      for (const [i, layout] of layouts.entries()) {
        const v = width[(index + i) % width.length]
        await p.setViewportSize({ width: v, height: v < 800 ? 767 : 920 })
        for (const mode of options.mode) {
          const changes = { ...d, layout, mode, nav: options.nav[(i + index * 3) % options.nav.length] }
          changes.appearance = compile(changes)
          const result = await p.evaluate(async (c) => {
            window.layout(c.layout, c.mode, c)
            await document.fonts.ready
            for (let frame = 0; frame < 3; frame++) await new Promise((r) => requestAnimationFrame(r))
            const problem = [],
              root = document.querySelector('.track')
            if (
              root?.dataset.skin !== c.studio.id ||
              !root.classList.contains(c.mode) ||
              !root.querySelector('.chart')
            )
              return ['Render did not settle']
            if (document.documentElement.scrollWidth > innerWidth + 1) problem.push('body')
            if (
              getComputedStyle(root, '::before').backgroundImage === 'none' &&
              root.dataset.bg !== 'Solid' &&
              root.dataset.quality !== 'Performance'
            )
              problem.push('invalid background')
            for (const el of [
              root,
              ...root.querySelectorAll(
                'main,aside,.stats,.card,.navStrip,.row,.field,.trackerHeading,h1,h2,button,.afDash',
              ),
            ]) {
              if (el.clientWidth && el.clientHeight && el.scrollWidth > el.clientWidth + 2)
                problem.push((el.className || el.tagName) + ' ' + el.scrollWidth + '/' + el.clientWidth)
            }
            const current = root.querySelector('nav [aria-current]'),
              a = current?.getBoundingClientRect(),
              b = current?.parentElement.getBoundingClientRect()
            if (!a?.width) {
              if (!root.querySelector('.afMenu')?.offsetWidth) problem.push('no navigation')
            } else if (a.left < b.left - 2 || a.right > b.right + 2) problem.push('active tab')
            return [...new Set(problem)]
          }, changes)
          if (result.length) errors.add([t.id, v, layout, mode, changes.nav, result.join(',')].join(' '))
          n++
          if (engine === 'chromium' && i === 0) {
            const audit = await new AxeBuilder({ page: p })
              .include('.track')
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
              .analyze()
            for (const item of audit.violations)
              errors.add(
                t.id + ' ' + item.id + ' ' + item.nodes[0].target + ' ' + item.nodes[0].failureSummary,
              )
            audits++
          }
        }
      }
      if ((index + 1) % 5 === 0)
        console.log(n + ' views, ' + errors.size + ' issues', Array.from(errors).slice(-2))
    }
    console.log(n + ' rendered overview checks, ' + audits + ' accessibility samples')
    if (errors.size) console.log([...errors].slice(0, 50))
    assert.equal(errors.size, 0)
    console.log(engine + ' design matrix passed')
  } finally {
    await ctx.close()
  }
}
