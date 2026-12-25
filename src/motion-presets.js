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
export function frames(t, channel) {
  const amount = t.intensity / 100,
    d = t.distance * amount,
    angle = t.rotation * amount,
    s = (t.scale * amount) / 100,
    b = (t.bounce * amount) / 100
  const dim = 1 - (1 - t.opacity / 100) * amount
  const shift = { Up: [0, d], Down: [0, -d], Left: [d, 0], Right: [-d, 0] }[t.direction]
  const move = (power = 1) => 'translate(' + shift.map((v) => v * power + 'px').join(',') + ')'
  const scale = (n) => 'scale(' + (1 + n * s) + ')',
    rotate = (n) => 'rotate(' + n * angle + 'deg)'
  const tr = (...ts) => ts.map((transform) => ({ transform }))
  const opacity = (...vals) => vals.map((opacity) => ({ opacity }))
  const clip = (...vals) => vals.map((clipPath) => ({ clipPath }))
  const enter = (transform, opacity = dim) => [
    { transform, opacity },
    { transform: 'none', opacity: 1 },
  ]
  const glow = (shadow) => [{}, { boxShadow: shadow }, {}]
  const key = channel + '/' + t.effect
  const ink = 'var(--af-link, currentColor)',
    alt = 'var(--af-b, currentColor)'
  switch (key) {
    case 'Page/Fade':
      return opacity(dim, 1)
    case 'Page/Slide':
      return enter(move())
    case 'Page/Push':
      return tr(move(1.6), move(0.18), 'none')
    case 'Page/Zoom':
      return enter(scale(-0.7))
    case 'Page/Reveal':
      return clip('inset(0 0 95% 0)', 'inset(0 0 0% 0)')
    case 'Page/Flip':
      return enter('perspective(1800px) rotateY(' + Math.min(angle * 2, 52) + 'deg) ' + scale(-0.6))
    case 'Page/Crossfade':
      return [
        { opacity: dim, transform: scale(-0.2) },
        { opacity: (dim + 1) * 0.5, transform: scale(-0.12), offset: 0.28 },
        { opacity: 1, transform: 'none' },
      ]
    case 'Page/Curtain':
      return clip('inset(0 49%)', 'inset(0 0%)')
    case 'Buttons/Ripple':
      return [
        { clipPath: 'circle(0% at center)', opacity: 0.48 * amount },
        { clipPath: 'circle(75% at center)', opacity: 0 },
      ]
    case 'Buttons/Bounce':
      return tr('none', move(-0.65), move(b), move(-b * 3), 'none')
    case 'Buttons/Press':
      return tr('none', scale(-0.85), 'none')
    case 'Buttons/Lift':
      return [{}, { transform: move(-0.33), boxShadow: '0 7px 12px #10132235' }, {}]
    case 'Buttons/Glow':
      return glow('inset 0 0 ' + d * 0.55 + 'px 2px currentColor, 0 0 ' + d + 'px 3px ' + ink)
    case 'Buttons/Pulse':
      return tr('none', scale(0.55), 'none', scale(0.25), 'none')
    case 'Buttons/Elastic':
      return tr(
        'none',
        'scale(' + (1 + s) + ',' + (1 - s) + ')',
        'scale(' + (1 - b) + ',' + (1 + b) + ')',
        scale(0.3),
        'none',
      )
    case 'Buttons/Magnetic':
      return tr('none', 'translate(' + d * 0.36 + 'px,' + -d * 0.18 + 'px) ' + rotate(0.15), 'none')
    case 'Cards/Float':
      return tr('none', move(-0.44), 'none')
    case 'Cards/Elevate':
      return [{}, { transform: move(-0.6) + ' ' + scale(0.06), boxShadow: '0 13px 22px #10132240' }, {}]
    case 'Cards/Tilt':
      return tr(
        'none',
        'perspective(780px) rotateX(' + angle + 'deg) rotateY(' + -angle * 0.6 + 'deg)',
        'none',
      )
    case 'Cards/Expand':
      return enter('scaleY(' + (1 - 2 * s) + ')')
    case 'Cards/Cascade':
      return [
        { opacity: dim, transform: move(1.3) + ' ' + scale(-0.5) },
        { transform: move(-b), opacity: 1 },
        { transform: 'none', opacity: 1 },
      ]
    case 'Cards/Slide-in':
      return tr(move(1.3), 'none')
    case 'Navigation/Sliding indicator':
      return tr('translateX(-85%) scaleX(.35)', 'translateX(-10%) scaleX(.55)', 'none')
    case 'Navigation/Underline sweep':
      return tr('scaleX(0)', 'scaleX(1)')
    case 'Navigation/Icon bounce':
      return tr('none', move(-0.52) + ' ' + rotate(-0.6), move(b) + ' ' + rotate(0.25), 'none')
    case 'Navigation/Morph':
      return [{}, { borderRadius: '32px', transform: scale(-0.65) }, {}]
    case 'Navigation/Highlight':
      return glow('inset 5px 0 0 ' + alt + ', inset 0 -3px 0 ' + ink)
    case 'Dialogs/Fade':
      return opacity(dim, 0.88 + 0.12 * dim, 1)
    case 'Dialogs/Scale':
      return enter(scale(-1.4), Math.sqrt(dim))
    case 'Dialogs/Spring':
      return tr(scale(-1.7), 'scale(' + (1 + b) + ')', scale(-0.28), 'none')
    case 'Dialogs/Bottom sheet':
      return enter('translateY(' + d * 3 + 'px) scaleY(' + (1 - 0.35 * s) + ')')
    case 'Dialogs/Slide':
      return enter(move(2.5))
    case 'Dialogs/Backdrop blur':
      return [
        { backdropFilter: 'blur(0px)', filter: 'blur(' + 4 * amount + 'px)', opacity: dim },
        { backdropFilter: 'blur(' + 9 * amount + 'px)', filter: 'blur(0px)', opacity: 1 },
      ]
    case 'Forms/Floating labels':
      return tr('none', move(-0.4) + ' ' + scale(-1), 'none')
    case 'Forms/Border sweep':
      return ['0 100% 0 0', '0 0% 0 0', '0 0% 0 100%'].map((n) => ({ clipPath: 'inset(' + n + ')' }))
    case 'Forms/Focus glow':
      return glow('inset 0 0 ' + d * 0.7 + 'px ' + ink)
    case 'Forms/Expand':
      return tr('scaleX(' + (1 - 0.55 * s) + ')', 'scaleX(1)')
    case 'Forms/Shake':
      return tr(...[0, -1, 1, -0.55, 0.55, 0].map((n) => 'translateX(' + n * d * 0.4 + 'px)'))
    case 'Tables/Row fade':
      return opacity(0.55 + 0.45 * dim, 1)
    case 'Tables/Staggered entrance':
      return enter(move(0.65), 0.6 + 0.4 * dim)
    case 'Tables/Highlight':
      return glow('inset 0 -3px ' + alt)
    case 'Tables/Smooth sorting':
      return tr(move(0.85), move(-b * 2), 'none')
    case 'Charts/Bar growth':
      return tr('scaleY(.02)', 'scaleY(1)').map((f) => ({ ...f, transformOrigin: 'center bottom' }))
    case 'Charts/Line drawing':
      return clip('inset(0 100% 0 0)', 'inset(0 0% 0 0)')
    case 'Charts/Count-up':
      return enter(move(0.32), 0.5 + 0.5 * dim)
    case 'Charts/Radial reveal':
      return clip('circle(0% at 50% 100%)', 'circle(160% at 50% 100%)')
    case 'Notifications/Slide':
      return enter(move(1.8))
    case 'Notifications/Pop':
      return enter(scale(-1.8) + ' ' + rotate(-0.35))
    case 'Notifications/Bounce':
      return tr(move(-1.7), move(0.25), move(-b * 5), move(b), 'none')
    case 'Notifications/Progress countdown':
      return tr('scaleX(1)', 'scaleX(0)')
    case 'Loading/Skeleton':
      return opacity(0.2, 0.95, 0.2)
    case 'Loading/Shimmer':
      return [{ backgroundPosition: '100% 50%' }, { backgroundPosition: '-100% 50%' }]
    case 'Loading/Spinner':
      return tr('rotate(0deg)', 'rotate(360deg)')
    case 'Loading/Dots':
      return tr('none', move(-0.38), 'none', 'none')
    case 'Loading/Progress bar':
      return tr('scaleX(.02)', 'scaleX(.65)', 'scaleX(1)')
    case 'Scanner/Scan line':
      return [
        { transform: 'translateY(-40%)', opacity: dim },
        { transform: 'translateY(0%)', opacity: 1 },
        { transform: 'translateY(40%)', opacity: dim },
      ]
    case 'Scanner/Corner pulse':
      return opacity(0.1, 1, 0.1)
    case 'Scanner/Success ring':
      return [
        { opacity: 0, transform: scale(-0.8) },
        { opacity: 1, transform: scale(-0.4) },
        { opacity: 0, transform: 'none' },
      ]
    case 'Scanner/Checkmark drawing':
      return [{ strokeDashoffset: '26px' }, { strokeDashoffset: '0px' }]
    case 'Success/Checkmark':
      return tr(scale(-1.8) + ' ' + rotate(-3), 'scale(' + (1 + b * 2) + ')', 'none')
    case 'Success/Glow':
      return glow('inset 0 0 ' + d + 'px 3px var(--success, #18ad71)')
    case 'Success/Ripple':
      return [
        { clipPath: 'circle(0% at 5% 50%)', opacity: 0.4 },
        { clipPath: 'circle(135% at 5% 50%)', opacity: 0 },
      ]
    case 'Success/Confetti':
      return [
        { opacity: 0, transform: move(0.45) },
        { opacity: 1, transform: move(-1.2) + ' ' + rotate(9) },
        { opacity: 0, transform: move(-0.35) + ' ' + rotate(17) },
      ]
    case 'Success/Badge pop':
      return tr(scale(-1.2) + ' ' + rotate(-0.45), scale(0.32) + ' ' + rotate(0.18), 'none')
    case 'Error/Shake':
      return tr(
        ...[0, -1, 1, -1, 0.75, -0.35, 0].map(
          (n) => 'translateX(' + n * d * 0.7 + 'px) ' + rotate(n * 0.12),
        ),
      )
    case 'Error/Border flash':
      return [
        {},
        { boxShadow: 'inset 0 0 0 3px #dc384e' },
        {},
        { boxShadow: 'inset 0 0 0 2px #dc384e' },
        {},
      ]
    case 'Error/Icon wobble':
      return tr(...[0, -1, 1, -0.5, 0.5, 0].map(rotate))
    case 'Error/Warning pulse':
      return [{}, { transform: scale(0.18), boxShadow: '0 0 0 4px #e54c4666' }, {}]
    case 'Background/Aurora':
      return [
        { transform: 'translate(-9%,5%) rotate(-3deg)', opacity: 0 },
        { transform: 'translate(0%,-7%) rotate(1deg)', opacity: 0.32 * amount },
        { transform: 'translate(8%,4%) rotate(3deg)', opacity: 0 },
      ]
    case 'Background/Moving mesh':
      return [
        { transform: 'translate(7%,-7%) scale(1)', opacity: 0 },
        { transform: 'translate(-6%,5%) scale(1.12)', opacity: 0.44 * amount },
        { transform: 'translate(7%,-7%) scale(1)', opacity: 0 },
      ]
    case 'Background/Floating shapes':
      return [
        { transform: move(2) + ' ' + rotate(-2), opacity: 0 },
        { transform: 'none', opacity: 0.67 },
        { transform: move(-2) + ' ' + rotate(3), opacity: 0 },
      ]
    case 'Background/Gradient drift':
      return [
        { transform: 'translateX(-10%)', opacity: 0 },
        { transform: 'translateX(0%)', opacity: 0.19 * amount },
        { transform: 'translateX(10%)', opacity: 0 },
      ]
    case 'Background/Particles':
      return [
        { transform: move(3) + ' scale(.35)', opacity: 0 },
        { transform: 'scale(1.5)', opacity: 0.94 },
        { transform: move(-4) + ' scale(.1)', opacity: 0 },
      ]
    case 'Logo/Fade':
      return [
        { opacity: dim, transform: 'translateY(-3px)' },
        { opacity: 1, transform: 'none' },
      ]
    case 'Logo/Scale':
      return tr(scale(-1.5), 'none')
    case 'Logo/Reveal':
      return clip('inset(0 92% 0 0 round 22px)', 'inset(0 0% 0 0 round 0px)')
    case 'Logo/Gentle float':
      return tr('none', move(-0.29) + ' ' + rotate(0.08), 'none')
    case 'Logo/Rotate-in':
      return enter(rotate(-2) + ' ' + scale(-0.85))
    default:
      throw Error('Unknown animation ' + key)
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
            frames: frames(t, k),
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
