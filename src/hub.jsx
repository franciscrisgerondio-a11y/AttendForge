import { createPortal } from 'react-dom'
import { usePortalVisual, PortalFrame } from './portal-visual.jsx'
import { PersonalPass } from './pass-portal.jsx'
import { brandStyle } from './tracker.jsx'
import { Participant } from './participant.jsx'
import { SyncCenter } from './sync-center.jsx'
import { sharedStore } from './shared-offline.js'
import { askUser } from './ask.js'
import { get as localGet } from 'idb-keyval'
import { inApp, BrowserHelp, Install } from './mobile.jsx'
import { ConfirmRemoval } from './remove.jsx'
import React, { useState, useEffect, useMemo } from 'react'
import { Cloud, ArrowLeft, Copy, Share2, LogOut, RefreshCw, Smartphone } from 'lucide-react'
import { JoinCode } from './join-code.jsx'
import { useMode, inMode } from './controls.jsx'
import { Tracker } from './tracker.jsx'
import { id, check, initial, validate, normalized } from './model.js'
import { compile } from './theme-engine.js'
import { Offline } from './scanner.jsx'
import { Workspace } from './workspace.jsx'
import { Modal, Mark, Field } from './ui.jsx'

const service = window.afHosted
const route = (tid) => '#t=' + tid
const link = (tid) => location.origin + '/' + route(tid)
async function request(user, tid, body) {
  check(user && user.uid === service.auth.currentUser?.uid, 'Sign in again.')
  const key = 'af-device-1'
  const device = localStorage.getItem(key) || id()
  localStorage.setItem(key, device)
  const label = navigator.userAgentData?.platform || navigator.platform || 'Browser'
  const token = await user.getIdToken().catch((e) => {
    throw Object.assign(Error('Reconnect or sign back in with your Google account.'), {
      network: !navigator.onLine || e.code === 'auth/network-request-failed',
    })
  })
  check(service.auth.currentUser?.uid === user.uid, 'Sign in again.')
  const r = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({
      ...body,
      tid,
      device,
      label,
      scannedAt: ['scan', 'manual'].includes(body.action) ? body.device : undefined,
    }),
    signal: AbortSignal.timeout(body.change ? 12000 : 30000),
  }).catch((e) => {
    throw Object.assign(Error('Connection interrupted.'), { network: true })
  })
  const result = await r.json().catch(() => {
    throw Object.assign(Error('The service is busy or offline. Keep unsent scans and retry later.'), {
      network: r.status >= 500 || r.ok,
    })
  })
  if (result.error)
    throw Object.assign(Error(result.error), {
      network:
        r.status >= 500 ||
        (['scan', 'manual'].includes(body.action) &&
          (r.status === 429 || /write budget|shared capacity/i.test(result.error))),
      rejected: r.ok && !/limit|sign in|interrupted/i.test(result.error),
    })
  check(r.ok && result.data, 'Unable to reach the service. Try again.')
  return result.data
}
export function Publish({ project, doc, address, setAddress, wizard }) {
  const [localSlug, localChange] = useState('')
  const slug = address ?? localSlug,
    onChange = setAddress || localChange
  const [busy, B] = useState(false),
    [msg, M] = useState('')
  const warning = React.useRef()
  useEffect(() => {
    if (msg && wizard) {
      warning.current?.focus()
      warning.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [msg])
  if (!service)
    return (
      <div className="note">
        For one-click publishing, open your organizer’s AttendForge website.{' '}
        {doc
          ? 'Save a private backup, restore it there and choose Publish & share.'
          : 'You can also deploy a separate installation below.'}
      </div>
    )
  async function publish() {
    if (busy || wizard?.lock.current) return
    if (wizard) {
      wizard.lock.current = true
      wizard.working(true)
    }
    B(true)
    M('')
    try {
      const key = slug.trim().toLowerCase()
      if (wizard && key)
        check(
          key.length >= 3 &&
            key.length <= 32 &&
            /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key) &&
            ![
              'api',
              'admin',
              'shared',
              'login',
              'settings',
              'help',
              'local',
              'support',
              'attendforge',
            ].includes(key),
          'Choose an available address with 3–32 letters, numbers or single hyphens. Start with a letter.',
        )
      const before = service.auth.currentUser
      const stale = Date.now() - Date.parse(before?.metadata?.lastSignInTime) > 270000
      const user = stale || !before ? await service.login() : before
      check(
        !before || before.uid === user.uid,
        'Sign in again with the original account before publishing.',
      )
      const draft = normalized({
        ...project,
        id: doc?.uid || project.id,
        owner: project.owner.trim() || user.email,
      })
      check(
        draft.owner.toLowerCase() === user.email.toLowerCase(),
        'Use the designated Google account. Sign out under Shared trackers to switch.',
      )
      validate(draft)
      const seed = doc
        ? {
            groups: doc.groups || [],
            defaultGroup: doc.defaultGroup || 'Everyone',
            people: doc.people.map(({ id, name, qr, group }) => ({ id, name, qr, group })),
            rows: doc.records.map(({ id, at, status, action }) => ({ id, at, status, action })),
          }
        : undefined
      const res = await request(user, null, {
        action: 'publish',
        project: draft,
        seed,
        slug: slug.trim().toLowerCase(),
      })
      location.hash = route(res.slug || res.tid) + (res.existing ? '&existing=1' : '&published=1')
    } catch (e) {
      M(e.message)
    } finally {
      B(false)
      if (wizard) {
        wizard.lock.current = false
        wizard.working(false)
      }
    }
  }
  return (
    <div className="stack afPublish">
      <Field
        label="Custom address (optional)"
        maxLength={32}
        placeholder="e.g. robotics-club"
        value={slug}
        onChange={(v) => {
          M('')
          onChange(v.toLowerCase())
        }}
        help={
          slug
            ? link(slug)
            : 'Leave blank for an automatic address. Use 3–32 letters, numbers or single hyphens. Start with a letter.'
        }
      />
      <strong>Share across devices</strong>
      <small>
        Your verified Google account becomes the owner. Only invited staff can join. Publishing the same
        project again opens the existing tracker.
      </small>
      {doc && (
        <small>
          Creates a separate daily check-in tracker with an optional group list. Copies{' '}
          {doc.people.length} names, IDs, groups and QR credentials and {doc.records.length} scans.
          Contacts, notes, custom columns and event names stay here. After publishing, scan through the
          shared link on every device.
        </small>
      )}
      {wizard ? (
        wizard.publishSlot &&
        createPortal(
          <button key="publish" type="button" className="primary" disabled={busy} onClick={publish}>
            <Cloud />
            {busy ? 'Publishing…' : 'Publish tracker'}
          </button>,
          wizard.publishSlot,
        )
      ) : (
        <button className="primary" disabled={busy} onClick={publish}>
          <Cloud />
          {busy ? 'Publishing…' : 'Publish & share'}
        </button>
      )}
      {msg && (
        <p ref={warning} tabIndex={-1} className="note warn" role="alert">
          {msg}
        </p>
      )}
    </div>
  )
}
function Manage({ p, api, done, editDesign, remove, start }) {
  const [data, D] = useState(null),
    [msg, M] = useState(''),
    [busy, B] = useState(false),
    [deleting, X] = useState(false)
  const url = link(p.slug || p.id)
  async function go(fn) {
    B(true)
    M('')
    try {
      await fn()
    } catch (e) {
      M(e.message)
    } finally {
      B(false)
    }
  }
  const refresh = async () => D(await api({ action: 'dashboard' }))
  useEffect(() => {
    if (p.owner) go(refresh)
    else D(null)
  }, [p.owner])
  const act = (action, more = {}) =>
    go(async () => {
      await api({ action, ...more })
      if (['pause', 'resume'].includes(action)) return location.reload()
      await refresh()
    })
  return (
    <div className="stack">
      {msg && (
        <p role="status" className="note">
          {msg}
        </p>
      )}
      {start && p.owner && !p.paused && (
        <div className="afLaunchDone stack" role="status">
          <strong>Tracker published</strong>
          <div className="row wrap">
            <button className="primary" onClick={() => start('Students')}>
              Add members
            </button>
            <button onClick={() => start('Team')}>Invite staff</button>
          </div>
        </div>
      )}
      {p.owner && !p.paused && <button onClick={editDesign}>Brand & layout</button>}
      <details>
        <summary>Install & opening screen</summary>
        <Install p={p} />
      </details>
      {!p.paused && (
        <>
          <div className="hubCode">
            <JoinCode logo={p.logo} card={p.card} value={url} />
            <div className="stack">
              <strong>{p.title}</strong>
              <small>
                Staff can scan this code with their phone. Invite new staff under Team first. This link
                alone does not grant access.
              </small>
              <input
                aria-label="Shared tracker address"
                readOnly
                value={url}
                onFocus={(e) => e.target.select()}
              />
              <div className="row wrap">
                <button
                  onClick={() =>
                    go(async () => {
                      await navigator.clipboard.writeText(url)
                      M('Copied')
                    })
                  }
                >
                  <Copy />
                  Copy link
                </button>
                {navigator.share && (
                  <button onClick={() => go(() => navigator.share({ title: p.title, url }))}>
                    <Share2 />
                    Share
                  </button>
                )}
              </div>
            </div>
          </div>
          <button className="primary" onClick={done}>
            Open tracker
          </button>
        </>
      )}
      {data && (
        <>
          <div className="row between">
            <h3>Device access</h3>
            <button aria-label="Refresh devices and usage" onClick={() => go(refresh)}>
              <RefreshCw />
            </button>
          </div>
          {data.devices.map((d) => (
            <div key={d.ref} className="hubItem">
              <div>
                <b>
                  {d.label} {d.current ? '· This device' : ''}
                </b>
                <small>
                  {d.email} · {new Date(d.seen).toLocaleString()} {d.revoked ? '· Revoked' : ''}
                </small>
              </div>
              {!d.current && (
                <button
                  disabled={busy}
                  onClick={async () => {
                    if (d.revoked || (await askUser.confirm('Block future requests from this browser?')))
                      act(d.revoked ? 'restoreDevice' : 'revoke', { ref: d.ref })
                  }}
                >
                  {d.revoked ? 'Restore' : 'Revoke'}
                </button>
              )}
            </div>
          ))}
          <small>
            Revocation blocks this browser on future requests. To prevent rejoining, remove the staff
            member. Previously downloaded copies stay on their devices.
          </small>
          <h3>Cloud usage</h3>
          {data.usage.legacy && <small>Includes legacy reservations until the daily reset.</small>}
          {data.usage.resumed && (
            <small>Recent read-only activity may be missing after a restart.</small>
          )}
          <small>
            Estimated tracker use today (UTC) against the service’s free-tier budgets. Storage is
            cumulative. Provider limits apply across the service.
          </small>
          {data.pool && (
            <div className="stack">
              <strong>Shared storage reservations</strong>
              <progress value={data.pool.reserved} max={data.pool.pool} />
              <small>
                {data.pool.reserved / 1e6} of {data.pool.pool / 1e6} MB allocated across trackers. Space
                grows in 25 MB steps. This estimate excludes other services on the account.
              </small>
            </div>
          )}
          {Object.entries(data.caps).map(([k, max]) => {
            const n = data.usage[k] || 0
            return (
              <div key={k}>
                <b>
                  {
                    {
                      requests: 'Tracker requests',
                      reads: 'Rows read',
                      writes: 'Rows written',
                      bytes: 'Storage · auto-growing allowance',
                    }[k]
                  }
                </b>
                <small>
                  {' '}
                  {k === 'bytes'
                    ? (n / 1e6).toFixed(2) + ' / ' + max / 1e6 + ' MB'
                    : n.toLocaleString() + ' / ' + max.toLocaleString()}
                </small>
                <progress aria-label={k} value={n} max={max} />
                {n >= max * 0.7 && <strong role="alert">Approaching limit · save a backup</strong>}
              </div>
            )
          })}
          <small>
            Maintenance ·{' '}
            {data.last?.at ? new Date(data.last.at).toLocaleString() : 'Waiting for first scheduled run'}
          </small>
          <small>
            Scheduled Google check · {data.identityCheck ? 'Configured' : 'Optional · not configured'}
          </small>
          {data.last?.alerts?.length > 0 && (
            <p className="note warn">Review maintenance · {data.last.alerts.join(', ')}</p>
          )}
          <h3>Publishing</h3>
          {data.paused ? (
            <>
              <p>Unpublished. Staff access and scans are paused.</p>
              <button disabled={busy} onClick={() => act('resume')}>
                Resume publishing
              </button>
            </>
          ) : (
            <button
              disabled={busy}
              onClick={async () => {
                if (
                  await askUser.confirm(
                    'Pause all staff access and cancel pending invitations and ownership offers? Save a backup and synchronize first.',
                  )
                )
                  act('pause')
              }}
            >
              Unpublish
            </button>
          )}
          {!deleting ? (
            <button className="danger" onClick={() => X(true)}>
              Delete tracker
            </button>
          ) : (
            <ConfirmRemoval
              title={p.title}
              address={url}
              cancel={() => X(false)}
              remove={async (value) => {
                await remove(p.id, value)
                location.hash = 'shared'
              }}
            />
          )}
        </>
      )}
    </div>
  )
}
function usePortalBrand(query) {
  const [brand, setBrand] = React.useState(null),
    id = query.get('guest'),
    key = query.get('pass')
  React.useEffect(() => {
    if (!id || !key) return
    const abort = new AbortController()
    fetch('/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-AF-Portal': 'appearance' },
      body: JSON.stringify({ tid: id, key }),
      signal: abort.signal,
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.theme || abort.signal.aborted) return
        const p = { ...initial(), ...data.theme, id }
        p.appearance = compile(p)
        setBrand(p)
      })
      .catch(() => {})
    return () => abort.abort()
  }, [id, key])
  return brand
}

function TrackerGate({ children, mode }) {
  return (
    <main className={'afReturn ' + mode}>
      <section className="stack" aria-labelledby="afAccessTitle">
        {children}
      </section>
    </main>
  )
}

export function HubPortal({ hash, create, Editor }) {
  const query = new URLSearchParams(hash.slice(1)),
    tid = query.get('t')
  const portalBrand = usePortalBrand(query)
  const [startPage, startAt] = useState(null)
  const [activeArea, setArea] = useState('Overview')
  const defaultBrand = useMemo(() => initial(), [])
  const [signedOut, setSignedOut] = useState(null)
  const [exitError, setExitError] = useState(false)
  const [user, U] = useState(null),
    [ready, R] = useState(false),
    [list, L] = useState(null),
    [p, P] = useState(null),
    [busy, B] = useState(false),
    [msg, M] = useState(''),
    [manage, setManage] = useState(query.has('published') || query.has('existing')),
    [justPublished, markPublished] = useState(query.has('published')),
    [offline, O] = useState(false)
  const D = (open) => {
    if (!open) markPublished(false)
    setManage(open)
  }
  // Resolve a custom address once, then bind the open session to its immutable ID.
  const colorMode = useMode(p || { id: 'workspace', mode: 'Light' })
  const gate = tid && !user && !query.has('guest')
  const Gate = portalBrand ? PortalFrame : gate ? TrackerGate : 'div'
  const gateMode = gate && signedOut ? signedOut : colorMode[0]
  useEffect(() => {
    if (user) setSignedOut(null)
    else if (signedOut && !offline) {
      window.scrollTo(0, 0)
      document.getElementById('afAccessTitle')?.focus({ preventScroll: true })
    }
  }, [user, signedOut, offline])
  const barProject = p ? inMode(p, colorMode[0]) : portalBrand || defaultBrand
  const barProps = usePortalVisual(barProject, p ? activeArea : 'Sign in')
  const [center, showCenter] = useState(false)
  const syncing = React.useRef(false)
  const [sync, setSync] = useState({ offline: !navigator.onLine, count: 0 })
  const [generation, refreshSync] = useState(0)
  const [review, setReview] = useState(null)
  const store = useMemo(
    () =>
      user &&
      sharedStore(
        user.uid,
        tid,
        (body, target) => request(user, target, body),
        () => service.auth.currentUser?.uid === user.uid,
        setSync,
      ),
    [user, tid],
  )
  const api = useMemo(() => store?.call || ((body) => request(user, tid, body)), [store, user, tid])
  const refreshAfter = async (discard, retry) => {
    const changed = await store.resume(discard, retry)
    if (changed || discard || retry) {
      await load()
      refreshSync((x) => x + 1)
    }
  }
  useEffect(() => {
    if (!store || offline) return
    const lost = () => setSync((s) => ({ ...s, offline: true }))
    const connected = () => {
      if (!navigator.onLine || syncing.current) return
      syncing.current = true
      setSync((s) => ({ ...s, offline: false }))
      go(async () => {
        await store.resume()
        await load()
        refreshSync((x) => x + 1)
        if (tid) await store.others()
      }).finally(() => {
        syncing.current = false
      })
    }
    const retry = () => {
      if (!document.hidden && navigator.onLine && !sync.error && (sync.count || sync.offline))
        connected()
    }
    window.addEventListener('offline', lost)
    window.addEventListener('online', connected)
    window.addEventListener('focus', retry)
    const timer = setInterval(retry, 4500)
    return () => {
      clearInterval(timer)
      window.removeEventListener('offline', lost)
      window.removeEventListener('online', connected)
      window.removeEventListener('focus', retry)
    }
  }, [store, offline, sync.count, sync.offline, sync.error])
  useEffect(() => {
    if (store && navigator.onLine) store.others().catch((e) => M(e.message))
  }, [store, tid])
  async function go(fn) {
    B(true)
    M('')
    try {
      await fn()
    } catch (e) {
      M(e.message)
    } finally {
      B(false)
    }
  }
  useEffect(() => {
    let alive = true
    service
      .ready()
      .then(() => {
        if (alive) {
          U(service.auth.currentUser)
          R(true)
        }
      })
      .catch(() => {
        if (alive) {
          M('Sign-in could not load. Reopen the page when online.')
          R(true)
        }
      })
    return () => {
      alive = false
    }
  }, [])
  const [editing, edit] = useState(null)
  const remove = async (id, confirm) => {
    let who = user
    if (
      !user?.metadata?.lastSignInTime ||
      Date.now() - Date.parse(user.metadata.lastSignInTime) > 240000
    ) {
      who = await service.login()
      if (who.uid !== user.uid) {
        await logout()
        throw Error('Select the original owner account.')
      }
    }
    await request(who, id, { action: 'deleteTracker', confirm, confirmId: id })
    if (!tid) {
      L((a) => a && { ...a, items: a.items.filter((t) => t.tid !== id) })
      await go(load)
    }
  }
  const logout = async () => {
    try {
      await service.logout()
    } catch (error) {
      if (!tid || query.has('guest')) throw error
      setExitError(true)
      return
    }
    setExitError(false)
    setSignedOut(colorMode[0])
    D(false)
    O(false)
    setArea('Overview')
    edit(null)
    setReview(null)
    showCenter(false)
    setSync({ count: 0, offline: !navigator.onLine })
    U(null)
    P(null)
    L(null)
    M('')
    await store?.clear().catch(() => {})
  }
  const load = async () => {
    if (!tid) {
      const data = await api({ action: 'account' })
      if (service.auth.currentUser?.uid === user.uid) L(data)
      return
    }
    const code = new URLSearchParams(location.hash.slice(1)).get('invite')
    const data = await api(code ? { action: 'accept', code } : { action: 'profile' }).catch(
      async (error) => {
        if (
          !code &&
          !error.rejected &&
          (await localGet('AF-queue-' + (localStorage.getItem('af-route/' + tid) || tid)).catch(
            () => null,
          ))
        ) {
          O(true)
        }
        throw error
      },
    )
    if (!service.auth.currentUser || service.auth.currentUser.uid !== user.uid) return
    history.replaceState(null, '', route(data.slug || data.id))
    // Also remember direct, newly published and accepted invitation links.
    try {
      if (data.slug) localStorage.setItem('af-route/' + data.slug, data.id)
      const key = 'af-library/' + (user.uid || user.email)
      const prefs = JSON.parse(localStorage.getItem(key) || '{}')
      const recent = Array.isArray(prefs.recent) ? prefs.recent : []
      if (!data.paused && data.id && recent[0] !== data.id)
        localStorage.setItem(
          key,
          JSON.stringify({
            ...prefs,
            recent: [data.id, ...recent.filter((id) => id !== data.id)].slice(0, 50),
          }),
        )
    } catch {}
    const x = { ...initial(), ...data }
    P({
      ...x,
      appearance: compile(x),
      alternate: compile({ ...x, mode: x.mode === 'Dark' ? 'Light' : 'Dark' }),
      hosted: true,
    })
    if (x.paused) D(true)
  }
  useEffect(() => {
    if (user && !offline && !query.has('guest')) go(load)
  }, [user, offline])
  useEffect(() => {
    if (!user || tid || query.has('guest')) return
    let alive = true
    const refresh = () => {
      if (navigator.onLine && !document.hidden)
        api({ action: 'account' })
          .then((data) => {
            if (alive) L(data)
          })
          .catch(() => {})
    }
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      alive = false
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [user, tid, api])
  if (editing) {
    return (
      <Editor
        shared={editing}
        cancel={() => edit(null)}
        commit={async (theme) => {
          const { version } = await api({ action: 'design', theme, version: editing.designVersion })
          const next = { ...p, ...theme, designVersion: version }
          P({
            ...next,
            appearance: compile(next),
            alternate: compile({ ...next, mode: next.mode === 'Dark' ? 'Light' : 'Dark' }),
          })
          edit(null)
          D(false)
        }}
      />
    )
  }
  if (inApp() && !user) return <BrowserHelp />
  if (!tid && !query.has('guest'))
    return (
      <Workspace
        {...{ ready, user, busy, msg, logout, create }}
        account={list}
        remove={remove}
        login={() => go(async () => U(await service.login()))}
        refresh={() => go(load)}
      />
    )
  if (offline)
    return (
      <div className={'hubPage hubOffline ' + colorMode[0]}>
        <Offline
          p={
            p
              ? inMode(p, colorMode[0])
              : {
                  id: localStorage.getItem('af-route/' + tid) || tid,
                  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                }
          }
          uid={user?.uid}
          api={api}
          close={() => O(false)}
        />
      </div>
    )
  if (query.has('guest') && query.has('pass') && user)
    return (
      <PersonalPass
        portalBrand={portalBrand}
        key={user.uid}
        email={user.email}
        logout={logout}
        brandStyle={brandStyle}
        compile={compile}
        initial={initial}
        fetchPass={() =>
          request(user, query.get('guest'), { action: 'claimPass', key: query.get('pass') })
        }
      />
    )
  if (query.has('guest') && user)
    return (
      <Participant
        key={user.uid}
        query={query}
        logout={logout}
        request={(body) => request(user, query.get('guest'), { ...body, action: 'participant' })}
      />
    )
  return (
    <>
      <header
        {...barProps}
        className={
          'hubBar ' +
          (p || portalBrand ? barProject.mode + ' afBranded ' + barProject.buttons : gateMode)
        }
      >
        <BarAction
          kind="afBack"
          label={tid ? 'My trackers' : 'Home'}
          short="Back"
          onClick={() => (location.hash = tid ? 'shared' : '')}
        >
          <ArrowLeft />
        </BarAction>
        {p && (
          <BarAction
            kind="afShare"
            label={p.owner ? 'Share & manage' : 'Share'}
            short="Share"
            onClick={() => D(true)}
          >
            <Share2 />
          </BarAction>
        )}
        {p && (
          <BarAction kind="afSync" label="Sync Center" short="Sync" onClick={() => showCenter(true)}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 4v6h-6M4 20v-6h6M4 9a8.5 8.5 0 0 1 16 1M20 15a8.5 8.5 0 0 1-16-1" />
            </svg>
          </BarAction>
        )}
        {user && (
          <BarAction kind="afExit" label="Sign out" short="Sign out" onClick={logout}>
            <LogOut />
          </BarAction>
        )}
      </header>
      {exitError && user && (
        <div role="alert" className="note warn">
          Sign-out failed. You’re still signed in. <button onClick={logout}>Retry sign out</button>
        </div>
      )}
      {center && p && (
        <SyncCenter
          store={store}
          api={api}
          sync={sync}
          owner={p.owner}
          retry={() => go(() => refreshAfter(null, true))}
          close={() => showCenter(false)}
        />
      )}
      {p && (sync.offline || sync.count > 0 || sync.error) && (
        <div className="afPending noprint" role="status">
          <strong>
            {sync.offline ? 'Offline' : sync.error ? 'Sync needs review' : 'Syncing'} · {sync.count}{' '}
            pending
          </strong>
          {sync.offline && (
            <span>Changes stay on this device until synced. Reports may be incomplete.</span>
          )}
          {sync.error && (
            <span>
              {sync.first} — {sync.error}
            </span>
          )}
          {!sync.offline && (
            <button disabled={busy} onClick={() => go(() => refreshAfter(null, true))}>
              Retry sync
            </button>
          )}
          {sync.error && (
            <button disabled={busy} onClick={() => setReview(sync.key)}>
              Discard first change
            </button>
          )}
        </div>
      )}
      {review && review === sync.key && (
        <Modal title="Discard this change?" close={() => setReview(null)}>
          <p>{sync.first}</p>
          <p>
            This deletes one unsent change from this device. Later changes may depend on it. The server
            record stays as it is.
          </p>
          <button
            className="danger"
            onClick={() => {
              setReview(null)
              go(() => refreshAfter(review, false))
            }}
          >
            Confirm discard
          </button>
        </Modal>
      )}
      {p && !p.paused ? (
        <Tracker
          startPage={startPage}
          reportArea={setArea}
          colorMode={colorMode}
          key={tid}
          connection={sync}
          syncGeneration={generation}
          p={p}
          api={api}
          logout={logout}
          profileChanged={() => go(load)}
          blocked={(reason) => {
            P(null)
            D(false)
            M(reason)
          }}
        />
      ) : (
        <Gate
          {...(portalBrand ? { project: portalBrand } : gate ? { mode: gateMode } : {})}
          className={'hubPage stack' + (query.has('guest') && query.has('pass') ? ' afClaim' : '')}
        >
          <a href="#shared" className="afHomeLink" aria-label="AttendForge home">
            {portalBrand?.logo ? (
              <img src={portalBrand.logo} className="afOrgLogo" alt={portalBrand.title} />
            ) : (
              <Mark />
            )}
            {gate && <strong>AttendForge</strong>}
          </a>
          <h1 {...(gate ? { id: 'afAccessTitle', tabIndex: -1 } : {})}>
            {query.has('guest')
              ? query.has('pass')
                ? 'Get your personal QR'
                : 'Participant access'
              : p?.paused
                ? 'Unpublished'
                : tid
                  ? signedOut
                    ? 'You’re signed out'
                    : 'Open shared tracker'
                  : 'Shared trackers'}
          </h1>
          {msg && (
            <div className="note warn" role="alert">
              {msg}
            </div>
          )}
          {!ready || busy ? (
            <p>Connecting…</p>
          ) : !user ? (
            <>
              <p>
                {query.has('guest')
                  ? query.has('pass')
                    ? 'Use the Google account your organizer has on file.'
                    : 'Sign in to continue as a participant.'
                  : query.has('invite')
                    ? 'Sign in with the invited email address to join.'
                    : signedOut
                      ? 'To return to this tracker, sign in with the Google account you used to publish or join.'
                      : 'Use the Google account you used to publish or join.'}
              </p>
              <button className="primary" onClick={() => go(async () => U(await service.login()))}>
                Continue with Google
              </button>
            </>
          ) : (
            <>
              <p>{user.email}</p>
              {p?.paused ? (
                <button onClick={() => D(true)}>Manage tracker</button>
              ) : (
                <button onClick={() => go(load)}>Refresh</button>
              )}
            </>
          )}
          {tid && (
            <button onClick={() => O(true)}>
              <Smartphone />
              Open prepared offline scanner
            </button>
          )}
        </Gate>
      )}
      {manage && p && (
        <Modal
          title={
            p.paused
              ? 'Manage tracker'
              : query.has('existing')
                ? 'Already published · original data kept'
                : 'Share tracker'
          }
          close={() => D(false)}
        >
          <Manage
            start={
              justPublished
                ? (view) => {
                    startAt({ view })
                    D(false)
                  }
                : null
            }
            {...{ p, api, remove }}
            editDesign={() => edit(p)}
            done={() => D(false)}
          />
        </Modal>
      )}
    </>
  )
}

function BarAction({ kind, label, short, onClick, children }) {
  return (
    <button className={kind} onClick={onClick} aria-label={label} title={label}>
      {children}
      <span className="longLabel">{label}</span>
      <span className="shortLabel">{short}</span>
    </button>
  )
}
