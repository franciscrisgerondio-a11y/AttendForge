import { chromium, webkit, firefox } from '@playwright/test'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const engine = process.env.ENGINE || 'chromium'
const b = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
try {
  const page = await b.newPage()
  const js = await build({
    stdin: {
      contents: `
 import {renderCode,issueCode} from './src/qr-render.js'
 import jsQR from 'jsqr'
 window.test=async (value,card,w)=>{
 const img=new Image()
 const mark=document.createElement('canvas')
 mark.width=mark.height=50
 const pen=mark.getContext('2d');pen.fillStyle='#ee0011';pen.fillRect(0,0,50,50)
 img.src=await issueCode(value,card,640,mark.toDataURL())
 await img.decode()
 const c=document.createElement('canvas'); c.width=w;c.height=w
 const ctx=c.getContext('2d');ctx.drawImage(img,0,0,w,w)
 if(card.center&&ctx.getImageData(w/2,w/2,1,1).data[0]!==238)throw Error("Center logo missing");return jsQR(ctx.getImageData(0,0,w,w).data,w,w)?.data
 }`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
  })
  await page.addScriptTag({ content: js.outputFiles[0].text })
  let count = 0
  for (const pattern of ['Square', 'Rounded', 'Dots'])
    for (const [ink, eyes, paperColor] of [
      ['#111827', '#111827', '#ffffff'],
      ['#462274', '#172353', '#fcf7ff'],
      ['#004942', '#003553', '#eefdf9'],
      ['#802a11', '#482219', '#fff8ee'],
    ]) {
      for (const [v, w] of [
        ['AF1-12345678-9503-4534-abcd-209876543210', 110],
        ['002735', 145],
        ['https://demo.example.org/#t=robotics-club&invite=' + 'A'.repeat(72), 180],
        ['qr' + 'x'.repeat(510), 640],
        ['学员 José', 410],
      ]) {
        const result = await page.evaluate(
          (x) => window.test(...x),
          [v, { ink, eyes, paperColor, pattern }, w],
        )
        assert.equal(result, v, [engine, pattern, ink, w, 'decode'].join(' '))
        count++
      }
    }
  for (const pattern of ['Square', 'Rounded', 'Dots'])
    for (const logoShape of ['Square', 'Circle', 'Rounded'])
      for (const logoSize of [5, 11, 15, 18, 24, 32, 40]) {
        const value = 'AF1-12345678-9503-4534-abcd-209876543210'
        assert.equal(
          await page.evaluate(
            (x) => window.test(...x),
            [value, { center: true, pattern, logoShape, logoSize }, 200],
          ),
          value,
        )
        count++
      }
  console.log(engine, count, 'QR round trips at card, invite and download sizes')
} finally {
  await b.close()
}
