// Compare identical simulated camera frames with 2.3.3's QR-first order.
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
// Set PREVIOUS_SCAN to an extracted release's src/scan-frame.js for paired release tests.
const previous = process.env.PREVIOUS_SCAN
const bundle = await build({
  nodePaths: [process.cwd() + '/node_modules'],
  stdin: {
    contents: previous
      ? `import {scanFramePixels as old} from ${JSON.stringify(previous)}
export {scanFramePixels,stripeHint} from './src/scan-frame.js'
export function baseline(image,full){return old(image,full,true,true)}`
      : `import jsQR from 'jsqr'
import {readBadge} from './src/id-barcode.js'
export {scanFramePixels,stripeHint} from './src/scan-frame.js'
export function baseline(image,full){
const qr=jsQR(image.data,image.width,image.height,{inversionAttempts:'dontInvert'})?.data
if(qr)return {value:qr,barcode:false}
return {value:readBadge(full()),barcode:true}
}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  globalName: 'bench',
})
if (process.argv.length < 4) throw Error('Pass the small and portrait WebP fixtures')
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await browser.newPage({ offline: true })
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  for (const [i, path] of process.argv.slice(2).entries()) {
    console.log(
      await p.evaluate(
        async ({ src, i }) => {
          const im = new Image()
          im.src = src
          await im.decode()
          function canvas(w, h) {
            const c = document.createElement('canvas')
            c.width = w
            c.height = h
            return c.getContext('2d', { willReadFrequently: true })
          }
          const [w, h] = i ? [720, 960] : [1280, 720]
          const g = canvas(w, h)
          g.fillStyle = '#eee'
          g.fillRect(0, 0, w, h)
          if (i) g.drawImage(im, 0, 0, w, h)
          else g.drawImage(im, (w - im.width) / 2, (h - im.height) / 2)
          const scale = 900 / Math.max(w, h)
          const small = canvas(Math.round(w * scale), Math.round(h * scale)),
            large = canvas(w, h)
          function frame(ctx) {
            const { width, height } = ctx.canvas
            ctx.fillStyle = '#fff'
            ctx.fillRect(0, 0, width, height)
            ctx.drawImage(g.canvas, 0, 0, width, height)
            return ctx.getImageData(0, 0, width, height)
          }
          const full = () => frame(large)
          const answer = bench.baseline(frame(small), full)
          if (!answer.value || !answer.barcode) throw Error('Unrecognized baseline')
          const times = [[], []]
          for (let n = 0; n < 60; n++)
            for (const k of n % 2 ? [1, 0] : [0, 1]) {
              const decode = k ? bench.scanFramePixels : bench.baseline
              const t = performance.now()
              const result = decode(frame(small), full, true, true)
              const ms = performance.now() - t
              if (!result.barcode || answer.value !== result.value) throw Error('Inconsistent read')
              if (n >= 5) times[k].push(ms)
            }
          return {
            w,
            h,
            hint: bench.stripeHint(frame(small)),
            medianMs: times.map((a) => a.sort((a, b) => a - b)[27]),
          }
        },
        { src: 'data:image/webp;base64,' + readFileSync(path).toString('base64'), i },
      ),
    )
  }
} finally {
  await browser.close()
}
