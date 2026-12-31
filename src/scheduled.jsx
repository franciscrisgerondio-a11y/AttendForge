import React, { useState, useEffect } from 'react'
import { get, update } from 'idb-keyval'
import { askUser } from './ask.js'
import { archive, recover } from './management.jsx'
import { save } from './ui.jsx'
import { seal } from './scanner.jsx'
export async function snapshots(key, fetchData, now = Date.now(), force = false) {
  const run = async () => {
    const before = (await get(key)) || { items: [] }
    if (!force && (!before.hours || now - (before.items[0]?.at || 0) < before.hours * 3600000))
      return before
    const data = await fetchData()
    const secret =
      before.secret ||
      (await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']))
    const iv = crypto.getRandomValues(new Uint8Array(12)),
      encode = (s) => new TextEncoder().encode(s)
    const payload = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encode(key) },
      secret,
      encode(JSON.stringify(data)),
    )
    await update(key, (v) => ({
      ...v,
      secret,
      items: [{ at: now, iv, payload }, ...(v?.items || [])].slice(0, 5),
    }))
    return get(key)
  }
  return navigator.locks ? navigator.locks.request(key, run) : run()
}
export async function readCopy(key, item) {
  const { secret } = await get(key)
  return JSON.parse(
    new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: item.iv, additionalData: new TextEncoder().encode(key) },
        secret,
        item.payload,
      ),
    ),
  )
}
export function useCopies(enabled, api, uid, tid) {
  const key = 'af:copies:' + JSON.stringify([uid, tid]),
    [info, set] = useState({}),
    [error, msg] = useState('')
  async function run(force = false) {
    try {
      const v = await snapshots(key, () => archive(api), Date.now(), force)
      set(v)
      msg('')
    } catch (e) {
      msg(e.message)
    }
  }
  useEffect(() => {
    if (!enabled) return
    let next = 0
    const tick = () => {
      if (!document.hidden && navigator.onLine && Date.now() > next) {
        next = Date.now() + 900000
        run()
      }
    }
    tick()
    const timer = setInterval(tick, 60000)
    window.addEventListener('online', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', tick)
    }
  }, [enabled, key, api])
  return (
    enabled && (
      <details>
        <summary>Automatic backups · {info.hours ? 'Every ' + info.hours + ' hours' : 'Off'}</summary>
        <div className="stack">
          <p>
            Keep the last five encrypted copies in this browser. Runs while this tracker is open, online
            and recently authenticated as owner. Download a separate backup before clearing storage.
          </p>
          <label>
            Backup schedule
            <select
              value={info.hours || 0}
              onChange={async (e) => {
                const hours = Number(e.target.value)
                await update(key, (v) => ({ ...v, hours }))
                run()
              }}
            >
              {[0, 6, 12, 24, 168].map((h) => (
                <option key={h} value={h}>
                  {h ? 'Every ' + h + ' hours' : 'Off'}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => run(true)}>Back up now</button>
          {error && <p role="alert">{error}</p>}
          {info.items?.map((item) => (
            <div className="row wrap" key={item.at}>
              {new Date(item.at).toLocaleString()}
              <button
                onClick={async () => {
                  try {
                    const pass = await askUser.prompt('Backup passphrase · at least 12 characters')
                    if (pass)
                      await save(
                        'Attendance.afbackup',
                        JSON.stringify(await seal(pass, await readCopy(key, item))),
                      )
                  } catch (e) {
                    msg(e.message)
                  }
                }}
              >
                Download copy
              </button>
              <button
                onClick={async () => {
                  try {
                    if (await askUser.confirm('Restore this copy into an empty tracker?')) {
                      await recover(api, await readCopy(key, item))
                      location.reload()
                    }
                  } catch (e) {
                    msg(e.message)
                  }
                }}
              >
                Restore copy
              </button>
            </div>
          ))}
        </div>
      </details>
    )
  )
}
