import { useEffect, useState } from 'react'
// This module is shipped to the tracker. Presets, image sampling and the editor stay in the builder.
export function budget(setting, scanning, slow, lowMemory, blurs) {
  if (scanning || setting === 'Performance') return 'Performance'
  if (setting === 'Automatic' && (slow || lowMemory)) return 'Performance'
  if (setting === 'Balanced' || !blurs) return 'Balanced'
  return 'Full'
}
export function useAppearance(p, screen, style) {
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
  if (!active || active.legacy) return { style }
  const level = budget(
    active.quality,
    scan,
    slow,
    navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2,
    CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'),
  )
  const image = active.attrs['data-bg'] === 'Image' && p.appearance.image
  return {
    ...active.attrs,
    'data-quality': level,
    'data-area': screen,
    'data-camera': scan ? 'on' : 'off',
    style: {
      ...style,
      ...active.vars,
      '--af-img': image ? 'url("' + image + '")' : 'none',
      fontFamily: 'var(--af-body)',
    },
  }
}
