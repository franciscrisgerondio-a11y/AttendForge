// Use a private, local WebP. This test never prints the payload or stores frames.
import fs from 'node:fs'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
const source = process.argv[2]
if (!source) throw Error('Pass the path to a WebP card image')
const bundle = await build({
  stdin: {
    contents:
      "export {readBadge} from './src/id-barcode.js'; export {scanFramePixels} from './src/scan-frame.js'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  globalName: 'af',
})
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await browser.newPage({ offline: true })
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  await p.evaluate(
    async ({ src, expected, portrait }) => {
      window.im = new Image()
      im.src = src
      await im.decode()
      const preview = document.createElement('canvas')
      const ctx = preview.getContext('2d', { willReadFrequently: true })
      window.liveFrame = (f) => {
        const scale = Math.min(1, 900 / Math.max(f.width, f.height))
        let image = f
        if (scale < 1) {
          preview.width = Math.round(f.width * scale)
          preview.height = Math.round(f.height * scale)
          ctx.drawImage(window.lastFrame, 0, 0, preview.width, preview.height)
          image = ctx.getImageData(0, 0, preview.width, preview.height)
        }
        return af.scanFramePixels(image, () => f, true, true)
      }
      window.make = (s, a, b, x = 640, y = 360) => {
        let c = document.createElement('canvas')
        c.width = portrait ? Math.ceil((a === 90 ? im.height : im.width) * s) : 1280
        c.height = portrait ? Math.ceil((a === 90 ? im.width : im.height) * s) : 720
        let g = c.getContext('2d', { willReadFrequently: true })
        g.fillStyle = '#eee'
        g.fillRect(0, 0, c.width, c.height)
        g.translate(portrait ? c.width / 2 : x, portrait ? c.height / 2 : y)
        g.rotate((a * Math.PI) / 180)
        g.filter = 'blur(' + b + 'px)'
        g.drawImage(im, (-im.width * s) / 2, (-im.height * s) / 2, im.width * s, im.height * s)
        window.lastFrame = c
        return g.getImageData(0, 0, c.width, c.height)
      }
      window.answer = expected || af.readBadge(make(1, 0, 0))
      if (!answer) throw Error('missing')
    },
    {
      src: 'data:image/webp;base64,' + fs.readFileSync(source).toString('base64'),
      expected: process.env.EXPECTED_BADGE,
      portrait: process.argv.includes('--portrait'),
    },
  )
  const results = await p.evaluate(
    ({ challenge, portrait, live }) => {
      let correct = 0,
        wrong = 0,
        ms = [],
        miss = [],
        tot = 0
      for (let s of portrait
        ? [1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2]
        : challenge
          ? [0.66, 0.69, 0.71, 0.73, 0.76, 0.81, 0.88, 1.08, 1.4]
          : [0.7, 0.8, 0.9, 1, 1.25, 1.6, 2])
        for (let b of challenge ? [0.92, 1.1] : [0, 0.6, 1])
          for (let a of portrait
            ? [0, 5, -5, 8, 90, 180]
            : challenge
              ? [-9, -6, -3, 1, 3, 6, 9, 86, 177, 270]
              : [0, 5, -5, 7, 90, 180])
            for (let off of portrait ? [false] : [false, true]) {
              const f = off ? make(s, a, b, 390, 242) : make(s, a, b)
              let t = performance.now(),
                v = live ? liveFrame(f).value : af.readBadge(f)
              ms.push(performance.now() - t)
              tot++
              if (v === answer) correct++
              else {
                if (v) wrong++
                miss.push([s, a, b, +off].join('/'))
              }
            }
      ms.sort((a, b) => a - b)
      return {
        tot,
        correct,
        wrong,
        median: ms[tot >> 1],
        avg: ms.reduce((a, b) => a + b) / tot,
        p95: ms[Math.floor(0.95 * tot)],
        miss: miss.slice(0, 18),
      }
    },
    {
      live: process.argv.includes('--live'),
      challenge: process.argv.includes('--challenge'),
      portrait: process.argv.includes('--portrait'),
    },
  )
  // Keep the original misses in the benchmark. Separately verify the
  // counterfactual with the entire code visible, at identical scale and blur.
  if (process.argv.includes('--check-framing')) {
    const checked = await p.evaluate(() =>
      [0, 0.6, 1].every(
        (blur) =>
          liveFrame(make(2, 90, blur, 390, 242)).hint === 'down' &&
          liveFrame(make(2, 90, blur, 390, 306)).value === answer,
      ),
    )
    if (!checked) throw Error('Clipped or re-centered control failed')
    console.log('PASS clipped frames ignored, re-centered frames identified')
  }
  const required = process.env.MIN_READS
  if (required && results.correct < Number(required)) process.exitCode = 1
  console.log(results)
  if (results.wrong || results.miss.includes('1/0/0/0')) process.exitCode = 1
} finally {
  await browser.close()
}
