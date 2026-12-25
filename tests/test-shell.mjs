export const testShell = `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {simulate} from './src/preview.js'
import {Tracker,Entry} from './src/tracker.jsx'
import {Startup,SetupFailure,Welcome} from './src/welcome.jsx'
import {Offline} from './src/scanner.jsx'
const root=createRoot(document.querySelector('#root'))
const noop=()=>{},locked=async()=>({locked:true})
window.boot=async list=>{
 const api=await simulate(list[0],'owner')
 window.renderView=(index,view)=>{
  const p=list[index]
  let el
  switch(view){
  case 'Loading':el=<Startup p={p}/>;break
  case 'Error':el=<SetupFailure p={p}/>;break
  case 'Sign in':el=<Welcome p={p} signIn={noop} offline={noop}/>;break
  case 'Offline scanner':el=<Entry p={p} screen={view}><Offline p={p} api={api} close={noop}/></Entry>;break
  case 'Activation':el=<Tracker key="locked" p={p} api={locked} logout={noop}/>;break
  default:el=<Tracker key="owner" p={p} api={api} logout={noop}/>
  }
  flushSync(()=>root.render(el))
 }
}
`
