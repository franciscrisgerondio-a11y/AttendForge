// Only resolved effects are included in school.json. Never evaluate imported code.
const targets = {
  Page: 'main,.gate',
  Buttons: 'button:not(.google),.btn',
  Cards: '.card,.afClaim,.personalPortal .portalStack>h1,.portalColumns>.portalStack:nth-child(2)',
  Navigation: 'nav .current,.hubBar .afShare',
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
  if (kind === 'Background' && !host.classList.contains('motionArt')) node.dataset.motionBg = ''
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
      duration: Math.max(
        60,
        (fx.duration * 100) / Number(host.closest?.('[data-tempo]')?.dataset.tempo || 100),
      ),
      iterations: camera ? 1 : fx.repeat,
      fill: fx.event === 'Enter' || el.closest('.motionArt') ? 'backwards' : 'none',
    })
    players.push(a)
    return a
  }
  let raf
  if (name === 'Checkmark drawing') {
    const mark = add()
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', 'M3 12l6 6L21 5')
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', 'currentColor')
    path.setAttribute('stroke-width', '3')
    path.setAttribute('stroke-dasharray', '26')
    svg.append(path)
    mark.append(svg)
    animate(path)
  } else if (name === 'Dots') {
    const dots = add()
    for (let i = 0; i < 3; i++) animate(add(dots), fx.frames, i * Math.min(120, fx.duration / 6))
  } else if (name === 'Border sweep') {
    const field = host.closest('label') || host.parentElement
    if (field && field !== host) animate(add(field))
    else animate(host, [{}, { outline: '2px solid currentColor' }, {}])
  } else if (kind === 'Background' || name === 'Confetti') {
    const n = add()
    if (['Particles', 'Floating shapes', 'Confetti'].includes(name)) {
      for (let j = 0; j < 12; j++) {
        const dot = add(n)
        dot.style.left = 7 + ((j * 37) % 87) + '%'
        dot.style.top = 12 + ((j * 23) % 75) + '%'
        dot.style.background = j % 2 ? 'var(--af-b)' : 'var(--af-link)'
        animate(dot, fx.frames, j * 18)
      }
    } else {
      const gradient = add(n)
      gradient.classList.add('motionGradient')
      animate(gradient)
    }
  } else if (name === 'Highlight' && kind === 'Tables' && host.cells?.length) {
    for (const cell of host.cells) animate(cell)
  } else if (name === 'Count-up' && host.closest('.chart')) {
    const value = host.parentElement.querySelector('small')
    if (value && Number.isFinite(parseFloat(value.textContent))) {
      const final = parseFloat(value.textContent)
      const n = add(value)
      n.textContent = '0%'
      const a = animate(n)
      const count = () => {
        if (a.playState === 'running' || a.pending) {
          n.textContent =
            Math.round(final * Math.max(0, Math.min(1, a.effect.getComputedTiming().progress))) + '%'
          raf = requestAnimationFrame(count)
        }
      }
      raf = requestAnimationFrame(count)
    } else animate(host)
  } else {
    let frames = fx.frames
    if (name === 'Floating labels') element = host.closest('label')?.querySelector('span') || host
    if (name === 'Icon bounce' || name === 'Icon wobble') element = host.querySelector('svg') || host
    if (name === 'Magnetic' && Number.isFinite(point?.clientX) && Number.isFinite(point.clientY)) {
      const r = host.getBoundingClientRect()
      if (
        Math.abs(point.clientX - r.left - r.width / 2) + Math.abs(point.clientY - r.top - r.height / 2) >
        1
      )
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
        'Corner pulse',
        'Success ring',
        'Ripple',
        'Glow',
        'Highlight',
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
      !host.matches('input,textarea,select,tr')
    ) {
      element = add()
      if (name === 'Checkmark') element.textContent = '✓'
    }
    animate(element, frames)
  }
  let done = false
  const clean = () => {
    if (done) return
    done = true
    cancelAnimationFrame(raf)
    for (const a of players) a.cancel()
    for (const el of artifacts) el.remove()
  }
  clean.finished = Promise.allSettled(players.map((a) => a.finished)).then(clean)
  return clean
}
export function bindMotion(root, active, view, quality, reduce, replayKind) {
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
      el.matches('.personalPortal,dialog.passPanel,dialog.memberPass') ||
      (k === 'Page' && el.querySelector('.pass,.passPanel')) ||
      !root.contains(el)
    )
      return
    if (camera && root.querySelector('video') && !['Scanner', 'Success', 'Error'].includes(k)) return
    if (camera && root.querySelector('video') && k === 'Scanner') return
    if (
      k === 'Scanner' &&
      el.dataset.result === 'success' &&
      active.fx.Success &&
      !replayKind &&
      root.querySelector('.scanStatus,.scanWindow')
    )
      return
    if (
      quality === 'Performance' &&
      (!camera || root.querySelector('video')) &&
      !['Success', 'Scanner', 'Error', 'Notifications'].includes(k)
    )
      return
    if (k === 'Background' && quality !== 'Full') return
    if (k === 'Scanner' && el.classList.contains('scanWindow') && el.querySelector('video')) return
    if (k === 'Loading' && view !== 'Loading') return
    if (k === 'Notifications' && (el.dataset.result || el.matches('[role=alert]') || view === 'Loading'))
      return
    if (jobs.size >= 96 && !jobs.has(el)) return
    if (
      k === 'Success' &&
      camera &&
      active.fx.Scanner &&
      !replayKind &&
      !root.querySelector('.scanWindow,.scanStatus')
    )
      return
    jobs.get(el)?.()
    const cancel = play(el, k, fx, i, camera, event)
    jobs.set(el, cancel)
    cancel.finished?.then(() => {
      if (jobs.get(el) === cancel) jobs.delete(el)
    })
  }
  function enter(container, force = false, only) {
    for (const [k, fx] of Object.entries(active.fx)) {
      if (only ? k !== only : fx.event !== 'Enter') continue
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
    const messages = new Set()
    for (const rec of changes) {
      const parent = rec.target.nodeType === 1 ? rec.target : rec.target.parentElement
      if (parent?.closest('.motionArt')) continue
      if (rec.type !== 'childList' || Array.from(rec.addedNodes).some((n) => n.nodeType === 3)) {
        const msg = parent?.closest('.note,[data-result],[role=alert],.scanStatus')
        if (msg) messages.add(msg)
        if (rec.type !== 'childList') continue
      }
      for (const node of rec.addedNodes)
        if (node.nodeType === 1 && !node.matches('.motionArt')) enter(node)
    }
    for (const el of messages) enter(el, true)
  })
  const events = ['click', 'pointerover', 'focusin', 'input']
  for (const event of events) root.addEventListener(event, handle)
  root.addEventListener('af-replay', replay)
  disabled.addEventListener('change', changed)
  document.addEventListener('visibilitychange', stop)
  window.addEventListener('beforeprint', stop)
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
    attributeFilter: ['data-result'],
  })
  enter(root, false, replayKind)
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
