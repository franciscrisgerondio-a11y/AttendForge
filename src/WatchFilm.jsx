import React from 'react'
export function AttendForgeFilm({ translate: t }) {
  const { createElement: h, useState, useRef, useEffect } = React
  const [cycle, reset] = useState(0),
    box = useRef(null),
    media = useRef(null),
    timer = useRef(null)
  const [format, setFormat] = useState(''),
    [playing, playState] = useState(false),
    [muted, muteState] = useState(false),
    [pos, seekState] = useState(0),
    [full, setFull] = useState(false),
    [error, fail] = useState(false),
    [online, net] = useState(navigator.onLine)
  const paths = {
    play: 'M6 3L21 12 6 21Z',
    pause: 'M8 4V20M16 4V20',
    close: 'M5 5L19 19M19 5L5 19',
    sound: 'M3 9H7L12 5V19L7 15H3Z M16 9Q19 12 16 15M19 6Q25 12 19 18',
    mute: 'M3 9H7L12 5V19L7 15H3Z M16 10L21 15M21 10L16 15',
    full: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
    exit: 'M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21',
  }
  function icon(k) {
    return h(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: 20,
        height: 20,
        fill: k === 'play' ? 'currentColor' : 'none',
        stroke: 'currentColor',
        strokeWidth: k === 'pause' ? 3 : 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: paths[k] }),
    )
  }
  function control(k, label, fn) {
    return h('button', { type: 'button', title: t(label), 'aria-label': t(label), onClick: fn }, icon(k))
  }
  function start() {
    const v = media.current
    if (v.error) {
      fail(false)
      v.load()
    }
    v.play().catch((e) => {
      if (e.name !== 'AbortError' && v.error) fail(true)
    })
  }
  function toggle() {
    const v = media.current
    if (v.paused) start()
    else v.pause()
  }
  function maximize() {
    const b = box.current.firstElementChild
    if (document.fullscreenElement) document.exitFullscreen()
    else if (b.requestFullscreen && document.fullscreenEnabled)
      b.requestFullscreen().catch(() => media.current?.webkitEnterFullscreen?.())
    else media.current.webkitEnterFullscreen?.()
  }
  function open() {
    const b = box.current,
      v = media.current
    const f = matchMedia('(orientation:portrait)').matches ? 'vertical' : 'cinema'
    setFormat(f)
    seekState(0)
    fail(false)
    v.muted = false
    muteState(false)
    b.showModal()
    document.dispatchEvent(new Event('afFilmState'))
    v.src = '/web-' + f + '.mp4'
    start()
  }
  function close() {
    const b = box.current,
      v = media.current
    if (!b.open || b.classList.contains('leaving')) return
    v.pause()
    b.classList.add('leaving')
    if (document.fullscreenElement === b.firstElementChild) document.exitFullscreen().catch(() => {})
    timer.current = setTimeout(
      () => {
        b.close()
        b.classList.remove('leaving')
        v.removeAttribute('src')
        v.load()
        reset((n) => n + 1)
        setFormat('')
        document.dispatchEvent(new Event('afFilmState'))
      },
      matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 170,
    )
  }
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement),
      check = () => net(navigator.onLine)
    document.addEventListener('fullscreenchange', sync)
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      clearTimeout(timer.current)
      document.removeEventListener('fullscreenchange', sync)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [])
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
  const canFull = document.fullscreenEnabled || media.current?.webkitEnterFullscreen
  return h(
    React.Fragment,
    null,
    h(
      'button',
      {
        className: 'afWatch',
        type: 'button',
        onClick: open,
        disabled: !online,
        'aria-haspopup': 'dialog',
      },
      h('span', null, icon('play')),
      t(online ? 'Watch AttendForge in action' : 'Video available online'),
      h('b', null, '1 min'),
    ),
    h(
      'dialog',
      {
        ref: box,
        className: 'afTheater ' + format,
        'aria-label': t('AttendForge in action'),
        onCancel: (e) => {
          e.preventDefault()
          close()
        },
        onClick: (e) => {
          if (e.target === box.current) close()
        },
        onKeyDown: (e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            close()
          }
          if (e.target.tagName === 'VIDEO' && e.key === ' ') {
            e.preventDefault()
            toggle()
          }
        },
      },
      h(
        'div',
        { className: 'afScreen' },
        h(
          'div',
          { className: 'afFilmHead' },
          h('img', { src: '/icon.png', alt: '', width: 24, height: 24 }),
          'AttendForge',
          control('close', 'Close video', close),
        ),
        h('video', {
          key: cycle,
          ref: media,
          playsInline: true,
          preload: 'none',
          tabIndex: 0,
          'aria-label': t('AttendForge overview'),
          onClick: toggle,
          onPlay: () => playState(true),
          onPause: () => playState(false),
          onVolumeChange: (e) => muteState(e.target.muted),
          onTimeUpdate: (e) => seekState(e.target.currentTime),
          onError: (e) => {
            if (e.target.hasAttribute('src')) fail(true)
          },
        }),
        error && h('button', { className: 'afFilmRetry', onClick: start }, t('Retry video')),
        h(
          'div',
          { className: 'afFilmBar' },
          control(
            playing ? 'pause' : 'play',
            playing ? 'Pause video' : pos >= 60 ? 'Replay video' : 'Play video',
            toggle,
          ),
          h('time', null, clock(pos)),
          h('input', {
            type: 'range',
            min: 0,
            max: 60,
            step: 0.1,
            value: Math.min(pos, 60),
            'aria-label': t('Seek video'),
            'aria-valuetext': clock(pos) + ' / 1:00',
            style: { '--progress': Math.min(100, (pos / 60) * 100) + '%' },
            onChange: (e) => {
              const s = Number(e.target.value)
              media.current.currentTime = s
              seekState(s)
            },
          }),
          h('time', null, '1:00'),
          control(
            muted ? 'mute' : 'sound',
            muted ? 'Unmute' : 'Mute',
            () => (media.current.muted = !media.current.muted),
          ),
          canFull && control(full ? 'exit' : 'full', full ? 'Exit fullscreen' : 'Fullscreen', maximize),
        ),
      ),
    ),
  )
}
