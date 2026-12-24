import { drainQueue } from './sync.js'
import React, { useRef, useState, useEffect } from 'react'
import { Camera, ImageUp, LockKeyhole, RefreshCw } from 'lucide-react'
import jsQR from 'jsqr'
import { get, update } from 'idb-keyval'
import { Field, Toggle, save } from './ui.jsx'
import { check, clock, digest } from './model.js'
export function CameraBox({ onCode, notify }) {
  const video = useRef(null),
    cb = useRef(onCode),
    [active, start] = useState(false),
    [code, enter] = useState(''),
    [front, flip] = useState(false)
  cb.current = onCode
  function decode(source, w, h) {
    const canvas = document.createElement('canvas'),
      scale = Math.min(1, 900 / Math.max(w, h))
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext('2d')
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    return jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, {
      inversionAttempts: 'dontInvert',
    })?.data
  }
  useEffect(() => {
    if (!active) return
    let stream,
      timer,
      stop = false,
      last = '',
      seen = 0
    async function play() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: front ? 'user' : 'environment' },
        })
        if (stop) return stream.getTracks().forEach((t) => t.stop())
        let v = video.current
        v.srcObject = stream
        await v.play()
        if (stop) return
        timer = setInterval(() => {
          if (!v.videoWidth) return
          const key = decode(v, v.videoWidth, v.videoHeight)
          if (key && (key !== last || Date.now() - seen > 4000)) {
            seen = Date.now()
            last = key
            cb.current(key)
          }
        }, 280)
      } catch {
        if (!stop) {
          start(false)
          notify('Camera unavailable. Check permissions or select a QR image.')
        }
      }
    }
    play()
    return () => {
      stop = true
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [front, active])
  return (
    <div className="stack">
      {active && (
        <div className="scanWindow">
          <video ref={video} muted playsInline />
        </div>
      )}
      <div className="row wrap">
        <button className="primary" onClick={() => start(!active)}>
          <Camera />
          {active ? 'Stop camera' : 'Start camera'}
        </button>
        <button
          onClick={() => flip(!front)}
          aria-pressed={front}
          title="Switch between front and rear cameras"
        >
          {front ? 'Use rear camera' : 'Use front camera'}
        </button>
        <label className="btn">
          <ImageUp /> QR image
          <input
            hidden
            type="file"
            accept="image/*"
            onChange={async (e) => {
              try {
                const f = e.target.files[0]
                e.target.value = ''
                check(f.size < 8000000, 'Choose a smaller image')
                const pic = await createImageBitmap(f)
                let c = decode(pic, pic.width, pic.height)
                pic.close()
                if (c) cb.current(c)
                else notify('QR code not found')
              } catch {
                notify('Choose a valid QR image')
              }
            }}
          />
        </label>
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (code.trim()) cb.current(code.trim())
          enter('')
        }}
      >
        <input
          aria-label="QR credential"
          aria-description="Use a USB scanner or paste the QR value"
          placeholder="Scan or paste"
          value={code}
          onChange={(e) => enter(e.target.value)}
        />
        <button>Submit</button>
      </form>
    </div>
  )
}
const bytes = (s) => new TextEncoder().encode(s)
const rand = () => crypto.getRandomValues(new Uint8Array(16))
async function derive(pass, salt) {
  check(pass?.length >= 12, 'Use at least 12 characters.')
  const k = await crypto.subtle.importKey('raw', bytes(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    k,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
const encode = (a) => {
  const data = new Uint8Array(a),
    parts = []
  for (let i = 0; i < data.length; i += 16384)
    parts.push(String.fromCharCode(...data.subarray(i, i + 16384)))
  return btoa(parts.join(''))
}
const decode = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0))
export async function seal(pass, data) {
  const salt = rand(),
    iv = rand(),
    key = await derive(pass, salt)
  return {
    salt: encode(salt),
    iv: encode(iv),
    text: encode(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes(JSON.stringify(data)))),
  }
}
export async function unseal(pass, box) {
  const k = await derive(pass, decode(box.salt))
  return JSON.parse(
    new TextDecoder().decode(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(box.iv) }, k, decode(box.text)),
    ),
  )
}
const boxKey = (p) => 'AF-queue-' + p.id
export async function prepare(p, api, s, user) {
  const k = boxKey(p)
  check(!(await get(k)), 'Unlock or clear the previous offline session first.')
  const pass = prompt(
    'Trusted device only. Choose a private offline passphrase (12+ characters). Keep it until synchronization.',
  )
  if (!pass) return
  const { tokens, repeat } = await api({ action: 'prepare', sid: s.id })
  const box = { uid: user.uid, s, repeat, tokens, q: [], expires: Date.now() + 86400000 }
  const encrypted = await seal(pass, box)
  await update(k, (previous) => {
    check(!previous, 'Close the other prepared session first.')
    return encrypted
  })
  alert('Ready for offline use. Open Offline scanner on this device and enter the passphrase.')
}
export function Offline({ p, api, uid, close }) {
  const k = boxKey(p),
    [msg, notify] = useState(''),
    [pass, setPass] = useState(''),
    [box, setBox] = useState(null),
    [out, toggle] = useState(false),
    saved = useRef(null),
    busy = useRef(false)
  async function persist(next) {
    const candidate = await seal(pass, next)
    await update(k, (prior) => {
      check(prior?.iv === saved.current, 'Another window changed this session. Lock and reopen it.')
      return candidate
    })
    saved.current = candidate.iv
    setBox(next)
  }
  async function task(fn) {
    if (busy.current) {
      notify('Busy. Scan again when ready.')
      return
    }
    busy.current = true
    try {
      await fn()
    } catch (e) {
      notify(e.message)
    } finally {
      busy.current = false
    }
  }
  function sync() {
    return task(async () => {
      if (!uid || !box || !box.q.length) return
      check(box.uid === uid, 'Sign in as the staff member who prepared this device.')
      notify('Synchronizing… Keep this tab open.')
      const left = await drainQueue(box, api, persist, () => navigator.onLine)
      notify(left ? 'Review unsent scans below.' : 'All scans synchronized.')
    })
  }
  useEffect(() => {
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  })
  useEffect(() => {
    if (box && uid && navigator.onLine && box.q.length) {
      const timer = setTimeout(sync, 1)
      return () => clearTimeout(timer)
    }
  }, [!!box, uid])
  return (
    <div className="card stack">
      <div className="between row">
        <h2>
          <LockKeyhole /> Offline scanner
        </h2>
        <button
          onClick={() => (busy.current ? notify('Wait for the current save to finish.') : close())}
        >
          Lock & return
        </button>
      </div>
      {msg && (
        <div role="status" className="note scanStatus">
          {msg}
        </div>
      )}
      {!box ? (
        <>
          <Field label="Offline passphrase" type="password" value={pass} onChange={setPass} />
          <button
            onClick={() =>
              task(async () => {
                let b = await get(k)
                check(b, 'No prepared session on this device.')
                setBox(await unseal(pass, b))
                saved.current = b.iv
              })
            }
          >
            Unlock
          </button>
        </>
      ) : (
        <>
          <p>
            {box.s.name} · {box.s.day} · {box.q.length} pending
          </p>
          {box.s.checkout === 1 && (
            <Toggle value={out} onChange={toggle}>
              Record departure
            </Toggle>
          )}
          <CameraBox
            notify={notify}
            onCode={(value) =>
              task(async () => {
                const t = clock(p.zone)
                check(
                  box.expires > Date.now() && t.date === box.s.day && t.time <= box.s.finish,
                  'Offline window expired.',
                )
                check(box.tokens.includes(await digest(value)), 'Unrecognized QR')
                const prior = box.q.filter((x) => x.value === value)
                check(
                  box.s.checkout && box.repeat
                    ? prior.at(-1)?.out !== out
                    : !prior.some((x) => x.out === out),
                  'Already queued.',
                )
                await persist({
                  ...box,
                  q: [...box.q, { value, out, device: Date.now(), event: crypto.randomUUID() }],
                })
                notify('Saved locally · pending validation')
              })
            }
          />
          {uid ? (
            <button onClick={sync}>
              <RefreshCw /> Sync now
            </button>
          ) : (
            <p>Sign in and reopen this scanner to sync.</p>
          )}
          {box.q.length > 0 && (
            <details className="queuedScans" open={box.q.some((x) => x.error)}>
              <summary>Review unsent scans ({box.q.length})</summary>
              <div className="stack slim" role="region" aria-label="Unsent scans" tabIndex={0}>
                {box.q.map((x, i) => (
                  <small key={x.event || i}>
                    {new Date(x.device).toLocaleTimeString()} · {x.out ? 'Out' : 'In'} ·{' '}
                    {x.error || 'Pending'}
                  </small>
                ))}
              </div>
            </details>
          )}
          <button
            className="danger"
            onClick={async () => {
              if (
                !busy.current &&
                confirm('Permanently erase this local session and ' + box.q.length + ' pending scans?')
              ) {
                await task(async () => {
                  await update(k, (prior) => {
                    check(
                      prior?.iv === saved.current,
                      'Another window changed this session. Lock and reopen it.',
                    )
                    return null
                  })
                  close()
                })
              }
            }}
          >
            Clear local session
          </button>
        </>
      )}
    </div>
  )
}
