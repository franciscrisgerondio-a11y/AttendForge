import React, { useState, useRef } from 'react'
import { Emblem } from './Reel.jsx'

function read(file) {
  return new Promise((ok, no) => {
    const r = new FileReader()
    r.onerror = no
    r.onload = () => ok(r.result)
    r.readAsDataURL(file)
  })
}
function still(img) {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = Math.round((640 * img.videoHeight) / img.videoWidth)
  if (!c.height || c.height > 1500) throw Error('Choose a landscape video.')
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.77)
}
async function frames(file) {
  const json = JSON.parse(await file.text())
  if (
    !json.layers?.length ||
    json.layers.length > 100 ||
    json.layers.some((l) => ![3, 4, 1].includes(l.ty)) ||
    json.assets?.length ||
    json.fonts ||
    !(json.w > 0 && json.h > 0 && json.w <= 2048 && json.h <= 2048 && json.op > json.ip)
  )
    throw Error('Use a self-contained Lottie shape animation without fonts or external assets.')
  const { default: player } = await import('lottie-web/build/player/lottie_light_canvas.min.js')
  const src = document.createElement('canvas'),
    c = document.createElement('canvas')
  src.width = json.w
  src.height = json.h
  c.width = 96 * 24
  c.height = 96
  const anim = player.loadAnimation({
    renderer: 'canvas',
    loop: false,
    autoplay: false,
    animationData: json,
    rendererSettings: { context: src.getContext('2d'), clearCanvas: true },
  })
  try {
    let logo
    for (let i = 0; i < 24; i++) {
      anim.goToAndStop(Math.floor((i * (json.op - json.ip)) / 24), true)
      c.getContext('2d').drawImage(src, i * 96, 0, 96, 96)
      if (i === 12) logo = src.toDataURL('image/webp', 0.8)
    }
    return { logo, strip: c.toDataURL('image/webp', 0.85) }
  } finally {
    anim.destroy()
  }
}
export function MediaDesk({ p, record, choices, director }) {
  const e = p.studio.easy || {}
  const [msg, status] = useState(''),
    [url, setURL] = useState(''),
    video = useRef(),
    current = useRef()
  current.current = p
  function update(diff, assets = {}) {
    const now = current.current
    const next = { ...now, ...assets, studio: { ...now.studio, easy: { ...now.studio.easy, ...diff } } }
    if (
      Object.keys(assets).length &&
      new TextEncoder().encode(JSON.stringify({ ...next, appearance: undefined, alternate: undefined }))
        .length > 1550000
    )
      throw Error('Reduce banner or logo size to keep the project under 1.6 MB.')
    record(next)
  }
  async function load(file, logo) {
    if (!file) return
    status('Reading…')
    try {
      if (file.size > (logo ? 320000 : 720000))
        throw Error(logo ? 'Maximum logo size is 320 KB.' : 'Choose a muted clip up to 720 KB.')
      if (logo) {
        if (file.name.toLowerCase().endsWith('.json')) {
          const result = await frames(file)
          update({ strip: result.strip, gif: '' }, { logo: result.logo })
        } else {
          if (!['image/gif', 'image/webp'].includes(file.type))
            throw Error('Choose GIF, WebP or Lottie JSON.')
          const img = new Image()
          img.src = await read(file)
          await img.decode()
          const c = document.createElement('canvas')
          c.width = c.height = 160
          c.getContext('2d').drawImage(img, 0, 0, 160, 160)
          update({ gif: img.src, strip: '' }, { logo: c.toDataURL('image/png') })
        }
      } else {
        if (!['video/webm', 'video/mp4'].includes(file.type)) throw Error('Choose MP4 or WebM.')
        setURL(await read(file))
      }
      status('')
    } catch (err) {
      status(err.message || 'Cannot open this file.')
    }
  }
  function range(key, label, min, max, start, step = 1) {
    return (
      <label className="field">
        {label} · {e[key] ?? start}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={e[key] ?? start}
          onChange={(ev) => update({ [key]: +ev.target.value })}
        />
      </label>
    )
  }
  return (
    <div className="stack mediaDesk">
      <h3>Logo animation</h3>
      <small>Enable motion for animated media. Performance and reduced motion use still images.</small>
      {!p.motion && <button onClick={() => record({ ...p, motion: true })}>Enable motion</button>}
      <div className="org row">
        <Emblem p={p} />
        <strong>{p.school || p.title}</strong>
      </div>
      <label className="field">
        Animated logo · 320 KB
        <input type="file" accept=".gif,.webp,.json" onChange={(ev) => load(ev.target.files[0], true)} />
      </label>
      <small>GIF, WebP or shape-only Lottie. QR codes and print use a still image.</small>
      <label className="field">
        Logo movement
        <select value={e.logoStyle || 0} onChange={(ev) => update({ logoStyle: +ev.target.value })}>
          {['Still', 'Float', 'Breathe', 'Turn'].map((x, i) => (
            <option key={i} value={i}>
              {x}
            </option>
          ))}
        </select>
      </label>
      {range('logoSeconds', 'Cycle in seconds', 1, 10, 3)}
      {(e.gif || e.strip) && (
        <button onClick={() => update({ gif: '', strip: '' })}>Keep still logo</button>
      )}
      <h3>Banner studio</h3>
      <label className="field">
        MP4 or WebM · 720 KB
        <input
          type="file"
          accept="video/mp4,video/webm"
          onChange={(ev) => load(ev.target.files[0], false)}
        />
      </label>
      <small>
        Use a short, silent landscape clip. Set the poster by seeking to a frame. Clips are shared with
        tracker viewers.
      </small>
      {msg && <p role="status">{msg}</p>}
      {url && (
        <Clip
          url={url}
          video={video}
          status={status}
          apply={() => {
            try {
              update(
                { film: url, framed: true, header: false, clipStart: 0, clipEnd: 0 },
                { banner: still(video.current) },
              )
              setURL('')
            } catch (err) {
              status(err.message)
            }
          }}
        />
      )}
      {e.film && (
        <>
          {range('clipStart', 'Start (seconds)', 0, 60, 0, 0.25)}
          {range('clipEnd', 'End (0 plays to end)', 0, 60, 0, 0.25)}
          {range('playRate', 'Speed %', 25, 200, 100, 25)}
          <label>
            <input type="checkbox" checked={!e.once} onChange={() => update({ once: !e.once })} /> Loop
            video
          </label>
          <button onClick={() => update({ film: '' })}>Keep poster only</button>
        </>
      )}
      {p.banner && (
        <>
          <label className="field">
            Banner effect
            <select
              value={e.fx || 0}
              onChange={(ev) => update({ fx: +ev.target.value, framed: true, header: false })}
            >
              {['None', 'Light sweep', 'Particles', 'Aurora'].map((x, i) => (
                <option key={i} value={i}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!e.framed}
              onChange={() => update({ framed: !e.framed, header: false })}
            />{' '}
            Custom framing
          </label>
          {(e.framed || e.film) && (
            <>
              {range('height', 'Height', 60, 300, 150)}
              {range('crop', 'Zoom %', 100, 250, 100)}
              {range('focusX', 'Horizontal focus', 0, 100, 50)}
              {range('position', 'Vertical focus', 0, 100, 50)}
              {range('soften', 'Blur', 0, 12, 0)}
              {range('wash', 'Brand tint %', 0, 85, 0)}
              <small>
                Show on selected screens. Defaults to Overview or Quick check-in. Scanners always show
                the poster.
              </small>
              <div className="row wrap">
                {choices.map((k) => (
                  <button
                    key={k}
                    aria-pressed={!!e.pages?.includes(k)}
                    onClick={() => {
                      update({
                        pages: e.pages?.includes(k)
                          ? e.pages.filter((n) => n !== k)
                          : [...(e.pages || []), k],
                      })
                      director.show(k)
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
function Clip({ url, video, status, apply }) {
  const [ready, set] = useState(false)
  React.useEffect(() => {
    const obj = URL.createObjectURL(
      new Blob([Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0))], {
        type: url.slice(5, url.indexOf(';')),
      }),
    )
    set(false)
    video.current.src = obj
    return () => URL.revokeObjectURL(obj)
  }, [url])
  return (
    <>
      <video
        ref={video}
        muted
        controls
        playsInline
        style={{ width: '100%' }}
        onLoadedData={() => set(true)}
        onError={() => status('This browser cannot decode the clip.')}
      />
      <button disabled={!ready} onClick={apply}>
        Use frame and video
      </button>
    </>
  )
}
