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
import {MotionSample,samplePlay} from './src/motion-sample.jsx'
const root=createRoot(document.getElementById('root'))
const samples=presets.map(t=>applyPreset({...initial(),studio:defaultStudio()},t.id))
const animate=Element.prototype.animate
let jobs=[]
Element.prototype.animate=function(...args){
 const a=animate.apply(this,args)
 if(!window.timing)a.pause()
 jobs.push(a)
 return a
}
const list=Object.entries(effects).flatMap(([k,names])=>names.map(name=>[k,name]))
window.measure=async()=>{
 window.timing=true
 const intervals=[]
 let count=0
 for(let i=0;i<list.length;i+=6){
  const skin=compile(samples[(i/6*5)%samples.length]).base
  const group=list.slice(i,i+6)
  const props={...skin.attrs,'data-quality':'Full',style:{...skin.vars,display:'grid',padding:8,gap:8,gridTemplateColumns:'repeat(auto-fit,minmax(min(240px,100%),1fr))'}}
  flushSync(()=>root.render(<div key={i} className="track" {...props}>{group.map(([k,n],j)=><section key={j} className="motionDemo" style={{background:'var(--paper)',color:'var(--ink)',height:160,padding:8}}><MotionSample kind={k}/></section>)}</div>))
  const els=document.querySelectorAll('.motionDemo')
  await new Promise(requestAnimationFrame)
  jobs=[]
  for(const [j,[k,n]] of group.entries()){
   const fx=timeline(skin.id,{motion:{[k]:{effect:n,duration:360,stagger:10}}})[k]
   samplePlay(els[j],k,fx)
   count++
  }
  let last=await new Promise(requestAnimationFrame)
  for(let f=0;f<150&&jobs.some(job=>job.playState==='running');f++){
   const now=await new Promise(requestAnimationFrame)
   if(now>last)intervals.push(now-last)
   last=now
  }
  await new Promise(requestAnimationFrame)
  if(document.querySelector('.motionArt')||jobs.some(job=>job.playState==='running'))throw Error('Unfinished motion '+i)
 }
 intervals.sort((a,b)=>a-b)
 return {count,frames:intervals.length,median:intervals[Math.floor(intervals.length*.5)]?.toFixed(1),p95:intervals[Math.floor(intervals.length*.95)]?.toFixed(1),over50:intervals.filter(x=>x>50.5).length}
}
window.sweep=async i=>{
 const sample=samples[i]
 const skin=compile(sample).base
 const props={...skin.attrs,'data-quality':'Full',style:{...skin.vars,display:'grid',padding:8,gap:8,gridTemplateColumns:'repeat(auto-fit,minmax(min(240px,100%),1fr))'}}
 flushSync(()=>root.render(<div key={i} className="track" {...props}>
 {list.map(([k,n],j)=><section key={j} className="motionDemo" style={{background:'var(--paper)',color:'var(--ink)',height:160,padding:8}}><small>{k+' · '+n}</small><MotionSample kind={k}/></section>)}</div>))
 const stops=[],bad=[],items=[]
 const els=document.querySelectorAll('.motionDemo')
 for(const [j,[k,n]] of list.entries()){
  jobs=[]
  const fx=timeline(skin.id,{motion:{[k]:{effect:n}}})[k]
  stops.push(samplePlay(els[j],k,fx))
  if(!jobs.length)bad.push(n+' missing')
  items.push({jobs,frames:[],id:k+'/'+n})
 }
 const read=['transform','opacity','filter','clipPath','borderRadius','boxShadow','backgroundPosition','strokeDashoffset','backdropFilter']
 for(const pct of [.04,.33,.68,.92]){
  for(const {jobs} of items)for(const a of jobs){
    const {duration,delay}=a.effect.getTiming()
    a.currentTime=delay+duration*pct
  }
  for(const row of items){
    const el=row.jobs[0].effect.target
    const css=getComputedStyle(el)
    const v=read.map(k=>css[k]).join(';')
    if(/NaN|undefinedpx|Infinity/.test(v))bad.push(row.id+' nonfinite')
    row.frames.push(v)
    const rect=el.getBoundingClientRect()
    if(rect.width>0&&rect.height>0&&css.visibility!=='hidden'&&+css.opacity>0)row.hasBox=true
  }
 }
 const seen=new Map()
 for(const row of items){
  if(!row.hasBox)bad.push(row.id+' invisible')
  if(new Set(row.frames).size<2)bad.push(row.id+' static')
  const id=row.frames.join('|')
  if(seen.has(id))bad.push(row.id+' matches '+seen.get(id))
  seen.set(id,row.id)
 }
 window.seekAll=p=>{for(const row of items)for(const a of row.jobs){const t=a.effect.getTiming();a.currentTime=t.delay+t.duration*p}}
 window.clean=async()=>{stops.forEach(stop=>stop());await Promise.resolve();return document.querySelectorAll('.motionArt').length+items.flatMap(x=>x.jobs).filter(a=>a.playState!=='idle').length}
 return {name:skin.id,bad,count:items.length}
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

  if (process.argv.includes('--timing')) {
    for (const width of [320, 768, 1366]) {
      await p.setViewportSize({ width, height: 1080 })
      const stats = await p.evaluate(() => window.measure())
      assert.equal(stats.count, 78)
      assert.ok(stats.frames > 50)
      console.log(engine, width, JSON.stringify(stats))
    }
    assert.deepEqual(errors, [])
    console.log(engine, 'timed playback and cleanup passed')
  } else {
    let total = 0,
      issues = []
    for (const width of [320, 768, 1366]) {
      await p.setViewportSize({ width, height: 810 })
      for (let i = 0; i < 34; i++) {
        const result = await p.evaluate((i) => window.sweep(i), i)
        if (result.bad.length) {
          if (issues.length < 4) console.log(width, result.name, result.bad)
          issues.push([width, result.name, result.bad])
        }
        if (process.env.SHEET && i === 1 && width === 1366) {
          for (const pct of [0.1, 0.46, 0.82]) {
            await p.evaluate((p) => window.seekAll(p), pct)
            await p.screenshot({ fullPage: true, path: process.env.SHEET + pct + '.png' })
          }
        }
        assert.equal(await p.evaluate(() => window.clean()), 0)
        total += result.count
      }
      console.log(engine, width, total, 'checked', issues.length, 'sets with issues')
    }
    assert.equal(total, 7956)
    assert.deepEqual(errors, [])
    assert.deepEqual(issues.slice(0, 2), [])
    console.log(engine, total, 'sampled effects passed')
  }
} finally {
  await b.close()
}
