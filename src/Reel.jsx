import React, { useState, useEffect, useRef } from 'react'
const media = (p) => p.appearance?.easy || p.studio?.easy || {}
function usePlayback(p) {
  const [safe, set] = useState(false)
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => set(!q.matches && !document.hidden && !navigator.connection?.saveData)
    sync()
    q.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      q.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return (
    safe &&
    p.motion !== false &&
    p.studio?.quality !== 'Performance' &&
    p.appearance?.base?.quality !== 'Performance'
  )
}
export function Emblem({ p }) {
  const e = media(p),
    active = usePlayback(p)
  if (!p.logo) return null
  if (active && e.strip)
    return (
      <span
        className="filmLogo"
        style={{
          backgroundImage: 'url("' + e.strip + '")',
          animationDuration: (e.logoSeconds || 2) + 's',
        }}
      />
    )
  return (
    <img
      alt=""
      src={(active && e.gif) || p.logo}
      style={
        active && e.logoStyle
          ? {
              animation:
                ['', 'afFloat', 'afBreathe', 'afSpin'][e.logoStyle] +
                ' ' +
                (e.logoSeconds || 3) +
                's ease-in-out infinite',
            }
          : undefined
      }
    />
  )
}
function Film({ e, poster }) {
  const ref = useRef()
  useEffect(() => {
    const video = ref.current,
      [head, data] = e.film.split(',')
    const url = URL.createObjectURL(
      new Blob([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))], { type: head.slice(5, -7) }),
    )
    let start = e.clipStart || 0
    video.style.display = ''
    video.onerror = () => {
      video.style.display = 'none'
    }
    video.src = url
    video.onloadedmetadata = () => {
      video.playbackRate = (e.playRate || 100) / 100
      if (start >= video.duration) start = 0
      video.currentTime = start
      video.play().catch(() => {
        video.style.display = 'none'
      })
    }
    video.ontimeupdate = () => {
      if (e.clipEnd > start && video.currentTime >= e.clipEnd) {
        if (e.once) video.pause()
        else video.currentTime = start
      }
    }
    video.onended = () => {
      if (!e.once) {
        video.currentTime = start
        video.play().catch(() => {
          video.style.display = 'none'
        })
      }
    }
    return () => {
      video.onerror = video.onended = video.ontimeupdate = video.onloadedmetadata = null
      video.pause()
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
  }, [e.film, e.clipStart, e.clipEnd, e.playRate, e.once])
  return <video ref={ref} muted playsInline poster={poster} aria-hidden="true" />
}
export function Reel({ p, page, quick = false }) {
  const e = media(p),
    safe = usePlayback(p),
    [paused, pause] = useState(false)
  if (!p.banner) return null
  if (!e.film && !e.fx && !e.framed)
    return !quick &&
      page === 'Overview' &&
      (!e.header || (e.pages?.length && !e.pages.includes(page))) ? (
      <img className="banner" src={p.banner} alt="" />
    ) : null
  if (!(e.pages?.length ? e.pages.includes(page) : page === (quick ? 'Scanner' : 'Overview')))
    return null

  const run = safe && !paused && page !== 'Scanner'
  return (
    <div
      className="motionBanner"
      style={{
        height: e.height || 150,
        '--focus': (e.focusX ?? 50) + '% ' + (e.position ?? 50) + '%',
        '--crop': (e.crop || 100) / 100,
        '--soften': (e.soften || 0) + 'px',
        '--wash': (e.wash || 0) / 100,
        backgroundColor: p.brand,
      }}
    >
      <img src={p.banner} alt="" />
      {run && e.film && <Film e={e} poster={p.banner} />}
      {run && e.fx > 0 && <i data-pattern={e.fx} />}
      {safe && page !== 'Scanner' && (e.film || e.fx > 0) && (
        <button type="button" className="noprint" onClick={() => pause(!paused)}>
          {paused ? 'Play banner' : 'Pause banner'}
        </button>
      )}
    </div>
  )
}
