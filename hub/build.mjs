import { PNG } from 'pngjs'
import { build } from 'esbuild'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const { previous, oldest } = JSON.parse(fs.readFileSync('automation/policy.json', 'utf8'))
const dir = 'operator/site/'
fs.mkdirSync(dir, { recursive: true })
const defaults = { bundle: true, minify: true, target: 'es2023', legalComments: 'inline' }
await build({
  ...defaults,
  entryPoints: ['hub/worker.js'],
  outfile: 'operator/worker.mjs',
  format: 'esm',
  external: ['cloudflare:workers'],
})
await build({ ...defaults, entryPoints: ['hub/auth.js'], outfile: dir + 'auth.js' })
const html = fs.readFileSync('AttendForge.html', 'utf8')
const app = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'))
fs.writeFileSync(dir + 'builder.js', app)
fs.writeFileSync(dir + 'app.css', html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')))
fs.writeFileSync(
  dir + 'index.html',
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AttendForge</title><link rel="stylesheet" href="/app.css"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon.png"><link rel="apple-touch-icon" href="/icon192.png"></head><body><div id="root"></div><script src="/install.js"></script><script src="/config.js"></script><script src="/auth.js"></script><script src="/builder.js"></script></body></html>',
)
fs.copyFileSync('src-tauri/icons/icon.png', dir + 'icon.png')
const sourceIcon = PNG.sync.read(fs.readFileSync(dir + 'icon.png')),
  small = new PNG({ width: 192, height: 192 })
for (let y = 0; y < 192; y++)
  for (let x = 0; x < 192; x++) {
    const i =
      4 *
      (Math.floor(((y + 0.5) * sourceIcon.height) / 192) * sourceIcon.width +
        Math.floor(((x + 0.5) * sourceIcon.width) / 192))
    sourceIcon.data.copy(small.data, 4 * (y * 192 + x), i, i + 4)
  }
fs.writeFileSync(dir + 'icon192.png', PNG.sync.write(small))
fs.copyFileSync('THIRD-PARTY.txt', dir + 'THIRD-PARTY.txt')
fs.writeFileSync(
  dir + 'manifest.webmanifest',
  JSON.stringify({
    name: 'AttendForge',
    short_name: 'AttendForge',
    start_url: '/',
    id: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#12243c',
    background_color: '#ffffff',
    icons: [
      { src: '/icon192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
    ],
  }),
)
fs.writeFileSync(
  dir + 'install.js',
  `addEventListener('beforeinstallprompt',event=>{event.preventDefault();window.afPrompt=event;dispatchEvent(new Event('afinstall'))})
 addEventListener('appinstalled',()=>{window.afPrompt=null;window.afInstalled=true;dispatchEvent(new Event('afinstall'))})
 try{const start=localStorage.getItem('af-launch')
 if(!location.hash&&/^#t=[a-f0-9-]{36}$/.test(start)&&(navigator.standalone||matchMedia('(display-mode: standalone)').matches))history.replaceState(null,'',start)}catch{}
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>console.warn('Offline installation unavailable'))`,
)
fs.writeFileSync(
  dir + '_headers',
  String.raw`/*
  Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'self' https://apis.google.com 'wasm-unsafe-eval'; connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com data: blob:; frame-src https://*.firebaseapp.com https://accounts.google.com; style-src 'self' 'unsafe-inline'; font-src data:; img-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Cache-Control: no-cache
  Cross-Origin-Opener-Policy: same-origin-allow-popups
`,
)
fs.copyFileSync('hub/START-HERE.md', 'operator/START-HERE.md')
fs.copyFileSync('hub/setup.mjs', 'operator/setup.mjs')
for (const file of ['Update-Windows.cmd', 'update.mjs'])
  fs.writeFileSync(
    'operator/' + file,
    fs
      .readFileSync('hub/' + file, 'utf8')
      .replaceAll('@VERSION@', version)
      .replaceAll('@PREVIOUS@', previous)
      .replaceAll('@OLDEST@', oldest),
  )
fs.writeFileSync(
  'operator/Setup-Windows.cmd',
  `@echo off\r\ntitle AttendForge ${version}\r\ncd /d "%~dp0"\r\nnode setup.mjs\r\npause\r\n`,
)
fs.writeFileSync('operator/sw-template.js', fs.readFileSync('hub/sw.js'))
console.log('Operator package built.')
await build({
  ...defaults,
  entryPoints: ['hub/kit.cjs'],
  outfile: 'operator/kit.cjs',
  platform: 'node',
  format: 'cjs',
})
fs.copyFileSync(`AttendForge-${version}-Guide.html`, dir + 'guide.html')
for (const name of ['web-cinema.mp4', 'web-vertical.mp4']) fs.copyFileSync('media/' + name, dir + name)
process.chdir('operator')
await (await import('../operator/kit.cjs')).default()
