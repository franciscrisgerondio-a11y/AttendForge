import { chromium } from '@playwright/test'
import fs from 'node:fs'
import { build } from 'esbuild'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await b.newPage({ offline: true })
  const bundle = await build({
    entryPoints: ['src/scan-frame.js'],
    bundle: true,
    write: false,
    globalName: 'af',
  })
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  const results = await p.evaluate(
    async ({ url, id }) => {
      const im = new Image()
      im.src = url
      await im.decode()
      const fails = [],
        wrong = []
      let total = 0
      const c = document.createElement('canvas'),
        ctx = c.getContext('2d', { willReadFrequently: true })
      const frame = (source, limit) => {
        const s = Math.min(1, limit / Math.max(source.width, source.height))
        c.width = Math.round(source.width * s)
        c.height = Math.round(source.height * s)
        ctx.drawImage(source, 0, 0, c.width, c.height)
        return ctx.getImageData(0, 0, c.width, c.height)
      }
      const test = document.createElement('canvas'),
        g = test.getContext('2d', { willReadFrequently: true })
      for (const w of [1536, 1200, 960, 768, 640, 512, 420, 360, 320, 280])
        for (const kind of ['color', 'gray', 'dark', 'wide', 'tilted', 'close']) {
          test.width = kind === 'wide' ? w * 2 : w
          test.height = kind === 'close' ? Math.round(w * 0.4) : Math.round((w * 4) / 3)
          g.fillStyle = '#ddd'
          g.fillRect(0, 0, test.width, test.height)
          g.translate(test.width / 2, test.height / 2)
          if (kind === 'gray') g.filter = 'grayscale(1)'
          if (kind === 'dark') g.filter = 'brightness(.55)'
          if (kind === 'tilted') g.rotate(0.19)
          if (kind === 'close') g.drawImage(im, 190, 780, 1080, 432, -w / 2, -w * 0.2, w, w * 0.4)
          else g.drawImage(im, -w / 2, (-w * 2) / 3, w, (w * 4) / 3)
          for (const q of [0, 0.8, 0.45]) {
            const blob = await new Promise((r) => test.toBlob(r, q ? 'image/jpeg' : 'image/png', q))
            const bmp = await createImageBitmap(blob)
            const result = af.scanFramePixels(frame(bmp, 900), () => frame(bmp, 2048), true, false)
            total++
            bmp.close()
            if (!result.value) fails.push([w, kind, q])
            else if (!result.barcode || result.value !== id) wrong.push([w, kind, q])
          }
        }
      return { total, fails, wrong }
    },
    {
      url: 'data:image/webp;base64,' + fs.readFileSync(process.argv[2]).toString('base64'),
      id: process.env.EXPECTED_BADGE,
    },
  )
  console.log(JSON.stringify(results))
  if (!process.env.EXPECTED_BADGE || results.wrong.length || results.fails.length > 8)
    process.exitCode = 1
} finally {
  await b.close()
}
