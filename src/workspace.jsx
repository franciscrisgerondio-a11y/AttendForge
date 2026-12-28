import { ConfirmRemoval } from './remove.jsx'
import React, { useEffect, useState } from 'react'
import {
  Trash2,
  Plus,
  ArrowUpRight,
  ChevronRight,
  ScanLine,
  Cloud,
  Search,
  LogOut,
  RefreshCw,
  BookOpen,
  SlidersHorizontal,
  Download,
  UserRound,
  Users,
  Check,
  WifiOff,
  Settings2,
  MonitorSmartphone,
} from 'lucide-react'
import { Mark, Modal } from './ui.jsx'

let installEvent
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installEvent = e
})
export function Workspace({ user, ready, account, busy, msg, login, logout, refresh, create, remove }) {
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
  const projects = account?.items || []
  const items = projects.filter(
    (item) =>
      (filter === 'All' || (filter === 'Owned') === item.owner) &&
      [item.title, item.slug].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  )
  const local = () => {
    location.hash = 'local'
  }
  const unavailable = account?.full || account?.used >= account?.limit || !account?.allowed
  return (
    <div className="afSpace">
      <header>
        <div className="afShelf">
          <div className="afIdentity">
            <Mark />
            AttendForge
          </div>
          <a className="afHelp" href="/guide.html" target="_blank" rel="noopener">
            <BookOpen />
            Guide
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
                Offline. Use a local tracker or reopen a prepared scanner from its saved link.
              </>
            ) : (
              msg
            )}
          </div>
        )}
        {!user ? (
          <section className="afWelcome">
            <div>
              <span className="afKicker">
                <ScanLine /> QR ATTENDANCE
              </span>
              <h1>
                One tracker.
                <br />
                Your whole team.
              </h1>
              <p>
                Start a roster, scan QR codes and see check-ins from every device. Participants don’t
                need accounts.
              </p>
              <div className="afActions">
                <button className="afMain" disabled={!ready || busy || !online} onClick={login}>
                  <UserRound />
                  {ready ? 'Continue with Google' : 'Connecting…'}
                </button>
                <button onClick={local}>Use on this device</button>
              </div>
              <small>Sign in to create or join a shared tracker. No installation required.</small>
            </div>
            <aside aria-label="Example check-ins">
              <div className="afExample">
                <div>
                  <span>
                    <ScanLine />
                    Morning check-in
                  </span>
                  <small>Example</small>
                </div>
                {['Mia Santos', 'Alex Reyes', 'Kai Cruz'].map((who, i) => (
                  <div key={who}>
                    <span>
                      <i>{who[0]}</i>
                      {who}
                    </span>
                    <small>
                      <Check /> 08:0{i + 1}
                    </small>
                  </div>
                ))}
              </div>
            </aside>
          </section>
        ) : (
          <>
            <section className="afHero">
              <div>
                <span className="afKicker">
                  <Cloud /> SHARED WORKSPACE
                </span>
                <h1>My trackers</h1>
                <p>{user.email}</p>
              </div>
              <button
                className="afMain"
                disabled={!online || !account || busy || unavailable}
                onClick={create}
              >
                <Plus />
                Create tracker
              </button>
            </section>
            {account && (
              <div className="afMeter">
                <span>
                  {!account.allowed
                    ? 'This service accepts approved organizers only. You can still join with an invitation.'
                    : account.full
                      ? 'This service is full. You can still use local attendance.'
                      : account.used >= account.limit
                        ? 'All your publishing slots are in use.'
                        : account.used + ' of ' + account.limit + ' publishing slots used'}
                </span>
                {account.allowed && (
                  <progress aria-label="Publishing slots" value={account.used} max={account.limit} />
                )}
              </div>
            )}
            <div className="afTools">
              <div className="afFilter">
                {['All', 'Owned', 'Joined'].map((k) => (
                  <button key={k} aria-pressed={filter === k} onClick={() => F(k)}>
                    {k}
                  </button>
                ))}
              </div>
              <label>
                <Search />
                <input
                  type="search"
                  aria-label="Find tracker"
                  placeholder="Search trackers"
                  value={search}
                  onChange={(e) => S(e.target.value)}
                />
              </label>
              <button aria-label="Refresh trackers" onClick={refresh} disabled={busy || !online}>
                <RefreshCw />
              </button>
            </div>
            {busy ? (
              <p role="status">Updating trackers…</p>
            ) : items.length ? (
              <div className="afProjects">
                {items.map((item) => (
                  <article key={item.tid} className="projectTile">
                    <button onClick={() => (location.hash = 't=' + (item.slug || item.tid))}>
                      <span className="afIcon">{item.owner ? <UserRound /> : <Users />}</span>
                      <span>
                        <strong>{item.title}</strong>
                        <small>
                          {item.owner ? 'Owner' : 'Joined'}
                          {item.paused ? ' · Unpublished' : ''}
                          {item.slug ? ' · ' + item.slug : ''}
                        </small>
                      </span>
                      <ChevronRight />
                    </button>
                    {item.owner && (
                      <button
                        aria-label={'Delete tracker ' + item.title}
                        title="Delete tracker"
                        className="removeProject"
                        onClick={() => choose(item)}
                      >
                        <Trash2 />
                        Delete
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="afEmpty">
                <ScanLine />
                <h2>
                  {projects.length
                    ? 'No matches'
                    : account
                      ? 'No shared trackers yet'
                      : 'Waiting for your trackers'}
                </h2>
                <p>
                  {projects.length
                    ? 'Try a different name or filter.'
                    : account
                      ? 'Create a tracker or open the invitation your organizer sent.'
                      : 'Check your connection and refresh.'}
                </p>
              </div>
            )}
          </>
        )}
        <section className="afExtras">
          <button onClick={local}>
            <ScanLine />
            <span>
              <strong>Local attendance</strong>
              <small>Create, import a CSV or restore a backup on this device</small>
            </span>
            <ChevronRight />
          </button>
          <button onClick={() => D('Install AttendForge')}>
            <MonitorSmartphone />
            <span>
              <strong>Install app</strong>
              <small>Optional shortcut for offline work</small>
            </span>
            <ChevronRight />
          </button>
        </section>
        <footer>
          <span>AttendForge · 1.1.0</span>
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
      {dialog && (
        <Modal title={dialog} close={() => D('')}>
          <div className="stack">
            {dialog === 'Install AttendForge' ? (
              <>
                <p>
                  Everything works in your browser. Installation is optional. Load the page online once
                  before working offline.
                </p>
                {installEvent && (
                  <button
                    className="primary"
                    onClick={async () => {
                      const e = installEvent
                      installEvent = null
                      D('')
                      await e.prompt()
                    }}
                  >
                    <Download />
                    Install on this device
                  </button>
                )}
                <p>
                  On iPhone or iPad, open Safari and choose Share → Add to Home Screen. On Android or
                  desktop, use Install app or Add to Home screen in the browser menu if available.
                </p>
                <p>
                  For shared scanning, open Scanner and choose Prepare offline session while connected.
                  Open the saved tracker link and unlock the offline scanner before disconnecting.
                </p>
              </>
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
                <a className="btn" href="/self-host.zip" download="AttendForge-1.1.0-Cloud.zip">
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
