import { version } from '../package.json'
import { AttendForgeFilm } from './WatchFilm.jsx'
import { Horizon, Crest } from './Horizon.jsx'
import { Showcase, Highlights } from './Showcase.jsx'
import { useLanguage } from './Language.jsx'
import { Mode, useMode } from './controls.jsx'
import { ConfirmRemoval } from './remove.jsx'
import React, { useEffect, useState } from 'react'
import {
  Pin,
  LayoutGrid,
  List,
  Trash2,
  Plus,
  ArrowUpRight,
  ChevronRight,
  ScanLine,
  Search,
  LogOut,
  RefreshCw,
  BookOpen,
  SlidersHorizontal,
  Download,
  UserRound,
  Check,
  WifiOff,
  Settings2,
  MonitorSmartphone,
} from 'lucide-react'
import { Mark, Modal } from './ui.jsx'

import { Install } from './mobile.jsx'
function useMemoPrefs(key, current) {
  return React.useMemo(() => {
    if (current[key]) return current[key]
    try {
      return JSON.parse(localStorage.getItem(key)) || {}
    } catch {
      return {}
    }
  }, [key, current])
}
export function Workspace({ user, ready, account, busy, msg, login, logout, refresh, create, remove }) {
  const [tr, language] = useLanguage()
  const [mode, toggle] = useMode({ id: 'workspace', mode: 'Light' })
  const [look, setLook] = useState(0)
  const [target, choose] = useState(null)
  const [filter, F] = useState('All'),
    [search, S] = useState(''),
    [dialog, D] = useState(''),
    [online, O] = useState(navigator.onLine)
  useEffect(() => {
    const change = () => O(navigator.onLine)
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    return () => {
      window.removeEventListener('online', change)
      window.removeEventListener('offline', change)
    }
  }, [])
  const prefKey = 'af-library/' + (user?.uid || user?.email || 'guest')
  const [preferences, savePreferences] = useState({})
  const prefs = useMemoPrefs(prefKey, preferences)
  const pins = Array.isArray(prefs.pins) ? prefs.pins : []
  const recent = Array.isArray(prefs.recent) ? prefs.recent : []
  const changePrefs = (patch) => {
    const next = { ...prefs, ...patch }
    savePreferences({ [prefKey]: next })
    try {
      localStorage.setItem(prefKey, JSON.stringify(next))
    } catch {}
  }
  const projects = account?.items || []
  const items = projects.filter(
    (item) =>
      (filter === 'All' || (filter === 'Owned') === item.owner) &&
      [item.title, item.slug].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  )
  const rank = (id) => (recent.includes(id) ? recent.indexOf(id) : recent.length)
  items.sort(
    (a, b) =>
      Number(pins.includes(b.tid)) - Number(pins.includes(a.tid)) ||
      (prefs.sort === 'Name' ? a.title.localeCompare(b.title) : rank(a.tid) - rank(b.tid)),
  )
  function openTracker(item) {
    changePrefs({ recent: [item.tid, ...recent.filter((id) => id !== item.tid)].slice(0, 50) })
    location.hash = 't=' + (item.slug || item.tid)
  }
  const local = () => {
    location.hash = 'local'
  }
  const unavailable = account?.full || account?.used >= account?.limit || !account?.allowed
  const starter = account && !projects.length && !unavailable
  return (
    <div className={'afSpace ' + mode} data-motion={user && !prefs.still ? 'on' : 'off'}>
      <header>
        <div className="afShelf">
          <a
            className="afIdentity afHomeLink"
            href="#shared"
            aria-label="AttendForge home"
            onClick={() => {
              F('All')
              S('')
              D('')
              choose(null)
              window.scrollTo(0, 0)
            }}
          >
            <Mark />
            AttendForge
          </a>
          <Mode mode={mode} toggle={toggle} />
          <a
            className="afHelp"
            aria-label={tr('Guide')}
            title={tr('Guide')}
            href="/guide.html"
            target="_blank"
            rel="noopener"
          >
            <BookOpen />
            <span>{tr('Guide')}</span>
          </a>
          {user && (
            <button onClick={logout}>
              <LogOut />
              Sign out
            </button>
          )}
        </div>
      </header>
      <main>
        {(!online || msg) && (
          <div className="afWarning" role="alert">
            {!online ? (
              <>
                <WifiOff />
                Offline. Open a shared tracker you’ve used on this device or use local attendance.
              </>
            ) : (
              msg
            )}
          </div>
        )}
        {!user ? (
          <>
            <section className="afWelcome">
              <div>
                <span className="afKicker">
                  <ScanLine /> {tr('QR ATTENDANCE')}
                </span>
                <h1>
                  {tr('Attendance,')}
                  <br />
                  <em>{tr('organized.')}</em>
                </h1>
                <p>
                  {tr(
                    'Scan QR passes and track attendance across devices. Participants don’t need accounts.',
                  )}
                </p>
                <div className="afActions">
                  <button className="afMain" disabled={!ready || busy || !online} onClick={login}>
                    <UserRound />
                    {ready ? tr('Continue with Google') : tr('Connecting…')}
                  </button>
                  <button onClick={local}>{tr('Use on this device')}</button>
                </div>
                <small>
                  {tr('Sign in to create or join a shared tracker. No installation required.')}
                </small>
                <AttendForgeFilm translate={tr} />
              </div>
              <Showcase look={look} setLook={setLook} />
            </section>
            <Highlights setLook={setLook} look={look} />
          </>
        ) : (
          <>
            <Horizon
              key={prefKey}
              {...{ user, account, projects, prefs, pins, recent, online, tr }}
              update={changePrefs}
              open={openTracker}
              starter={starter}
              create={create}
              busy={busy}
            />
            <section className="afLibraryHead">
              <div>
                <h2>{tr(account && !projects.length ? 'No shared trackers yet' : 'My trackers')}</h2>
                {!!projects.length && (
                  <small>
                    {projects.length} {tr(projects.length === 1 ? 'tracker' : 'trackers')}
                  </small>
                )}
              </div>
              <div className="row wrap">
                {!!projects.length && !unavailable && (
                  <button disabled={!online || busy} onClick={create}>
                    <Plus />
                    {tr('Create tracker')}
                  </button>
                )}
                <button
                  aria-label={tr('Refresh trackers')}
                  title={tr('Refresh trackers')}
                  onClick={refresh}
                  disabled={busy || !online}
                >
                  <RefreshCw />
                </button>
              </div>
            </section>
            {account && unavailable && (
              <p className="afCapacity">
                {tr(
                  !account.allowed
                    ? 'Open the invitation link from your organizer to join a tracker.'
                    : account.full
                      ? 'This service is full. You can still use local attendance.'
                      : 'All your publishing slots are in use.',
                )}
              </p>
            )}
            {!!projects.length && (
              <>
                <div className="afTools">
                  <div className="afFilter" role="group" aria-label="Filter trackers">
                    {['All', 'Owned', 'Joined'].map((k) => (
                      <button key={k} aria-pressed={filter === k} onClick={() => F(k)}>
                        {tr(k)}
                      </button>
                    ))}
                  </div>
                  <label>
                    <Search />
                    <input
                      type="search"
                      aria-label={tr('Find tracker')}
                      placeholder={tr('Search trackers')}
                      value={search}
                      onChange={(e) => S(e.target.value)}
                    />
                  </label>
                  <button
                    aria-expanded={dialog === 'library'}
                    onClick={() => D('library')}
                    aria-haspopup="dialog"
                  >
                    <SlidersHorizontal />
                    {tr('More')}
                  </button>
                </div>
              </>
            )}
            {starter && <p>{tr('Add members, open a session and scan your first pass.')}</p>}
            {dialog === 'library' && (
              <Modal title={tr('My trackers')} close={() => D('')}>
                <div className="stack">
                  <div className="row wrap">
                    {projects.filter((x) => x.owner).length} {tr('Owned')} ·{' '}
                    {projects.filter((x) => !x.owner).length} {tr('Joined')} ·{' '}
                    {projects.filter((x) => pins.includes(x.tid)).length} {tr('Pinned')}
                  </div>
                  {account?.allowed && (
                    <label>
                      {account.used} / {account.limit} {tr('publishing slots used')}
                      <progress value={account.used} max={account.limit} />
                    </label>
                  )}
                  <label>
                    {tr('Sort trackers')}
                    <select
                      aria-label={tr('Sort trackers')}
                      value={prefs.sort || 'Recent'}
                      onChange={(e) => changePrefs({ sort: e.target.value })}
                    >
                      <option value="Recent">{tr('Recent first')}</option>
                      <option value="Name">{tr('Name A–Z')}</option>
                    </select>
                  </label>
                  <div className="row wrap">
                    <button
                      aria-label={tr('Grid view')}
                      aria-pressed={!prefs.list}
                      onClick={() => changePrefs({ list: false })}
                    >
                      <LayoutGrid />
                      {tr('Grid view')}
                    </button>
                    <button
                      aria-label={tr('List view')}
                      aria-pressed={!!prefs.list}
                      onClick={() => changePrefs({ list: true })}
                    >
                      <List />
                      {tr('List view')}
                    </button>
                  </div>
                </div>
              </Modal>
            )}
            {busy ? (
              <p role="status">{tr('Updating trackers…')}</p>
            ) : items.length ? (
              <div className="afProjects" data-view={prefs.list ? 'list' : 'grid'}>
                {items.map((item) => (
                  <article key={item.tid} className="projectTile">
                    <button onClick={() => openTracker(item)}>
                      <Crest item={item} />
                      <span>
                        <strong>{item.title}</strong>
                        <small>
                          {tr(item.owner ? 'Owner' : 'Joined')}
                          {item.paused ? ' · Unpublished' : ''}
                          {item.slug ? ' · ' + item.slug : ''}
                        </small>
                      </span>
                      <ChevronRight />
                    </button>
                    <button
                      className="pinTracker"
                      title="Pin to top on this device"
                      aria-label={'Pin ' + item.title}
                      aria-pressed={pins.includes(item.tid)}
                      onClick={() =>
                        changePrefs({
                          pins: pins.includes(item.tid)
                            ? pins.filter((id) => id !== item.tid)
                            : [...pins, item.tid],
                        })
                      }
                    >
                      <Pin />
                    </button>
                    {item.owner && (
                      <button
                        aria-label={'Delete tracker ' + item.title}
                        title="Delete tracker"
                        className="removeProject"
                        onClick={() => choose(item)}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : account && !projects.length ? null : (
              <div className="afEmpty">
                <ScanLine />
                <h2>
                  {projects.length
                    ? tr('No matches')
                    : account
                      ? tr('No shared trackers yet')
                      : tr('Waiting for your trackers')}
                </h2>
                <p>
                  {projects.length
                    ? tr('Try a different name or filter.')
                    : account
                      ? tr('Create a tracker or open the invitation your organizer sent.')
                      : tr('Check your connection and refresh.')}
                </p>
                {projects.length > 0 && (
                  <button
                    onClick={() => {
                      F('All')
                      S('')
                    }}
                  >
                    {tr('Clear filters')}
                  </button>
                )}
              </div>
            )}
          </>
        )}
        <section className="afExtras">
          <button onClick={local}>
            <ScanLine />
            <span>
              <strong>{tr('Local attendance')}</strong>
              <small>{tr('Create, import a CSV or restore a backup on this device')}</small>
            </span>
            <ChevronRight />
          </button>
          <button onClick={() => D('Install AttendForge')}>
            <MonitorSmartphone />
            <span>
              <strong>{tr('Install app')}</strong>
              <small>{tr('Optional shortcut for offline work')}</small>
            </span>
            <ChevronRight />
          </button>
        </section>
        <footer style={{ flexWrap: 'wrap' }}>
          {language}
          <span>AttendForge · {version}</span>
          <button onClick={() => D('Developer settings')}>
            <SlidersHorizontal />
            Developer settings
          </button>
        </footer>
      </main>
      {target && user && (
        <Modal title="Delete tracker" close={() => choose(null)}>
          <ConfirmRemoval
            title={target.title}
            address={location.origin + '/#t=' + (target.slug || target.tid)}
            cancel={() => choose(null)}
            remove={async (text) => {
              await remove(target.tid, text)
              choose(null)
            }}
          />
        </Modal>
      )}
      {dialog && dialog !== 'library' && (
        <Modal title={dialog} close={() => D('')}>
          <div className="stack">
            {dialog === 'Install AttendForge' ? (
              <Install />
            ) : (
              <>
                <p>
                  Only use these tools for a separate deployment. A new deployment has its own accounts
                  and data.
                </p>
                <button className="primary" onClick={() => (location.hash = 'advanced')}>
                  <Settings2 />
                  Advanced builder
                </button>
                <a className="btn" href="/self-host.zip" download={`AttendForge-${version}-Cloud.zip`}>
                  <Download />
                  Download self-host kit
                </a>
                <a className="btn" href="/guide.html#host" target="_blank" rel="noopener">
                  <ArrowUpRight />
                  Self-hosting guide
                </a>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
