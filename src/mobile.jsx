import React, { useState, useEffect } from 'react'
export const inApp = () =>
  /FBAN|FBAV|FB_IAB|FB4A|FBIOS|Messenger|Instagram|Line\/|TikTok|; wv\)/i.test(navigator.userAgent)
const ios = () =>
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone = () =>
  navigator.standalone || matchMedia('(display-mode: standalone)').matches || window.afInstalled
export function BrowserHelp({ standaloneSite = false }) {
  const [manual, set] = useState(false),
    [copied, C] = useState(false)
  return (
    <main className="external2">
      <section className="stack">
        <strong>AttendForge</strong>
        <h1>Open in {ios() ? 'Safari' : 'your browser'} to sign in</h1>
        <p>
          Google may block sign-in inside messaging apps. Use the menu (•••) and choose{' '}
          <b>Open in {ios() ? 'Safari' : 'external browser'}</b>.
        </p>
        <p>
          Or copy the full link and paste it into {ios() ? 'Safari' : 'Chrome'}. Keep your invitation
          private.
        </p>
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href)
              C(true)
            } catch {
              set(true)
            }
          }}
        >
          {copied ? 'Link copied' : 'Copy full link'}
        </button>
        {manual && (
          <textarea
            readOnly
            aria-label="Full invitation link"
            value={location.href}
            onFocus={(e) => e.target.select()}
          />
        )}
        {!standaloneSite && <a href="#local">Use local attendance on this device</a>}
      </section>
    </main>
  )
}
export function Install({ p }) {
  const [msg, M] = useState(''),
    [tick, T] = useState(0)
  const route = p ? '#t=' + p.id : ''
  useEffect(() => {
    const change = () => T((x) => x + 1)
    addEventListener('afinstall', change)
    return () => removeEventListener('afinstall', change)
  }, [])
  const prompt = window.afPrompt
  return (
    <div className="stack">
      {standalone() ? (
        <strong>Already running as an app</strong>
      ) : (
        <>
          {prompt && (
            <button
              className="primary"
              onClick={async () => {
                try {
                  window.afPrompt = null
                  await prompt.prompt()
                  M(
                    (await prompt.userChoice).outcome === 'accepted'
                      ? 'Installation requested. Check your home screen.'
                      : 'You can install later from your browser menu.',
                  )
                } catch {
                  M('Use the browser menu to install.')
                } finally {
                  T(tick + 1)
                }
              }}
            >
              Install on this device
            </button>
          )}
          <p>
            {ios()
              ? 'Open Safari, tap Share, choose Add to Home Screen and enable Open as Web App if shown.'
              : 'In Chrome or Edge, open the browser menu and choose Install app or Add to Home screen if available.'}
          </p>
        </>
      )}
      {p && (
        <button
          onClick={() => {
            try {
              if (localStorage.getItem('af-launch') === route) {
                localStorage.removeItem('af-launch')
                M('The app will open My trackers.')
              } else {
                localStorage.setItem('af-launch', route)
                M('This app will open ' + p.title + ' on this browser profile.')
              }
            } catch {
              M('Storage is unavailable on this device.')
            }
          }}
        >
          {localStorage.getItem('af-launch') === route
            ? 'Clear startup tracker'
            : 'Open this tracker at app launch'}
        </button>
      )}
      {msg && <small role="status">{msg}</small>}
      <small>
        For offline scanning, prepare a session in Scanner while online. The installed app may have
        separate browser storage.
      </small>
    </div>
  )
}
