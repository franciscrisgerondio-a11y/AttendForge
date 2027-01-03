import { get, set, del, update, createStore, entries } from 'idb-keyval'
import { check, id, initial } from './model.js'
import { seal, unseal } from './scanner.jsx'
import { applyPreset, checkTheme } from './theme-engine.js'
import { defaultStudio, snapshot } from './themes.js'
import { validateLog } from './quick-data.js'
const prefix = 'af-quick-index/'
const stores = new Map()
function store(uid) {
  if (!stores.has(uid)) stores.set(uid, createStore('af-quick-' + uid, 'data'))
  return stores.get(uid)
}
export function blank(seed = {}) {
  const p = applyPreset({ ...initial(), studio: defaultStudio() }, 'flat2')
  return {
    format: 'AttendForge-Quick-1',
    uid: seed.uid || id(),
    rev: 0,
    people: [],
    records: [],
    design: seed.design || snapshot({ ...p, brand: '#006b62', radius: 16 }),
    options: {
      title: 'My attendance',
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Manila',
      label: 'Members',
      policy: 'Once a day',
      unknown: 'Ask',
      columns: [],
      event: '',
      late: '',
      sound: false,
      vibrate: false,
      ...seed.options,
    },
  }
}
export function verify(data) {
  const d = validateLog(data)
  checkTheme({ ...initial(), ...d.design })
  check(
    d.options.sound === !!d.options.sound && d.options.vibrate === !!d.options.vibrate,
    'Invalid feedback settings.',
  )
  return { ...d, design: snapshot({ ...initial(), ...d.design }) }
}
export async function unlock(box, pass) {
  if (!box) return
  const data = box.lock ? await unseal(pass, box.lock) : box.data
  return verify(data)
}
export async function read(uid, backup = false) {
  const box = await get('tracker', store(uid))
  return backup ? box?.previous : box?.current
}
export async function write(doc, pass = '', standalone = false) {
  const next = { ...doc, rev: doc.rev + 1 }
  const current = pass ? { lock: await seal(pass, next), rev: next.rev } : { data: next, rev: next.rev }
  const day = new Date().toISOString().slice(0, 10)
  await update(
    'tracker',
    (box) => {
      check(
        !box?.removed && (box?.current?.rev || 0) === doc.rev,
        'This tracker changed in another tab. Reopen it before saving.',
      )
      const previous =
        box && !!box.current.lock === !!current.lock
          ? box.day !== day || !box.previous || box.previous.rev === 1 || doc.records.length === 0
            ? box.current
            : box.previous
          : undefined
      return { current, previous, day }
    },
    store(doc.uid),
  )
  if (!standalone) {
    const key = prefix + doc.uid
    const meta = {
      uid: doc.uid,
      title: pass ? 'Locked tracker' : doc.options.title,
      at: Date.now(),
      lock: !!pass,
    }
    try {
      await set(key, meta)
    } catch {
      if (!doc.rev) throw Error('Cannot create a tracker on this device. Check browser storage access.')
    }
  }
  return next
}
export const recent = async () =>
  (await entries())
    .filter(([k]) => String(k).startsWith(prefix))
    .map(([, v]) => v)
    .sort((a, b) => b.at - a.at)
export async function fromBackup(file, pass) {
  check(file && file.size <= 50000000, 'Choose a backup up to 50 MB.')
  const raw = JSON.parse(await file.text())
  const doc = verify(raw.encrypted ? await unseal(pass, raw.encrypted) : raw)
  return { ...doc, uid: id(), rev: 0 }
}

export async function removeLocal(doc) {
  await update(
    'tracker',
    (box) => {
      check(box?.current?.rev === doc.rev, 'This tracker changed in another tab. Reopen it first.')
      return { removed: true }
    },
    store(doc.uid),
  )
  await del(prefix + doc.uid)
}
