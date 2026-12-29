import React, { useState } from 'react'
import JSZip from 'jszip'
import { processImage } from './generate.js'
import { emptyDesign } from './palette-engine.js'
import { readable } from './theme-engine.js'
import { id } from './model.js'
const blob = (c) => new Promise((resolve) => c.toBlob(resolve, 'image/png'))
async function extract(file) {
  if (file.size > 20e6) throw Error('Choose a file under 20 MB.')
  const assets = [],
    colors = new Set()
  function find(text) {
    for (const [, v] of text.matchAll(/(?:#|srgbClr\s+val=["'])([\da-f]{6})\b/gi)) {
      colors.add('#' + v.toLowerCase())
      if (colors.size >= 48) break
    }
  }
  async function add(b) {
    if (!b || assets.length >= 14 || b.size >= 5e6) return
    const im = await createImageBitmap(b)
    const wide = im.width > im.height * 1.85
    im.close()
    const v = await processImage(b, wide)
    if (assets.some((x) => x.data === v.data)) return
    assets.push({ ...v, wide })
    if (v.brand) colors.add(v.brand)
    if (v.secondary) colors.add(v.secondary)
  }
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import('pdfjs-dist/build/pdf.min.mjs')
    globalThis.pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.min.mjs')
    const task = pdf.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      isEvalSupported: false,
      disableFontFace: true,
      maxImageSize: 1e7,
      useSystemFonts: true,
    })
    try {
      const doc = await task.promise
      for (let n = 1; n <= Math.min(6, doc.numPages); n++) {
        const page = await doc.getPage(n)
        find((await page.getTextContent()).items.map((o) => o.str).join(' '))
        const v = page.getViewport({ scale: 1 }),
          view = page.getViewport({ scale: 950 / Math.max(v.width, v.height) })
        const canvas = document.createElement('canvas')
        canvas.width = view.width
        canvas.height = view.height
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise
        const ops = await page.getOperatorList()
        for (let i = 0; i < ops.fnArray.length && assets.length < 13; i++) {
          if (ops.fnArray[i] !== pdf.OPS.paintImageXObject) continue
          const name = ops.argsArray[i][0],
            cache = name.startsWith('g_') ? page.commonObjs : page.objs
          if (!cache.has(name)) continue
          const im = cache.get(name)
          if (!im || !im.width || im.width * im.height > 1e7) continue
          const a = document.createElement('canvas')
          a.width = im.width
          a.height = im.height
          const ctx = a.getContext('2d')
          if (im.bitmap) ctx.drawImage(im.bitmap, 0, 0)
          else if (im.data && [2, 3].includes(im.kind)) {
            const d = ctx.createImageData(a.width, a.height)
            if (im.kind === 3) d.data.set(im.data)
            else
              for (let k = 0, j = 0; k < im.data.length;) {
                d.data[j++] = im.data[k++]
                d.data[j++] = im.data[k++]
                d.data[j++] = im.data[k++]
                d.data[j++] = 255
              }
            ctx.putImageData(d, 0, 0)
          } else continue
          await add(await blob(a))
        }
        await add(await blob(canvas))
        page.cleanup()
      }
    } finally {
      await task.destroy()
    }
  } else if (/\.(docx|pptx|zip)$/i.test(file.name)) {
    const z = await JSZip.loadAsync(file)
    let left = 32e6
    const entries = Object.values(z.files).filter(
      (x) => !x.dir && /\.(png|jpe?g|webp|xml|txt|css)$/i.test(x.name),
    )
    if (entries.length > 800) throw Error('Use a smaller brand kit.')
    for (const x of entries.sort(
      (a, b) => Number(b.name.includes('theme/')) - Number(a.name.includes('theme/')),
    )) {
      const size = x._data.uncompressedSize
      if (size > 5e6 || size > left) continue
      left -= size
      if (/\.(xml|css|txt)$/i.test(x.name)) find(await x.async('string'))
      else if (assets.length < 14)
        await add(
          new Blob([await x.async('uint8array')], {
            type: /png$/i.test(x.name)
              ? 'image/png'
              : /webp$/i.test(x.name)
                ? 'image/webp'
                : 'image/jpeg',
          }),
        )
    }
  } else if (/\.svg$/i.test(file.name)) {
    const text = await file.text()
    find(text)
    if (
      /<script|<foreignObject|<!ENTITY|\bon[a-z]+\s*=|(?:href|url)\s*[=(]\s*["']?(?![#'"])/i.test(text)
    )
      throw Error('Save the logo as a PNG or a self-contained SVG.')
    const im = new Image()
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)
    await im.decode()
    const c = document.createElement('canvas')
    c.width = 512
    c.height = Math.max(1, Math.min(1024, (512 * im.height) / im.width))
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
    await add(await blob(c))
  } else await add(file)
  if (!assets.length && !colors.size)
    throw Error('No usable artwork found. Try an image or smaller file.')
  const palette = Array.from(colors).slice(0, 48)
  return {
    assets,
    palette,
    brand: palette[0],
    secondary: palette[1],
    logo: assets.findIndex((a) => !a.wide),
    banner: assets.findIndex((a) => a.wide),
  }
}
export function BrandImport({ p, patch, notify }) {
  const [kit, set] = useState(null),
    [busy, B] = useState(false),
    [error, E] = useState('')
  const update = (v) => set({ ...kit, ...v })
  return (
    <div className="kit2">
      <label className="file2">
        {busy ? 'Reading on this device…' : 'Import brand kit'}
        <input
          type="file"
          hidden
          disabled={busy}
          accept=".pdf,.pptx,.docx,.zip,.png,.jpg,.jpeg,.svg,.webp"
          onChange={async (e) => {
            const f = e.target.files[0]
            e.target.value = ''
            if (!f) return
            B(true)
            set(null)
            E('')
            try {
              set(await extract(f))
            } catch (err) {
              E(err.message)
            } finally {
              B(false)
            }
          }}
        />
      </label>
      <small>
        PDF · PowerPoint · Word · ZIP · Image. Review before using. Original stays on this device.
      </small>
      {error && <p role="alert">{error}</p>}
      {kit && (
        <>
          <b>Choose your artwork</b>
          <div className="art2">
            {kit.assets.map((a, i) => (
              <div key={i}>
                <img src={a.data} alt={'Artwork ' + (i + 1)} />
                {['logo', 'banner'].map((k) => (
                  <button
                    key={k}
                    aria-pressed={kit[k] === i}
                    onClick={() => update({ [k]: kit[k] === i ? -1 : i })}
                  >
                    {k}
                  </button>
                ))}
              </div>
            ))}
          </div>
          {kit.banner < 0 && (
            <small>No banner selected. Keep your current header or add a banner below later.</small>
          )}
          {['brand', 'secondary'].map((k) => (
            <div key={k}>
              <b>{k === 'brand' ? 'Main color' : 'Second color'}</b>
              <div className="sw2">
                {kit.palette.map((c) => (
                  <button
                    key={c}
                    title={c}
                    aria-pressed={kit[k] === c}
                    style={{ background: c }}
                    onClick={() => update({ [k]: c })}
                  />
                ))}
              </div>
            </div>
          ))}
          <button
            className="primary"
            onClick={() => {
              const a = p.studio.advanced || emptyDesign()
              const colors = [
                ...a.colors,
                ...kit.palette
                  .filter((c) => !a.colors.some((x) => x.hex === c))
                  .map((hex, i) => ({
                    id: id(),
                    name: 'Brand ' + (i + 1),
                    hex,
                    alpha: 100,
                    locked: false,
                  })),
              ]
              const v = { advanced: { ...a, colors } }
              if (kit.brand && !p.studio.locks.includes('brand')) v.brand = readable(kit.brand)
              if (kit.secondary && !p.studio.locks.includes('secondary')) v.secondary = kit.secondary
              if (kit.logo >= 0) v.logo = kit.assets[kit.logo].data
              if (kit.banner >= 0) {
                v.banner = kit.assets[kit.banner].data
                v.easy = { ...p.studio.easy, header: true }
              }
              patch(v)
              set(null)
            }}
          >
            Apply brand kit
          </button>
          <button onClick={() => set(null)}>Discard</button>
        </>
      )}
    </div>
  )
}
