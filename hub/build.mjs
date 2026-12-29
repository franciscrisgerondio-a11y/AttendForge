import { build } from 'esbuild'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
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
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AttendForge</title><link rel="stylesheet" href="/app.css"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon.png"></head><body><div id="root"></div><script src="/install.js"></script><script src="/config.js"></script><script src="/auth.js"></script><script src="/builder.js"></script></body></html>',
)
fs.copyFileSync('src-tauri/icons/icon.png', dir + 'icon.png')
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
    icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png' }],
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
  Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'self' https://apis.google.com 'wasm-unsafe-eval'; connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com data: blob:; frame-src https://*.firebaseapp.com https://accounts.google.com; style-src 'self' 'unsafe-inline'; font-src data:; img-src 'self' blob: data:; media-src blob:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'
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
  fs.copyFileSync('hub/' + file, 'operator/' + file)
fs.writeFileSync(
  'operator/Setup-Windows.cmd',
  '@echo off\r\ncd /d "%~dp0"\r\nnode setup.mjs\r\npause\r\n',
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
fs.copyFileSync('AttendForge-2.0.0-Guide.html', dir + 'guide.html')
process.chdir('operator')
await (await import('../operator/kit.cjs')).default()
