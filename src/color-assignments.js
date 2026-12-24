import { slots, mergeStyle, isStatus } from './palette-engine.js'
export const token = (k) => k.toLowerCase().replaceAll(' ', '-')
export function bind(c, screen, mode, skin, { readable, contrast, mix }) {
  const { links } = mergeStyle(c, screen, mode)
  const refs = new Map(c.colors.map((v) => [v.id, v]))
  const vars = skin.vars,
    attrs = skin.attrs
  const picks = {},
    status = {}
  function set(k, x) {
    picks[k] = x
    vars['--pick-' + token(k)] = x
  }
  for (const [key, id] of Object.entries(links)) {
    const v = refs.get(id)
    const color = mix(vars['--paper'], v.hex, v.alpha / 100)
    if (isStatus(key)) {
      status[key.slice(7)] = [color, readable('#ffffff', color, 4.5)]
      continue
    }
    set(key, color)
  }
  const both = (fg, bg) => (contrast(fg, bg) >= 4.5 ? fg : readable(fg, bg, 4.5))
  const pair = (bg, fg, base, fore) => {
    if (!picks[bg] && !picks[fg]) return
    const a = picks[bg] || base
    set(bg, a)
    set(fg, both(picks[fg] || fore, a))
  }
  if (picks.Surface) {
    vars['--paper'] = picks.Surface
    vars['--af-fill'] = '100%'
  }
  const paper = vars['--paper']
  pair('Rail', 'Rail text', vars['--af-rail'], vars['--af-rail-text'])
  pair('Current', 'Current text', vars['--af-current'], vars['--af-current-text'])
  pair('Action', 'Action text', vars['--accent'], '#ffffff')
  pair('Field', 'Field text', paper, vars['--ink'])
  pair('Pass', 'Pass title', '#ffffff', '#14233b')
  pair('Table header', 'Table text', paper, vars['--ink'])
  const map = {
    Rail: 'af-rail',
    'Rail text': 'af-rail-text',
    Current: 'af-current',
    'Current text': 'af-current-text',
    Action: 'af-face',
    'Action text': 'af-fg',
    Page: 'page',
    Bars: 'af-bars',
    Border: 'line',
    Decoration: 'af-b',
  }
  for (const [k, v] of Object.entries(map)) if (picks[k]) vars['--' + v] = picks[k]
  if (picks.Border) vars['--af-edge'] = picks.Border
  for (const [k, prop] of Object.entries({ Body: 'ink', Muted: 'muted', Link: 'af-link' }))
    if (picks[k] || picks.Surface) vars['--' + prop] = both(picks[k] || vars['--' + prop], paper)
  for (const k of ['Heading', 'Label', 'Legend', 'Axis', 'Focus', 'Placeholder'])
    if (picks[k]) set(k, both(picks[k], k === 'Placeholder' ? picks.Field || paper : paper))
  for (const k of [
    'Card',
    'Secondary surface',
    'Row',
    'Alternate row',
    'Selected row',
    'Row hover',
    'Hover',
    'Pressed',
    'Disabled',
    'Information',
    'Success',
    'Warning',
    'Error',
    'Scan success',
    'Scan error',
    'Scan warning',
    'Nav hover',
    ...slots.Attendance,
  ]) {
    if (picks[k]) {
      const text = both(vars['--ink'], picks[k])
      vars['--pick-' + token(k) + '-fg'] = text
      if (slots.Attendance.includes(k)) status[k] = [picks[k], text]
    }
  }
  if (picks.Card) vars['--pick-card-title'] = both(picks.Heading || vars['--ink'], picks.Card)
  if (c.gradient.length > 1 && !picks.Page) {
    vars['--af-bg'] =
      'linear-gradient(125deg,' +
      c.gradient
        .map((id) => {
          const v = refs.get(id)
          return (
            v.hex +
            Math.round((255 * v.alpha) / 100)
              .toString(16)
              .padStart(2, '0')
          )
        })
        .join(',') +
      ')'
    vars['--af-mix'] = '1'
    attrs['data-bg'] = 'Gradient'
  }
  if (Object.keys(picks).length) attrs['data-picks'] = Object.keys(picks).map(token).join(' ')
  return status
}
