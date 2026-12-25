import { sections } from './model.js'
import { screens } from './themes.js'
import { compile } from './theme-engine.js'
import { slots, isStatus, emptyDesign, mergeStyle } from './palette-engine.js'
export const scenes = {
  Normal: 'Overview',
  'Empty roster': 'Students',
  'Large roster': 'Students',
  'Successful scan': 'Scanner',
  'Duplicate scan': 'Scanner',
  'Invalid QR': 'Scanner',
  'Expired QR': 'Scanner',
  'Offline mode': 'Offline scanner',
  'Sync pending': 'Scanner',
  'Permission denied': 'Error',
  Loading: 'Loading',
  'Connection failure': 'Error',
  'Successful export': 'Reports',
  'No analytics': 'Overview',
  'Long names': 'Overview',
  'Student form': 'Students',
  'QR card': 'Students',
  Buttons: 'Overview',
  Notification: 'Overview',
  'Status examples': 'Reports',
}
const records = ['Students', 'Reports', 'Sessions', 'Team', 'Activity', 'Health', 'Overview']
const forms = [
  'Students',
  'Reports',
  'Sessions',
  'Overview',
  'Team',
  'Settings',
  'Scanner',
  'Offline scanner',
  'Activation',
]
const scans = ['Scanner', 'Offline scanner']
const modals = ['Students', 'Reports', 'Sessions', 'Team', 'Settings']
export const uses = {
  banner: ['Sign in', 'Overview'],
  layout: sections,
  nav: sections,
  navIcons: sections,
  table: records,
  chart: ['Overview'],
  grid: ['Overview'],
  badges: ['Reports'],
  dialog: modals,
  inputStyle: forms,
  card: ['Students'],
  alignment: sections,
  Navigation: sections,
  Dialogs: modals,
  Forms: forms,
  Tables: records,
  Charts: ['Overview'],
  Loading: ['Loading'],
  Scanner: scans,
  Success: sections,
  Notifications: sections,
  Attendance: ['Reports'],
  'QR cards': ['Students'],
  Error: ['Error', ...sections, 'Offline scanner'],
}
export function slotGroup(slot) {
  return isStatus(slot) ? 'Attendance' : Object.keys(slots).find((g) => slots[g].includes(slot))
}
export const sampleFor = {
  card: 'QR card',
  'QR cards': 'QR card',
  dialog: 'Student form',
  inputStyle: 'Student form',
  Forms: 'Student form',
  Dialogs: 'Student form',
  Buttons: 'Buttons',
  buttons: 'Buttons',
  shape: 'Buttons',
  Scanner: 'Successful scan',
  Success: 'Successful export',
  Notifications: 'Notification',
  Attendance: 'Status examples',
  badges: 'Status examples',
}
const relevant = (a, key, v) => {
  const base = a.screens[v] || a.base
  if (key.startsWith('fx/')) return base.fx[key.slice(3)]
  if (key === 'layout' || key === 'nav' || key === 'table') return base.shell[key]
  if (key === 'chart') return [base.vars['--af-bars'], base.vars['--af-chart-r']]
  if (key === 'grid') return base.attrs['data-bento']
  return [base, a.image, a.whiteLabel, a.devices]
}
export function impact(prev, next, hint = {}) {
  const { key = '', screen, slot } = hint
  const what = slot ? slotGroup(slot) : key.replace(/^fx\//, '')
  let scenario = hint.scenario || sampleFor[what] || 'Normal'
  if (screen && what === 'Error' && sections.includes(screen)) scenario = 'Invalid QR'
  const possible = hint.targets || (screen ? [screen] : uses[what] || screens)
  const a = compile(prev),
    b = compile(next)
  const colorDelta =
    JSON.stringify(prev.studio.advanced?.colors || []) !==
    JSON.stringify(next.studio.advanced?.colors || [])
  const seenGroups = new Set()
  const list = possible.filter((v) => {
    if (!screen && (slot || colorDelta)) {
      const ac = prev.studio.advanced || emptyDesign(),
        bc = next.studio.advanced || emptyDesign()
      const first = mergeStyle(ac, v, prev.mode).links,
        second = mergeStyle(bc, v, next.mode).links
      const sa = a.screens[v] || a.base,
        sb = b.screens[v] || b.base
      if (sa.vars['--af-bg'] !== sb.vars['--af-bg'] || sa.id !== sb.id || sa.legacy !== sb.legacy)
        return true
      const before = new Map(ac.colors.map((x) => [x.id, x.hex + x.alpha]))
      const after = new Map(bc.colors.map((x) => [x.id, x.hex + x.alpha]))
      let changed = false
      for (const k of new Set([...Object.keys(first), ...Object.keys(second)])) {
        const group = slotGroup(k)
        if (before.get(first[k]) !== after.get(second[k]) && (!uses[group] || uses[group].includes(v))) {
          seenGroups.add(group)
          changed = true
        }
      }
      return changed
    }
    if (['logo', 'banner', 'card'].includes(key))
      return JSON.stringify(prev[key]) !== JSON.stringify(next[key])
    return JSON.stringify(relevant(a, key, v)) !== JSON.stringify(relevant(b, key, v))
  })
  if (!slot && seenGroups.size === 1) scenario = sampleFor[[...seenGroups][0]] || scenario
  const preferred = {
    table: 'Students',
    Tables: 'Students',
    Error: 'Error',
    logo: 'Sign in',
    banner: 'Sign in',
    Scanner: 'Scanner',
    Forms: 'Students',
  }[what]
  const target =
    screen ||
    (list.includes(preferred) ? preferred : null) ||
    (scenario !== 'Normal' && list.includes(scenes[scenario]) ? scenes[scenario] : null) ||
    (list.includes('Overview') ? 'Overview' : list[0]) ||
    possible[0]
  return {
    list,
    view: target,
    scenario:
      scenario !== 'Normal' &&
      scenes[scenario] !== target &&
      !(
        sections.includes(target) &&
        ['Student form', 'Buttons', 'Notification', 'Successful export', 'Invalid QR'].includes(scenario)
      )
        ? 'Normal'
        : scenario,
    key: what,
  }
}
