import { chromium, firefox, webkit } from '@playwright/test'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const engine = process.argv[2] || 'chromium'
const script = (
  await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
import {sharedStore} from './src/shared-offline.js'
import {entries} from 'idb-keyval'
window.store=sharedStore;window.entries=entries`,
    },
    write: false,
    bundle: true,
  })
).outputFiles[0].text
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {},
)
try {
  const page = await browser.newPage()
  await page.route('http://localhost/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>Offline test</title>' }),
  )
  await page.goto('http://localhost/')
  await page.addScriptTag({ content: script })
  const result = await page.evaluate(async () => {
    const p = { id: 'original', slug: 'alias', zone: 'Asia/Manila', shared: true }
    const s = {
      uid: 'u',
      role: { id: 'owner', perm: ['scan', 'qr', 'records', 'offline', 'attributes'] },
      groups: ['Everyone'],
      students: [],
      sessions: [],
      revision: 'rev1',
    }
    let fail = false,
      loggedIn = true,
      last,
      delivery = [],
      mode = ''
    async function network(b, t) {
      if (fail) throw Object.assign(Error('net'), { network: true })
      if (b.action === 'profile') return p
      if (b.action === 'state') return s
      if (b.action === 'account') return { items: [p] }
      if (b.action === 'report') return { rows: [], revision: s.revision }
      if (mode === 'deny') throw Error('restricted')
      delivery.push([t, structuredClone(b)])
      if (mode === 'review') return { review: true }
      if (mode === 'drop') {
        fail = true
        throw Object.assign(Error('lost ack'), { network: true })
      }
      return {}
    }
    const api = (user = 'u', route = 'alias') =>
      window.store(
        user,
        route,
        network,
        () => loggedIn,
        (v) => (last = v),
      )
    const expect = (ok, msg) => {
      if (!ok) throw Error(msg)
    }
    const rejects = async (fn) => {
      try {
        await fn()
      } catch {
        return
      }
      throw Error('expected rejection')
    }
    const client = api()
    await client.call({ action: 'profile' })
    await client.call({ action: 'state' })
    mode = 'drop'
    await client.call({ action: 'import', rows: [{ id: 'A', g: 'Everyone', name: 'Alice' }] })
    const saved = await api().call({ action: 'state' })
    expect(
      last.count === 1 && saved.students[0].qr === delivery[0][1].rows[0].issued,
      'lost acknowledgement',
    )
    expect(!JSON.stringify(await window.entries()).includes('Alice'), 'unencrypted data')
    await rejects(() => api('other').call({ action: 'profile' }))
    loggedIn = false
    await rejects(() => client.resume())
    loggedIn = true
    fail = false
    mode = ''
    await api('u', null).resume()
    expect(delivery.length === 2 && delivery[0][1].change.key === delivery[1][1].change.key, 'receipt')
    delivery = []
    fail = true
    await client.call({ action: 'addGroup', name: 'Science' })
    await Promise.all(
      ['Alice', 'Ben'].map((name) =>
        api().call({ action: 'import', rows: [{ name, id: name, g: 'Science' }] }),
      ),
    )
    await client.call({ action: 'renameGroup', previous: 'Science', name: 'Lab' })
    const sid = (await client.call({ action: 'open', name: 'Class', g: 'Lab' })).sid
    await rejects(() => client.call({ action: 'manual', sid, value: 'unknown' }))
    await client.call({ action: 'manual', sid, value: 'Alice' })
    await rejects(() => client.call({ action: 'manual', sid, value: 'Alice' }))
    await rejects(() => client.call({ action: 'deleteTracker' }))
    const copy = await api().call({ action: 'state' })
    expect(
      copy.students.length === 2 && copy.students.every((x) => x.g === 'Lab') && last.count === 6,
      'concurrent changes',
    )
    const report = await client.call({ action: 'report', from: '2000', to: '2099' })
    expect(report.rows[0].status === 'Pending sync', 'pending reports')
    fail = false
    mode = 'deny'
    await client.resume()
    expect(last.error === 'restricted' && last.count === 6, 'denied changes retained')
    const blocked = await client.inspect()
    expect(blocked.pending.length === 6 && blocked.pending[0].error === 'restricted', 'conflict details')
    mode = ''
    await client.resume(null, true)
    const info = await client.inspect()
    expect(
      info.pending.length === 0 && info.history.length === 7 && info.history[0].result === 'Synced',
      'sync history',
    )
    expect((await api('other').inspect()).history.length === 0, 'history account isolation')
    expect(
      !last.count &&
        delivery.length === 6 &&
        delivery.every(([tid]) => tid === 'original') &&
        delivery[5][1].sid === sid,
      'ordered replay',
    )
    s.offlineDays = 7
    s.students = [{ id: '42', qr: 'pass', name: 'New', g: 'Everyone', active: 1 }]
    await client.call({ action: 'state' })
    fail = true
    delivery = []
    const now = Date.now
    for (let i = 1; i <= 2; i++) {
      Date.now = () => now() + i * 86400000
      const state = await client.call({ action: 'state' })
      const daily = state.sessions.find((x) => x.name === 'Daily check-in')
      expect(daily?.day && daily.id.includes(daily.day), 'missing daily session')
      await client.call({ action: 'scan', value: 'pass', sid: daily.id, event: crypto.randomUUID() })
    }
    Date.now = () => now() + 3 * 86400000
    mode = 'review'
    fail = false
    await client.resume(null, true)
    expect(
      delivery.length === 2 &&
        delivery.every(([, b]) => b.dailyGroup === 'Everyone' && !b.sid) &&
        delivery[0][1].change.day !== delivery[1][1].change.day,
      'date-specific queued attendance',
    )
    expect(
      (await client.inspect()).history[0].result === 'Awaiting owner review',
      'missing review receipt',
    )
    fail = true
    const latest = await client.call({ action: 'state' })
    fail = false
    await client.call({
      action: 'scan',
      sid: latest.sessions[0].id,
      value: 'pass',
      event: crypto.randomUUID(),
    })
    expect(
      delivery.at(-1)[1].dailyGroup === 'Everyone' && !delivery.at(-1)[1].sid,
      'connection recovered before first scan',
    )
    Date.now = now
    await client.clear()
    fail = true
    await rejects(() => api().call({ action: 'profile' }))
    return 'passed'
  })
  assert.equal(result, 'passed')
  console.log(
    engine,
    'lost reply, encrypted cache, identity isolation, offline group operations, concurrent registrations, manual attendance, reports, duplicate, denial and retry passed',
  )
} finally {
  await browser.close()
}
