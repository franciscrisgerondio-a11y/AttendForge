import { check } from './model.js'
export function validWindow(w) {
  check(
    w &&
      typeof w === 'object' &&
      ['inStart', 'inEnd', 'outStart', 'outEnd'].every(
        (k) => typeof w[k] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(w[k]),
      ) &&
      typeof w.checkout === 'boolean' &&
      ['Block', 'Warn'].includes(w.mode),
    'Complete the time ranges.',
  )
  check(
    w.inStart <= w.inEnd && (!w.checkout || (w.outStart <= w.outEnd && w.outStart >= w.inEnd)),
    'Check the order of sign-in and sign-out times.',
  )
  return {
    inStart: w.inStart,
    inEnd: w.inEnd,
    outStart: w.outStart,
    outEnd: w.outEnd,
    mode: w.mode,
    checkout: w.checkout,
  }
}
export function windowWarning(w, time, out) {
  if (!w) return ''
  const [start, end] = out ? [w.outStart, w.outEnd] : [w.inStart, w.inEnd]
  const msg = 'Outside ' + (out ? 'sign-out' : 'sign-in') + ' hours · ' + start + ' – ' + end
  if (time >= start && time <= end) return ''
  check(w.mode === 'Warn', msg)
  return msg
}
export const sampleWindow = (pm = false) => ({
  inStart: pm ? '12:30' : '07:00',
  inEnd: pm ? '13:00' : '08:00',
  checkout: true,
  outStart: pm ? '16:30' : '11:30',
  outEnd: pm ? '17:30' : '12:30',
  mode: 'Block',
})
