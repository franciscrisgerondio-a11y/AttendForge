import { passSchema, passPortal } from '../cloud/pass-portal.js'
import { mailSchema, removeMailIdentity } from '../cloud/qr-mail.js'
import { maintenance } from '../cloud/maintenance.js'
import { DurableObject } from 'cloudflare:workers'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { run, schema, changeGroups } from '../cloud/engine.js'
import { tick, getValue, putValue } from '../cloud/operations.js'
import { check, validate, normalized, id, digest, clock } from '../src/model.js'
import { checkTheme, importDesign } from '../src/theme-engine.js'
import { snapshot } from '../src/themes.js'

const keys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const block = 25000000,
  pool = 4500000000
// Existing trackers retain their original allowance. Grow reservations on demand.
const budgets = { requests: 16000, reads: 1000000, writes: 20000 }
const writePool = 80000
const dayMs = 86400000
const light = new Set([
  'state',
  'liveRows',
  'profile',
  'usage',
  'dashboard',
  'revision',
  'audit',
  'report',
  'backupPage',
  'backup',
  'recoveryInfo',
  'prepare',
  'claimPass',
])
const reserveError =
  'Not enough shared capacity. Keep pending entries on this device. Check Usage before starting more work.'
const day = () => new Date().toISOString().slice(0, 10)
const hub = (env, key) => env.HUB.get(env.HUB.idFromName(key))
const index = (env) => hub(env, 'directory')
const fresh = (u) => check(u.fresh, 'Sign out and sign back in to confirm this action.')
const protect = (fn) => {
  try {
    return fn()
  } catch (e) {
    return {
      error: /SQL|constraint|undefined|not a function|cannot read|stack|TypeError/i.test(e.message)
        ? 'Check inputs or conflicting changes.'
        : e.message.slice(0, 220),
    }
  }
}
export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.reads = this.writes = 0
    this.q = (sql, ...args) => {
      const cursor = ctx.storage.sql.exec(sql, ...args)
      const data = Array.from(cursor)
      this.reads += cursor.rowsRead
      this.writes += cursor.rowsWritten
      return data
    }
    this.q.revision = () => this.revision()
    this.q.recentLogs = () => this.recentLogs()
    this.q.archiveLog = (b, i) => this.archiveLog(b, i)
    this.q.redact = (student) => this.cleanLog(null, student)
    this.q.expireLog = (before) => this.cleanLog(before)
    this.get = (k) => (k === 'revision' ? this.revision() : getValue(this.q, k))
    this.set = (k, v) => putValue(this.q, k, v)
    this.one = (...args) => this.q(...args)[0]
  }
  // A short coalescing window is used only for portal requests. Recheck
  // access at commit, and never resolve a pass before its page is durable.
  claim(u, b, bytes, allowance, date) {
    return new Promise((resolve, reject) => {
      if (!this.waiting) {
        const batch = (this.waiting = [])
        setTimeout(() => this.commitClaims(batch), 25)
      }
      this.waiting.push({ u, b, bytes, allowance, date, resolve, reject })
      if (this.waiting.length === 64) this.commitClaims(this.waiting)
    })
  }
  claims() {
    if (!this.claimIndex) {
      const map = new Map()
      let seq = 0
      for (;;) {
        const pages = this.q('SELECT seq,items FROM claim_pages WHERE seq>? ORDER BY seq LIMIT 64', seq)
        for (const page of pages) {
          seq = page.seq
          for (const [stamp, t] of JSON.parse(page.items)) map.set(stamp, t)
        }
        if (pages.length < 64) break
      }
      this.claimIndex = map
    }
    return this.claimIndex
  }
  commitClaims(batch) {
    if (this.waiting !== batch) return
    this.waiting = null
    try {
      this.init()
      const added = new Map()
      const results = this.ctx.storage.transactionSync(() => {
        const p = this.get('configuration')
        const enabled = p && !this.get('deleted') && !this.get('paused')
        const index = this.claims()
        const results = batch.map(({ u, b }) =>
          protect(() => {
            check(enabled, 'Tracker unpublished.')
            check(!b.change, 'Invalid shared change.')
            return {
              data: passPortal(this.q, p, u, false, b, Date.now(), (stamp, t) => {
                if (!index.has(stamp) && !added.has(stamp)) added.set(stamp, t)
              }),
            }
          }),
        )
        if (added.size) {
          const need = this.current().writes + this.writes + 1 + (this.previous ? 2 : 0)
          if (need > budgets.writes)
            return batch.map((_, i) =>
              results[i].error ? results[i] : { error: 'Daily write budget reached. Check Usage.' },
            )
          if (!batch.some((x) => x.date === day() && x.allowance >= need))
            return batch.map((_, i) =>
              results[i].error ? results[i] : { requested: need, date: day() },
            )
          const last = this.one('SELECT seq,items FROM claim_pages ORDER BY seq DESC LIMIT 1')
          const items = last ? JSON.parse(last.items) : []
          if (last && items.length + added.size <= 128)
            this.q(
              'UPDATE claim_pages SET items=?,meter=? WHERE seq=?',
              JSON.stringify([...items, ...added]),
              this.pageMeter(batch.length),
              last.seq,
            )
          else
            this.q(
              'INSERT INTO claim_pages(items,meter) VALUES(?,?)',
              JSON.stringify([...added]),
              this.pageMeter(batch.length),
            )
        }
        return results
      })
      if (results.some((r) => r.data)) for (const [stamp, t] of added) this.claimIndex.set(stamp, t)
      this.usage(batch.length)
      for (let i = 0; i < batch.length; i++) {
        batch[i].resolve(results[i])
      }
    } catch (e) {
      for (const entry of batch) entry.reject(e)
    }
  }
  // The base revision changes on ordinary edits. A journal head supersedes
  // only its own base, so neither restarts nor old pages resurrect a revision.
  revision() {
    const base = getValue(this.q, 'revision')
    const last = this.one('SELECT base,token FROM activity ORDER BY seq DESC LIMIT 1')
    return last && last.base === base ? last.token : base
  }
  // One durable page update carries the log, replay receipt and new revision.
  // Receipts never enter the user-visible log or the portable archive.
  appendActivity(change) {
    const last = this.one('SELECT seq,logs,keys FROM activity ORDER BY seq DESC LIMIT 1')
    let logs = last ? JSON.parse(last.logs) : [],
      keys = last ? JSON.parse(last.keys) : []
    const fresh =
      !last ||
      logs.length >= 32 ||
      last.keys.length > 32000 ||
      Math.floor(logs[0].t / dayMs) !== Math.floor(change.log.t / dayMs)
    if (fresh) {
      logs = []
      keys = []
    }
    logs.push(change.log)
    if (change.receipt) keys.push(change.receipt)
    const args = [
      getValue(this.q, 'revision'),
      id(),
      change.log.t,
      JSON.stringify(logs),
      JSON.stringify(keys),
      this.pageMeter(),
    ]
    if (fresh) this.q('INSERT INTO activity(base,token,t,logs,keys,meter) VALUES(?,?,?,?,?,?)', ...args)
    else
      this.q(
        'UPDATE activity SET base=?,token=?,t=?,logs=?,keys=?,meter=? WHERE seq=?',
        ...args,
        last.seq,
      )
  }
  // This index is disposable. Rebuild from committed pages after eviction.
  replay(key, scan) {
    const now = Date.now()
    if (!this.receiptMap || this.receiptDay !== day()) {
      const map = new Map()
      let end = Number.MAX_SAFE_INTEGER
      for (;;) {
        const pages = this.q(
          'SELECT seq,t,keys FROM activity WHERE seq<? ORDER BY seq DESC LIMIT 64',
          end,
        )
        for (const row of pages) {
          for (const r of JSON.parse(row.keys)) {
            const k = (r.action ? 'op' : 'scan') + r.key
            if (!map.has(k) && r.stamp >= now - (r.action ? 30 : 8) * dayMs) map.set(k, r)
          }
        }
        if (pages.length < 64 || pages.at(-1).t < now - 31 * dayMs) break
        end = pages.at(-1).seq
      }
      this.receiptMap = map
      this.receiptDay = day()
    }
    const hit = this.receiptMap.get((scan ? 'scan' : 'op') + key)
    if (hit && hit.stamp >= now - (scan ? 8 : 30) * dayMs) return hit
  }
  recentLogs() {
    const out = []
    for (const row of this.q('SELECT logs FROM activity ORDER BY seq DESC LIMIT 150')) {
      out.push(...JSON.parse(row.logs).reverse())
      if (out.length >= 150) break
    }
    return out.slice(0, 150)
  }
  archiveLog(b, i) {
    const pages = this.q('SELECT seq,logs FROM activity WHERE seq>? ORDER BY seq LIMIT 8', b.cursor || 0)
    const rows = pages.slice(0, 7).flatMap((x) => JSON.parse(x.logs))
    return {
      table: 'audit',
      rows,
      next: pages.length > 7 ? { table: i, journal: true, cursor: pages[6].seq } : { table: i + 1 },
    }
  }
  cleanLog(before, student) {
    let seq = 0
    for (;;) {
      const pages = this.q('SELECT seq,t,logs FROM activity WHERE seq>? ORDER BY seq LIMIT 32', seq)
      for (const page of pages) {
        seq = page.seq
        if (before && page.t < before) {
          this.q('DELETE FROM activity WHERE seq=?', seq)
          continue
        }
        const rows = JSON.parse(page.logs)
        if (before && rows[0].t >= before) return
        if (student)
          for (const r of rows) {
            if (
              ['manual', 'scan'].includes(r.action) &&
              r.detail.startsWith(' · ' + student + ' · ', 36)
            )
              r.detail = 'Removed student'
          }
        const logs = JSON.stringify(rows.filter((r) => !before || r.t >= before))
        if (logs !== page.logs) this.q('UPDATE activity SET logs=? WHERE seq=?', logs, seq)
      }
      if (pages.length < 32) break
    }
  }
  observe(kind, status, at) {
    this.init()
    this.q('INSERT INTO monitor VALUES(?,?,?)', at, kind, status)
    this.q('DELETE FROM monitor WHERE t<?', at - 90 * 86400000)
    this.usage()
  }
  latest(kind) {
    this.init()
    return this.one("SELECT MAX(t) t FROM monitor WHERE kind=? AND status='OK'", kind)?.t || 0
  }
  lastAttempt(kind) {
    this.init()
    return this.one('SELECT MAX(t) t FROM monitor WHERE kind=?', kind)?.t || 0
  }
  // Optional account metrics. The directory serializes concurrent readers
  // without persisting provider responses or credentials to tracker storage.
  async accountUsage(tid) {
    await this.provider()
    const { objects, ...report } = this.providerData
    const tracker = objects?.get(this.env.HUB.idFromName(tid).toString().toLowerCase()) || null
    return {
      ...report,
      tracker,
      directory: {
        since: this.directorySince,
        reads: this.reads,
        writes: this.writes,
        admissions: this.admissions || 0,
        routes: this.routes || 0,
      },
    }
  }
  async provider() {
    const { HEALTH_ACCOUNT: account, HEALTH_TOKEN: token } = this.env
    if (!token || !/^[a-f0-9]{32}$/i.test(account || '')) return { unavailable: true }
    const now = Date.now()
    if (this.providerFlight) return this.providerFlight
    if (this.providerAt && now - this.providerAt < 3600000) return this.providerData
    this.providerAt = now
    const query = async (dataset, aggregate, field) => {
      // A field rejected by the current schema or plan stays unavailable.
      const midnight = Date.parse(day())
      const range = (start, end) =>
        dataset +
        '(filter:{datetime_geq:"' +
        new Date(start).toISOString() +
        '",datetime_lt:"' +
        new Date(end).toISOString() +
        '"},limit:1){' +
        aggregate +
        '{' +
        field +
        '}}'
      const query =
        '{viewer{accounts(filter:{accountTag:"' +
        account +
        '"}){today:' +
        range(midnight, now) +
        ' yesterday:' +
        range(midnight - dayMs, midnight) +
        '}}}'
      try {
        const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query }),
        })
        if (!response.ok) return [null, null]
        const result = await response.json()
        if (result.errors?.length) return [null, null]
        return ['today', 'yesterday'].map((period) => {
          const n = result.data?.viewer?.accounts?.[0]?.[period]?.[0]?.[aggregate]?.[field]
          return Number.isFinite(n) && n >= 0 ? n : null
        })
      } catch {
        return [null, null]
      }
    }
    this.providerFlight = Promise.all([
      query('durableObjectsInvocationsAdaptiveGroups', 'sum', 'requests'),
      query('durableObjectsStorageGroups', 'max', 'storedBytes'),
      query('durableObjectsStorageGroups', 'sum', 'rowsRead'),
      query('durableObjectsStorageGroups', 'sum', 'rowsWritten'),
    ])
      .then(([requests, bytes, reads, writes]) => {
        const metrics = { requests, bytes, reads, writes }
        const sample = { at: now, metrics }
        if (Object.values(metrics).every((pair) => pair.every((n) => n === null)))
          return (this.providerData = { ...this.providerData, unavailable: true })
        return (this.providerData = sample)
      })
      .finally(() => {
        this.providerFlight = null
      })
    return this.providerFlight
  }
  directory() {
    if (this.directoryReady) return
    this.directorySince = Date.now()
    this.q(
      'CREATE TABLE IF NOT EXISTS projects (tid TEXT PRIMARY KEY,creator TEXT, draft TEXT,created INTEGER,ready INTEGER, UNIQUE(creator,draft))',
    )
    this.q('CREATE TABLE IF NOT EXISTS aliases (slug TEXT PRIMARY KEY,tid TEXT UNIQUE)')
    this.q('CREATE TABLE IF NOT EXISTS launches (account TEXT,stamp INTEGER)')
    this.q('CREATE INDEX IF NOT EXISTS launches_by_account ON launches(account,stamp)')
    this.q('CREATE TABLE IF NOT EXISTS memberships (uid TEXT,tid TEXT,PRIMARY KEY(uid,tid))')
    this.q('CREATE TABLE IF NOT EXISTS indexed (tid TEXT PRIMARY KEY)')
    this.q('CREATE TABLE IF NOT EXISTS allotments(tid TEXT PRIMARY KEY, bytes INTEGER NOT NULL)')
    this.q('INSERT OR IGNORE INTO allotments SELECT tid,100000000 FROM projects')
    this.q('CREATE TABLE IF NOT EXISTS daily_grant(tid TEXT PRIMARY KEY,day TEXT,n INTEGER) WITHOUT ROWID')
    this.directoryReady = true
  }
  // One serialized high-water mark per tracker. Retries, device count and
  // Worker restarts cannot multiply a grant. Old dates expire at UTC midnight.
  grant(tid, date, need) {
    this.directory()
    if (date !== day() || !Number.isSafeInteger(need) || need < 1 || need > budgets.writes) return 0
    return this.ctx.storage.transactionSync(() => {
      const used = this.one(
        'SELECT coalesce(sum(n),0) n FROM daily_grant WHERE day=? AND tid<>?',
        date,
        tid,
      ).n
      const n = Math.min(writePool - used, Math.ceil(need / 1000) * 1000)
      if (n < need) return 0
      this.q(
        'INSERT INTO daily_grant VALUES(?,?,?) ON CONFLICT(tid) DO UPDATE SET day=excluded.day,n=excluded.n WHERE day<>excluded.day OR n<excluded.n',
        tid,
        date,
        n,
      )
      this.sharedWarning = { date, high: used + n >= writePool * 0.85 }
      return n
    })
  }
  capacity() {
    this.directory()
    const { reserved, n } = this.one('SELECT COALESCE(sum(bytes),0) reserved,count(*) n FROM allotments')
    return { reserved, pool, full: reserved + block > pool || n >= 40 }
  }
  expandSpace(tid, used) {
    this.directory()
    const current = this.one('SELECT bytes FROM allotments WHERE tid=?', tid)?.bytes
    if (!current || used < current - 5000000) return
    if (this.capacity().reserved + block <= pool)
      this.q('UPDATE allotments SET bytes=bytes+? WHERE tid=?', block, tid)
  }
  // Rate windows live in the singleton directory. Persistent reservations and daily
  // creation limits continue to apply after eviction. No raw IP addresses are stored.
  admit(uid, network, action, key) {
    this.directory()
    this.admissions = (this.admissions || 0) + 1
    const minute = Math.floor(Date.now() / 60000)
    if (this.minute !== minute) {
      this.hits = new Map()
      this.minute = minute
    }
    const hit = (k, max) => {
      const n = 1 + (this.hits.get(k) || 0)
      if (n > max) return false
      this.hits.set(k, n)
      return true
    }
    const lane =
      action === 'claimPass'
        ? 'portal'
        : ['scan', 'manual', 'participant'].includes(action)
          ? 'scan'
          : 'general'
    const peak = lane !== 'general'
    const rare = ['publish', 'list', 'account', 'invite', 'accept'].includes(action)
    if (
      !hit(lane, peak ? 6000 : 1500) ||
      !hit(lane + ':u:' + uid, lane === 'scan' ? 360 : lane === 'portal' ? 30 : 180) ||
      !hit(lane + ':ip:' + network, peak ? 4500 : 600) ||
      (rare &&
        (!hit(action + ':' + uid, action === 'publish' ? 8 : action === 'invite' ? 40 : 18) ||
          !hit(action + ':ip:' + network, ['accept', 'invite'].includes(action) ? 180 : 55)))
    )
      return { error: 'Too many requests. Wait a minute and retry with the same entry.' }
    if (action === 'publish') return { ok: true }
    if (action === 'list' || action === 'account') {
      const projects = this.q(
        'SELECT p.tid,a.slug FROM projects p LEFT JOIN aliases a ON p.tid=a.tid LEFT JOIN indexed i ON p.tid=i.tid WHERE p.ready=1 AND (i.tid IS NULL OR p.tid IN (SELECT tid FROM memberships WHERE uid=?)) ORDER BY p.created DESC',
        uid,
      )
      if (action === 'list') return { projects }
      return {
        projects,
        used: this.one('SELECT count(*) n FROM projects WHERE creator=?', uid).n,
        full: this.capacity().full,
      }
    }
    const date = day()
    const row = this.one(
      'SELECT p.tid,a.slug,r.bytes,(SELECT n FROM daily_grant WHERE tid=p.tid AND day=?) allowance FROM projects p JOIN allotments r ON r.tid=p.tid LEFT JOIN aliases a ON p.tid=a.tid WHERE p.ready=1 AND ' +
        (uuid.test(key) ? 'p.tid=?' : 'a.slug=?'),
      date,
      key,
    )
    if (row) this.routes = (this.routes || 0) + 1
    return row
      ? { ...row, date, sharedHigh: this.sharedWarning?.date === date && this.sharedWarning.high }
      : {}
  }
  syncMembers(tid, uids) {
    this.directory()
    if (!this.one('SELECT 1 FROM projects WHERE tid=? AND ready=1', tid)) return
    this.ctx.storage.transactionSync(() => {
      const actual = new Set(uids)
      for (const { uid } of this.q('SELECT uid FROM memberships WHERE tid=?', tid)) {
        if (!actual.delete(uid)) this.q('DELETE FROM memberships WHERE uid=? AND tid=?', uid, tid)
      }
      for (const uid of actual) this.q('INSERT OR IGNORE INTO memberships VALUES(?,?)', uid, tid)
      if (!this.one('SELECT 1 FROM indexed WHERE tid=?', tid))
        this.q('INSERT OR IGNORE INTO indexed VALUES(?)', tid)
    })
  }
  members() {
    this.init()
    return this.q('SELECT uid FROM staff').map((x) => x.uid)
  }
  reserve(uid, draft, slug, publicMode) {
    this.directory()
    return this.ctx.storage.transactionSync(() => {
      const now = Date.now()
      for (const { tid } of this.q('SELECT tid FROM projects WHERE ready=0 AND created<?', now - 3600000))
        this.finish(tid, false)
      const old = this.one(
        'SELECT p.tid,a.slug FROM projects p LEFT JOIN aliases a ON a.tid=p.tid WHERE creator=? AND draft=?',
        uid,
        draft,
      )
      if (old) return old
      if (slug && this.one('SELECT 1 FROM aliases WHERE slug=?', slug))
        return { error: 'That address is taken. Choose a different one.' }
      if (this.capacity().full)
        return { error: 'This service is full. Try local attendance or your own deployment.' }
      const limit = publicMode ? 3 : 5
      if (this.one('SELECT count(*) n FROM projects WHERE creator=?', uid).n >= limit)
        return { error: 'You have reached the ' + limit + ' tracker limit.' }
      this.q('DELETE FROM launches WHERE stamp<?', now - 86400000)
      if (
        this.one('SELECT count(*) n FROM launches WHERE account=?', uid).n >= 8 ||
        this.one('SELECT count(*) n FROM launches').n >= 80
      )
        return { error: 'Daily publishing limit reached. Try again tomorrow.' }
      const tid = id()
      this.q('INSERT INTO launches VALUES(?,?)', uid, now)
      this.q('INSERT INTO projects VALUES(?,?,?,?,0)', tid, uid, draft, now)
      this.q('INSERT INTO allotments VALUES(?,?)', tid, block)
      if (slug) this.q('INSERT INTO aliases VALUES(?,?)', slug, tid)
      return { tid, slug }
    })
  }
  finish(tid, ok) {
    this.directory()
    if (ok) this.q('UPDATE projects SET ready=1 WHERE tid=? AND ready=0', tid)
    else {
      for (const table of ['aliases', 'allotments', 'memberships', 'indexed', 'projects'])
        this.q('DELETE FROM ' + table + ' WHERE tid=?', tid)
    }
  }
  discardPending(tid) {
    this.directory()
    if (this.one('SELECT 1 FROM projects WHERE tid=? AND ready=0', tid)) this.finish(tid, false)
  }
  publishedPortal(id) {
    this.directory()
    return !!this.one('SELECT tid FROM projects WHERE ready=1 AND tid=?', id)
  }
  portalAppearance(key) {
    this.init()
    if (
      !key ||
      this.get('passPortal')?.key !== key ||
      this.get('deleted') ||
      this.get('paused') ||
      !this.get('owner')
    )
      return null
    const p = this.get('configuration')
    if (!p) return null
    const { card, ...style } = snapshot(p)
    return { ...style, title: p.title }
  }
  all() {
    this.directory()
    return this.q('SELECT tid FROM projects WHERE ready=1').map((x) => x.tid)
  }
  init(inspection = false) {
    if (this.initialized) return
    // Inspect a deployed tracker without even running the schema migration.
    // The first normal operation can upgrade a legacy database atomically.
    if (inspection && this.one("SELECT 1 FROM sqlite_master WHERE name='usage'")) {
      const version = this.get('meter47')
      this.oldMeter = version == null
      this.legacyThrough = version ?? (this.one('SELECT max(day) d FROM usage').d || '')
      return
    }
    this.oldMeter = false
    this.q('CREATE TABLE IF NOT EXISTS claim_pages(seq INTEGER PRIMARY KEY,items TEXT)')
    this.q(
      'CREATE TABLE IF NOT EXISTS activity(seq INTEGER PRIMARY KEY,base TEXT,token TEXT,t INTEGER,logs TEXT,keys TEXT)',
    )
    this.compact = !this.one(
      "SELECT 1 FROM sqlite_master WHERE name='marks' AND sql NOT LIKE '%WITHOUT ROWID%'",
    )
    for (const sql of [...schema, ...mailSchema, ...passSchema]) {
      if (/CREATE INDEX IF NOT EXISTS (auditDate|receiptTime|studentGroup) /.test(sql)) continue
      // No backup cursor uses these tables. Keep legacy data and primary keys intact.
      this.q(
        sql +
          (/CREATE TABLE IF NOT EXISTS (receipts|qr_contacts|pass_access|students|enrollments|profiles|marks)\(/.test(
            sql,
          )
            ? ' WITHOUT ROWID'
            : ''),
      )
    }
    if (!this.get('capacity45')) {
      for (const name of ['auditDate', 'receiptTime', 'studentGroup']) this.q('DROP INDEX IF EXISTS ' + name)
      this.set('capacity45', true)
    }
    this.q(
      'CREATE TABLE IF NOT EXISTS devices (device TEXT PRIMARY KEY, ref TEXT UNIQUE, uid TEXT, label TEXT, seen INTEGER, revoked INTEGER)',
    )
    this.q('CREATE TABLE IF NOT EXISTS revocations (uid TEXT PRIMARY KEY, stamp INTEGER)')
    this.q('CREATE TABLE IF NOT EXISTS spaceSamples(day TEXT PRIMARY KEY,bytes INTEGER)')
    this.legacyThrough = this.get('meter47')
    if (this.legacyThrough == null) {
      this.legacyThrough = this.one('SELECT max(day) d FROM usage').d || ''
      this.ctx.storage.transactionSync(() => {
        for (const table of ['activity', 'claim_pages']) {
          if (!this.q('PRAGMA table_info(' + table + ')').some((x) => x.name === 'meter'))
            this.q('ALTER TABLE ' + table + ' ADD COLUMN meter TEXT')
        }
        this.set('meter47', this.legacyThrough)
        this.usage(0)
      })
    }
    this.initialized = true
  }
  // Only completed SQL work enters the meter. Daily directory grants stay
  // independent. The newest of the three durable snapshots wins after eviction.
  current() {
    const date = day()
    if (this.totals?.day !== date) {
      const last = this.totals
      const saved = this.one('SELECT * FROM usage ORDER BY day DESC LIMIT 1')
      const heads = this.oldMeter
        ? []
        : ['activity', 'claim_pages'].map((table) => {
            const row = this.one('SELECT meter FROM ' + table + ' ORDER BY seq DESC LIMIT 1')
            return row?.meter && JSON.parse(row.meter)
          })
      const newest = [last, saved, ...heads]
        .filter((x) => x && x.day <= date)
        .sort((a, b) => b.day.localeCompare(a.day) || b.writes - a.writes || b.requests - a.requests)[0]
      this.previous =
        newest &&
        newest.day < date &&
        (!saved ||
          newest.day !== saved.day ||
          newest.writes > saved.writes ||
          newest.requests > saved.requests)
          ? newest
          : null
      this.totals = newest?.day === date ? newest : { day: date, requests: 0, reads: 0, writes: 0 }
      this.resumed = !last && newest?.day === date
      this.hasRow = saved?.day === date
    }
    return { ...this.totals, bytes: this.ctx.storage.sql.databaseSize }
  }
  writeMeter(t) {
    this.q(
      'INSERT INTO usage VALUES(?,?,?,?) ON CONFLICT(day) DO UPDATE SET requests=excluded.requests,reads=excluded.reads,writes=excluded.writes',
      t.day,
      t.requests,
      t.reads,
      t.writes,
    )
  }
  // Roll history forward only with a mutation. A Health read must never
  // create a daily record, renew a reservation or touch the device.
  rollover() {
    if (this.previous) this.writeMeter(this.previous)
  }
  snapshot(requests = 1, extra = 0) {
    this.current()
    const t = this.totals
    return {
      day: t.day,
      requests: t.requests + requests,
      reads: t.reads + this.reads,
      writes: t.writes + this.writes + extra,
    }
  }
  // The unindexed page being saved costs one row. Include that write in
  // the same transaction as its replay receipt, without an extra upsert.
  pageMeter(requests = 1) {
    this.current()
    this.rollover()
    const t = this.snapshot(requests, 1)
    this.pageWrites = t.writes
    return JSON.stringify(t)
  }
  usage(requests = 1, readOnly = false) {
    let t = this.snapshot(requests)
    if (this.writes && !readOnly) {
      if (this.pageWrites !== t.writes) {
        if (!this.pageWrites) this.rollover()
        t = this.snapshot(requests, this.hasRow ? 1 : 2)
        this.writeMeter(t)
        this.hasRow = true
      }
      this.previous = null
    }
    this.pageWrites = 0
    this.totals = t
    this.reads = this.writes = 0
    return { ...t, bytes: this.ctx.storage.sql.databaseSize }
  }
  display(t) {
    return { ...t, legacy: t.day <= this.legacyThrough, resumed: this.resumed }
  }
  health(u, b, owner, p) {
    check(!this.get('paused'), 'Resume publishing to use this tracker.')
    if (!owner) {
      const role = this.one('SELECT role FROM staff WHERE uid=?', u.uid)?.role
      check(
        (this.get('roles') || p.roles).some((r) => r.enabled && r.id === role && r.perm.includes('health')),
        'This action is restricted.',
      )
    }
    const current = this.display(this.current())
    const data = { current, samples: [{ day: current.day, bytes: current.bytes }] }
    if (!b.summary) {
      const history = this.q('SELECT * FROM usage ORDER BY day DESC LIMIT 7')
      const byDay = new Map(history.map((row) => [row.day, row]))
      if (this.previous) byDay.set(this.previous.day, this.previous)
      byDay.set(current.day, this.totals)
      data.usage = [...byDay.values()]
        .sort((a, b) => b.day.localeCompare(a.day))
        .slice(0, 7)
        .map((x) => ({ ...x, legacy: x.day <= this.legacyThrough }))
      data.samples.unshift(...this.q('SELECT * FROM spaceSamples WHERE day<>? ORDER BY day', current.day))
    }
    return { data }
  }
  saveDesign(project) {
    const easy = project.studio?.easy
    this.set('bannerVideo', easy?.film || '')
    if (easy?.film) {
      const { film, ...rest } = easy
      project = { ...project, studio: { ...project.studio, easy: rest } }
    }
    this.set('configuration', project)
  }
  start(u, tid, body) {
    this.init()
    return protect(() =>
      this.ctx.storage.transactionSync(() => {
        fresh(u)
        check(!this.get('deleted'), 'Tracker deleted.')
        if (this.get('owner')) {
          check(this.get('owner') === u.uid, 'Contact the current owner.')
          return { data: { tid, existing: true } }
        }
        check(
          !body.seed ||
            (Array.isArray(body.seed.people) &&
              Array.isArray(body.seed.rows) &&
              (!body.seed.rows.length || body.seed.people.length)),
          'Invalid import data.',
        )
        const p = normalized({
          ...body.project,
          owner: u.email,
          id: tid,
          maintenance: false,
          autoBackup: false,
        })
        if (p.shared && body.seed) {
          const extra = body.seed.groups ?? []
          check(
            Array.isArray(extra) && extra.length <= 119 && body.seed.people.length <= 1000,
            'Check the group and participant limits.',
          )
          const names = [...new Set([...extra, ...body.seed.people.map((x) => x.group)].filter(Boolean))]
          check(
            names.every(
              (g) => typeof g === 'string' && !Object.hasOwn(Object.prototype, g) && !/[<>\x00-\x1f]/.test(g),
            ),
            'Invalid group name.',
          )
          p.groups = [...new Set(['Everyone', ...p.groups, ...names])]
          if (body.seed.defaultGroup && p.groups.includes(body.seed.defaultGroup))
            p.defaultGroup = body.seed.defaultGroup
          check(
            new Set(p.groups.map((x) => x.toLowerCase())).size === p.groups.length,
            'Use distinct group names.',
          )
        }
        validate(p)
        checkTheme(p)
        check(
          new TextEncoder().encode(JSON.stringify(p)).length <= 1600000,
          'Reduce your logo or banner size.',
        )
        this.saveDesign(p)
        run(this.q, p, u, { action: 'activate' }, true)
        if (body.seed?.people?.length) {
          check(p.shared, 'Import Quick data into a daily tracker.')
          run(this.q, p, u, { ...body.seed, action: 'quickMigration' })
        }
        this.usage()
        return { data: { tid } }
      }),
    )
  }
  summary(user, includeBrand = false) {
    const uid = user.uid
    this.init()
    if (this.get('deleted')) return { deleted: true }
    if (this.one('SELECT revoked FROM devices WHERE device=?', user.device)?.revoked) return {}
    const p = this.get('configuration')
    if (!p) return {}
    const owner = this.get('owner') === uid
    const member = this.one('SELECT role FROM staff WHERE uid=?', uid)
    return member &&
      (owner || (!this.get('paused') && this.get('roles').some((x) => x.id === member.role && x.enabled)))
      ? {
          tid: p.id,
          title: p.title,
          owner,
          paused: !!this.get('paused'),
          ...(includeBrand ? { brand: p.brand, logo: p.logo?.length <= 49152 ? p.logo : '' } : {}),
        }
      : {}
  }
  authorize(u, readOnly = false) {
    const owner = this.get('owner') === u.uid
    const member = this.one('SELECT role FROM staff WHERE uid=?', u.uid)
    check(
      member && (owner || this.get('roles').some((r) => r.enabled && r.id === member.role)),
      'This Google account has no active assignment.',
    )
    check(owner || !this.get('paused'), 'This tracker is unpublished.')
    const device = this.one('SELECT * FROM devices WHERE device=?', u.device)
    check(!device?.revoked, 'This device is revoked. Contact the owner.')
    if (!device) {
      fresh(u)
      check(
        (this.one('SELECT stamp FROM revocations WHERE uid=?', u.uid)?.stamp || 0) < u.authTime,
        'Sign in again on an authorized device.',
      )
      check(this.one('SELECT count(*) n FROM devices').n < 250, 'Device limit reached.')
      if (!readOnly)
        this.q('INSERT INTO devices VALUES(?,?,?,?,?,0)', u.device, id(), u.uid, u.label, Date.now())
    } else if (!readOnly && Date.now() - device.seen > 300000)
      this.q('UPDATE devices SET seen=? WHERE device=?', Date.now(), u.device)
    return owner
  }
  // Short-lived one-use tickets keep credentials out of WebSocket URLs and logs.
  // An evicted ticket just triggers a fresh authenticated subscription.
  watch(u) {
    this.init()
    return protect(() => {
      check(!this.get('deleted') && this.get('owner'), 'Tracker unavailable.')
      this.authorize(u)
      check(!this.get('paused'), 'This tracker is unpublished.')
      const now = Date.now()
      this.tickets ??= new Map()
      for (const [k, v] of this.tickets) if (v.until < now) this.tickets.delete(k)
      check(this.tickets.size < 300, 'Too many connections. Retry later.')
      this.usage()
      const ticket = id()
      this.tickets.set(ticket, { until: now + 30000, u })
      return { data: { ticket, revision: this.get('revision') } }
    })
  }
  fetch(req) {
    const key = req.headers.get('X-Ticket')
    const entry = this.tickets?.get(key)
    this.tickets?.delete(key)
    if (!entry || entry.until < Date.now() || this.get('paused') || this.get('deleted'))
      return fail('Reconnect.')
    try {
      this.authorize(entry.u, true)
    } catch {
      return fail('Reconnect.')
    }
    const sockets = this.ctx.getWebSockets()
    if (
      sockets.length >= 250 ||
      sockets.filter((s) => s.deserializeAttachment()?.uid === entry.u.uid).length >= 12
    )
      return fail('Connection limit.', 429)
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ uid: entry.u.uid, until: entry.u.until })
    server.send(this.get('revision') || 'ready')
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'Sec-WebSocket-Protocol': 'af1' },
    })
  }
  webSocketMessage(ws) {
    ws.close(1008, 'Receive only')
  }
  webSocketError(ws) {
    try {
      ws.close(1011, 'Reconnect')
    } catch {}
  }
  webSocketClose(ws) {
    try {
      ws.close(1000, 'Closed')
    } catch {}
  }
  notify(reset = false, scan = false) {
    const rev = reset ? null : (scan ? 'scan:' : '') + (this.get('revision') || 'ready')
    if (reset) this.tickets?.clear()
    for (const ws of this.ctx.getWebSockets()) {
      try {
        if (reset || ws.deserializeAttachment()?.until <= Date.now()) ws.close(4001, 'Recheck access')
        else ws.send(rev)
      } catch {}
    }
  }
  execute(u, b, bytes = block, allowance = 0, date = day()) {
    let requested = 0
    const changes = { journal: true, replay: (key) => this.replay(key, true) }
    const requireWrites = (n) => {
      if (n > budgets.writes)
        throw Error('Daily write budget would be exceeded. Keep pending scans and check Usage.')
      if (n > allowance || date !== day()) {
        requested = n
        throw Error(reserveError)
      }
    }
    const caps = { ...budgets, bytes }
    this.init(b.action === 'usage')
    const before = b.action === 'usage' ? null : this.get('revision')
    const q = this.q,
      one = this.one
    let accounted = false
    const beforeWrites = this.writes
    const measurement = this.totals?.day === day() ? this.totals.writes : null
    const result = protect(() =>
      this.ctx.storage.transactionSync(() => {
        const p = this.get('configuration')
        check(p && !this.get('deleted'), 'Tracker unavailable.')
        const a = b.action
        const now = Math.floor(Date.now() / 10000)
        if (this.window !== now) {
          this.window = now
          this.requests = new Map()
        }
        const n = 1 + (this.requests.get(u.uid) || 0)
        check(n <= 120, 'Too many requests. Wait ten seconds before retrying.')
        this.requests.set(u.uid, n)
        if (a === 'accept') {
          fresh(u)
          check(!this.get('paused'), 'Tracker unpublished.')
          run(q, p, u, b)
        }
        const owner = ['participant', 'claimPass'].includes(a) ? false : this.authorize(u, a === 'usage')
        if (a === 'usage') return this.health(u, b, owner, p)
        // The mutation and its acknowledgement commit together, even if the response is lost.
        const op = b.change
        if (op) {
          check(
            [
              'import',
              'edit',
              'archive',
              'rotate',
              'open',
              'close',
              'scan',
              'manual',
              'correct',
              'addGroup',
              'setDefaultGroup',
              'bulkRoster',
              'renameGroup',
              'deleteGroup',
              'design',
            ].includes(a) &&
              typeof op.key === 'string' &&
              uuid.test(op.key),
            'Invalid shared change.',
          )
          if (a !== 'scan') {
            q(
              'CREATE TABLE IF NOT EXISTS outbox_receipts(k TEXT PRIMARY KEY,uid TEXT,action TEXT,t INTEGER,result TEXT) WITHOUT ROWID',
            )
            const seen = this.replay(op.key, false) || one('SELECT * FROM outbox_receipts WHERE k=?', op.key)
            if (seen) {
              check(seen.uid === u.uid && seen.action === a, 'Change already used.')
              return { data: JSON.parse(seen.result) }
            }
          }
        }
        const last = op?.after ? this.get('offlineHead') : null
        const sameBase =
          op &&
          (op.base === this.get('revision') ||
            (last &&
              last.key === op.after &&
              last.uid === u.uid &&
              last.device === u.device &&
              last.base === op.base &&
              last.revision === this.get('revision')))
        if (op?.base && ['correct', 'deleteGroup', 'close'].includes(a))
          check(sameBase, 'Attendance changed on another device. Review before continuing.')
        const executeChange = () => {
          const total = this.current()
          const spare = caps.writes - total.writes
          if (
            (total.reads >= caps.reads || total.requests >= caps.requests) &&
            ['liveRows', 'report'].includes(a) &&
            !b.export
          )
            check(
              a === 'report',
              'Live updates paused. Check Usage and refresh the report when capacity returns.',
            )
          if (
            (spare < 3000 || total.reads > 850000 || total.requests > 13600) &&
            ['quickMigration', 'checkpoints', 'bulkRoster'].includes(a)
          )
            throw Error('Heavy changes paused. Finish attendance first and retry after the daily reset.')
          if (['quickMigration', 'checkpoints', 'bulkRoster'].includes(a) && owner) {
            const count = one('SELECT count(*) n FROM students WHERE active=1').n
            const date = clock(p.zone, Date.now()).date
            const planned = one('SELECT count(*) n FROM sessions WHERE day=?', date).n
            const pending = one(
              "SELECT count(*) n FROM marks m JOIN sessions s ON m.sid=s.id WHERE s.closed=0 AND s.day=? AND m.status='Pending'",
              date,
            ).n
            const due = one(
              'SELECT count(*) n FROM marks m JOIN sessions s ON m.sid=s.id WHERE s.closed=0 AND s.day=? AND s.checkout=1 AND m.arrival IS NOT NULL AND m.departure IS NULL',
              date,
            ).n
            changes.protect =
              Math.max(0, 2 - planned) * count * (this.compact ? 5 : 6) + pending * 4 + due * 2
          }
          if (a === 'import' && Array.isArray(b.rows) && owner) {
            const remaining = Number.isSafeInteger(b.remaining)
              ? Math.max(b.remaining, b.rows.length)
              : b.rows.length
            // Budget the whole CSV before the first chunk. A fresh 1,000-person
            // roster also reserves space for a daily session and both directions.
            const per = (this.compact ? 5 : 7) + (p.fields?.length || p.qrDays ? (this.compact ? 1 : 2) : 0)
            const cost = remaining * (per + 2) + Math.ceil(remaining / 100) * 8
            check(cost <= spare, 'Not enough capacity for this import. No rows in this batch were added.')
            requireWrites(Math.min(caps.writes, total.writes + cost + remaining * (p.checkout ? 10 : 6)))
          }
          if (a === 'open' && owner) {
            const n = one('SELECT count(*) n FROM students WHERE g=? AND active=1', b.g).n
            requireWrites(
              total.writes +
                40 +
                n * ((this.compact ? 1 : 2) + ((b.window?.checkout ?? p.checkout) ? 4 : 2)) +
                Math.ceil(n / 10),
            )
          }
          const admin = ['dashboard', 'pause', 'resume', 'deleteTracker', 'revoke', 'restoreDevice']
          if (![...admin, 'profile', 'backupPage', 'backup', 'accept'].includes(a)) {
            check(!this.get('paused'), 'Resume publishing to use this tracker.')
            check(
              light.has(a) ||
                ['scan', 'manual', 'participant', 'close', 'correct', 'restoreCancel'].includes(a) ||
                (total.bytes < caps.bytes && total.reads < caps.reads && total.requests < caps.requests),
              'Capacity reached. Keep pending scans and check Usage.',
            )
          }
          if (a === 'profile' || a === 'accept') {
            const film = this.get('bannerVideo')
            if (film && p.studio?.easy) p.studio.easy.film = film
            return {
              data: {
                ...snapshot(p),
                designVersion: this.get('designVersion') || 'initial',
                id: p.id,
                title: p.title,
                school: p.school,
                zone: p.zone,
                shared: p.shared,
                ...(owner ? { groups: p.groups } : {}),
                ownerLabel: p.ownerLabel,
                type: p.type,
                privacy: p.privacy,
                warning: p.warning,
                threshold: p.threshold,
                start: p.start,
                checkout: p.checkout,
                grace: p.grace,
                end: p.end,
                repeat: p.repeat,
                excused: p.excused,
                maintenance: false,
                interval: p.interval,
                autoBackup: false,
                owner,
                paused: !!this.get('paused'),
              },
            }
          }
          if (['addGroup', 'renameGroup', 'deleteGroup'].includes(a)) {
            check(owner, 'Owner access required.')
            const { next, removing, editing, old, name } = changeGroups(q, p, b, this.get('year') ?? p.year)
            if (editing && this.get('defaultGroup') === old) this.set('defaultGroup', name)
            validate(next)
            check(
              new TextEncoder().encode(JSON.stringify(next)).length <= 1600000,
              'Reduce your images first.',
            )
            this.set('configuration', next)
            this.set('revision', id())
            this.set('designVersion', op?.key || id())
            q(
              'INSERT INTO audit VALUES(?,?,?,?)',
              Date.now(),
              u.email,
              a,
              editing ? old + ' → ' + name : name,
            )
            return {
              data: {
                message: removing
                  ? 'Group deleted · people and records kept'
                  : editing
                    ? 'Group renamed · ' + name
                    : 'Group added · ' + name,
              },
            }
          }
          if (a === 'design') {
            check(owner, 'Owner access required.')
            check(
              b.version === (this.get('designVersion') || 'initial'),
              'Design changed on another device. Reopen the editor.',
            )
            const design = importDesign(b.theme, p)
            const updated = { ...p, ...design }
            validate(updated)
            check(new TextEncoder().encode(JSON.stringify(updated)).length <= 1600000, 'Reduce your images.')
            const version = op?.key || id()
            this.saveDesign(updated)
            this.set('designVersion', version)
            this.set('revision', id())
            q('INSERT INTO audit VALUES(?,?,?,?)', Date.now(), u.email, 'design', 'Updated appearance')
            return { data: { version } }
          }
          if (admin.includes(a)) {
            check(owner, 'Owner access required.')
            if (a === 'dashboard') {
              const devices = q(
                'SELECT ref,email,label,seen,revoked,device=? AS current FROM devices JOIN staff USING(uid) ORDER BY seen DESC',
                u.device,
              )
              return {
                data: {
                  devices,
                  usage: this.display(total),
                  caps,
                  identityCheck: !!this.env.MAINT_REFRESH,
                  paused: !!this.get('paused'),
                  last: this.get('heartbeat'),
                },
              }
            }
            fresh(u)
            if (a === 'deleteTracker') {
              check(
                (this.get('paused') || b.confirmId === p.id) && b.confirm === p.title,
                'Select the tracker and confirm its name first.',
              )
              for (const { name } of q(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'",
              )) {
                if (/^[a-z_]+$/i.test(name)) q('DELETE FROM "' + name + '"')
              }
              this.set('deleted', true)
              return { data: { deleted: true } }
            }
            if (a === 'revoke' || a === 'restoreDevice') {
              const target = one('SELECT * FROM devices WHERE ref=?', b.ref)
              check(target && target.device !== u.device, 'Choose a different device.')
              q('UPDATE devices SET revoked=? WHERE ref=?', a === 'revoke' ? 1 : 0, b.ref)
              if (a === 'revoke') q('INSERT OR REPLACE INTO revocations VALUES(?,?)', target.uid, Date.now())
            } else {
              this.set('paused', a === 'pause')
              if (a === 'pause') {
                q('DELETE FROM invites')
                this.set('transfer', null)
              }
            }
            this.set('revision', id())
            q('INSERT INTO audit VALUES(?,?,?,?)', Date.now(), u.email, a, b.ref || '')
            return { data: { ok: true } }
          }
          check(!['restorePoint', 'activate'].includes(a), 'Unavailable in managed mode.')
          if (a === 'invite')
            check(
              one('SELECT count(*) n FROM invites WHERE expires>?', Date.now()).n < 40,
              'Too many active invitations. Cancel an invitation first.',
            )
          if (a === 'managePass')
            return { data: passPortal(q, p, u, owner, b, Date.now(), null, this.claims()) }
          check(a !== 'qrMail', 'QR email batches have retired. Refresh to share the QR portal.')
          // Revision windows never leave this object. Re-run report permissions
          // and group scoping even when the client requests a single change.
          if (a === 'liveRows') {
            const history = this.changedRows || []
            const start = history.findIndex((x) => x.before === b.since)
            if (start < 0 || history.at(-1).after !== before) return { data: { reset: true } }
            const ids = [...new Set(history.slice(start).map((x) => x.seq))]
            return {
              data: run(q, p, u, { action: 'report', from: b.from, to: b.to }, false, Date.now(), true, {
                ids,
              }),
            }
          }
          const data = run(q, p, u, b, false, Date.now(), true, changes)
          if (a === 'anonymize') removeMailIdentity(q, b.id)
          if (a === 'state') {
            data.caps = caps
            data.monitoring = !!this.env.MAINT_REFRESH
            data.revision = this.get('revision')
            data.designVersion = this.get('designVersion') || 'initial'
          }
          if (a === 'remove') q('DELETE FROM devices WHERE uid=?', b.uid)
          return { data }
        }
        const result = executeChange()
        if (changes.log) {
          if (op && a !== 'scan')
            changes.receipt = {
              key: op.key,
              uid: u.uid,
              action: a,
              stamp: Date.now(),
              result: JSON.stringify(result.data),
            }
          this.appendActivity(changes)
        }
        if (op?.base && sameBase)
          this.set('offlineHead', {
            key: op.key,
            uid: u.uid,
            device: u.device,
            base: op.base,
            revision: this.get('revision'),
          })
        if (op && !changes.log && a !== 'scan' && !result.data?.unchanged)
          q(
            'INSERT INTO outbox_receipts VALUES(?,?,?,?,?)',
            op.key,
            u.uid,
            a,
            Date.now(),
            JSON.stringify(result.data),
          )
        if (
          this.writes &&
          ![
            'backupPage',
            'backup',
            'restoreCancel',
            'deleteTracker',
            'pause',
            'resume',
            'revoke',
            'restoreDevice',
            'restore',
            'restorePart',
            'dashboard',
            'usage',
            'profile',
            'revision',
            'audit',
            'report',
          ].includes(a)
        ) {
          requireWrites(
            this.current().writes +
              this.writes +
              (this.hasRow ? 1 : 2) +
              (this.previous && !this.pageWrites ? 2 : 0) +
              (changes.protect || 0),
          )
        }
        // Return a single owner-only roster delta after the replay receipt
        // has been written. Never cache credentials inside that receipt.
        if (a === 'import' && owner && b.rows.length === 1 && b.rosterBase === before) {
          const code = b.rows[0].id.trim()
          const member = one(
            `SELECT s.id,s.name,s.g,s.active,s.qr,p.expires,p.extra,
            coalesce(c.email,'') AS contactEmail,c.stamp AS mailStamp FROM students s
            LEFT JOIN profiles p ON p.student=s.id LEFT JOIN qr_contacts c ON c.student=s.id WHERE s.id=?`,
            code,
          )
          member.extra = JSON.parse(member.extra || '{}')
          result.data.added = {
            member,
            revision: this.get('revision'),
            base: before,
            year: this.get('year'),
            log: changes.log || one('SELECT * FROM audit ORDER BY rowid DESC LIMIT 1'),
          }
        }
        if (this.writes && !result.data?.deleted) {
          this.usage()
          accounted = true
        }
        return result
      }),
    )
    if (!result.data) {
      this.pageWrites = 0
      this.writes = beforeWrites
    }
    if (requested) {
      return { requested, date: day() }
    }
    if (result.data && changes.receipt) {
      const r = changes.receipt
      this.receiptMap?.set((r.action ? 'op' : 'scan') + r.key, r)
    }
    if (b.action !== 'usage' && result.data && !result.data.deleted && before !== this.get('revision')) {
      if (changes.seq && !result.data.review) {
        const history = (this.changedRows ??= [])
        if (history.at(-1)?.after !== before) history.length = 0
        history.push({ before, seq: changes.seq, after: this.get('revision') })
        if (history.length > 400) history.shift()
      } else this.changedRows = []
    }
    if (b.action !== 'usage' && result.data && (result.data.deleted || before !== this.get('revision')))
      this.notify(
        ['deleteTracker', 'pause', 'remove', 'revoke', 'roles', 'assign', 'takeOwnership'].includes(b.action),
        b.action === 'scan',
      )
    if (!result.data?.deleted) {
      const usage = accounted ? this.current() : this.usage(1, b.action === 'usage')
      if (usage.day !== this.sampleDay) {
        this.sampleDay = usage.day
        this.costs = []
      }
      if (
        measurement !== null &&
        result.data &&
        changes.log &&
        ['scan', 'manual'].includes(b.action) &&
        usage.writes > measurement &&
        !result.data.review
      ) {
        this.costs.push(usage.writes - measurement)
        if (this.costs.length > 100) this.costs.shift()
      }
      if (b.action === 'usage' && result.data) {
        // Include this authorized summary's own SQL reads and tracker operation.
        result.data.current = this.display(usage)
        result.data.caps = caps
        result.data.maintenance = this.maintenanceCost?.day === usage.day ? this.maintenanceCost : null
        result.data.scanSample = { count: this.costs.length, writes: this.costs.reduce((a, b) => a + b, 0) }
      }
      if (b.action !== 'usage' && usage.bytes >= bytes - 5000000) result.near = usage.bytes
    }
    return result
  }
  maintain(at, alerts = []) {
    this.init()
    const previousWriteCount = this.totals?.day === day() ? this.totals.writes : null
    const p = this.get('configuration')
    if (!p || this.get('deleted')) return false
    const before = this.get('revision')
    this.ctx.storage.transactionSync(() => {
      if (!this.get('paused')) tick(this.q, p, at)
      if (this.one("SELECT name FROM sqlite_master WHERE name='outbox_receipts'"))
        this.q('DELETE FROM outbox_receipts WHERE t<?', at - 30 * 86400000)
      this.q('DELETE FROM invites WHERE expires<?', at)
      this.q('DELETE FROM devices WHERE revoked=0 AND seen<?', at - 90 * 86400000)
      this.q('DELETE FROM usage WHERE day<?', new Date(at - 90 * 86400000).toISOString().slice(0, 10))
      if (!this.one('SELECT 1 FROM spaceSamples WHERE day=?', day())) {
        // Discard obsolete contact stamps without touching active claims.
        if (this.one('SELECT 1 FROM claim_pages LIMIT 1')) {
          const active = new Set(this.q('SELECT stamp FROM qr_contacts').map((x) => x.stamp))
          for (const row of this.q('SELECT seq,items FROM claim_pages')) {
            const old = JSON.parse(row.items),
              keep = old.filter(([stamp]) => active.has(stamp))
            if (!keep.length) this.q('DELETE FROM claim_pages WHERE seq=?', row.seq)
            else if (keep.length !== old.length)
              this.q('UPDATE claim_pages SET items=?,meter=? WHERE seq=?', JSON.stringify(keep), row.seq)
          }
          this.claimIndex = null
        }
        this.q('INSERT OR IGNORE INTO spaceSamples VALUES(?,?)', day(), this.ctx.storage.sql.databaseSize)
        this.q('DELETE FROM spaceSamples WHERE day<?', new Date(at - 30 * dayMs).toISOString().slice(0, 10))
      }
      this.set('heartbeat', { at, alerts })
      const previous = this.one(
        "SELECT status,t FROM monitor WHERE kind='Scheduled maintenance' ORDER BY rowid DESC LIMIT 1",
      )
      if (!previous || alerts.length || previous.status !== 'OK' || at - previous.t >= 3600000)
        this.q(
          'INSERT INTO monitor VALUES(?,?,?)',
          at,
          'Scheduled maintenance',
          alerts.length ? 'Check required' : 'OK',
        )
      if (!previous || at - previous.t >= 3600000) this.q('DELETE FROM monitor WHERE t<?', at - 30 * 86400000)
      const measured = this.usage()
      if (previousWriteCount !== null) {
        const old = this.maintenanceCost
        this.maintenanceCost = {
          day: measured.day,
          writes: (old?.day === measured.day ? old.writes : 0) + measured.writes - previousWriteCount,
        }
      }
    })
    if (before !== this.get('revision')) this.notify()
    return this.members()
  }
}

const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
const fail = (error, status = 403) => reply({ error }, status)
export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (
      req.method === 'GET' &&
      url.pathname === '/api' &&
      req.headers.get('Upgrade')?.toLowerCase() === 'websocket'
    ) {
      const tid = url.searchParams.get('live')
      const [protocol, ticket] = String(req.headers.get('Sec-WebSocket-Protocol')).split(/,\s*/)
      if (
        req.headers.get('Origin') !== url.origin ||
        !uuid.test(tid) ||
        protocol !== 'af1' ||
        !uuid.test(ticket)
      )
        return fail('Invalid subscription.')
      return hub(env, tid).fetch('https://internal/live', {
        headers: { Upgrade: 'websocket', 'X-Ticket': ticket },
      })
    }
    if (url.pathname !== '/api') return new Response(null, { status: 404 })
    if (
      req.method !== 'POST' ||
      req.headers.get('Origin') !== url.origin ||
      !req.headers.get('content-type')?.startsWith('application/json')
    )
      return fail('Invalid request.')
    // Public links expose only the published appearance. Pass credentials still require sign-in.
    if (req.headers.get('X-AF-Portal') === 'appearance') {
      const denied = () => fail('Portal unavailable.', 404)
      try {
        if (!req.body || +req.headers.get('Content-Length') > 512) return denied()
        const reader = req.body.getReader(),
          decoder = new TextDecoder()
        let body = '',
          size = 0
        for (;;) {
          const item = await reader.read()
          if (item.done) break
          if ((size += item.value.byteLength) > 512) {
            await reader.cancel()
            return denied()
          }
          body += decoder.decode(item.value, { stream: true })
        }
        const { tid, key } = JSON.parse(body + decoder.decode())
        if (
          typeof tid !== 'string' ||
          typeof key !== 'string' ||
          !uuid.test(tid) ||
          !uuid.test(key) ||
          !(await index(env).publishedPortal(tid))
        )
          return denied()
        const theme = await hub(env, tid).portalAppearance(key)
        return theme ? reply({ theme }) : denied()
      } catch {
        return denied()
      }
    }
    let u
    try {
      const { payload: p } = await jwtVerify(
        (req.headers.get('Authorization') || '').replace(/^Bearer /, ''),
        keys,
        {
          issuer: 'https://securetoken.google.com/' + env.PROJECT,
          audience: env.PROJECT,
          algorithms: ['RS256'],
          requiredClaims: ['exp', 'iat', 'auth_time', 'sub'],
        },
      )
      const now = Date.now() / 1000
      check(
        p.firebase?.sign_in_provider === 'google.com' &&
          p.email_verified === true &&
          p.sub &&
          p.sub.length <= 128 &&
          p.auth_time <= now &&
          p.iat <= now,
        'Sign in with Google.',
      )
      if (
        p.email?.toLowerCase() === env.MAINT_EMAIL ||
        p.firebase?.identities?.['google.com']?.includes(env.MAINT_SUB)
      )
        return fail('Maintenance accounts have no access.')
      u = {
        uid: p.sub,
        email: p.email.toLowerCase(),
        authTime: p.auth_time * 1000,
        until: p.exp * 1000,
        fresh: now - p.auth_time <= 300,
      }
    } catch {
      return fail('Sign in again with your verified Google account.', 401)
    }
    try {
      if (+req.headers.get('Content-Length') > 3500000) return fail('Reduce the upload size.', 413)
      if (!req.body) return fail('Missing request.', 400)
      let bytes = 0,
        raw = ''
      const reader = req.body.getReader(),
        decoder = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.byteLength
        if (bytes > 3500000) {
          await reader.cancel()
          return fail('Reduce the upload size.', 413)
        }
        raw += decoder.decode(value, { stream: true })
      }
      raw += decoder.decode()
      if (raw.length > 3500000) return fail('Reduce the upload size.', 413)
      let input
      try {
        input = JSON.parse(raw)
      } catch {
        return fail('Invalid JSON.', 400)
      }
      if (!input || typeof input !== 'object') return fail('Invalid request.', 400)
      const { action, tid: key, device, label, scannedAt, ...body } = input
      if ((action === 'scan' || (action === 'manual' && body.change)) && scannedAt !== undefined)
        body.device = scannedAt
      if (!uuid.test(device) || typeof action !== 'string') return fail('Invalid device or action.', 400)
      u.device = await digest(JSON.stringify([u.uid, device]))
      u.label = String(label || 'Web browser').slice(0, 60)
      const directory = index(env)
      const publicMode = env.CREATORS === '*'
      const allowed =
        publicMode ||
        String(env.CREATORS || '')
          .toLowerCase()
          .split(',')
          .map((x) => x.trim())
          .includes(u.email)
      const slugPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
      const validSlug = (v) =>
        typeof v === 'string' &&
        v.length >= 3 &&
        v.length <= 32 &&
        slugPattern.test(v) &&
        !['api', 'admin', 'shared', 'login', 'settings', 'help', 'local', 'support', 'attendforge'].includes(
          v,
        )
      if (
        !['publish', 'list', 'account'].includes(action) &&
        !(typeof key === 'string' && (uuid.test(key) || validSlug(key)))
      )
        return fail('Tracker unavailable.', 404)
      const network = await digest(day() + ':' + (req.headers.get('CF-Connecting-IP') || u.uid))
      const access = await directory.admit(u.uid, network, action, key)
      if (access.error) return fail(access.error, 429)
      const tid = access.tid
      if (action === 'invite' && String(body.email).trim().toLowerCase() === env.MAINT_EMAIL)
        return fail('Maintenance account reserved.')
      if (action === 'publish') {
        if (!u.fresh) return fail('Sign back in before publishing.')
        if (!allowed)
          return fail('Ask the service operator for publishing access. You can still use Quick Attendance.')
        if (!uuid.test(body.project?.id)) return fail('Invalid draft identifier.', 400)
        if (body.project.owner && body.project.owner.toLowerCase().trim() !== u.email)
          return fail('Sign in as the designated owner.')
        const slug = body.slug ?? ''
        if (slug !== '' && !validSlug(slug))
          return fail(
            'Choose an available address with 3–32 lowercase letters, numbers or single hyphens. Start with a letter.',
            400,
          )
        const slot = await directory.reserve(u.uid, body.project.id, slug, publicMode)
        if (slot.error) return reply(slot)
        const result = await hub(env, slot.tid).start(u, slot.tid, body)
        if (result.data) {
          await directory.finish(slot.tid, true)
          await directory.syncMembers(slot.tid, await hub(env, slot.tid).members())
          result.data.slug = slot.slug || ''
        } else await directory.discardPending(slot.tid)
        return reply(result)
      }
      if (action === 'list' || action === 'account') {
        const results = await Promise.all(
          access.projects.map(async ({ tid, slug }) => ({
            ...(await hub(env, tid).summary(u, action === 'account')),
            slug,
          })),
        )
        const items = results.filter((x) => x.tid)
        return reply({
          data:
            action === 'list'
              ? items
              : { items, allowed, full: access.full, used: access.used, limit: publicMode ? 3 : 5 },
        })
      }
      if (!tid)
        return action === 'watch'
          ? reply({ error: 'Tracker unavailable.' })
          : fail('Tracker unavailable.', 404)
      if (action === 'watch') return reply(await hub(env, tid).watch(u))
      if (!['restorePart', 'design', 'quickMigration'].includes(action) && raw.length > 600000)
        return fail('Request too large.', 413)
      const tracker = hub(env, tid)
      let allowance = access.allowance || 0
      let date = access.date
      const apply = () =>
        action === 'claimPass'
          ? tracker.claim(u, { action, key: body.key, change: body.change }, access.bytes, allowance, date)
          : tracker.execute(u, { ...body, action }, access.bytes, allowance, date)
      let result = await apply()
      for (let i = 0; result.requested && i < 3; i++) {
        date = result.date
        allowance = await directory.grant(tid, date, result.requested)
        if (!allowance) return reply({ error: reserveError })
        result = await apply()
      }
      if (result.requested) return reply({ error: reserveError })
      if (result.near) {
        await directory.expandSpace(tid, result.near)
        delete result.near
      }
      if (
        result.data &&
        action === 'state' &&
        (result.data.role?.perm?.includes('health') || result.data.role?.id === 'owner')
      ) {
        result.data.healthScope = await digest(
          JSON.stringify([tid, u.uid, result.data.role.id, result.data.role.perm, result.data.groups]),
        )
      }
      if (action === 'usage' && result.data) {
        result.data.sharedHigh = !!access.sharedHigh
        result.data.admin = !!env.HEALTH_ADMIN_UID && u.uid === env.HEALTH_ADMIN_UID
        if (result.data.admin && body.provider === true) result.data.provider = await directory.accountUsage()
      }
      if (action === 'dashboard' && result.data) result.data.pool = await directory.capacity()
      if (result.data && ['profile', 'accept'].includes(action)) result.data.slug = access.slug || ''
      if (result.data && ['accept', 'remove', 'takeOwnership', 'restore'].includes(action))
        await directory.syncMembers(tid, await hub(env, tid).members())
      if (result.data?.deleted) await directory.finish(tid, false)
      if (action === 'prepare' && result.data)
        result.data.tokens = await Promise.all(result.data.tokens.map(digest))
      return reply(result)
    } catch {
      return fail('Service interrupted. Retry with the same project.', 503)
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const directory = index(env)
        const monitor = { ...env, ORIGIN: 'https://assets.local' }
        const http = (url, options) =>
          url === monitor.ORIGIN + '/health.json' ? env.ASSETS.fetch(new Request(url)) : fetch(url, options)
        const alerts = env.MAINT_REFRESH
          ? await maintenance(monitor, directory, event.scheduledTime, http)
          : []
        if (
          env.HEALTH_ADMIN_UID &&
          env.HEALTH_ACCOUNT &&
          env.HEALTH_TOKEN &&
          new Date(event.scheduledTime).getUTCMinutes() < 15
        )
          ctx.waitUntil(directory.provider().catch(() => {}))
        for (const tid of await directory.all()) {
          try {
            const members = await hub(env, tid).maintain(event.scheduledTime, alerts)
            if (!members) await directory.finish(tid, false)
            else await directory.syncMembers(tid, members)
          } catch {
            console.error('Scheduled maintenance failed for a workspace.')
          }
        }
      })(),
    )
  },
}
