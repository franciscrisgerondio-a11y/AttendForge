import { scanCue, scanFailure, scanTiming } from './scan-feedback.js'
import { askUser } from './ask.js'
import { drainQueue } from './sync.js'
import React, { useRef, useState, useEffect } from 'react'
import {
  Camera,
  CameraOff,
  CloudOff,
  SwitchCamera,
  ImageUp,
  LockKeyhole,
  RefreshCw,
  Flashlight,
  ScanLine,
} from 'lucide-react'
import { scanFramePixels } from './scan-frame.js'
import { get, update } from 'idb-keyval'
import { Field, Toggle, save } from './ui.jsx'
import { check, clock, digest, id } from './model.js'
const movement = {
  left: ['←', 'Move the card left'],
  right: ['→', 'Move the card right'],
  up: ['↑', 'Move the card up'],
  down: ['↓', 'Move the card down'],
  back: ['↔', 'Move the card farther away'],
}
const outcomes = {
  ready: ['◎', 'Ready to scan'],
  saving: ['…', 'Saving… Hold the next pass'],
  success: ['✓', 'Recorded'],
  pending: ['↑', 'Pending confirmation'],
  duplicate: ['↺', 'Already scanned'],
  warning: ['!', 'Recorded with warning'],
  error: ['×', 'Rejected'],
  retry: ['!', 'Check the record before retrying'],
}
export function ScanResult({ status = 'ready', message, session, tr = (x) => x }) {
  const [icon, label] = outcomes[status] || outcomes.ready
  return (
    <div role="status" aria-atomic="true" className="afScanResult" data-result={status}>
      <b aria-hidden="true">{icon}</b>
      <div>
        <strong>{tr(label)}</strong>
        {session && <small> · {session}</small>}
        {message && <div>{message}</div>}
      </div>
    </div>
  )
}
export function CameraBox({
  tr = (x) => x,
  manual = true,
  onCode,
  notify,
  quick = false,
  barcodes = quick,
  paused = false,
  isBusy,
  auto = false,
  feedback,
}) {
  const [blocked, block] = useState(false)
  const [ready, setReady] = useState(false),
    [torch, light] = useState(false),
    [lit, setLit] = useState(false),
    [devices, list] = useState([]),
    [device, pick] = useState(''),
    [warning, warn] = useState('')
  const report = useRef(notify),
    held = useRef('')
  report.current = notify
  const supported = !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia)
  function advice(err) {
    if (window.AttendForgeFiles && err.name === 'NotAllowedError')
      return 'Allow Camera under Android Settings → Apps → AttendForge → Permissions, then try again.'
    if (window.AttendForgeFiles && !supported)
      return 'Update Android System WebView to use live video. You can also choose a QR image.'
    if (!supported)
      return 'Live camera unavailable here. On Android, open the HTTPS app in your browser instead of a downloaded file. You can still choose a QR image or enter a code.'
    return (
      {
        NotAllowedError:
          'Camera permission blocked. Allow Camera in your browser’s site settings and device settings, then retry.',
        NotFoundError: 'No camera detected. Connect a camera or use a QR image.',
        NotReadableError: 'Camera busy or unavailable. Close other camera apps and retry.',
        OverconstrainedError: 'This camera is unavailable. Choose another camera.',
        SecurityError: 'Camera access blocked by the browser. Open this app directly over HTTPS.',
      }[err?.name] || 'Could not start video. Retry, use a QR image or enter the code.'
    )
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) start(false)
    }
    const stop = () => start(false)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', stop)
    window.addEventListener('af-stop-camera', stop)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', stop)
      window.removeEventListener('af-stop-camera', stop)
    }
  }, [])

  const video = useRef(null),
    cb = useRef(onCode),
    [active, start] = useState(auto),
    [code, enter] = useState(''),
    [front, flip] = useState(false)
  cb.current = onCode
  const busy = useRef(isBusy),
    processing = useRef(false)
  busy.current = isBusy
  const buffer = useRef(null),
    badgeBuffer = useRef(null)
  const [zoom, Z] = useState(null)
  const [guide, showGuide] = useState('')
  const [mode, setMode] = useState('auto')
  const selected = useRef('auto')
  const scanBadges = barcodes && mode !== 'qr'
  function decode(source, w, h) {
    function frame(limit, ref = buffer) {
      const canvas = (ref.current ??= document.createElement('canvas'))
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const scale = Math.min(1, limit / Math.max(w, h))
      const width = Math.max(1, Math.round(w * scale)),
        height = Math.max(1, Math.round(h * scale))
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(source, 0, 0, width, height)
      return ctx.getImageData(0, 0, width, height)
    }
    const image = frame(900)
    return scanFramePixels(
      image,
      () => (Math.max(w, h) > 900 ? frame(2048, badgeBuffer) : image),
      barcodes,
      source === video.current,
      selected.current,
    )
  }
  useEffect(() => {
    showGuide('')
    Z(null)
    setReady(false)
    light(false)
    setLit(false)
    if (!active) held.current = ''
    if (!active || paused) return
    let stream,
      timer,
      stop = false,
      absentSince = null,
      previousHint = '',
      visibleHint = '',
      lastMode = selected.current
    function guidance(hint, force = false) {
      // Ignore a single shaky frame. Clear immediately on a confirmed read.
      if ((force || hint === previousHint) && hint !== visibleHint) {
        visibleHint = hint
        showGuide(hint)
      }
      previousHint = hint
    }
    async function play() {
      try {
        warn('')
        if (!supported) throw Error()
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              ...(barcodes ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : {}),
              ...(device
                ? { deviceId: { exact: device } }
                : { facingMode: { ideal: front ? 'user' : 'environment' } }),
            },
          })
        } catch (e) {
          if (!['NotFoundError', 'OverconstrainedError'].includes(e.name)) throw e
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true })
        }
        if (stop) return stream.getTracks().forEach((t) => t.stop())
        let v = video.current
        v.srcObject = stream
        await v.play()
        if (stop) return
        setReady(true)
        const track = stream.getVideoTracks()[0]
        track?.addEventListener('ended', () => {
          if (!stop) {
            start(false)
            warn('Camera disconnected. Reconnect and retry.')
          }
        })
        const caps = track?.getCapabilities?.() || {}
        if (caps.torch) light(true)
        if (barcodes && caps.focusMode?.includes('continuous'))
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
        if (barcodes && caps.zoom?.max > 1 && track.applyConstraints) {
          const base = track.getSettings?.().zoom || caps.zoom.min || 1
          const high = Math.min(caps.zoom.max, base * 2)
          if (high > base) Z({ track, base, high, on: false })
        }
        navigator.mediaDevices
          .enumerateDevices?.()
          .then((d) => {
            if (!stop) list(d.filter((x) => x.kind === 'videoinput'))
          })
          .catch(() => {})
        // Keep the stream alive while saving. A card seen during a pending
        // write must not be marked as handled before it can be submitted.
        async function deliver(hit) {
          const began = performance.now()
          processing.current = true
          try {
            await cb.current(hit.value, hit.barcode ? 'Barcode' : 'QR', true)
          } catch (error) {
            if (!stop) report.current(error?.message || 'Could not save this scan. Try again.')
          } finally {
            scanTiming('ready', began)
            processing.current = false
          }
        }
        let failedFrames = 0
        function scanFrame() {
          // Watch for removal even during a slow save. Only submit when the writer is free.
          const saving = processing.current || busy.current?.()

          if (v.paused && !document.hidden && v.srcObject === stream) {
            v.play().catch(() => {})
            return
          }
          if (!v.videoWidth || v.readyState < 2) return
          try {
            if (lastMode !== selected.current) {
              lastMode = selected.current
              previousHint = visibleHint = ''
            }
            const started = performance.now()
            const hit = decode(v, v.videoWidth, v.videoHeight)
            if (hit.value) scanTiming('decode', started)
            failedFrames = 0
            if (!hit.value) {
              guidance(hit.hint)
              // Directional hints may linger over an empty background.
              // Require multiple misses to ignore a single shaky frame.
              const now = performance.now()
              absentSince ??= now
              if (now - absentSince >= (hit.hint ? 360 : 150)) held.current = ''
              return
            }
            absentSince = null
            guidance('', true)
            const key = (hit.barcode ? 'id:' : 'qr:') + hit.value
            if (saving && key !== held.current) block(true)
            if (!saving && key !== held.current) {
              block(false)
              held.current = key
              void deliver(hit)
            }
          } catch {
            if (++failedFrames < 5) return
            start(false)
            warn('Video could not be read. Try the other camera or choose a QR image.')
          }
        }
        // Schedule after decoding so slow devices never queue frames.
        function next() {
          if (stop) return
          const began = performance.now()
          scanFrame()
          // Poll at camera cadence when moving between cards. Slow decodes never queue.
          const interval = document.hidden ? 250 : processing.current ? 55 : 35
          if (!stop) timer = setTimeout(next, Math.max(12, interval - (performance.now() - began)))
        }
        next()
      } catch (e) {
        if (!stop) {
          start(false)
          warn(advice(e))
          if (!quick) report.current(advice(e))
        }
      }
    }
    play()
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [front, active, device, paused, barcodes])
  return (
    <div className="stack captureDesk">
      {barcodes && (
        <div role="group" aria-label={tr('Scan mode')} className="afScanMode">
          {Object.entries({ auto: 'Auto', barcode: 'Barcode', qr: 'QR' }).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => {
                if (selected.current === key) return
                selected.current = key
                setMode(key)
                showGuide('')
              }}
            >
              {tr(label)}
            </button>
          ))}
        </div>
      )}
      {(active || quick) && (
        <div className={'scanWindow' + (quick ? ' quickCamera' : '')}>
          {active && !paused && <video ref={video} muted playsInline autoPlay />}
          {active && ready && !paused && scanBadges && guide && (
            <div
              className="frameGuide"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              data-move={guide}
            >
              <span aria-hidden="true">{movement[guide][0]}</span>
              <strong>{tr(movement[guide][1])}</strong>
            </div>
          )}
          {quick && (
            <>
              <div className="reticle" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </div>
              {!ready && (
                <div className="cameraPrompt">
                  <ScanLine size={42} />
                  <strong>{tr(active && !paused ? 'Opening camera…' : 'Ready to scan')}</strong>
                  {(!active || paused) && (
                    <span>
                      {scanBadges
                        ? mode === 'barcode'
                          ? tr('Show an ID barcode')
                          : tr('Show a QR code or ID barcode')
                        : 'Place a QR code inside the frame'}
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {feedback}
      {blocked && (
        <div role="alert" className="note">
          {tr('Scanner busy. Hold or rescan the next pass.')}
        </div>
      )}
      {scanBadges && (!quick || active) && (
        <small>
          {tr(
            'For ID barcodes, hold the card steady and fill the camera width. Keep both ends visible.',
          )}
        </small>
      )}
      {warning && (
        <div role="alert" className="note warn">
          <CameraOff aria-hidden="true" /> {warning}
        </div>
      )}
      {devices.length > 1 && active && (
        <Field
          label="Camera"
          value={device}
          onChange={pick}
          options={[
            { label: 'Automatic', value: '' },
            ...devices.map((d, i) => ({ value: d.deviceId, label: d.label || 'Camera ' + (i + 1) })),
          ]}
        />
      )}
      {zoom && ready && (
        <button
          aria-pressed={zoom.on}
          onClick={async () => {
            try {
              await zoom.track.applyConstraints({
                advanced: [{ zoom: zoom.on ? zoom.base : zoom.high }],
              })
              Z((v) => (v === zoom ? { ...zoom, on: !zoom.on } : v))
            } catch {
              warn('Camera zoom unavailable. Move the card closer.')
            }
          }}
        >
          {zoom.on ? 'Reset zoom' : 'Zoom for small codes'}
        </button>
      )}
      {torch && ready && (
        <button
          aria-pressed={lit}
          onClick={async () => {
            try {
              await video.current.srcObject
                .getVideoTracks()[0]
                .applyConstraints({ advanced: [{ torch: !lit }] })
              setLit(!lit)
            } catch {
              warn('Flashlight not available.')
            }
          }}
        >
          <Flashlight />
          Flashlight
        </button>
      )}
      <div className="captureActions">
        <button className="primary" onClick={() => start(!active)}>
          <Camera />
          {tr(active ? 'Stop camera' : 'Start camera')}
        </button>
        <button
          onClick={() => {
            pick('')
            flip(!front)
          }}
          aria-pressed={front}
          title="Switch between front and rear cameras"
        >
          <SwitchCamera aria-hidden="true" />
          {front ? 'Use rear camera' : 'Use front camera'}
        </button>
        <label className="btn">
          <ImageUp />{' '}
          {scanBadges
            ? mode === 'barcode'
              ? tr('Barcode image')
              : tr('QR or barcode image')
            : 'QR image'}
          <input
            className="afFileInput"
            type="file"
            accept="image/*"
            onChange={async (e) => {
              try {
                const f = e.target.files[0]
                e.target.value = ''
                check(f.size < 8000000, 'Choose a smaller image')
                const pic =
                  typeof createImageBitmap === 'function'
                    ? await createImageBitmap(f)
                    : await new Promise((resolve, reject) => {
                        const img = new Image(),
                          url = URL.createObjectURL(f)
                        img.onload = () => {
                          URL.revokeObjectURL(url)
                          resolve(img)
                        }
                        img.onerror = () => {
                          URL.revokeObjectURL(url)
                          reject(Error())
                        }
                        img.src = url
                      })
                let c
                try {
                  c = decode(pic, pic.width, pic.height)
                } finally {
                  pic.close?.()
                }
                if (processing.current || busy.current?.()) {
                  block(true)
                  return
                }
                block(false)
                if (c.value) cb.current(c.value, c.barcode ? 'Barcode' : 'Image')
                else if (c.hint) notify(tr('Barcode cut off. Retake the photo with both ends visible.'))
                else
                  notify(
                    scanBadges
                      ? mode === 'barcode'
                        ? tr('No barcode found. Use a close, well-lit photo with both ends visible.')
                        : 'No QR or barcode found. Use a sharp photo showing the whole code.'
                      : 'QR code not found',
                  )
              } catch {
                notify(barcodes ? 'Choose a valid QR or barcode image.' : 'Choose a valid QR image')
              }
            }}
          />
        </label>
      </div>
      {manual && (
        <form
          className="row captureReader"
          onSubmit={(e) => {
            e.preventDefault()
            if (processing.current || busy.current?.()) {
              block(true)
              return
            }
            block(false)
            if (code.trim())
              cb.current(
                code.trim(),
                scanBadges && mode === 'barcode'
                  ? 'Barcode'
                  : barcodes && mode === 'qr'
                    ? 'QR'
                    : 'Manual',
              )
            enter('')
          }}
        >
          <input
            aria-label={scanBadges && mode === 'barcode' ? tr('Member ID') : 'QR credential'}
            aria-description={
              scanBadges && mode === 'barcode' ? undefined : 'Use a USB scanner or paste the QR value'
            }
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="none"
            placeholder={tr('Scan or paste')}
            value={code}
            onChange={(e) => enter(e.target.value)}
          />
          <button>Submit</button>
        </form>
      )}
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
  const pass = await askUser.prompt(
    'Trusted device only. Choose a private offline passphrase (12+ characters). Keep it until synchronization.',
  )
  if (!pass) return
  const { tokens, repeat } = await api({ action: 'prepare', sid: s.id })
  const box = { uid: user.uid, zone: p.zone, s, repeat, tokens, q: [], expires: Date.now() + 86400000 }
  const encrypted = await seal(pass, box)
  await update(k, (previous) => {
    check(!previous, 'Close the other prepared session first.')
    return encrypted
  })
  await askUser.alert(
    'Ready for offline use. Open Offline scanner on this device and enter the passphrase.',
  )
}
export function Offline({ p, api, uid, close }) {
  const k = boxKey(p),
    [msg, notify] = useState(''),
    [status, outcome] = useState(''),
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
  async function task(fn, scan = false) {
    if (busy.current) {
      notify('Busy. Scan again when ready.')
      return
    }
    busy.current = true
    outcome(scan ? 'saving' : '')
    try {
      await fn()
      if (scan) {
        outcome('pending')
        scanCue(p, 'pending')
      }
    } catch (e) {
      if (scan) {
        outcome(scanFailure(e))
        scanCue(p, true)
      }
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
    const retry = () => {
      if (
        navigator.onLine &&
        !busy.current &&
        uid &&
        box?.q.some((item) => !item.error || item.error.startsWith('Sync interrupted'))
      )
        sync()
    }
    window.addEventListener('online', retry)
    window.addEventListener('focus', retry)
    const timer = setInterval(retry, 4500)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', retry)
      window.removeEventListener('focus', retry)
    }
  })
  useEffect(() => {
    if (box && uid && navigator.onLine && box.q.length && !box.q.every((item) => item.error)) {
      const timer = setTimeout(sync, 1)
      return () => clearTimeout(timer)
    }
  }, [!!box, uid, box?.q.length])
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
      {status ? (
        <ScanResult status={status} session={box?.s.name} message={status === 'saving' ? null : msg} />
      ) : (
        msg && (
          <div role="status" className="note scanStatus">
            {msg}
          </div>
        )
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
            <strong>{box.s.name}</strong> · {box.s.day}
            <span className="row offlineBacklog" role="status">
              <CloudOff aria-hidden="true" />
              {box.q.length} pending · {box.q.length ? 'On this device until validated' : 'Queue empty'}
            </span>
          </p>
          {box.s.checkout === 1 && (
            <Toggle value={out} onChange={toggle}>
              Record departure
            </Toggle>
          )}
          <CameraBox
            notify={notify}
            isBusy={() => busy.current}
            onCode={(value) =>
              task(async () => {
                const t = clock(box.zone || p.zone)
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
                  q: [...box.q, { value, out, device: Date.now(), event: id() }],
                })
                notify('Saved locally · pending validation')
              }, true)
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
                (await askUser.confirm(
                  'Permanently erase this local session and ' + box.q.length + ' pending scans?',
                ))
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
