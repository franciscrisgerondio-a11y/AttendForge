import React, { useRef, useState, useEffect } from 'react'
import { Sun, Moon, Menu, X } from 'lucide-react'
// Keep mode-specific screen overrides and the shared image together.
export function inMode(p, mode) {
  if (mode === p.mode) return p
  return {
    ...p,
    mode,
    appearance: p.alternate ? { ...p.alternate, image: p.appearance?.image } : undefined,
    alternate: p.appearance,
  }
}

function modeKey(p) {
  return 'af-color-' + (p.id || p.title)
}

export function savedMode(p) {
  try {
    const value = localStorage.getItem(modeKey(p))
    if (value === 'Light' || value === 'Dark') return value
  } catch {}
  return p.mode
}

export function useMode(p, preview, controlled) {
  const key = modeKey(p)
  const base = React.useMemo(
    () => (preview || controlled ? p.mode : savedMode(p)),
    [key, preview, p.mode, !!controlled],
  )
  const [choice, set] = useState(null)
  const mode = choice?.key === key && choice.base === base ? choice.mode : base
  useEffect(() => set(null), [key, preview, base])
  function toggle() {
    const next = mode === 'Dark' ? 'Light' : 'Dark'
    set({ key, base, mode: next })
    try {
      if (!preview) localStorage.setItem(key, next)
    } catch {}
  }
  return controlled || [mode, toggle]
}
export function Mode({ mode, toggle }) {
  const night = mode === 'Dark'
  return (
    <button
      className="afMode noprint"
      type="button"
      title={night ? 'Light mode' : 'Dark mode'}
      aria-label={night ? 'Light mode' : 'Dark mode'}
      onClick={toggle}
    >
      {night ? <Sun /> : <Moon />}
    </button>
  )
}
export function Drawer({ children, label = 'Menu', title, mode }) {
  const ref = useRef(null)
  const [shown, show] = useState(false)
  React.useLayoutEffect(() => {
    if (shown) ref.current.showModal()
  }, [shown])
  return (
    <>
      <button
        className="afMenu noprint"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        <Menu />
      </button>
      {shown && (
        <dialog
          onClose={() => show(false)}
          className={'afDrawer ' + mode}
          ref={ref}
          aria-label={label}
          onClick={(e) => {
            if (e.target === ref.current && e.clientX > ref.current.getBoundingClientRect().right)
              ref.current.close()
          }}
        >
          <div>
            <strong>{title}</strong>
            <button aria-label="Close menu" onClick={() => ref.current.close()}>
              <X />
            </button>
          </div>
          <section
            onClick={(e) => {
              if (e.target.closest('button')) ref.current.close()
            }}
          >
            {children}
          </section>
        </dialog>
      )}
    </>
  )
}
