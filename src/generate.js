import { ornaments } from './ornaments.js'
import { compile } from './theme-engine.js'
import JSZip from 'jszip'
import { normalized, validate, check, id, themeRatio } from './model.js'
import { save } from './ui.jsx'
import loadTemplate from 'virtual:bundle'
export async function processImage(file, banner = false) {
  check(
    file && ['image/png', 'image/webp', 'image/jpeg'].includes(file.type) && file.size < 5000000,
    'Choose a PNG, JPG or WebP under 5 MB.',
  )
  const img = await createImageBitmap(file)
  check(img.width * img.height < 25000000, 'Maximum 25 megapixels')
  const c = document.createElement('canvas'),
    s = Math.min(1, (banner ? 1200 : 360) / Math.max(img.width, img.height))
  c.width = Math.max(1, Math.round(img.width * s))
  c.height = Math.max(1, Math.round(img.height * s))
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  const data = c.toDataURL(banner ? 'image/webp' : 'image/png', 0.84)
  const px = ctx.getImageData(0, 0, c.width, c.height).data,
    palette = new Map()
  for (let i = 0; i < px.length; i += 16) {
    const v = [...px.slice(i, i + 3)].map((x) => Math.round(x / 17) * 17)
    if (px[i + 3] < 150 || Math.max(...v) - Math.min(...v) < 36) continue
    const k = v.join(' ')
    palette.set(k, (palette.get(k) || 0) + 1)
  }
  const ranked = [...palette.entries()].sort((a, b) => b[1] - a[1]),
    best = ranked[0]
  if (!best) return { data }
  let rgb = best[0].split(' ').map(Number),
    hex = () => '#' + rgb.map((x) => x.toString(16).padStart(2, '0')).join('')
  const second = ranked
    .slice(1)
    .map(([color]) => color.split(' ').map(Number))
    .find((v) => Math.hypot(...v.map((x, i) => x - rgb[i])) > 65)
  while (themeRatio(hex()) < 4.5) rgb = rgb.map((x) => Math.floor(x * 0.91))
  return {
    data,
    brand: hex(),
    secondary: second && '#' + second.map((x) => x.toString(16).padStart(2, '0')).join(''),
  }
}
async function icon(p, n = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d')
  ctx.scale(n / 512, n / 512)
  ctx.fillStyle = p.brand
  ctx.fillRect(0, 0, 512, 512)
  if (p.logo) {
    const img = new Image()
    img.src = p.logo
    await img.decode()
    let s = 440 / Math.max(img.width, img.height)
    ctx.drawImage(
      img,
      (512 - img.width * s) / 2,
      (512 - img.height * s) / 2,
      img.width * s,
      img.height * s,
    )
  } else {
    ctx.font = 'bold 268px Arial'
    ctx.fillStyle = 'white'
    ctx.textAlign = 'center'
    ctx.fillText(p.school.slice(0, 2).toUpperCase(), 256, 340)
  }
  return c.toDataURL().split(',')[1]
}
export async function projectZip(p) {
  p = normalized(p)
  validate(p)
  const { bundle } = await loadTemplate()
  const zip = new JSZip(),
    json = (file, object) => zip.file(file, JSON.stringify(object, null, 2))
  const pub = [
    'shared',
    'card',
    'inputStyle',
    'density',
    'feedback',
    'warning',
    'autoBackup',
    'repeat',
    'title',
    'school',
    'type',
    'zone',
    'ownerLabel',
    'brand',
    'logo',
    'banner',
    'layout',
    'nav',
    'buttons',
    'shape',
    'shadow',
    'border',
    'radius',
    'font',
    'spacing',
    'mode',
    'table',
    'motion',
    'privacy',
    'maintenance',
    'interval',
    'start',
    'end',
    'excused',
    'threshold',
    'id',
  ]
  const priv = [
    'shared',
    'id',
    'formula',
    'year',
    'fields',
    'statuses',
    'annual',
    'halfDates',
    'halfEnd',
    'schedules',
    'units',
    'autoClose',
    'closeDelay',
    'early',
    'minDuration',
    'lateHalf',
    'repeat',
    'retain',
    'qrDays',
    'creditLate',
    'creditEarly',
    'creditHalf',
    'autoBackup',
    'warning',
    'excused',
    'owner',
    'ownerLabel',
    'groups',
    'roles',
    'zone',
    'days',
    'holidays',
    'start',
    'end',
    'grace',
    'checkout',
    'maintenance',
    'interval',
  ]
  const take = (names) => Object.fromEntries(names.map((k) => [k, p[k]]))
  for (const [f, v] of Object.entries(bundle)) if (!f.startsWith('editorFonts/')) zip.file(f, v)
  const appearance = compile(p)
  const appearances = [appearance.base, ...Object.values(appearance.screens)]
  const inUse = new Set(appearances.map((x) => x.font))
  const css =
    bundle['dist/app.css'] +
    ornaments(appearances.map((x) => x.id)) +
    Object.entries(bundle)
      .filter(([file]) => file.startsWith('editorFonts/') && inUse.has(file.slice(12)))
      .map(([, value]) => value)
      .join('')
  zip.file('dist/app.css', css)
  json('dist/school.json', {
    ...take(pub),
    appearance,
    alternate: { ...compile({ ...p, mode: p.mode === 'Dark' ? 'Light' : 'Dark' }), image: undefined },
  })
  check(
    new TextEncoder().encode(JSON.stringify(take(priv))).length <= 59500,
    'Settings exceed the free secret budget. Reduce group and role definitions.',
  )
  json('private/settings.json', take(priv))
  json('private/project.attendforge', p)
  json('dist/manifest.webmanifest', {
    name: p.title,
    short_name: p.school.slice(0, 12),
    start_url: '/',
    display: 'standalone',
    theme_color: p.brand,
    background_color: appearance.base.legacy ? '#ffffff' : appearance.base.vars['--page'],
    icons: [
      { src: 'icon192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon.png', sizes: '512x512', type: 'image/png' },
    ],
  })
  zip.file('dist/icon192.png', await icon(p, 192), { base64: true })
  zip.file('dist/icon.png', await icon(p), { base64: true })
  zip.file('dist/sw.js', bundle['dist/sw.js'].replace('RELEASE_VERSION', id()))
  zip.file(
    'templates/student-import.csv',
    ['id', 'name', 'group', ...p.fields.map((x) => x.name)].join(',') + '\r\n',
  )
  json('validation/release.json', {
    version: 2,
    build: '2.0.0',
    design: appearance.base.id,
    screenDesigns: Object.keys(appearance.screens),
    fonts: [...inUse],
    generated: new Date().toISOString(),
    contrast: themeRatio(p.brand),
    roles: p.roles.length,
    offlineValidation: 'Configuration passed',
    requiresTesting: [
      'Google sign in',
      'Cloud permissions',
      'Maintenance token exchange',
      'Physical QR scans',
      'Quota and accessibility review',
    ],
  })
  json('firebase.json', {
    hosting: {
      public: 'dist',
      ignore: ['**/.*', '**/node_modules/**'],
      headers: [
        {
          source: '**',
          headers: Object.entries({
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
            'X-Frame-Options': 'DENY',
            'Cache-Control': 'no-cache',
            'Content-Security-Policy':
              "default-src 'self'; script-src 'self' https://apis.google.com https://www.gstatic.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' https://*.googleapis.com https://*.workers.dev; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
          }).map(([key, value]) => ({ key, value })),
        },
      ],
    },
  })
  zip.file('.gitignore', 'private/\n.wrangler/\n.env*\n.dev.vars*\nclient_secret*\n')
  for (const [name, flag] of [
    ['Monitor', '--monitor'],
    ['Verify', '--verify'],
  ])
    zip.file(
      name + '-Windows.cmd',
      '@echo off\r\ncd /d "%~dp0"\r\nnode setup.mjs ' + flag + '\r\npause\r\n',
    )
  zip.file('Update-Windows.cmd', '@echo off\r\ncd /d "%~dp0"\r\nnode setup.mjs --update\r\npause\r\n')
  zip.file('Check-Windows.cmd', '@echo off\r\ncd /d "%~dp0"\r\nnode setup.mjs --check\r\npause\r\n')
  zip.file('Deploy-Windows.cmd', '@echo off\r\ncd /d "%~dp0"\r\nnode setup.mjs\r\npause\r\n')
  const hashes = {}
  for (const path of Object.keys(zip.files).filter(
    (k) =>
      (k.startsWith('dist/') && !zip.files[k].dir) ||
      ['private/settings.json', 'firebase.json', 'worker.mjs', 'setup.mjs', 'monitor.gs'].includes(k),
  )) {
    const bytes = await zip.file(path).async('uint8array')
    hashes[path] = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
      x.toString(16).padStart(2, '0'),
    ).join('')
  }
  json('validation/checksums.json', hashes)
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  return save((p.title.replace(/[^a-z0-9-]+/gi, '-') || 'Tracker') + '.zip', blob, 'application/zip')
}
