import { bindMotion } from './motion-engine.js'
import { useRef } from 'react'
import { useEffect, useState } from 'react'
// This module is shipped to the tracker. Presets, image sampling and the editor stay in the builder.
export function budget(setting, scanning, slow, lowMemory, blurs) {
  if (scanning || setting === 'Performance') return 'Performance'
  if (setting === 'Automatic' && (slow || lowMemory)) return 'Performance'
  if (setting === 'Balanced' || !blurs) return 'Balanced'
  return 'Full'
}
export function useAppearance(p, screen, style, mounted = true) {
  const [slow, setSlow] = useState(false)
  const active = p.appearance?.screens?.[screen] || p.appearance?.base
  const scan = screen === 'Scanner' || screen === 'Offline scanner'
  useEffect(() => {
    if (!active || active.quality !== 'Automatic' || scan || slow || document.hidden) return
    let id,
      first,
      frames = 0
    function measure(now) {
      if (document.hidden) return
      if (!first) first = now
      if (++frames >= 15) {
        if (now - first > 520) setSlow(true)
        return
      }
      id = requestAnimationFrame(measure)
    }
    id = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(id)
  }, [!!active, active?.quality, scan, slow])
  const ref = useRef(null)
  const level = budget(
    active?.quality,
    scan,
    slow,
    navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2,
    CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'),
  )
  const [device, setDevice] = useState('')
  useEffect(() => {
    const el = ref.current
    if (!mounted || !el || !Object.keys(p.appearance?.devices || {}).length) return
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width
      setDevice(w <= 660 ? 'Phone' : w <= 1024 ? 'Tablet' : 'Desktop')
    })
    ro.observe(el.parentElement || el)
    return () => ro.disconnect()
  }, [mounted, active?.legacy, screen, JSON.stringify(p.appearance?.devices)])
  const size = p.appearance?.devices?.[device] || {}
  useEffect(
    () =>
      !mounted || p.demoOnly
        ? undefined
        : bindMotion(
            ref.current,
            active,
            screen,
            level,
            size.reduce || (!device && Object.keys(p.appearance?.devices || {}).length > 0),
            p.replayKind,
          ),
    [
      screen,
      level,
      active?.id,
      p.appearance?.easy?.speed,
      active?.shell?.motion,
      JSON.stringify(active?.fx),
      size.reduce,
      device,
      p.replay,
      p.replayKind,
      p.demoOnly,
      mounted,
      active?.legacy,
    ],
  )
  const e = p.appearance?.easy || {}
  const custom = {}
  for (const k of [
    'cardCorner',
    'cardInset',
    'barWidth',
    'barGap',
    'buttonHeight',
    'buttonCorner',
    'rowPadding',
    'inputCorner',
    'frameWidth',
  ]) {
    if (e[k] != null) custom['--part-' + k] = e[k] + (k === 'barWidth' ? '%' : 'px')
  }
  const parts = {
    'data-parts': Object.keys(custom)
      .map((k) => k.slice(7))
      .join(' '),
    'data-rule': e.cardRule,
    'data-marker': e.navMarker,
    'data-lens': e.frameShape,
  }
  custom['--guideTone'] = ['white', '#70ffcd', '#ffcf6e'][e.frameTone || 0]
  const wall = e.wall && p.appearance.image
  const extra = wall
    ? {
        '--wall': 'url("' + p.appearance.image + '")',
        '--dim': (e.dim ?? 25) / 100,
        '--fit': e.fit === 'repeat' ? 'auto' : e.fit || 'cover',
        '--repeat': e.fit === 'repeat' ? 'repeat' : 'no-repeat',
        '--scroll': e.fixed ? 'fixed' : 'scroll',
      }
    : {}
  if (!active || active.legacy)
    return { ...parts, style: { ...style, ...extra, ...custom }, 'data-wall': wall ? 'yes' : undefined }
  const image = active.attrs['data-bg'] === 'Image' && p.appearance.image
  return {
    ...active.attrs,
    ...parts,
    'data-wall': wall ? 'yes' : undefined,
    'data-tempo': e.speed || 100,
    ref,
    'data-reduce': size.reduce ? 'yes' : undefined,
    'data-quality': level,
    'data-isolate': p.demoOnly || p.replayKind ? 'yes' : undefined,
    'data-area': screen,
    'data-camera': scan ? 'on' : 'off',
    style: {
      ...style,
      ...active.vars,
      ...custom,
      ...extra,
      ...(size.scale ? { '--af-scale': String(size.scale / 100) } : {}),
      ...(size.spacing
        ? { '--gap': { Compact: 10, Comfortable: 18, Spacious: 24 }[size.spacing] + 'px' }
        : {}),
      ...(size.radius != null ? { '--curve': size.radius + 'px' } : {}),
      '--af-img': image ? 'url("' + image + '")' : 'none',
      fontFamily: 'var(--af-body)',
    },
  }
}
