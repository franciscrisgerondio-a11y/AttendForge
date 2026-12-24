import React from 'react'
import { Entry, Logo } from './tracker.jsx'
// The comparison view and the deployed tracker share their sign-in markup.
export function Welcome({ p, user, invite, error, logout, signIn, offline, accept }) {
  return (
    <Entry p={p} screen={error ? 'Error' : 'Sign in'}>
      {p.banner && <img className="banner" src={p.banner} alt="" />}
      <div className="card stack">
        <Logo p={p} />
        <h1>{p.title}</h1>
        <p>{invite ? 'Staff invitation · sign in as the intended recipient.' : 'Staff access'}</p>
        {user ? (
          <>
            <button className="primary" onClick={accept}>
              Accept as {user.email}
            </button>
            <button onClick={logout}>Use another account</button>
          </>
        ) : (
          <button className="google" aria-disabled={!signIn} onClick={signIn}>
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
        <button aria-disabled={!offline} onClick={offline}>
          Offline scanner
        </button>
        {error && <p role="alert">{error}</p>}
        <small>{p.privacy}</small>
      </div>
    </Entry>
  )
}
export function Startup({ p }) {
  return (
    <Entry p={p} screen="Loading">
      <div className="card stack">
        <Logo p={p} />
        <p role="status">Loading tracker…</p>
      </div>
    </Entry>
  )
}
export function SetupFailure({ p, preview }) {
  const failure = (
    <div className="card stack" role="alert">
      {p && <Logo p={p} />}
      <h1>Setup unavailable</h1>
      <p>Check your deployment and internet connection.</p>
      <button disabled={preview} onClick={() => location.reload()}>
        Retry
      </button>
    </div>
  )
  return p ? (
    <Entry p={p} screen="Error">
      {failure}
    </Entry>
  ) : (
    <main className="gate">{failure}</main>
  )
}
