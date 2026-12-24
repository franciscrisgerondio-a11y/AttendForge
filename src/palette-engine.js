import { check, layouts, sections } from './model.js'
import { screens, extras, options, ranges } from './themes.js'
import { choices, collections, channels, rangesFX } from './motion-presets.js'
export const slots = {
  General: [
    'Page',
    'Surface',
    'Secondary surface',
    'Overlay',
    'Heading',
    'Body',
    'Muted',
    'Link',
    'Border',
  ],
  Navigation: ['Rail', 'Rail text', 'Current', 'Current text', 'Nav hover', 'Icons'],
  Buttons: ['Action', 'Action text', 'Outline', 'Hover', 'Pressed', 'Disabled'],
  Cards: ['Card', 'Card border', 'Shadow', 'Decoration'],
  Tables: ['Table header', 'Table text', 'Row', 'Alternate row', 'Row hover', 'Selected row'],
  Forms: ['Field', 'Field text', 'Label', 'Placeholder', 'Focus'],
  Charts: ['Bars', 'Data 2', 'Data 3', 'Data 4', 'Axis', 'Grid line', 'Legend'],
  Attendance: ['Present', 'Late', 'Absent', 'Excused', 'Half day', 'Early departure', 'Pending'],
  Scanner: ['Scan frame', 'Scan line', 'Scan success', 'Scan error', 'Scan warning'],
  Notifications: ['Information', 'Success', 'Warning', 'Error'],
  'QR cards': ['Pass', 'Pass title', 'Pass border', 'Pass accent'],
}
export const allSlots = Object.values(slots).flat()
export const emptyDesign = () => ({
  colors: [],
  links: {},
  gradient: [],
  pages: {},
  motion: {},
  preset: 'Recommended',
  devices: {},
})
export const pageStyles = {
  layout: layouts,
  ...options,
  ...extras,
  alignment: ['Start', 'Center', 'End'],
}
delete pageStyles.mode
delete pageStyles.feedback
export const styleRanges = { ...ranges, radius: [0, 26, 1] }
export const allowedStyle = (k, view) => {
  if (['layout', 'nav', 'navIcons', 'alignment'].includes(k)) return sections.includes(view)
  if (['chart', 'grid'].includes(k)) return view === 'Overview'
  if (['table', 'badges'].includes(k))
    return ['Reports', 'Overview', 'Students', 'Team', 'Activity', 'Health', 'Sessions'].includes(view)
  return true
}
const plain = (o) => !!o && Object.getPrototypeOf(o) === Object.prototype
const only = (o, list) => plain(o) && Object.keys(o).every((k) => list.includes(k))
const within = (x, [min, max, step]) =>
  Number.isFinite(x) && x >= min && x <= max && Number.isInteger((x - min) / step)
export const isStatus = (k) => /^Status\/[\p{L}\p{N}][^<>\x00-\x1f]{0,79}$/u.test(k)
export function validateDesign(c, image) {
  if (c === undefined) return
  const valid = (v) => check(v, 'Invalid palette, screen style or motion setting.')
  valid(only(c, Object.keys(emptyDesign())) && Array.isArray(c.colors) && Array.isArray(c.gradient))
  const ids = new Set()
  for (const v of c.colors) {
    valid(
      only(v, ['id', 'name', 'hex', 'alpha', 'locked']) &&
        typeof v.id === 'string' &&
        /^[a-z0-9_-]{1,64}$/i.test(v.id) &&
        !ids.has(v.id) &&
        typeof v.name === 'string' &&
        v.name.length <= 50 &&
        typeof v.hex === 'string' &&
        /^#[a-f0-9]{6}$/i.test(v.hex) &&
        within(v.alpha, [0, 100, 1]) &&
        typeof v.locked === 'boolean',
    )
    ids.add(v.id)
  }
  valid(c.gradient.every((v) => ids.has(v)) && plain(c.pages) && plain(c.devices))
  const test = (obj, view) => {
    valid(obj.preset === undefined || ['Recommended', ...collections].includes(obj.preset))
    valid(plain(obj.links || {}) && plain(obj.motion || {}))
    for (const [mode, links] of Object.entries(obj.links || {})) {
      valid(['Both', 'Light', 'Dark'].includes(mode) && plain(links))
      for (const [k, id] of Object.entries(links))
        valid((allSlots.includes(k) || isStatus(k)) && ids.has(id))
    }
    for (const [channel, t] of Object.entries(obj.motion || {})) {
      valid(channels.includes(channel) && plain(t))
      const pairs = choices(channel)
      for (const [k, v] of Object.entries(t))
        valid(
          Object.hasOwn(pairs, k)
            ? pairs[k].includes(v)
            : Object.hasOwn(rangesFX, k) && within(v, rangesFX[k]),
        )
    }
    if (view) {
      valid(only(obj, ['preset', 'motion', 'links', 'style']) && plain(obj.style || {}))
      for (const [k, v] of Object.entries(obj.style || {}))
        valid(
          allowedStyle(k, view) &&
            (Object.hasOwn(pageStyles, k)
              ? pageStyles[k].includes(v)
              : Object.hasOwn(styleRanges, k) && within(v, styleRanges[k])) &&
            (v !== 'Image' || image),
        )
    }
  }
  test(c)
  for (const [name, pg] of Object.entries(c.pages)) {
    valid(screens.includes(name))
    test(pg, name)
  }
  for (const [device, vals] of Object.entries(c.devices))
    valid(
      ['Phone', 'Tablet', 'Desktop'].includes(device) &&
        only(vals, ['scale', 'spacing', 'radius', 'reduce']) &&
        Object.entries(vals).every(([k, v]) =>
          k === 'reduce'
            ? typeof v === 'boolean'
            : k === 'spacing'
              ? options.spacing.includes(v)
              : within(v, styleRanges[k]),
        ),
    )
  valid(plain(c.links) && plain(c.motion) && typeof c.preset === 'string')
}
export function unlink(c, id) {
  const strip = (o) => ({
    ...o,
    links: Object.fromEntries(
      Object.entries(o.links || {}).map(([mode, slots]) => [
        mode,
        Object.fromEntries(Object.entries(slots).filter(([, v]) => v !== id)),
      ]),
    ),
  })
  return {
    ...strip(c),
    colors: c.colors.filter((v) => v.id !== id),
    gradient: c.gradient.filter((v) => v !== id),
    pages: Object.fromEntries(Object.entries(c.pages).map(([k, v]) => [k, strip(v)])),
  }
}
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
export const hex = (vs) =>
  '#' +
  vs
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
export function hsl(color) {
  const [r, g, b] = rgb(color).map((x) => x / 255),
    hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo,
    l = (hi + lo) / 2
  const h = d === 0 ? 0 : hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d
  return [
    Math.round((h * 60 + 360) % 360),
    Math.round(d ? (100 * d) / (1 - Math.abs(2 * l - 1)) : 0),
    Math.round(l * 100),
  ]
}
export function fromHsl([h, s, l]) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  return hex(
    [0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12
      return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
    }),
  )
}
export const methods = [
  'Shades',
  'Monochromatic',
  'Complementary',
  'Analogous',
  'Triadic',
  'Split complementary',
  'Tetradic',
  'Pastel',
  'High contrast',
  'Dark appearance',
  'Custom harmony',
  'Logo',
  'Banner',
]
export function harmony(color, method, angle = 45) {
  const [h, s, l] = hsl(color)
  const offsets = {
    Complementary: [0, 180],
    Analogous: [-60, -30, 0, 30, 60],
    Triadic: [0, 120, 240],
    'Split complementary': [0, 150, 210],
    Tetradic: [0, 90, 180, 270],
    'Custom harmony': [0, angle, angle * 2, angle * 3],
  }
  if (method === 'Shades' || method === 'Monochromatic')
    return (method === 'Shades' ? [10, 20, 30, 40, 50, 60, 70, 80, 90] : [18, 34, 50, 66, 82]).map((x) =>
      fromHsl([h, s, x]),
    )
  if (method === 'High contrast') return ['#ffffff', '#101322', color, fromHsl([h + 180, 90, 43])]
  if (method === 'Dark appearance')
    return [8, 14, 22, 68, 92].map((v, i) => fromHsl([h + i * 12, Math.min(65, s), v]))
  return (offsets[method] || [0, 55, 110, 190, 245]).map((v) =>
    fromHsl([
      h + v + 360,
      method === 'Pastel' ? 68 : Math.max(s, 45),
      method === 'Pastel' ? 82 : Math.max(25, Math.min(l, 70)),
    ]),
  )
}
export async function sampleImage(src) {
  const im = new Image()
  im.src = src
  await im.decode()
  const can = document.createElement('canvas')
  can.width = can.height = 128
  const ctx = can.getContext('2d')
  ctx.drawImage(im, 0, 0, 128, 128)
  const data = ctx.getImageData(0, 0, 128, 128).data,
    m = new Map()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 120) continue
    const xs = Array.from(data.slice(i, i + 3)),
      k = xs.map((v) => v >> 4).join()
    if (!m.has(k)) m.set(k, { xs, count: 0 })
    m.get(k).count++
  }
  const out = []
  for (const { xs } of [...m.values()].sort((a, b) => b.count - a.count)) {
    if (out.every((c) => Math.hypot(...c.map((x, i) => x - xs[i])) > 54)) out.push(xs)
    if (out.length === 12) break
  }
  return out.map(hex)
}
export function mergeStyle(c, view, mode) {
  const pg = c.pages[view] || {}
  const links = { ...c.links.Both, ...c.links[mode], ...pg.links?.Both, ...pg.links?.[mode] }
  return {
    links,
    preset: pg.preset || c.preset,
    motion: Object.fromEntries(channels.map((k) => [k, { ...c.motion[k], ...pg.motion?.[k] }])),
  }
}
