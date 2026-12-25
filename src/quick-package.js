import JSZip from 'jszip'
import { save } from './ui.jsx'
import template from 'virtual:quick'
import { id } from './model.js'
export async function quickPackage(doc, web) {
  const { title, zone, policy, label, unknown, sound, vibrate, late } = doc.options
  const seed = {
    uid: 'local-' + doc.uid,
    options: { title, zone, policy, label, unknown, sound, vibrate, late },
    design: doc.design,
  }
  const value = JSON.stringify(seed).replaceAll('<', '\\u003c')
  const html = template.html
    .replace('AF_QUICK_CONFIG', () => value)
    .replace('<!--AF_LINK-->', web ? '<link rel="manifest" href="./manifest.webmanifest">' : '')
  if (!web) return save('Attendance.html', html, 'text/html')
  const zip = new JSZip()
  zip.file('index.html', html)
  zip.file('sw.js', template.sw.replace('RELEASE_VERSION', id()))
  const icons = []
  for (const n of [192, 512]) {
    const src = n === 192 ? 'small.png' : 'icon.png'
    const c = document.createElement('canvas')
    c.width = c.height = n
    const ctx = c.getContext('2d')
    ctx.fillStyle = doc.design.brand
    ctx.fillRect(0, 0, n, n)
    ctx.strokeStyle = 'white'
    ctx.lineWidth = n * 0.065
    ctx.beginPath()
    ctx.moveTo(n * 0.22, n * 0.51)
    ctx.lineTo(n * 0.44, n * 0.72)
    ctx.lineTo(n * 0.8, n * 0.3)
    ctx.stroke()
    zip.file(src, c.toDataURL().split(',')[1], { base64: true })
    icons.push({ src, sizes: n + 'x' + n, type: 'image/png' })
  }
  zip.file(
    'manifest.webmanifest',
    JSON.stringify({
      name: title,
      short_name: title.slice(0, 12),
      start_url: './',
      scope: './',
      display: 'standalone',
      theme_color: doc.design.brand,
      background_color: '#ffffff',
      icons,
    }),
  )
  zip.file(
    '_headers',
    '/*\n  Permissions-Policy: camera=(self), microphone=(), geolocation=()\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n/sw.js\n  Cache-Control: no-cache\n',
  )
  zip.file(
    'START.txt',
    'Upload this folder to a new free Cloudflare Pages site using Direct Upload. Open the HTTPS URL. Allow Camera. Use Install app or Add to Home Screen. Reopen once offline to verify. Keep private backups separate. This site stores data on each device independently. Never put a backup in this folder.',
  )
  return save(
    'Attendance-web.zip',
    await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }),
    'application/zip',
  )
}
