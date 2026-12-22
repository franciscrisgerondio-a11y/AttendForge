import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { drainQueue } from '../src/sync.js'
import { maintenance, anonymousStatus } from '../cloud/maintenance.js'

const start = Date.parse('2026-12-20T05:15:00Z'),
  day = 86400000
const sample = {
  project: 'example-project',
  endpoint: 'https://demo.example.org',
  origin: 'https://web.example.org',
  key: 'placeholder-status-key',
}
function monitor() {
  const out = [],
    triggers = [],
    properties = new Map()
  let now = start,
    available = true,
    issues = [],
    quota = 50,
    bad = false,
    held = false
  const ctx = vm.createContext({
    Date: { now: () => now },
    UrlFetchApp: {
      fetch(url, opts) {
        assert.equal(opts.followRedirects, false)
        if (url.startsWith(sample.origin)) {
          assert.deepEqual(Object.keys(opts.headers), [])
        } else {
          assert.equal(url, sample.endpoint + '/status')
          assert.equal(opts.headers.Authorization, 'Bearer ' + sample.key)
        }
        const body = url.endsWith('/status')
          ? { version: 1, issues }
          : { project: sample.project, release: 1 }
        return {
          getResponseCode: () => (available ? 200 : 503),
          getContentText: () =>
            bad ? 'broken' : url.endsWith('/') ? '<script src="app.js"></script>' : JSON.stringify(body),
        }
      },
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'admin@example.org' }) },
    ScriptApp: {
      getProjectTriggers: () => [...triggers],
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (f) => ({
        timeBased: () => ({
          everyMinutes: (n) => ({
            create: () => {
              assert.equal(n, 15)
              triggers.push({ getHandlerFunction: () => f })
            },
          }),
        }),
      }),
    },
    MailApp: {
      getRemainingDailyQuota: () => quota,
      sendEmail: (who, subject, body) => out.push({ who, subject, body }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => !held, releaseLock() {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => properties.get(k),
        setProperty: (k, v) => properties.set(k, v),
        deleteProperty: (k) => properties.delete(k),
      }),
    },
  })
  const code = readFileSync('cloud/monitor.gs', 'utf8').replace(
    /\/\*CONFIG\*\/\s*null/,
    JSON.stringify(sample),
  )
  vm.runInContext(code, ctx)
  return {
    ctx,
    out,
    triggers,
    properties,
    step: (n = 15) => {
      now += 60000 * n
      ctx.checkAttendForge()
    },
    fail: () => (available = false),
    recover: () => (available = true),
    problems: (s) => (issues = s),
    quota: (q) => (quota = q),
    invalid: () => (bad = true),
    busy: () => (held = true),
  }
}
test('independent mail monitor installs exactly one trigger and delays outage email until two failures', () => {
  const m = monitor()
  m.ctx.installMonitor()
  m.ctx.installMonitor()
  assert.equal(m.triggers.length, 1)
  assert.match(m.out[0].body, /first check passed/)
  m.out.length = 0
  m.fail()
  m.step()
  assert.equal(m.out.length, 0)
  m.step()
  assert.match(m.out[0].subject, /Check required/)
  m.step(359)
  assert.equal(m.out.length, 1)
  m.step(1)
  assert.equal(m.out.length, 2)
  m.recover()
  m.step()
  m.step()
  assert.equal(m.out.length, 3)
  assert.match(m.out[2].subject, /Recovered/)
  assert.ok(m.out.every((x) => x.who === 'admin@example.org'))
  assert.ok(!JSON.stringify(m.out).includes(sample.key))
  m.ctx.removeMonitor()
  assert.equal(m.triggers.length, 0)
  assert.equal(m.properties.size, 0)
})
test('monitor limits messages to known problem classes, retries exhausted mail quota and honors its lock', () => {
  const m = monitor()
  m.problems(['scheduler', 'private-error-content'])
  m.step()
  m.quota(0)
  assert.throws(() => m.step(), /mail quota/)
  m.quota(1)
  m.step()
  assert.match(m.out[0].body, /scheduler/)
  assert.ok(!m.out[0].body.includes('private-error'))
  m.busy()
  m.step(380)
  assert.equal(m.out.length, 1)
  const f = monitor()
  f.invalid()
  f.step()
  f.step()
  assert.equal(f.out.length, 1)
})
test('external status cannot make a stale heartbeat current and reports no private information', () => {
  const config = { maintenance: true }
  const pulse = {
    at: start,
    alerts: ['Google token exchange', 'Recovery point', 'Quota · writes', 'unexpected private details'],
  }
  assert.deepEqual(anonymousStatus(config, pulse, start + 46 * 60000), {
    version: 1,
    issues: ['scheduler', 'identity', 'backup', 'quota', 'maintenance'],
  })
  assert.deepEqual(anonymousStatus(config, null, start).issues, ['scheduler'])
  assert.deepEqual(anonymousStatus({}, null, start).issues, [])
  assert.deepEqual(anonymousStatus(config, { at: start, alerts: [] }, start).issues, [])
})
function probes() {
  const events = [],
    httpCalls = [],
    config = {
      PROJECT: 'demo',
      ORIGIN: 'https://demo.invalid',
      MAINT_REFRESH: 'fixture',
      MAINT_SUB: 'account',
      OAUTH_SECRET: 'sample',
      CLIENT_ID: 'web-client',
      INTERVAL: 30,
    }
  let granted = true
  const db = {
    observe: (kind, status, t) => events.push({ kind, status, t }),
    latest: (kind) => events.filter((x) => x.kind === kind && x.status === 'OK').at(-1)?.t || 0,
    lastAttempt: (kind) => events.filter((x) => x.kind === kind).at(-1)?.t || 0,
  }
  const http = async (url, init) => {
    httpCalls.push(url)
    if (url.endsWith('/token')) {
      assert.equal(init.body.get('client_id'), config.CLIENT_ID)
      if (!granted) return new Response('revoked', { status: 400 })
    }
    return Response.json({
      project: config.PROJECT,
      issuer: 'https://accounts.google.com',
      access_token: 'fixture',
      sub: 'account',
    })
  }
  return {
    events,
    run: (t) => maintenance(config, db, t, http),
    grant: (g) => (granted = g),
    calls: (s) => httpCalls.filter((url) => url.endsWith(s)).length,
  }
}
test('simulated 191 days with zero student traffic, including missed UTC midnights', async () => {
  const monitor = probes()
  for (let i = 0; i <= 190; i++) {
    await monitor.run(start + i * day)
    await monitor.run(start + i * day + 900000)
  }
  assert.equal(monitor.calls('/token'), 7)
  assert.equal(monitor.calls('/userinfo'), 7)
  assert.equal(monitor.calls('openid-configuration'), 191)
  assert.equal(monitor.calls('health.json'), 382)
})
test('revocation holds an alert through retry cooldown and recovers on a later grant', async () => {
  const m = probes()
  m.grant(false)
  assert.deepEqual(await m.run(start), ['Google token exchange'])
  assert.deepEqual(await m.run(start + 5 * 3600000), ['Google token exchange'])
  assert.equal(m.calls('/token'), 1)
  m.grant(true)
  assert.deepEqual(await m.run(start + 6 * 3600000), [])
  assert.equal(m.calls('/token'), 2)
})
const items = Array.from({ length: 72 }, (_, i) => ({
  event: crypto.randomUUID(),
  device: start + i,
  value: 'card' + i,
  out: false,
}))
test('offline recovery saves progress every 25 entries and preserves the receipt for an uncertain delivery', async () => {
  const store = [],
    accepted = new Set()
  const send = async (b) => {
    accepted.add(b.event)
    if (accepted.size === 31) throw Error('disconnected after write')
  }
  const count = await drainQueue({ q: items, s: { id: 'session' } }, send, (box) => store.push(box))
  assert.equal(count, 42)
  assert.equal(store[0].q.length, 47)
  assert.equal(store.at(-1).q[0].event, items[30].event)
  const left = await drainQueue(
    store.at(-1),
    async (b) => accepted.add(b.event),
    (box) => store.push(box),
  )
  assert.equal(accepted.size, 72)
  assert.equal(left, 0)
})
test('a rejected arrival blocks its dependent departure and permits other students to sync', async () => {
  let pending
  const box = {
    s: { id: 'example' },
    q: [items[0], { ...items[0], event: crypto.randomUUID(), out: true }, items[1]],
  }
  const sent = []
  await drainQueue(
    box,
    (b) => {
      sent.push(b.value)
      if (b.value === 'card0') throw Object.assign(Error('Expired credential'), { rejected: true })
    },
    (b) => (pending = b),
  )
  assert.deepEqual(sent, ['card0', 'card1'])
  assert.equal(pending.q.length, 2)
  let writes = 0
  await drainQueue(
    box,
    () => writes++,
    (b) => (pending = b),
    () => false,
  )
  assert.equal(pending.q.length, 3)
  assert.equal(writes, 0)
})

import { estimateUsage } from '../src/policy.js'
test('legacy drafts, checkout slots and session counts give a scan-only quota estimate', () => {
  assert.deepEqual(estimateUsage({ attendance: 500 }), {
    scans: 500,
    writes: 6000,
    high: false,
    exceeded: false,
  })
  assert.deepEqual(
    estimateUsage({ attendance: 1200, schedules: [{ checkout: true }], sessionsPerDay: 3 }),
    { scans: 7200, writes: 86400, high: true, exceeded: false },
  )
  assert.equal(
    estimateUsage({ attendance: 1200, checkout: true, sessionsPerDay: 4, warning: 100 }).exceeded,
    true,
  )
  assert.equal(
    estimateUsage({ attendance: 1200, checkout: true, sessionsPerDay: 1, warning: 25 }).high,
    true,
  )
  assert.equal(estimateUsage({ attendance: 500, sessionsPerDay: 0 }), null)
  assert.equal(estimateUsage({ attendance: 0.7 }), null)
})

test('credential checks fail closed on redirects without forwarding or logging credentials', async () => {
  const seen = [],
    events = []
  const env = {
    PROJECT: 'test',
    ORIGIN: 'https://service.invalid',
    CLIENT_ID: 'test-client',
    OAUTH_SECRET: 'test-secret',
    MAINT_SUB: 'test',
    MAINT_REFRESH: 'test-refresh',
  }
  const alerts = await maintenance(
    env,
    { latest: () => 0, lastAttempt: () => 0, observe: (kind, result) => events.push({ kind, result }) },
    start,
    async (url, options) => {
      seen.push([url, options.redirect])
      if (url.endsWith('/token'))
        return new Response(null, { status: 307, headers: { Location: 'https://example.org/redirect' } })
      return Response.json({ project: 'test', issuer: 'https://accounts.google.com' })
    },
  )
  assert.deepEqual(alerts, ['Google token exchange'])
  assert.ok(seen.every(([url, mode]) => mode === 'manual' && !url.includes('redirect')))
  assert.equal(seen.length, 3)
  assert.ok(!JSON.stringify(events).includes('test-secret'))
})
