import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  inMemoryPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth'
import { Tracker, Logo, Entry } from './tracker.jsx'
import { Offline } from './scanner.jsx'
const root = createRoot(document.querySelector('#root'))
let branding
async function start() {
  const readConfig = async (name) => {
    const r = await fetch('./' + name + '.json', { signal: AbortSignal.timeout(18000) })
    if (!r.ok) throw Error('Configuration unavailable')
    return r.json()
  }
  // A failed service request can finish before the larger branding response.
  // Consume its rejection now, then display a single settled error screen.
  const serviceRequest = readConfig('service').catch(() => null)
  const p = await readConfig('school')
  if (!p || typeof p.title !== 'string' || typeof p.school !== 'string')
    throw Error('Invalid school file')
  branding = p
  root.render(
    <Entry p={p} screen="Loading">
      <div className="card stack">
        <Logo p={p} />
        <p role="status">Loading tracker…</p>
      </div>
    </Entry>,
  )
  const service = await serviceRequest
  if (!service?.authDomain) throw Error('Service unavailable')
  document.title = p.title
  document.documentElement.style.setProperty('--accent', p.brand)
  if (location.hostname !== service.authDomain) {
    location.replace('https://' + service.authDomain + '/' + location.hash)
    return
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
  const auth = initializeAuth(initializeApp(service), {
    persistence: [browserSessionPersistence, inMemoryPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  })
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  let code = new URLSearchParams(location.hash.slice(1)).get('invite')
  if (code) history.replaceState(null, '', '/')
  async function api(body, retry = true) {
    if (!auth.currentUser) throw Error('Sign in again.')
    const uid = auth.currentUser.uid
    const token = await auth.currentUser.getIdToken()
    const res = await fetch(service.endpoint + '/api', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    })
    const result = await res.json()
    if (result.throttled && retry) {
      await new Promise((resolve) => setTimeout(resolve, 10100))
      if (!uid || auth.currentUser?.uid !== uid) throw Error('Sign in again.')
      return api(body, false)
    }
    if (result.error)
      throw Object.assign(Error(result.error), { rejected: res.ok && result.throttled !== true })
    if (!res.ok) throw Error('Service unavailable.')
    return result.data
  }
  function Site() {
    const [user, U] = useState(null),
      [offline, L] = useState(!navigator.onLine),
      [error, E] = useState(''),
      [invite, I] = useState(code)
    useEffect(() => onAuthStateChanged(auth, U), [])
    const logout = () => signOut(auth)
    async function go(fn) {
      E('')
      try {
        await fn()
      } catch (e) {
        E(e.message)
      }
    }
    if (offline)
      return (
        <Entry p={p} screen="Offline scanner">
          <Offline p={p} api={api} uid={user?.uid} close={() => L(false)} />
        </Entry>
      )
    if (user && !invite) return <Tracker key={user.uid} p={p} api={api} logout={logout} />
    return (
      <Entry p={p} screen={error ? 'Error' : 'Sign in'}>
        {p.banner && <img className="banner" src={p.banner} alt="" />}
        <div className="card stack">
          <Logo p={p} />
          <h1>{p.title}</h1>
          <p>{invite ? 'Staff invitation · sign in as the intended recipient.' : 'Staff access'}</p>
          {user ? (
            <>
              <button
                className="primary"
                onClick={() =>
                  go(async () => {
                    await api({ action: 'accept', code: invite })
                    I(null)
                    code = null
                  })
                }
              >
                Accept as {user.email}
              </button>
              <button onClick={logout}>Use another account</button>
            </>
          ) : (
            <button className="google" onClick={() => go(() => signInWithPopup(auth, provider))}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path
                  fill="#4285F4"
                  d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.49h4.84a4.13 4.13 0 0 1-1.8 2.71v2.26h2.91c1.71-1.57 2.69-3.89 2.69-6.62Z"
                />
                <path
                  fill="#34A853"
                  d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.8.54-1.84.86-3.05.86-2.34 0-4.33-1.59-5.04-3.72H.95v2.33A9 9 0 0 0 9 18Z"
                />
                <path fill="#FBBC05" d="M3.96 10.7a5.4 5.4 0 0 1 0-3.4V4.97H.95a9 9 0 0 0 0 8.06Z" />
                <path
                  fill="#EA4335"
                  d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58A8.63 8.63 0 0 0 9 0 9 9 0 0 0 .95 4.97L3.96 7.3A5.32 5.32 0 0 1 9 3.58Z"
                />
              </svg>
              Sign in with Google
            </button>
          )}
          <button onClick={() => L(true)}>Offline scanner</button>
          {error && <p role="alert">{error}</p>}
          <small>{p.privacy}</small>
        </div>
      </Entry>
    )
  }
  root.render(<Site />)
}
start().catch(() => {
  const failure = (
    <div className="card stack" role="alert">
      {branding && <Logo p={branding} />}
      Setup unavailable. Check your deployment and internet connection.{' '}
      <button onClick={() => location.reload()}>Retry</button>
    </div>
  )
  root.render(
    branding ? (
      <Entry p={branding} screen="Error">
        {failure}
      </Entry>
    ) : (
      <main className="gate">{failure}</main>
    ),
  )
})
