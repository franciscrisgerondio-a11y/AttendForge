// Only resolved effects are included in school.json. Never evaluate imported code.
const targets = {
  Page: 'main,.gate',
  Buttons: 'button:not(.google),.btn',
  Cards: '.card',
  Navigation: 'nav .current',
  Dialogs: 'dialog,.sampleDialog',
  Forms: 'input:not([type=file]),select,textarea',
  Tables: 'tbody tr',
  Charts: '.chart b',
  Notifications: '.note',
  Loading: '[role=status]',
  Scanner: '.scanWindow,.scanStatus,.scanReceipt,[data-area=Scanner] [data-result=success]',
  Success: '[data-result=success]',
  Error: '[role=alert],[data-result=error]',
  Background: '[data-motion-bg]',
  Logo: '.org',
}
function accessory(host, kind, name) {
  const node = document.createElement('i')
  node.className = 'motionArt'
  node.setAttribute('aria-hidden', 'true')
  node.dataset.effect = name
  if (kind === 'Background') node.dataset.motionBg = ''
  host.append(node)
  return node
}
export function play(host, kind, fx, index = 0, camera = false, point) {
  if (!host?.animate || !fx || matchMedia('(prefers-reduced-motion:reduce)').matches || document.hidden)
    return () => {}
  const { name } = fx
  const artifacts = [],
    players = []
  let element = host
  function add(where = host) {
    const n = accessory(where, kind, name)
    artifacts.push(n)
    return n
  }
  const animate = (el, frames = fx.frames, offset = 0) => {
    const a = el.animate(frames, {
      easing: fx.easing,
      delay: camera ? 0 : Math.min(1200, fx.delay + index * fx.stagger + offset),
      duration: camera ? Math.min(230, fx.duration) : fx.duration,
      iterations: camera ? 1 : fx.repeat,
      direction: name === 'Moving mesh' ? 'alternate' : 'normal',
    })
    players.push(a)
    return a
  }
  if (kind === 'Background' || name === 'Confetti') {
    const n = add()
    if (['Particles', 'Floating shapes', 'Confetti'].includes(name)) {
      for (let j = 0; j < 12; j++) {
        const dot = add(n)
        dot.style.left = 7 + ((j * 37) % 87) + '%'
        dot.style.top = 12 + ((j * 23) % 75) + '%'
        dot.style.background = j % 2 ? 'var(--af-b)' : 'var(--af-link)'
        animate(dot, fx.frames, j * 18)
      }
    } else animate(n)
  } else if (name === 'Count-up' && host.closest('.chart')) {
    const value = host.parentElement.querySelector('small')
    if (value && Number.isFinite(parseFloat(value.textContent))) {
      const n = add(value)
      const final = parseFloat(value.textContent)
      n.textContent = value.textContent
      const a = animate(n, [{ opacity: 1 }, { opacity: 1 }])
      const count = () => {
        if (a.playState === 'running' || a.playState === 'pending') {
          n.textContent = Math.round(final * a.effect.getComputedTiming().progress) + '%'
          requestAnimationFrame(count)
        }
      }
      requestAnimationFrame(count)
    } else animate(host)
  } else {
    let frames =
      kind === 'Tables'
        ? fx.frames.map((frame) =>
            frame.opacity == null ? frame : { ...frame, opacity: Math.max(0.9, frame.opacity) },
          )
        : fx.frames
    if (name === 'Floating labels') element = host.closest('label')?.querySelector('span') || host
    if (name === 'Icon bounce' || name === 'Icon wobble') element = host.querySelector('svg') || host
    if (name === 'Magnetic' && point) {
      const r = host.getBoundingClientRect()
      frames = [
        {},
        {
          transform:
            'translate(' +
            Math.max(-6, Math.min(6, (point.clientX - r.left - r.width / 2) * 0.2)) +
            'px,' +
            Math.max(-4, Math.min(4, (point.clientY - r.top - r.height / 2) * 0.2)) +
            'px)',
        },
        {},
      ]
    }
    if (
      [
        'Progress countdown',
        'Progress bar',
        'Dots',
        'Spinner',
        'Skeleton',
        'Shimmer',
        'Checkmark',
        'Checkmark drawing',
        'Scan line',
        'Sliding indicator',
        'Underline sweep',
        'Border sweep',
      ].includes(name) &&
      !host.matches('input,textarea,select')
    ) {
      element = add()
      if (name === 'Dots') element.textContent = '•••'
      if (name.startsWith('Checkmark')) element.textContent = '✓'
      if (name === 'Sliding indicator' || name === 'Underline sweep')
        frames = [
          { transform: name === 'Sliding indicator' ? 'translateX(-35%)' : 'scaleX(.1)' },
          { transform: 'none' },
        ]
    }
    animate(element, frames)
  }
  let done = false
  const clean = () => {
    if (done) return
    done = true
    for (const a of players) a.cancel()
    for (const el of artifacts) el.remove()
  }
  Promise.allSettled(players.map((a) => a.finished)).then(clean)
  return clean
}
export function bindMotion(root, active, view, quality, reduce) {
  const disabled = matchMedia('(prefers-reduced-motion: reduce)')
  if (!root || !active?.fx || !Object.keys(active.fx).length || reduce || !active.shell?.motion) return
  const camera = ['Scanner', 'Offline scanner'].includes(view)
  const jobs = new Map(),
    seen = new WeakMap()
  function stop() {
    for (const cancel of jobs.values()) cancel()
    jobs.clear()
  }
  function run(k, el, i = 0, event) {
    const fx = active.fx[k]
    if (
      !fx ||
      disabled.matches ||
      document.hidden ||
      !el ||
      el.closest('.printOnly,.pass,.motionArt') ||
      !root.contains(el)
    )
      return
    if (camera && !['Scanner', 'Success', 'Error'].includes(k)) return
    if (camera && root.querySelector('video') && k === 'Scanner') return
    if (quality === 'Performance' && !['Success', 'Scanner', 'Error', 'Notifications'].includes(k))
      return
    if (k === 'Background' && quality !== 'Full') return
    if (k === 'Scanner' && el.classList.contains('scanWindow') && el.querySelector('video')) return
    if (k === 'Loading' && view !== 'Loading') return
    if (k === 'Notifications' && el.dataset.result) return
    if (jobs.size > 90) stop()
    if (k === 'Success' && camera && active.fx.Scanner && !root.querySelector('video')) return
    jobs.get(el)?.()
    jobs.set(el, play(el, k, fx, i, camera, event))
  }
  function enter(container, force = false) {
    for (const [k, fx] of Object.entries(active.fx)) {
      if (fx.event !== 'Enter') continue
      if (k === 'Background') {
        if (container === root) run(k, root)
        continue
      }
      const q = targets[k]
      const list = container.matches(q)
        ? [container]
        : Array.from(container.querySelectorAll(q)).slice(0, 24)
      list.forEach((el, i) => {
        const set = seen.get(el) || new Set()
        if (!force && set.has(k)) return
        set.add(k)
        seen.set(el, set)
        run(k, el, i)
      })
    }
  }
  const changed = () => {
    stop()
    if (!disabled.matches) enter(root, true)
  }
  const handle = (e) => {
    for (const [k, fx] of Object.entries(active.fx)) {
      if (
        { Click: 'click', Hover: 'pointerover', Focus: 'focusin', Input: 'input' }[fx.event] !== e.type
      )
        continue
      const el = e.target.closest(targets[k])
      if (el && !(e.type === 'pointerover' && el.contains(e.relatedTarget))) run(k, el, 0, e)
    }
  }
  const replay = () => enter(root, true)
  const observer = new MutationObserver((changes) => {
    for (const rec of changes) {
      if (rec.type === 'characterData') {
        const msg = rec.target.parentElement?.closest('.note')
        if (msg) enter(msg, true)
        continue
      }
      for (const node of rec.addedNodes)
        if (node.nodeType === 1 && !node.matches('.motionArt')) enter(node)
    }
  })
  const events = ['click', 'pointerover', 'focusin', 'input']
  for (const event of events) root.addEventListener(event, handle)
  root.addEventListener('af-replay', replay)
  disabled.addEventListener('change', changed)
  document.addEventListener('visibilitychange', stop)
  window.addEventListener('beforeprint', stop)
  observer.observe(root, { childList: true, subtree: true, characterData: true })
  enter(root)
  return () => {
    observer.disconnect()
    stop()
    for (const event of events) root.removeEventListener(event, handle)
    root.removeEventListener('af-replay', replay)
    disabled.removeEventListener('change', changed)
    document.removeEventListener('visibilitychange', stop)
    window.removeEventListener('beforeprint', stop)
  }
}
