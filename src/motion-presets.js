// The builder resolves recipes to a small set of keyframes before export.
export const effects = {
  Page: ['Fade', 'Slide', 'Push', 'Zoom', 'Reveal', 'Flip', 'Crossfade', 'Curtain'],
  Buttons: ['Ripple', 'Bounce', 'Press', 'Lift', 'Glow', 'Pulse', 'Elastic', 'Magnetic'],
  Cards: ['Float', 'Elevate', 'Tilt', 'Expand', 'Cascade', 'Slide-in'],
  Navigation: ['Sliding indicator', 'Underline sweep', 'Icon bounce', 'Morph', 'Highlight'],
  Dialogs: ['Fade', 'Scale', 'Spring', 'Bottom sheet', 'Slide', 'Backdrop blur'],
  Forms: ['Floating labels', 'Border sweep', 'Focus glow', 'Expand', 'Shake'],
  Tables: ['Row fade', 'Staggered entrance', 'Highlight', 'Smooth sorting'],
  Charts: ['Bar growth', 'Line drawing', 'Count-up', 'Radial reveal'],
  Notifications: ['Slide', 'Pop', 'Bounce', 'Progress countdown'],
  Loading: ['Skeleton', 'Shimmer', 'Spinner', 'Dots', 'Progress bar'],
  Scanner: ['Scan line', 'Corner pulse', 'Success ring', 'Checkmark drawing'],
  Success: ['Checkmark', 'Glow', 'Ripple', 'Confetti', 'Badge pop'],
  Error: ['Shake', 'Border flash', 'Icon wobble', 'Warning pulse'],
  Background: ['Aurora', 'Moving mesh', 'Floating shapes', 'Gradient drift', 'Particles'],
  Logo: ['Fade', 'Scale', 'Reveal', 'Gentle float', 'Rotate-in'],
}
export const channels = Object.keys(effects)
const recipes = {
  Professional: '111151111211101',
  Minimal: '100050101000000',
  Material: '213213112122102',
  Playful: '426335233425353',
  Cinematic: '534425342520045',
  Luxury: '711121111100014',
  Futuristic: '535214324312252',
  Retro: '832534334525323',
  Organic: '211443213401414',
  Liquid: '743443324212124',
  Energetic: '322335333444235',
  Static: '000000000000000',
}
export const collections = Object.keys(recipes)
const families = {
  Organic: 'tactile soft paper',
  Playful: 'clay pop memphis',
  Liquid: 'liquid glass aero',
  Minimal: 'minimal flat swiss',
  Material: 'material flat2 bento',
  Luxury: 'deco luxe',
  Futuristic: 'future cyber core',
  Retro: 'pixel riso brutal steam scrap',
  Energetic: 'wave maximal neo bauhaus',
  Cinematic: 'vapor aurora mesh y2k',
}
export const recommended = (id) =>
  Object.keys(families).find((n) => families[n].split(' ').includes(id)) || 'Professional'
export const rangesFX = {
  duration: [60, 2400, 20, 300],
  delay: [0, 800, 20, 0],
  distance: [0, 80, 1, 16],
  intensity: [0, 100, 1, 80],
  rotation: [0, 90, 1, 12],
  scale: [0, 50, 1, 14],
  opacity: [0, 100, 1, 25],
  bounce: [0, 40, 1, 8],
  stagger: [0, 160, 5, 25],
  repeat: [1, 3, 1, 1],
}
export const easing = {
  'Ease out': 'cubic-bezier(.18,.79,.29,1)',
  'Ease in': 'ease-in',
  'Ease in out': 'ease-in-out',
  Linear: 'linear',
  Spring: 'cubic-bezier(.3,1.32,.42,1)',
  Stepped: 'steps(5,end)',
}
export const triggers = {
  Buttons: ['Click', 'Hover', 'Focus'],
  Forms: ['Focus', 'Input'],
  Cards: ['Enter', 'Hover'],
  Tables: ['Enter', 'Hover'],
  Logo: ['Enter', 'Hover'],
  Charts: ['Enter', 'Hover'],
  Navigation: ['Enter', 'Hover'],
}
export const choices = (k) => ({
  effect: ['None', ...effects[k]],
  direction: ['Up', 'Down', 'Left', 'Right'],
  easing: Object.keys(easing),
  trigger: triggers[k] || ['Enter'],
})
export function recipe(id, preset, channel, overrides = {}) {
  const name = !preset || preset === 'Recommended' ? recommended(id) : preset
  const effect = effects[channel][Number(recipes[name][channels.indexOf(channel)]) - 1] || 'None'
  return {
    ...Object.fromEntries(Object.entries(rangesFX).map(([k, r]) => [k, r[3]])),
    effect,
    direction: 'Up',
    trigger: choices(channel).trigger[0],
    easing: name === 'Retro' ? 'Stepped' : 'Ease out',
    duration: channel === 'Background' ? 2200 : name === 'Minimal' ? 160 : name === 'Luxury' ? 480 : 300,
    ...overrides,
  }
}
export function frames(t) {
  const amount = t.intensity / 100,
    d = t.distance * amount,
    angle = t.rotation * amount,
    s = (t.scale * amount) / 100,
    b = (t.bounce * amount) / 100
  const shift = { Up: [0, d], Down: [0, -d], Left: [d, 0], Right: [-d, 0] }[t.direction]
  const move = (power = 1) => 'translate(' + shift.map((v) => v * power + 'px').join(',') + ')'
  const transform = (...ts) => ts.map((transform) => ({ transform }))
  const zoom = (...vs) => transform(...vs.map((n) => 'scale(' + n + ')'))
  const dim = 1 - (1 - t.opacity / 100) * amount
  const fade = [{ opacity: dim }, { opacity: 1 }]
  const glow = (color = 'var(--af-link)') => [
    { boxShadow: '0 0 0 transparent' },
    { boxShadow: '0 0 ' + d + 'px 2px ' + color },
    { boxShadow: '0 0 0 transparent' },
  ]
  const expand = [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }]
  const shake = (n) =>
    [0, -1, 1, -0.5, 0.5, 0].map((v) => ({ transform: 'translateX(' + v * n + 'px)' }))
  const enter = (from) => [
    { transform: from, opacity: dim },
    { transform: 'none', opacity: 1 },
  ]
  switch (t.effect) {
    case 'Fade':
    case 'Row fade':
      return fade
    case 'Slide':
    case 'Slide-in':
      return enter(move())
    case 'Push':
      return transform(move(1.6), 'none')
    case 'Zoom':
      return enter('scale(' + (1 + s) + ')')
    case 'Flip':
      return enter('perspective(600px) rotateY(' + angle * 4 + 'deg)')
    case 'Crossfade':
      return [
        { opacity: dim, filter: 'blur(3px)' },
        { opacity: 1, filter: 'blur(0)' },
      ]
    case 'Curtain':
      return [{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0 0%)' }]
    case 'Reveal':
    case 'Line drawing':
    case 'Checkmark':
    case 'Checkmark drawing':
      return expand
    case 'Ripple':
    case 'Success ring':
      return [{ boxShadow: '0 0 0 0 var(--af-link)' }, { boxShadow: '0 0 0 ' + d + 'px transparent' }]
    case 'Bounce':
    case 'Icon bounce':
      return transform('none', move(-0.6), move(b), move(-b), 'none')
    case 'Press':
      return zoom(1, 1 - s, 1)
    case 'Lift':
    case 'Elevate':
      return transform('none', move(-0.35), 'none')
    case 'Glow':
    case 'Focus glow':
    case 'Corner pulse':
      return glow()
    case 'Pulse':
    case 'Warning pulse':
      return [{ opacity: 1 }, { opacity: Math.max(0.58, dim) }, { opacity: 1 }]
    case 'Elastic':
      return zoom(1, 1 + s, 1 - b, 1 + b / 2, 1)
    case 'Magnetic':
      return transform('none', move(-0.25), 'none')
    case 'Float':
    case 'Gentle float':
      return transform('none', move(-0.4), 'none')
    case 'Tilt':
    case 'Icon wobble':
      return transform('none', 'rotate(' + angle / 2 + 'deg)', 'rotate(-' + angle / 3 + 'deg)', 'none')
    case 'Scale':
    case 'Expand':
    case 'Morph':
      return enter('scale(' + (1 - s) + ')')
    case 'Cascade':
    case 'Staggered entrance':
      return enter(move(0.55))
    case 'Sliding indicator':
    case 'Underline sweep':
    case 'Border sweep':
      return [
        { boxShadow: 'inset 0 0 var(--af-link)' },
        { boxShadow: 'inset 0 -3px var(--af-link)' },
        { boxShadow: 'inset 0 0 transparent' },
      ]
    case 'Highlight':
      return [{ backgroundColor: 'var(--tint)' }, {}]
    case 'Spring':
    case 'Pop':
    case 'Badge pop':
      return zoom(1 - s, 1 + b, 1)
    case 'Bottom sheet':
      return enter('translateY(' + d * 3 + 'px)')
    case 'Backdrop blur':
      return [
        { backdropFilter: 'blur(0px)', opacity: dim },
        { backdropFilter: 'blur(10px)', opacity: 1 },
      ]
    case 'Floating labels':
      return transform('none', 'translateY(-' + d / 4 + 'px)', 'none')
    case 'Shake':
      return shake(d * 0.36)
    case 'Smooth sorting':
      return transform(move(0.7), 'none')
    case 'Bar growth':
      return [
        { transformOrigin: 'bottom', transform: 'scaleY(.01)' },
        { transformOrigin: 'bottom', transform: 'scaleY(1)' },
      ]
    case 'Radial reveal':
      return [{ clipPath: 'circle(0%)' }, { clipPath: 'circle(100%)' }]
    case 'Spinner':
      return transform('rotate(0deg)', 'rotate(360deg)')
    case 'Dots':
      return [{ letterSpacing: '0px' }, { letterSpacing: '6px' }, { letterSpacing: '0px' }]
    case 'Shimmer':
    case 'Skeleton':
      return [{ backgroundPosition: '100% 0' }, { backgroundPosition: '-100% 0' }]
    case 'Progress countdown':
    case 'Progress bar':
      return transform('scaleX(0)', 'scaleX(1)')
    case 'Scan line':
      return transform('translateY(0)', 'translateY(50px)', 'translateY(0)')
    case 'Border flash':
      return glow('#b14730')
    case 'Rotate-in':
      return enter('rotate(-' + angle + 'deg)')
    case 'Moving mesh':
    case 'Aurora':
    case 'Gradient drift':
      return [
        { backgroundPosition: '0% 0%' },
        { backgroundPosition: '100% 80%' },
        { backgroundPosition: '0% 0%' },
      ]
    case 'Floating shapes':
    case 'Particles':
    case 'Confetti':
      return [
        { opacity: 0, transform: move() },
        { opacity: amount, offset: 0.4 },
        { opacity: 0, transform: move(-2) + ' rotate(' + angle * 6 + 'deg)' },
      ]
    default:
      return fade
  }
}
export function timeline(id, c = {}, enabled = true) {
  if (!enabled || c.preset === 'Static') return {}
  return Object.fromEntries(
    channels.flatMap((k) => {
      const t = recipe(id, c.preset, k, c.motion?.[k])
      if (!t.intensity || t.effect === 'None') return []
      return [
        [
          k,
          {
            name: t.effect,
            event: t.trigger,
            frames: frames(t),
            duration: t.duration,
            delay: t.delay,
            easing: easing[t.easing],
            repeat: t.repeat,
            stagger: t.stagger,
          },
        ],
      ]
    }),
  )
}
