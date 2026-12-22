import { build } from 'esbuild'
import fs from 'node:fs'
const read = (f) => fs.readFileSync(f, 'utf8')
const css = read('src/style.css').replace(
  'FONT_DATA',
  fs
    .readFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
    .toString('base64'),
)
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
  'dist/index.html':
    base +
    '<title>Attendance</title><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.png"><link rel="stylesheet" href="app.css"></head><body><div id="root"></div><script src="app.js"></script></body></html>',
  'dist/app.js': await pack('src/live.jsx'),
  'dist/app.css': css,
  'dist/sw.js': read('cloud/sw.js'),
  'worker.mjs': await pack('cloud/worker.js', { external: ['cloudflare:workers'], format: 'esm' }),
  'monitor.gs': read('cloud/monitor.gs'),
  'setup.mjs': read('cloud/setup.mjs'),
  'START-HERE.html': read('docs/START-HERE.html'),
}
for (const dir of ['src', 'cloud', 'tests', 'docs'])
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
const app = await pack('src/builder.jsx', {
  plugins: [
    {
      name: 'templates',
      setup(b) {
        b.onResolve({ filter: /^virtual:bundle$/ }, () => ({
          path: 'templates',
          namespace: 'generated',
        }))
        b.onLoad({ filter: /.*/, namespace: 'generated' }, () => ({
          contents: 'export default ' + JSON.stringify(bundle),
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
  '</style></head><body><div id="root"></div><script>' +
  app.replace(/<\/script/gi, '<\\/script') +
  '</script></body></html>'
fs.mkdirSync('release', { recursive: true })
fs.writeFileSync('release/index.html', html)
fs.writeFileSync('AttendForge.html', html)
fs.writeFileSync('THIRD-PARTY.txt', bundle['THIRD-PARTY.txt'])
console.log('Built standalone AttendForge', html.length, 'bytes')
