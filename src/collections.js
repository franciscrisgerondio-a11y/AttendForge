import { applyPreset, edit } from './theme-engine.js'

// Recipes expand into normal saved theme fields, including on older trackers.
export const collections = [
  [
    'Academic',
    'Cedar Hall',
    'paper',
    'Campus',
    '#135447',
    '#AA6423',
    'Fraunces',
    'Paper',
    'Rounded',
    'Light',
  ],
  [
    'Minimal',
    'Graphite',
    'minimal',
    'Minimal',
    '#334155',
    '#0E7490',
    'Inter',
    'Solid',
    'Square',
    'Light',
  ],
  [
    'Corporate',
    'Boardroom',
    'material',
    'Executive',
    '#1E40AF',
    '#006856',
    'Inter',
    'Grid',
    'Rounded',
    'Light',
  ],
  [
    'Aurora',
    'Polar lights',
    'aurora',
    'Event',
    '#6435BA',
    '#0F8F89',
    'Inter',
    'Aurora',
    'Gradient',
    'Dark',
  ],
  ['Glass', 'Glacier', 'frost', 'Material', '#075985', '#5955B4', 'Inter', 'Mesh', 'Pill', 'Light'],
  [
    'Neo Brutalism',
    'Print shop',
    'neo',
    'Classic',
    '#902416',
    '#18359D',
    'Plex Mono',
    'Halftone',
    'Square',
    'Light',
  ],
  [
    'Editorial',
    'Journal',
    'swiss',
    'Campus',
    '#8D243E',
    '#674E34',
    'Fraunces',
    'Paper',
    'Square',
    'Light',
  ],
  [
    'Bento',
    'Field notes',
    'bento',
    'Academy',
    '#136059',
    '#B75415',
    'Inter',
    'Geometry',
    'Pill',
    'Light',
  ],
  [
    'Cyber',
    'Terminal',
    'cyber',
    'Command center',
    '#006172',
    '#8F35BB',
    'Plex Mono',
    'Scanlines',
    'Striped',
    'Dark',
  ],
  [
    'Nature',
    'Evergreen',
    'soft',
    'Mobile first',
    '#175740',
    '#906119',
    'Serif',
    'Waves',
    'Rounded',
    'Light',
  ],
  [
    'Midnight',
    'After hours',
    'luxe',
    'Executive',
    '#374E8F',
    '#996B26',
    'Fraunces',
    'Radial',
    'Gradient',
    'Dark',
  ],
  ['Playful', 'Confetti', 'pop', 'Event', '#893875', '#095D97', 'Inter', 'Memphis', 'Pill', 'Light'],
]
export function compose(p, row, identity = true) {
  const [, , skin, layout, brand, secondary, font, background, chart, mode] = row
  const base = applyPreset(p, skin)
  const preserve = new Set([...p.studio.locks, ...p.studio.manual])
  const values = { layout, brand, secondary, font, background, chart, mode }
  if (identity) {
    values.brand = p.brand
    values.secondary = p.studio.secondary
  }
  const diff = Object.fromEntries(Object.entries(values).filter(([key]) => !preserve.has(key)))
  const next = edit(base, diff)
  // Recipe settings can be replaced by another recipe. Only actual user edits stay manual.
  next.studio.manual = [...p.studio.manual]
  return next
}
