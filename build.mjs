import { createHash } from 'node:crypto'
import { ornaments } from './src/ornaments.js'
import { build } from 'esbuild'
import fs from 'node:fs'
const read = (f) => fs.readFileSync(f, 'utf8')
const typefaces = Object.fromEntries(
  [
    [
      'Fraunces',
      'AFEditorial',
      '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2',
      '100 900',
    ],
    [
      'Plex Mono',
      'AFMono',
      '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
      '400',
    ],
    [
      'Pixel',
      'AFPixel',
      '@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2',
      '400',
    ],
  ].map(([id, name, path, w]) => [
    'editorFonts/' + id,
    '@font-face{font-family:' +
      name +
      ';font-weight:' +
      w +
      ';font-display:swap;src:url(data:font/woff2;base64,' +
      fs.readFileSync('node_modules/' + path).toString('base64') +
      ') format("woff2")}',
  ]),
)
const css = (read('src/style.css') + read('src/appearance.css') + read('src/bindings.css')).replace(
  'FONT_DATA',
  fs
    .readFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
    .toString('base64'),
)
// Exported sites use the portal rules before the base layout, as in 4.3.7.
// The hosted workspace appends them last so its header overrides win.
const portalCSS = read('src/portal.css')
const portalStart = css.indexOf('.portalStack,.portalColumns{')
if (portalStart < 0) throw Error('Missing portal layout')
const trackerCSS = css.slice(0, portalStart) + portalCSS + css.slice(portalStart)
const defaults = {
  write: false,
  minify: true,
  bundle: true,
  target: 'es2023',
  legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.wasm': 'binary' },
}
async function pack(entry, options = {}) {
  return (await build({ ...defaults, entryPoints: [entry], ...options })).outputFiles[0].text
}
const base =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
const bundle = {
  ...typefaces,
  'dist/index.html':
    base +
    '<title>Attendance</title><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.png"><link rel="stylesheet" href="app.css"></head><body><div id="root"></div><script src="app.js"></script></body></html>',
  'dist/app.js': await pack('src/live.jsx'),
  'dist/app.css': trackerCSS,
  'dist/sw.js': read('cloud/sw.js'),
  'worker.mjs': await pack('cloud/worker.js', { external: ['cloudflare:workers'], format: 'esm' }),
  'monitor.gs': read('cloud/monitor.gs'),
  'setup.mjs': read('cloud/setup.mjs'),
  'START-HERE.html': read('docs/START-HERE.html'),
}
for (const dir of ['src', 'cloud', 'tests', 'docs', 'hub', 'android'])
  for (const file of fs.readdirSync(dir))
    if (!file.endsWith('.png')) bundle['source/' + dir + '/' + file] = read(dir + '/' + file)
for (const file of ['package.json', 'package-lock.json', 'build.mjs', 'README.md'])
  if (fs.existsSync(file)) bundle['source/' + file] = read(file)
const licenses = []
for (const mod of Object.keys(JSON.parse(read('package.json')).dependencies)) {
  const path = 'node_modules/' + mod + '/'
  const file = fs.readdirSync(path).find((f) => /^licen[cs]e(\.txt|\.md)?$/i.test(f))
  if (file) licenses.push(mod + '\n' + read(path + file))
}
bundle['THIRD-PARTY.txt'] = licenses.join('\n\n')
const quickJS = await pack('src/quick-player.jsx')
const quick = {
  html:
    base +
    `<title>Attendance</title><!--AF_LINK--><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; worker-src 'self'; manifest-src 'self'; connect-src 'self' data: blob:; media-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'"><style>` +
    trackerCSS +
    ornaments() +
    Object.values(typefaces).join('') +
    read('src/quick.css') +
    read('src/horizon.css') +
    '</style></head><body><div id="root"></div><script id="configuration" type="application/json">AF_QUICK_CONFIG</script><script>' +
    quickJS.replace(/<\/script/gi, '<\\/script') +
    '</script></body></html>',
  sw: read('src/offline-sw.js'),
}
const app = await pack('src/builder.jsx', {
  plugins: [
    {
      name: 'templates',
      setup(b) {
        b.onResolve({ filter: /^virtual:quick$/ }, () => ({ path: 'quick', namespace: 'local' }))
        b.onLoad({ filter: /.*/, namespace: 'local' }, () => ({
          contents: 'export default ' + JSON.stringify(quick),
          loader: 'js',
        }))
        b.onResolve({ filter: /^virtual:bundle$/ }, () => ({
          path: 'templates',
          namespace: 'generated',
        }))
        b.onLoad({ filter: /.*/, namespace: 'generated' }, () => ({
          contents:
            'const bundle=' +
            JSON.stringify(bundle) +
            '; export default async function loadTemplate(){ return { bundle, saved:true } }',
          loader: 'js',
        }))
      },
    },
  ],
})
const html =
  base +
  "<title>AttendForge · Tracker builder</title><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; connect-src data: blob: ipc: http://ipc.localhost; media-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'\"><style>" +
  css +
  ornaments() +
  read('src/studio.css') +
  read('src/quick.css') +
  read('src/horizon.css') +
  Object.values(typefaces).join('') +
  portalCSS +
  read('src/film.css') +
  '</style></head><body><div id="root"></div><script>' +
  app.replace(/<\/script/gi, '<\\/script') +
  '</script></body></html>'
fs.mkdirSync('release', { recursive: true })
fs.writeFileSync('release/index.html', html)
fs.writeFileSync('AttendForge.html', html)
fs.writeFileSync('THIRD-PARTY.txt', bundle['THIRD-PARTY.txt'])
console.log('Built standalone AttendForge', html.length, 'bytes')

// Cloud receives the same app and CSS, with package generation resources off the startup path.
export async function buildHosted(dir) {
  const bytes = JSON.stringify(bundle)
  const hash = createHash('sha256').update(bytes).digest('hex')
  const hosted = await pack('src/builder.jsx', {
    define: { ...defaults.define, AF_EXPORT_HASH: JSON.stringify(hash) },
    plugins: [
      {
        name: 'hosted-templates',
        setup(b) {
          b.onResolve({ filter: /^virtual:bundle$/ }, () => ({
            path: fs.realpathSync('src/export-template.js'),
          }))
          // Hosted QuickApp already disables standalone package generation.
          b.onResolve({ filter: /^virtual:quick$/ }, () => ({ path: 'unused', namespace: 'hosted' }))
          b.onLoad({ filter: /.*/, namespace: 'hosted' }, () => ({ contents: 'export default null' }))
        },
      },
    ],
  })
  fs.writeFileSync(dir + 'export-template.json', bytes)
  fs.writeFileSync(dir + 'builder.js', hosted)
  fs.writeFileSync(dir + 'app.css', html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')))
}
