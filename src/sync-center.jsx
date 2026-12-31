import React, { useEffect, useState } from 'react'
import { Modal } from './ui.jsx'
export function SyncCenter({ store, sync, owner, api, retry, close }) {
  const [view, set] = useState(null),
    [devices, list] = useState([]),
    [error, msg] = useState('')
  useEffect(() => {
    let live = true
    store
      .inspect()
      .then((v) => live && set(v))
      .catch((e) => live && msg(e.message))
    return () => {
      live = false
    }
  }, [store, sync])
  useEffect(() => {
    let live = true
    if (owner && !sync.offline)
      api({ action: 'dashboard' })
        .then((v) => live && list(v.devices))
        .catch((e) => live && msg(e.message))
    return () => {
      live = false
    }
  }, [owner, api, sync.offline])
  return (
    <Modal title="Sync Center" close={close}>
      <div className="stack">
        <strong>
          {sync.offline ? 'Offline' : 'Online'} · {view?.pending.length ?? sync.count} pending
        </strong>
        <small>
          Shared changes from this device. Keep the tracker open until the queue clears. The passphrase
          scanner has its own queue.
        </small>
        {error && <p role="alert">{error}</p>}
        {view?.pending.map((item, i) => (
          <div key={item.key} className="note">
            <strong>
              {i + 1}. {item.label}
            </strong>
            <br />
            {new Date(item.at).toLocaleString()}
            {item.error && <p role="alert">{item.error}</p>}
          </div>
        ))}
        {view?.pending.length > 0 && (
          <button disabled={sync.offline} onClick={retry}>
            Retry pending changes
          </button>
        )}
        <h3>Recent sync history</h3>
        {!view?.history.length && <small>No queued changes processed yet.</small>}
        {view?.history.map((item, i) => (
          <div key={i}>
            {item.action} · {item.result} <small>{new Date(item.at).toLocaleString()}</small>
          </div>
        ))}
        {owner && !sync.offline && (
          <>
            <h3>Registered devices</h3>
            {devices.map((d) => (
              <div key={d.ref}>
                {d.label} · {d.current ? 'This device' : d.email} {d.revoked ? '· Revoked' : ''}
                <br />
                <small>Last seen {new Date(d.seen).toLocaleString()}</small>
              </div>
            ))}
          </>
        )}
      </div>
    </Modal>
  )
}
