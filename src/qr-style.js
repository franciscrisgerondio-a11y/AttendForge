import { themeRatio } from './model.js'
export const codeDefaults = {
  center: false,
  headerLogo: true,
  logoSize: 15,
  logoShape: 'Rounded',
  ink: '#111827',
  eyes: '#111827',
  paperColor: '#ffffff',
  pattern: 'Square',
}
export function codeSettings(card) {
  const v = { ...codeDefaults, ...card }
  if (
    typeof v.center !== 'boolean' ||
    typeof v.headerLogo !== 'boolean' ||
    !Number.isInteger(v.logoSize) ||
    v.logoSize < 5 ||
    v.logoSize > 40 ||
    !['Circle', 'Square', 'Rounded'].includes(v.logoShape) ||
    ![v.ink, v.eyes, v.paperColor].every((x) => typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x)) ||
    !['Square', 'Rounded', 'Dots'].includes(v.pattern)
  )
    return null
  const contrast = Math.min(themeRatio(v.ink), themeRatio(v.eyes)) / themeRatio(v.paperColor)
  return contrast >= 5 && themeRatio(v.paperColor) < 1.6 ? { ...v, contrast } : null
}
