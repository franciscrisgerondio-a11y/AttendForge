import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { chromium } from '@playwright/test'
import { colors } from './src/model.js'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
const zip = await JSZip.loadAsync(readFileSync(process.env.AF_ZIP || 'smoke.zip'))
const headers = Object.fromEntries(
  JSON.parse(await zip.file('firebase.json').async('text')).hosting.headers[0].headers.map((x) => [
    x.key,
    x.value,
  ]),
)
const config = JSON.parse(await zip.file('private/project.attendforge').async('text'))
const service = {
  projectId: 'demo-test',
  appId: '1:111:web:abc',
  apiKey: 'local-fixture-only',
  authDomain: '127.0.0.1',
  endpoint: 'http://127.0.0.1',
}
const lab = (
  await build({
    stdin: {
      contents: [
        "import React from 'react'",
        "import {flushSync} from 'react-dom'",
        "import {createRoot} from 'react-dom/client'",
        "import {simulate} from './src/preview.js'",
        "import {Welcome} from './src/welcome.jsx'",
        "import {Tracker} from './src/tracker.jsx'",
        "import {digest} from './src/model.js'",
        "const root=createRoot(document.getElementById('root'))",
        "async function start(){const p=await fetch('/fixture').then(r=>r.json()); const sim=await simulate(p,'owner');",
        "const api=async b=>{const r=await sim(b); if(b.action==='prepare')r.tokens=await Promise.all(r.tokens.map(digest));return r};",
        'window.login=p=>flushSync(()=>root.render(<Welcome p={p}/>))',
        "window.layout=(layout,mode,changes={})=>flushSync(()=>root.render(<Tracker preview p={{...p,layout,mode,nav:'Automatic',...changes}} api={api} logout={()=>{}}/>)); window.layout(p.layout,'Light')}",
        'start()',
      ].join('\n'),
      loader: 'jsx',
      resolveDir: process.cwd(),
    },
    write: false,
    loader: { '.wasm': 'binary' },
    bundle: true,
    minify: true,
  })
).outputFiles[0].contents
const mime = {
  html: 'text/html',
  js: 'application/javascript',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  css: 'text/css',
  png: 'image/png',
}
const srv = createServer(async (req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url
  const send = (type, bytes, extra = {}) => {
    res.writeHead(200, { 'Content-Type': mime[type] + '; charset=utf-8', ...extra })
    res.end(bytes)
  }
  if (path === '/fixture') return send('json', JSON.stringify(config))
  if (path === '/lab')
    return send(
      'html',
      '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Local fixture</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/lab.js"></script></html>',
    )
  if (path === '/lab.js') return send('js', lab)
  if (path === '/service.json') return send('json', JSON.stringify(service), headers)
  if (path === '/app.css') return send('css', readFileSync('operator/site/app.css'))
  const entry = zip.file('dist' + path)
  if (!entry) {
    res.writeHead(404)
    res.end()
    return
  }
  send(path.split('.').at(-1), await entry.async('nodebuffer'), headers)
})
srv.listen(0, '127.0.0.1')
await once(srv, 'listening')
const origin = 'http://127.0.0.1:' + srv.address().port
import { catalog, buildLook } from './src/catalog.js'
import { compile } from './src/theme-engine.js'
import { defaultStudio } from './src/themes.js'
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
try {
  const ctx = await b.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto(origin + '/lab')
  await page.getByText('Attendance trend').waitFor()
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const visit = async (d, section) => {
    const result = await page.evaluate(
      async ({ d, section }) => {
        if (d) window.layout(d.layout, d.mode, d)
        if (section)
          [...document.querySelectorAll('.track nav button')]
            .find((e) => e.getAttribute('aria-label') === section || e.innerText.trim() === section)
            ?.click()
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const root = document.querySelector('.track')
        const problems = []
        if (!root || document.documentElement.scrollWidth > innerWidth + 1)
          problems.push('page overflow')
        if (
          d &&
          (!root.classList.contains(d.mode) ||
            getComputedStyle(root).colorScheme !== d.mode.toLowerCase())
        )
          problems.push('wrong mode')
        if (section && root.querySelector('.trackerHeading h1')?.textContent !== section)
          problems.push('unexpected section: ' + root.querySelector('.trackerHeading h1')?.textContent)
        if (!section && innerWidth === 390) {
          const heights = [
            ...root.querySelectorAll('.trackerTools > select,.trackerTools > button,.toolInbox summary'),
          ].map((e) => e.offsetHeight)
          if (new Set(heights).size > 1) problems.push(['toolbar heights', heights])
        }
        if (!section && !document.querySelector('.trendPlot')) problems.push('missing trend')
        for (const el of root.querySelectorAll(
          'button,select,h1,h2,h3,small,label,summary,.card,.row,.trendPlot,dialog[open]',
        )) {
          if (!el.clientWidth || (el.closest('nav') && el.tagName !== 'BUTTON')) continue
          if (
            (el.scrollWidth - el.clientWidth > 2 ||
              (el.scrollHeight - el.clientHeight > 3 && getComputedStyle(el).overflowY !== 'visible')) &&
            !['auto', 'scroll'].includes(getComputedStyle(el).overflowX)
          )
            problems.push([
              el.tagName,
              el.className,
              el.textContent.slice(0, 25),
              el.scrollWidth - el.clientWidth,
              el.scrollHeight - el.clientHeight,
            ])
        }
        return problems
      },
      { d, section },
    )
    return result
  }
  assert.equal(catalog.length, 120)
  let n = 0,
    failed = 0
  const out = process.env.PROOF
  const sections = process.env.SECTIONS
  for (const [i, t] of catalog.entries()) {
    if (process.env.IDS && !process.env.IDS.split(',').includes(String(i))) continue
    const design = buildLook(
      {
        ...config,
        logo: '',
        banner: '',
        brand: colors[0],
        school: 'Summit Club',
        title: 'Morning session',
        studio: defaultStudio(),
      },
      t,
    )
    for (const mode of ['Dark', 'Light']) {
      const d = { ...design, mode }
      d.appearance = compile(d)
      d.alternate = compile({ ...d, mode: mode === 'Dark' ? 'Light' : 'Dark' })
      for (const width of sections ? [1280] : [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        for (const section of sections
          ? [
              'Overview',
              'Members',
              'Sessions',
              'Scanner',
              'Reports',
              'Team',
              'Activity',
              'Health',
              'Settings',
            ]
          : ['']) {
          const results = await visit(!section || section === 'Overview' ? d : null, section)
          const key = [i, t.name, mode, width, section]
          if (results.length) issues.push([...key, results])
          if (out && [0, 7, 18, 35, 62, 91, 112].includes(i) && width !== 768)
            await page.screenshot({ path: out + '/' + i + mode + width + section + '.png' })
          if (sections || width === 390) {
            const violations = await page.evaluate(
              async (full) =>
                (
                  await axe.run(document, {
                    runOnly: full
                      ? { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] }
                      : ['color-contrast'],
                  })
                ).violations.flatMap((v) =>
                  v.nodes.map((e) => [v.id, e.target, e.failureSummary?.slice(0, 175)]),
                ),
              !sections && i % 6 === 0,
            )
            if (violations.length) issues.push([...key, violations])
          }
          n++
          if (!section && width === 390) {
            const ok = await page.evaluate(async (d) => {
              const root = document.querySelector('.track'),
                btn = root.querySelector('.afMode')
              const check = (theme) =>
                theme.base.legacy ||
                root.style.getPropertyValue('--paper') === theme.base.vars['--paper']
              const initial = check(d.appearance)
              btn.click()
              await new Promise(requestAnimationFrame)
              const changed = check(d.alternate) && !root.classList.contains(d.mode)
              btn.click()
              await new Promise(requestAnimationFrame)
              return (
                initial &&
                changed &&
                check(d.appearance) &&
                root.classList.contains(d.mode) &&
                !localStorage.getItem('af-color-' + (d.id || d.title))
              )
            }, d)
            if (!ok) issues.push([...key, 'mode switch'])
          }
          if (issues.length) {
            failed += issues.length
            console.log(JSON.stringify(issues.splice(0)))
          }
        }
      }
    }
  }
  if (!sections) {
    await page.setViewportSize({ width: 390, height: 860 })
    for (const t of catalog)
      for (const mode of ['Dark', 'Light']) {
        const d = { ...buildLook({ ...config, studio: defaultStudio() }, t), mode }
        d.appearance = compile(d)
        const errors = await page.evaluate((d) => {
          document.documentElement.style.colorScheme = d.mode === 'Light' ? 'dark' : 'light'
          window.login(d)
          const entry = document.querySelector('.entry')
          return (
            !entry ||
            getComputedStyle(entry).colorScheme !== d.mode.toLowerCase() ||
            document.documentElement.scrollWidth > innerWidth + 1
          )
        }, d)
        if (errors) issues.push([t.name, mode, 'sign in'])
      }
    console.log('Checked 240 sign-in previews against the opposite parent scheme')
  }
  console.log('Checked', n, 'tracker views')
  assert.equal(failed, 0)
  assert.deepEqual(issues, [])
} finally {
  await b.close()
  srv.close()
}
