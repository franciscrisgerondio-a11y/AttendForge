import React,{useState,useEffect,useRef} from 'react'
const media=p=>p.appearance?.easy||p.studio?.easy||{}
function usePlayback(p){
 const [safe,set]=useState(false)
 useEffect(()=>{
  const q=matchMedia('(prefers-reduced-motion: reduce)')
  const sync=()=>set(!q.matches&&!document.hidden&&!navigator.connection?.saveData)
  sync();q.addEventListener('change',sync);document.addEventListener('visibilitychange',sync)
  return ()=>{q.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync)}
 },[])
 return safe&&p.motion!==false&&p.studio?.quality!=='Low'
}
export function Emblem({p}){
 const e=media(p),active=usePlayback(p)
 if(!p.logo)return null
 if(active&&e.strip)return <span className="filmLogo" style={{backgroundImage:'url("'+e.strip+'")',animationDuration:(e.logoSeconds||2)+'s'}}/>
 return <img alt="" src={active&&e.gif||p.logo} style={active&&e.logoStyle?{animation:['','afFloat','afBreathe','afSpin'][e.logoStyle]+' '+(e.logoSeconds||3)+'s ease-in-out infinite'}:undefined}/>
}
function Film({e,poster}){
 const ref=useRef()
 useEffect(()=>{
  const video=ref.current, [head,data]=e.film.split(',')
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:head.slice(5,-7)}))
  const start=e.clipStart||0
  video.src=url
  video.onloadedmetadata=()=>{
    video.playbackRate=(e.playRate||100)/100
    video.currentTime=Math.min(start,Math.max(0,video.duration-.1))
    video.play().catch(()=>{})
  }
  video.ontimeupdate=()=>{
   if(e.clipEnd>start&&video.currentTime>=e.clipEnd){
    if(e.once)video.pause()
    else video.currentTime=start
   }
  }
  video.onended=()=>{if(!e.once){video.currentTime=start;video.play().catch(()=>{})}}
  return ()=>{video.onended=video.ontimeupdate=video.onloadedmetadata=null;video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
 },[e.film,e.clipStart,e.clipEnd,e.playRate,e.once])
 return <video ref={ref} muted playsInline poster={poster} aria-hidden="true"/>
}
export function Reel({p,page}){
 const e=media(p),safe=usePlayback(p),[paused,pause]=useState(false)
 if(!p.banner || !(e.pages?.length?e.pages.includes(page):page==='Overview'))return null
 if(!e.film&&!e.fx&&!e.framed)return e.header?null:<img className="banner" src={p.banner} alt=""/>
 const run=safe&&!paused
 return <div className="motionBanner" style={{height:e.height||150,'--focus':(e.focusX??50)+'% '+(e.position??50)+'%','--crop':(e.crop||100)/100,'--soften':(e.soften||0)+'px','--wash':(e.wash||0)/100,backgroundColor:p.brand}}>
 {run&&e.film?<Film e={e} poster={p.banner}/>:<img src={p.banner} alt=""/>}
 {run&&e.fx>0&&<i data-pattern={e.fx}/>}
 {safe&&(e.film||e.fx>0)&&<button type="button" className="noprint" onClick={()=>pause(!paused)}>{paused?'Play banner':'Pause banner'}</button>}
 </div>
}
