import { codeSettings, codeDefaults } from './qr-style.js'
import { validateDesign, mergeStyle, emptyDesign } from './palette-engine.js'
import { timeline } from './motion-presets.js'
import { bind } from './color-assignments.js'
import { check, layouts, themeRatio, colors } from './model.js'
import { defaults, verifyPolicy } from './policy.js'
import {
  presets,
  byId,
  keys,
  defaultStudio,
  themeKeys,
  snapshot,
  ranges,
  extras,
  qualityModes,
  screens,
  options,
  institutions,
} from './themes.js'
import { paint } from './paint.js'
const hex = /^#[a-f\d]{6}$/i
const object = (v) =>
  v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype
const inside = (v, list) =>
  Array.isArray(v) &&
  v.length <= list.length &&
  new Set(v).size === v.length &&
  v.every((k) => list.includes(k))
export function checkTheme(p) {
  const s = p.studio === undefined ? defaultStudio() : p.studio
  const card = defaults().card
  check(
    codeSettings(p.card),
    'Choose a lighter QR background and darker ink and corners (at least 5:1 contrast).',
  )
  check(
    object(p.card) &&
      Object.keys(p.card).every((k) => Object.hasOwn(card, k) || Object.hasOwn(codeDefaults, k)) &&
      Object.keys(card).every((k) => typeof p.card[k] === typeof card[k]) &&
      ['Accent', 'Outline', 'Soft'].includes(p.card.frame),
    'Check the QR card design.',
  )
  check(
    layouts.includes(p.layout) &&
      Object.entries(options).every(([k, v]) => v.includes(p[k])) &&
      Number.isInteger(p.radius) &&
      p.radius >= 0 &&
      p.radius <= 26 &&
      typeof p.brand === 'string' &&
      hex.test(p.brand) &&
      typeof p.motion === 'boolean',
    'Invalid theme settings.',
  )
  check(
    object(s) &&
      s.v === 1 &&
      Object.keys(s).every(
        (k) => k === 'advanced' || k === 'easy' || Object.hasOwn(defaultStudio(), k),
      ) &&
      (s.id === 'original' || byId(s.id)) &&
      inside(s.manual, keys) &&
      inside(s.locks, keys) &&
      qualityModes.includes(s.quality) &&
      typeof s.institution === 'string' &&
      Object.hasOwn(institutions, s.institution) &&
      typeof s.whiteLabel === 'boolean' &&
      (s.secondary === '' || (typeof s.secondary === 'string' && hex.test(s.secondary))),
    'Unknown design or incompatible theme version.',
  )
  check(
    object(s.screens) &&
      Object.entries(s.screens).every(([screen, id]) => screens.includes(screen) && byId(id)),
    'Invalid screen design.',
  )
  check(
    object(s.edits) &&
      Object.entries(s.edits).every(([k, v]) => {
        if (Object.hasOwn(extras, k)) return extras[k].includes(v)
        if (!Object.hasOwn(ranges, k)) return false
        const [a, b, step] = ranges[k]
        return Number.isFinite(v) && v >= a && v <= b && Number.isInteger((v - a) / step)
      }),
    'Invalid component value.',
  )
  for (const img of [p.logo, p.banner, s.image])
    check(
      typeof img === 'string' &&
        (!img ||
          (img.length < 1500000 &&
            /^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/.test(img))),
      'Use a local PNG, JPEG or WebP image.',
    )
  if (s.easy !== undefined) {
    const e = s.easy
    const safe = {
      columnCount: [0, 2],
      cardCorner: [0, 32],
      cardInset: [8, 32],
      cardRule: [0, 3],
      barWidth: [15, 95],
      barGap: [0, 8],
      buttonHeight: [44, 60],
      buttonCorner: [0, 30],
      navMarker: [0, 3],
      frameShape: [0, 3],
      frameWidth: [1, 6],
      frameTone: [0, 2],
      rowPadding: [5, 20],
      inputCorner: [0, 22],
      framed: 'b',
      once: 'b',
      fx: [0, 3],
      focusX: [0, 100],
      crop: [100, 250],
      soften: [0, 12],
      wash: [0, 85],
      clipStart: [0, 60],
      clipEnd: [0, 60],
      playRate: [25, 200],
      logoStyle: [0, 3],
      logoSeconds: [1, 10],
      header: 'b',
      wall: 'b',
      quiet: 'b',
      private: 'b',
      fixed: 'b',
      speed: [25, 200],
      dim: [0, 90],
      height: [60, 300],
      position: [0, 100],
      shade: [20, 95],
      seconds: [1, 10],
    }
    check(
      object(e) &&
        Object.entries(e).every(([k, v]) =>
          ['film', 'gif', 'strip'].includes(k)
            ? typeof v === 'string' &&
              (v === '' ||
                (v.length <= (k === 'film' ? 961000 : 440000) &&
                  (k === 'film'
                    ? /^data:video\/(mp4|webm);base64,[a-zA-Z0-9+/]+={0,2}$/
                    : /^data:image\/(gif|webp|png);base64,[a-zA-Z0-9+/]+={0,2}$/
                  ).test(v)))
            : ['mobileHidden', 'wideHidden'].includes(k)
              ? inside(v, [0, 1, 2, 3, 4]) && v.length <= 4
              : ['layers', 'mobileLayers'].includes(k)
                ? inside(v, [0, 1, 2, 3, 4]) && v.length === 5
                : k === 'pages'
                  ? Array.isArray(v) && v.every((x) => screens.includes(x))
                  : k === 'fit'
                    ? ['cover', 'contain', 'repeat'].includes(v)
                    : Object.hasOwn(safe, k) &&
                      (safe[k] === 'b'
                        ? typeof v === 'boolean'
                        : Number.isFinite(v) && v >= safe[k][0] && v <= safe[k][1]),
        ),
      'Invalid page artwork or motion settings.',
    )
  }
  validateDesign(s.advanced, s.image)
  check(s.edits.background !== 'Image' || s.image, 'Choose a background image.')
}
export function importDesign(obj, p) {
  check(
    object(obj) && Object.keys(obj).every((k) => themeKeys.includes(k)),
    'Choose a saved theme file.',
  )
  const next = { ...defaults(), ...obj, studio: obj.studio === undefined ? defaultStudio() : obj.studio }
  checkTheme(next)

  verifyPolicy({ ...p, card: next.card })
  return snapshot(next)
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const toHex = (values) =>
  '#' +
  values
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
export const mix = (a, b, t) => toHex(rgb(a).map((v, i) => v * (1 - t) + rgb(b)[i] * t))
export function contrast(a, b) {
  const x = themeRatio(a),
    y = themeRatio(b)
  return Math.max(x, y) / Math.min(x, y)
}
export function readable(color, bg = '#ffffff', minimum = 4.6) {
  if (!hex.test(color)) return '#214fd4'
  const end = themeRatio(bg) > 4.58 ? '#ffffff' : '#000000'
  for (let i = 0; i <= 100; i += 2) {
    const next = mix(color, end, i / 100)
    if (contrast(next, bg) >= minimum) return next
  }
  return end
}
export function palette(p) {
  const primary = readable(p.brand)
  return [
    primary,
    readable(p.studio?.secondary || byId(p.studio?.id)?.secondary || toHex(rgb(primary).reverse())),
    mix(primary, '#ffffff', 0.85),
    mix(primary, '#111827', 0.8),
  ]
}
export function suggested(p) {
  const favorites = institutions[p.studio.institution]
  const d = (x) => Math.hypot(...rgb(x.brand).map((n, i) => n - rgb(p.brand)[i]))
  const score = (x) => d(x) + (favorites.includes(x.id) ? -118 : 0) + (x.preferred === p.mode ? -20 : 0)
  return [...presets].sort((a, b) => score(a) - score(b)).slice(0, 5)
}
export function applyPreset(p, id, how = 'style') {
  const current = p.studio || defaultStudio(),
    def = byId(id)
  check(def, 'Unknown preset.')
  const locks = current.locks
  const auto = how === 'reset' || how === 'shuffle'
  const keeps = (k) => locks.includes(k) || (!auto && current.manual.includes(k))
  const studio = { ...current, id, edits: {}, manual: current.manual.filter(keeps) }
  const next = { ...p, studio }
  for (const [k, v] of Object.entries(def.base)) if (!keeps(k)) next[k] = v
  if (!keeps('brand')) {
    if (!auto && current.id === 'original' && (p.logo || p.brand !== colors[0]))
      studio.manual.push('brand')
    else next.brand = readable(def.brand)
  }
  if (!keeps('mode')) next.mode = def.preferred
  if (!keeps('secondary')) studio.secondary = ''
  else if (!studio.secondary) studio.secondary = byId(current.id)?.secondary || byId('flat2').secondary
  for (const k of [...Object.keys(extras), ...Object.keys(ranges)])
    if (keeps(k))
      studio.edits[k] =
        current.edits[k] ??
        byId(current.id)?.detail[k] ??
        (k === 'background' ? 'Solid' : byId('flat2').detail[k])
  return next
}
export function edit(p, changes) {
  const studio = { ...p.studio, edits: { ...p.studio.edits }, manual: [...p.studio.manual] }
  const result = { ...p, studio }
  for (const [key, v] of Object.entries(changes)) {
    if (keys.includes(key) && !studio.manual.includes(key)) studio.manual.push(key)
    if (Object.hasOwn(extras, key) || Object.hasOwn(ranges, key)) studio.edits[key] = v
    else if (key === 'advanced' || key === 'easy' || Object.hasOwn(studio, key)) studio[key] = v
    else result[key] = v
  }
  return result
}
export function resetKey(p, k) {
  const base = byId(p.studio.id) || byId('flat2')
  const s = {
    ...p.studio,
    manual: p.studio.manual.filter((x) => x !== k),
    edits: { ...p.studio.edits },
    locks: p.studio.locks.filter((x) => x !== k),
  }
  delete s.edits[k]
  const result = { ...p, studio: s }
  if (k === 'secondary') s.secondary = ''
  else if (k === 'brand') result.brand = readable(base.brand)
  else if (Object.hasOwn(base.base, k)) result[k] = base.base[k]
  else if (k in options) result[k] = k === 'mode' ? base.preferred : options[k][0]
  else if (k === 'motion') result.motion = true
  else if (k === 'layout') result.layout = 'Academy'
  return result
}
export function shuffle(p, random = Math.random) {
  const pick = (arr) => arr[Math.floor(random() * arr.length)]
  const out = applyPreset(p, pick(presets.filter((x) => x.id !== p.studio.id)).id, 'shuffle')
  if (!p.studio.locks.includes('layout')) out.layout = pick(layouts)
  if (!p.studio.locks.includes('nav')) out.nav = pick(options.nav)
  return out
}
export function institutionDesign(p, kind) {
  const [layout, ...ids] = institutions[kind]
  const next = applyPreset(p, ids[0])
  next.studio.institution = kind
  if (!p.studio.locks.includes('layout')) next.layout = layout
  return next
}
const surfaces = {
  tactile: ['#e9d3b2', '#fff9ec', '#1d120e', '#36231c', '#39251a', '#fff1d9'],
  soft: ['#e1e9f2', '#e5ecf4', '#182636', '#213247', '#1f3850', '#f1f7ff'],
  clay: ['#f1e6ff', '#fffbff', '#221939', '#362654', '#3b255f', '#f9ecff'],
  glass: ['#dce6ff', '#fafdff', '#101533', '#1c244a', '#1a2752', '#edf4ff'],
  frost: ['#e6f0f4', '#f3f9fd', '#0d2531', '#183747', '#203b4a', '#edf9fc'],
  liquid: ['#d8edfb', '#f5fcff', '#080d24', '#172142', '#152f64', '#f0f7ff'],
  flat: ['#e7f3f0', '#ffffff', '#102627', '#193537', '#132d2b', '#eefffb'],
  flat2: ['#eff4ff', '#ffffff', '#101727', '#19263e', '#192541', '#f1f6ff'],
  material: ['#f2effb', '#fdf9ff', '#161320', '#292437', '#2c2441', '#faf3ff'],
  minimal: ['#fcfcfc', '#ffffff', '#121212', '#1b1b1b', '#1d1d1d', '#fafafa'],
  swiss: ['#f2f1ed', '#fffefa', '#111110', '#1f1e1c', '#141414', '#fffefa'],
  bento: ['#e7eeeb', '#ffffff', '#0f211f', '#1a3530', '#17352f', '#f4fff8'],
  luxe: ['#eae4dd', '#fffcf4', '#100f10', '#201e22', '#241e19', '#fdf6e9'],
  brutal: ['#efefef', '#ffffff', '#060606', '#161616', '#000000', '#ffffff'],
  neo: ['#fff2c8', '#fffef4', '#141322', '#26243a', '#141429', '#fffff0'],
  bauhaus: ['#efe7d5', '#fffbef', '#121925', '#232b3b', '#14243b', '#fffce8'],
  maximal: ['#fee5ec', '#fffbf4', '#200920', '#371435', '#501531', '#fff0f4'],
  pop: ['#ffefba', '#fffdf4', '#260d12', '#3a151c', '#271421', '#fff5de'],
  memphis: ['#fff4e7', '#fffdfa', '#150e36', '#2e2450', '#302054', '#fff9ee'],
  riso: ['#ece4cf', '#fffae9', '#10162b', '#1e2840', '#122957', '#fffaed'],
  y2k: ['#f5e1fb', '#fffaff', '#210f39', '#321e4e', '#3b1a64', '#fff3ff'],
  aero: ['#cfeef6', '#f5fcff', '#072330', '#103745', '#003952', '#edfff8'],
  cyber: ['#ffeaf8', '#fffafe', '#0d091a', '#1b1329', '#381035', '#ffeffa'],
  core: ['#def5ed', '#f5fffc', '#041418', '#0e292e', '#0d3436', '#e3fff9'],
  wave: ['#f2defc', '#fff9ff', '#1a0a36', '#28134c', '#3a174a', '#fff2ff'],
  vapor: ['#f3dff5', '#fff7ff', '#221039', '#362151', '#41175f', '#fff7ff'],
  future: ['#f1e9dd', '#fff8e7', '#17191b', '#292929', '#2c241d', '#ffefd4'],
  pixel: ['#e0edce', '#fdffec', '#0e2519', '#193928', '#173323', '#f5ffd9'],
  deco: ['#eee9d8', '#fffcf1', '#041e1d', '#0d3231', '#123b37', '#fffae9'],
  steam: ['#eadac2', '#fff3da', '#1f150e', '#372417', '#3c2417', '#fff0d6'],
  scrap: ['#f5e1cb', '#fffaf2', '#311e18', '#452f26', '#472820', '#fff4e3'],
  paper: ['#ece8db', '#fbf9f0', '#161d16', '#293328', '#293629', '#f5f4e6'],
  mesh: ['#eae4ff', '#fffaff', '#160f34', '#251c45', '#261847', '#fff3ff'],
  aurora: ['#def5f2', '#f7fffc', '#071a2a', '#122d3b', '#0a343a', '#ebfffe'],
}
export function resolved(p, screen = '') {
  const s = p.studio || defaultStudio()
  const override = s.screens[screen]
  const preset = byId(override || s.id) || byId('flat2')
  const c = s.advanced || emptyDesign()
  const local = c.pages[screen]?.style || {}
  const q = { ...(override ? applyPreset(p, override) : { ...p, studio: s }), ...local }
  // Screen variants inherit branding and the institution's day/night choice.
  const [primary, secondary] = palette({ ...q, brand: p.brand })
  const detail = { ...preset.detail, ...q.studio.edits, ...local }
  if (!override && s.id === 'original' && !s.edits.background && !local.background)
    detail.background = 'Solid'
  const dark = p.mode === 'Dark'
  const shade = ['luxe', 'deco', 'steam', 'paper', 'scrap', 'tactile', 'riso', 'future'].includes(
    preset.id,
  )
    ? secondary
    : primary
  // Each palette pairs paper and ink rather than tinting every style the same blue.
  const [lightPage, lightCard, darkPage, darkCard, lightInk, darkInk] =
    surfaces[preset.id] || surfaces.flat2
  const page = mix(dark ? darkPage : lightPage, shade, preset.id === 'minimal' ? 0 : 0.035)
  const paper = dark ? darkCard : lightCard
  const ink = dark ? darkInk : lightInk
  const muted = mix(ink, paper, 0.245)
  const p1 = dark ? readable(mix(primary, '#ffffff', 0.48), paper, 5) : readable(primary, paper, 5)
  const p2 = readable(p.studio?.secondary || preset.secondary)
  const high = readable(p.studio?.secondary || preset.secondary, paper, 5.25)
  const asset = detail.background === 'Image' ? s.image : ''
  const skin = paint({ ...q, mode: p.mode }, detail, {
    primary,
    secondary: p.studio?.secondary || preset.secondary,
    ink,
    page,
    paper,
    muted,
    dark,
    p1,
    p2,
    high,
    id: override || s.id,
  })
  const id = override || s.id
  const status = bind(c, screen, p.mode, skin, { readable, contrast, mix })
  if (local.alignment) skin.attrs['data-align'] = local.alignment
  const fx = mergeStyle(c, screen, p.mode)
  const motion = p.motion && fx.preset !== 'Static'
  if (fx.motion.Background?.effect === 'None') skin.attrs['data-bg-still'] = 'yes'
  const shell = Object.fromEntries(
    ['layout', 'buttons', 'nav', 'table', 'density', 'inputStyle', 'spacing', 'radius', 'font'].map(
      (k) => [k, q[k]],
    ),
  )
  shell.motion = motion
  return {
    status,
    shell,
    fx: timeline(
      id,
      fx,
      motion &&
        (id !== 'original' ||
          (!!s.advanced?.preset && s.advanced.preset !== 'Recommended') ||
          !!Object.keys(s.advanced?.motion || {}).length ||
          !!s.advanced?.pages[screen]?.motion ||
          !!s.advanced?.pages[screen]?.preset),
    ),
    id: override || s.id,
    font: q.font,
    quality: s.quality,
    skin,
    vars: { ...skin.vars, '--af-img': asset ? 'url("' + asset + '")' : 'none' },
    attrs: skin.attrs,
  }
}
export function compile(p) {
  checkTheme(p)
  const s = p.studio || defaultStudio()
  const entry = (key) => {
    const { skin, vars, ...rest } = resolved(p, key)
    delete vars['--af-img']
    return {
      ...rest,
      vars,
      legacy:
        !key && s.id === 'original' && !s.manual.length && !Object.keys(s.edits).length && !s.advanced,
    }
  }
  const base = entry('')
  const screens = Object.fromEntries(
    [...new Set([...Object.keys(s.screens), ...Object.keys(s.advanced?.pages || {})])].map((key) => [
      key,
      entry(key),
    ]),
  )
  return {
    base,
    screens,
    devices: s.advanced?.devices || {},
    easy: s.easy || {},
    image: s.easy?.wall
      ? s.image
      : [base, ...Object.values(screens)].some((e) => e.attrs['data-bg'] === 'Image')
        ? s.image
        : '',
    whiteLabel: s.whiteLabel,
  }
}
export function report(p) {
  const r = resolved(p),
    ratio = themeRatio(p.brand),
    chosen = byId(r.id)
  const pairs = [
    ['Action text', ratio],
    ['Body text', contrast(r.vars['--ink'], r.vars['--paper'])],
    ['Secondary text', contrast(r.vars['--muted'], r.vars['--paper'])],
  ]
  const costly =
    chosen?.cost === 'High' ||
    +r.vars['--af-blur'].replace('px', '') > 10 ||
    r.attrs['data-bg'] === 'Animated'
  return {
    pairs,
    passed: pairs.every(([, v]) => v >= 4.5),
    cost: costly ? 'High' : chosen?.cost || 'Low',
    overrides: p.studio.manual.length,
    screens: new Set([...Object.keys(p.studio.screens), ...Object.keys(p.studio.advanced?.pages || {})])
      .size,
    fix: readable(p.brand),
  }
}
