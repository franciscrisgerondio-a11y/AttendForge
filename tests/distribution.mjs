import { fixture } from './mail-fixture.js'
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { catalog, buildLook } from '../src/catalog.js'
import { compile } from '../src/theme-engine.js'
import { initial } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
const f = fixture(1000)
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const p = await browser.newPage()
  await p.route('**/*', (r) => r.abort())
  await p.exposeFunction('call', f.call)
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents:
        "import {deliver} from './src/deliver.js';import {decoded} from './src/gmail.js';import {letter,sample,draftDefault} from './src/qr-letter.js';Object.assign(window,{deliver,decoded,letter,sample,draftDefault})",
    },
    bundle: true,
    write: false,
  })
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  const looks = []
  for (const t of catalog)
    for (const mode of ['Light', 'Dark']) {
      const d = { ...buildLook({ ...initial(), studio: defaultStudio() }, t), mode }
      looks.push({ ...d, appearance: compile(d) })
    }
  assert.equal(looks.length, 240)
  for (const width of [390, 1440]) {
    await p.setViewportSize({ width, height: 844 })
    await p.evaluate((list) => {
      for (const d of list) {
        document.body.innerHTML = letter(d, sample, draftDefault, '', true).html
        if (document.body.scrollWidth > innerWidth || !document.body.innerText.includes('Sample Member'))
          throw Error('Email layout')
      }
    }, looks)
  }
  console.log('120 email themes × 2 appearances × 2 widths passed')
  const total = await p.evaluate(
    async ({ batch, students, brand }) => {
      let i = 0
      window.fetch = async (url, options) => {
        const mime = atob(JSON.parse(options.body).raw.replaceAll('-', '+').replaceAll('_', '/'))
        const x = students[i]
        if (
          !mime.startsWith('To: ' + x.contactEmail + '\r\n') ||
          /^(?:cc|bcc):/im.test(mime) ||
          mime.match(/^To:/gm).length !== 1
        )
          throw Error('recipient mismatch')
        const pngs = [...mime.matchAll(/Content-Type: image\/png[^]*?\r\n\r\n([^]*?)\r\n--/g)].map((m) =>
          m[1].replace(/\s/g, ''),
        )
        if (
          pngs.length !== 2 ||
          pngs[0] !== pngs[1] ||
          (await decoded('data:image/png;base64,' + pngs[1])) !== x.qr
        )
          throw Error('QR mismatch ' + i)
        i++
        return new Response(JSON.stringify({ id: 'simulated' }))
      }
      await deliver({
        call,
        brand,
        batch,
        students,
        token: 'mock',
        stop: { current: false },
        wait: async () => {},
        update: (id, status) => {
          if (status !== 'Sent') throw Error('Unexpected ' + status + ' for ' + id)
        },
      })
      return i
    },
    { batch: f.batch, students: f.students, brand: { title: 'Test' } },
  )
  assert.equal(total, 1000)
  assert.equal(f.call('load').sent.length, 1000)
  console.log('1,000 MIME messages and decoded QR attachments, zero mismatches')
} finally {
  await browser.close()
}
