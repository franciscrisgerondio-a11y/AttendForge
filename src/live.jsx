import { get } from 'idb-keyval'
import { BrowserHelp, inApp } from './mobile.jsx'
import { Welcome, Startup, SetupFailure } from './welcome.jsx'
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
import { inMode, useMode, savedMode } from './controls.jsx'
import { Tracker, Entry } from './tracker.jsx'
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
  branding = inMode(p, savedMode(p))
  root.render(<Startup p={branding} />)
  const service = await serviceRequest
  if (!service?.authDomain) throw Error('Service unavailable')
  document.title = p.title
  document.documentElement.style.setProperty('--accent', p.brand)
  if (location.hostname !== service.authDomain) {
    location.replace('https://' + service.authDomain + '/' + location.hash)
    return
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
  // Some offline launches report online even though only cached GETs can succeed.
  // A HEAD request bypasses our cache and sends no attendance or invitation data.
  let disconnected = !navigator.onLine
  if (!disconnected && (await get('AF-queue-' + p.id).catch(() => null))) {
    try {
      await fetch('./service.json', {
        method: 'HEAD',
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      })
    } catch {
      disconnected = true
    }
  }
  if (inApp() && !disconnected) return root.render(<BrowserHelp standaloneSite />)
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
    const colorMode = useMode(p)
    const view = inMode(p, colorMode[0])
    const [user, U] = useState(null),
      [offline, L] = useState(disconnected),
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
        <Entry p={view} screen="Offline scanner">
          <Offline p={view} api={api} uid={user?.uid} close={() => L(false)} />
        </Entry>
      )
    if (user && !invite)
      return <Tracker colorMode={colorMode} key={user.uid} p={p} api={api} logout={logout} />
    return (
      <Welcome
        p={view}
        user={user}
        invite={invite}
        error={error}
        logout={logout}
        signIn={() => go(() => signInWithPopup(auth, provider))}
        offline={() => L(true)}
        accept={() =>
          go(async () => {
            await api({ action: 'accept', code: invite })
            I(null)
            code = null
          })
        }
      />
    )
  }
  root.render(<Site />)
}
start().catch(() => root.render(<SetupFailure p={branding} />))
