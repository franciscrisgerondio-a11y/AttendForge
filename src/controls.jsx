import React, { useRef, useState, useEffect } from 'react'
import { Sun, Moon, Menu, X } from 'lucide-react'
export function useMode(p, preview) {
  const key = 'af-color-' + (p.id || p.title)
  const read = () => {
    try {
      return !preview && localStorage.getItem(key)
    } catch {
      return null
    }
  }
  const [override, set] = useState(read)
  useEffect(() => set(read()), [key, preview])
  const mode = ['Dark', 'Light'].includes(override) ? override : p.mode
  function toggle() {
    const next = mode === 'Dark' ? 'Light' : 'Dark'
    set(next)
    try {
      if (!preview) localStorage.setItem(key, next)
    } catch {}
  }
  return [mode, toggle]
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
