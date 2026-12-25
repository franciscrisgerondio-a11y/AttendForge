// Generate the companion gallery from the same offline fonts, recipes and rendering code.
import { build } from 'esbuild'
import fs from 'node:fs'
const js = (
  await build({
    entryPoints: ['gallery.jsx'],
    write: false,
    bundle: true,
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
).outputFiles[0].text
const css = fs.readFileSync('AttendForge.html', 'utf8').split('<style>')[1].split('</style>')[0]
fs.writeFileSync(
  'AttendForge-0.8.0-Gallery.html',
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:"><title>AttendForge · Motion gallery</title><style>' +
    css +
    fs.readFileSync('gallery.css', 'utf8') +
    '</style><div id="root"></div><script>' +
    js.replaceAll('</script', '<\\/script') +
    '</script></html>',
)
