// Public templates are built from an explicit list. Local settings, OAuth files,
// service workers generated at deployment and private project data are excluded.
const fs = require('node:fs')
const JSZip = require('jszip')
module.exports = async function () {
  const zip = new JSZip()
  const publicFiles = new Set([
    'guide.html',
    'web-cinema.mp4',
    'web-vertical.mp4',
    'index.html',
    'icon.png',
    'icon192.png',
    'app.css',
    'auth.js',
    'builder.js',
    'export-template.json',
    'manifest.webmanifest',
    'install.js',
    'THIRD-PARTY.txt',
    '_headers',
    'self-host.zip',
    'sw.js',
    'health.json',
    'config.js',
  ])
  for (const f of fs.readdirSync('site')) {
    if (!publicFiles.has(f) || !fs.lstatSync('site/' + f).isFile())
      throw Error('Remove unexpected or linked files from the public site folder before deploying.')
  }
  for (const name of [
    'worker.mjs',
    'setup.mjs',
    'Update-Windows.cmd',
    'update.mjs',
    'kit.cjs',
    'Setup-Windows.cmd',
    'START-HERE.md',
    'sw-template.js',
    'site/guide.html',
    'site/web-cinema.mp4',
    'site/web-vertical.mp4',
    'site/index.html',
    'site/icon.png',
    'site/icon192.png',
    'site/app.css',
    'site/auth.js',
    'site/builder.js',
    'site/export-template.json',
    'site/manifest.webmanifest',
    'site/install.js',
    'site/THIRD-PARTY.txt',
    'site/_headers',
  ]) {
    if (fs.lstatSync(name).isSymbolicLink()) throw Error('Use an unmodified operator package.')
    zip.file(name, fs.readFileSync(name), {
      createFolders: false,
      date: new Date('2026-12-01T00:00:00Z'),
    })
  }
  fs.writeFileSync(
    'site/self-host.zip',
    await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }),
  )
}
