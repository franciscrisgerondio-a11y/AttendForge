// Exercise the same appearance hooks and compiled effects as deployed sites.
import { chromium, webkit, firefox } from '@playwright/test'
import { build } from 'esbuild'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const engine = process.argv[2] || 'chromium'
const runtime = await build({
  stdin: {
    contents: `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {presets,defaultStudio} from './src/themes.js'
import {applyPreset,compile} from './src/theme-engine.js'
import {emptyDesign} from './src/palette-engine.js'
import {timeline,collections,effects} from './src/motion-presets.js'
import {play} from './src/motion-engine.js'
import {initial} from './src/model.js'
import {useAppearance} from './src/appearance.js'
const root=createRoot(document.getElementById('root'))
const samples=presets.map(t=>applyPreset({...initial(),studio:defaultStudio()},t.id))
const animate=Element.prototype.animate
let hits=0
Element.prototype.animate=function(...args){hits++;return animate.apply(this,args)}
function Lab({p,skin}){
 const attrs=useAppearance(p,'Overview',{})
 return <div {...attrs} className={'track '+(skin.shell.motion?'':'still')}><aside><div className="org">School</div><nav><button className="current">Reports</button></nav></aside><main><div className="card"><h1>Student attendance</h1><button className="primary">Check in</button><div className="chart"><div><small>80%</small><b style={{height:80}}/></div></div><table><tbody><tr><td>Test</td></tr></tbody></table></div></main></div>
}
window.checkAll=async reduce=>{
 const failures=[]
 let count=0
 for(const sample of samples){
 for(const option of reduce?['Light','Dark']:collections){
 const p={...sample,mode:reduce?option:sample.mode,studio:{...sample.studio,quality:'Full quality',advanced:{...emptyDesign(),preset:reduce?'Playful':option}}}
 p.appearance=compile(p)
 const skin=p.appearance.base
 hits=0
 flushSync(()=>root.render(<Lab key={count} p={p} skin={skin}/>))
 document.querySelector('main button').click()
 const off=reduce||option==='Static'
 if((off&&hits!==0)||(!off&&!hits)||document.querySelector('.track')?.dataset.skin!==sample.studio.id)failures.push([sample.studio.id,option,hits])
 count++
 if(count%12===0)await new Promise(requestAnimationFrame)
 }
 }
 return {failures,count}
}
window.everyEffect=()=>{
 let checks=0
 for(const [k,names] of Object.entries(effects))for(const name of names){
 const fx=timeline('glass',{motion:{[k]:{effect:name}}})[k]
 hits=0
 const el=document.querySelector(k==='Charts'?'.chart b':'main button')
 const stop=play(el,k,fx)
 if(!hits)throw Error(name)
 stop();checks++
 }
 return checks
}
`,
    resolveDir: process.cwd(),
    loader: 'jsx',
  },
  bundle: true,
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
})
const b = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
try {
  const ctx = await b.newContext()
  const p = await ctx.newPage(),
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await ctx.route('https://local.invalid/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body:
        '<!doctype html><style>' +
        fs.readFileSync('AttendForge.html', 'utf8').split('<style>')[1].split('</style>')[0] +
        '</style><div id="root"></div>',
    }),
  )
  await p.goto('https://local.invalid/')
  await ctx.setOffline(true)
  await p.addScriptTag({ content: runtime.outputFiles[0].text })
  assert.deepEqual(errors, [])
  let total = 0,
    reduced = 0
  for (const width of [320, 768, 1366]) {
    await p.setViewportSize({ width, height: 810 })
    for (const value of [false, true]) {
      await p.emulateMedia({ reducedMotion: value ? 'reduce' : 'no-preference' })
      const { count, failures } = await p.evaluate((v) => window.checkAll(v), value)
      assert.deepEqual(failures.slice(0, 6), [])
      if (value) reduced += count
      else {
        total += count
        console.log(width, await p.evaluate(() => window.everyEffect()), 'individual animations')
      }
    }
  }
  assert.equal(total, 1224)
  assert.equal(reduced, 204)
  assert.deepEqual(errors, [])
  console.log(engine, total, 'motion and', reduced, 'reduced motion checks passed')
} finally {
  await b.close()
}
