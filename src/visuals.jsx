import React, { useState, useEffect } from 'react'
import { CheckCircle2, AlertTriangle } from 'lucide-react'
export function Receipt({ p, msg, error, preview = false }) {
  const settings = p.appearance?.easy || p.studio?.easy || {}
  const [show, set] = useState(false)
  useEffect(() => {
    if (!msg) {
      set(false)
      return
    }
    set(true)
    const id = setTimeout(() => set(false), (settings.seconds || 2.5) * 1000)
    return () => clearTimeout(id)
  }, [msg, settings.seconds])
  if (!show || !msg || settings.quiet) return null
  const Icon = error ? AlertTriangle : CheckCircle2
  return (
    <div
      className="afReceipt"
      data-error={error || undefined}
      style={{ position: preview ? 'absolute' : 'fixed', '--tone': error ? '#a33020' : p.brand }}
      aria-hidden="true"
    >
      <div>
        <Icon size={46} />
        <strong>{settings.private ? (error ? 'Please check the scanner' : 'Saved') : msg}</strong>
      </div>
    </div>
  )
}
export function heading(p, page) {
  const e = p.appearance?.easy || p.studio?.easy
  if (e?.framed || e?.film || e?.fx || !e?.header || !p.banner || (e.pages?.length && !e.pages.includes(page))) return {}
  return {
    'data-photo': 'yes',
    style: {
      '--photo': 'url("' + p.banner + '")',
      '--alignment': (e.position ?? 50) + '%',
      '--height': (e.height || 126) + 'px',
      '--shade': (e.shade ?? 60) / 100,
    },
  }
}
