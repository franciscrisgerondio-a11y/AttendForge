import { tick, migrate, getValue, putValue, recoveryTarget } from './operations.js'
import { quota } from '../src/policy.js'
import { digest } from '../src/model.js'
import { DurableObject } from 'cloudflare:workers'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { run, schema } from './engine.js'
import { maintenance, anonymousStatus } from './maintenance.js'
const jwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)
const object = (env) => env.TRACKER.get(env.TRACKER.idFromName('school-v1'))
export class Tracker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.calls = new Map()
    this.reads = 0
    this.writes = 0
    this.q = (s, ...args) => {
      const cursor = ctx.storage.sql.exec(s, ...args)
      const rows = Array.from(cursor)
      this.reads += cursor.rowsRead || 0
      this.writes += cursor.rowsWritten || 0
      return rows
    }
    for (const s of schema) this.q(s)
    this.q('CREATE INDEX IF NOT EXISTS observations ON monitor(t)')
  }
  config() {
    if (this.profile) return this.profile
    const raw = Array.from(
      { length: Number(this.env.SETTINGS_COUNT) },
      (_, i) => this.env['PART_' + i],
    ).join('')
    const profile = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))),
    )
    const target = profile.id + '/' + this.env.PROJECT
    this.q("INSERT OR IGNORE INTO system VALUES('deployment',?)", target)
    if (this.q("SELECT v FROM system WHERE k='deployment'")[0].v !== target)
      throw Error('Wrong installation')
    this.profile = profile
    return profile
  }
  pending(day) {
    if (this.pendingDay !== day) {
      this.pendingDay = day
      this.pendingCount = 0
      this.pendingReads = 0
    }
  }
  count() {
    const day = new Date().toISOString().slice(0, 10)
    this.pending(day)
    const v = this.q(
      'INSERT INTO usage VALUES(?,?,?,?) ON CONFLICT(day) DO UPDATE SET requests=requests+excluded.requests,reads=reads+excluded.reads,writes=writes+excluded.writes RETURNING *',
      day,
      this.pendingCount + 1,
      this.pendingReads + this.reads + 1,
      this.writes + 1,
    )[0]
    this.pendingCount = this.pendingReads = 0
    this.reads = this.writes = 0
    return { ...v, bytes: this.ctx.storage.sql.databaseSize }
  }
  async restorePoint(user, body) {
    return this.ctx.blockConcurrencyWhile(async () => {
      let mark
      try {
        mark = recoveryTarget(this.q, this.config(), user, body, this.env.RECOVERY_WINDOW, Date.now())
      } catch (e) {
        return { error: e.message }
      }
      try {
        await this.ctx.storage.onNextSessionRestoreBookmark(mark)
      } catch {
        return { error: 'Cloud recovery unavailable. Review your provider status.' }
      }
      this.ctx.abort('Operator requested recovery')
    })
  }
  execute(user, body) {
    const config = this.config()
    try {
      const window = Math.floor(Date.now() / 10000)
      if (this.window !== window) {
        this.calls.clear()
        this.window = window
      }
      const key = user.uid
      const n = (this.calls.get(key) || 0) + 1
      if (n > 150 || (this.calls.size >= 4000 && !this.calls.has(key)))
        return { throttled: true, error: 'Please wait 10 seconds and retry.' }
      this.calls.set(key, n)
      return this.ctx.storage.transactionSync(() => {
        const data = run(
          this.q,
          config,
          user,
          body,
          !!this.env.ACTIVATION && body.code === this.env.ACTIVATION,
        )
        if (body.action === 'usage') {
          const day = new Date().toISOString().slice(0, 10)
          this.pending(day)
          const saved = data.usage.find((row) => row.day === day)
          this.pendingCount++
          this.pendingReads += this.reads
          this.reads = 0
          data.current = {
            day,
            requests: (saved?.requests || 0) + this.pendingCount,
            reads: (saved?.reads || 0) + this.pendingReads,
            writes: (saved?.writes || 0) + this.writes,
            bytes: this.ctx.storage.sql.databaseSize,
          }
          if (body.summary) delete data.usage
        } else this.count()
        return { data }
      })
    } catch (e) {
      try {
        if (body.action !== 'usage') this.ctx.storage.transactionSync(() => this.count())
      } catch {}
      return {
        error: /SQL|sqlite|constraint|undefined|typeerror/i.test(e.message)
          ? 'Invalid data or conflicting change'
          : e.message,
      }
    }
  }
  async routine(at) {
    const c = this.config()
    const today = new Date(at).toISOString().slice(0, 10)
    const have = this.q('SELECT t FROM recovery WHERE t>=? LIMIT 1', Date.parse(today))[0]
    let missed = false
    if (c.autoBackup && !have && getValue(this.q, 'owner')) {
      try {
        await this.ctx.blockConcurrencyWhile(async () => {
          const marker = await this.ctx.storage.getCurrentBookmark().catch(() => null)
          if (!marker) {
            missed = true
            return
          }
          this.q('INSERT OR REPLACE INTO recovery VALUES(?,?)', at, marker)
        })
        this.observe('Recovery point', missed ? 'Check required' : 'OK', at)
      } catch {
        missed = true
        this.observe('Recovery point', 'Check required', at)
      }
    }
    const usage = this.ctx.storage.transactionSync(() => {
      migrate(this.q, c, at)
      tick(this.q, c, at)
      return this.count()
    })
    return Object.entries(quota)
      .filter(([k, max]) => usage[k] / max >= (c.warning || 75) / 100)
      .map(([k]) => 'Quota · ' + k)
      .concat(missed ? ['Recovery point'] : [])
  }
  observe(kind, status, at) {
    this.q('INSERT INTO monitor VALUES(?,?,?)', at, kind, status)
    this.q(
      'DELETE FROM monitor WHERE rowid IN (SELECT rowid FROM monitor WHERE t<? LIMIT 100)',
      at - 90 * 86400000,
    )
  }
  lastAttempt(kind) {
    return this.q('SELECT max(t) AS t FROM monitor WHERE kind=?', kind)[0]?.t || 0
  }
  complete(at, alerts) {
    const before = getValue(this.q, 'heartbeat')
    if (!before || before.at <= at) putValue(this.q, 'heartbeat', { at, alerts: [...new Set(alerts)] })
  }
  healthCheck() {
    const answer = anonymousStatus(this.config(), getValue(this.q, 'heartbeat'), Date.now())
    this.count()
    return answer
  }
  latest(kind) {
    return (
      this.q("SELECT t FROM monitor WHERE kind=? AND status='OK' ORDER BY rowid DESC LIMIT 1", kind)[0]
        ?.t || 0
    )
  }
}
export default {
  async fetch(req, env) {
    const origin = env.ORIGIN,
      headers = {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      }
    const fail = (error, status = 403) => Response.json({ error }, { status, headers })
    if (req.method === 'GET' && new URL(req.url).pathname === '/status') {
      const privateHeaders = {
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      }
      if (!env.STATUS_KEY || req.headers.get('Authorization') !== 'Bearer ' + env.STATUS_KEY)
        return new Response(null, { status: 404, headers: privateHeaders })
      try {
        return Response.json(await object(env).healthCheck(), { headers: privateHeaders })
      } catch {
        return new Response(null, { status: 503, headers: privateHeaders })
      }
    }
    if (req.headers.get('Origin') !== origin || new URL(req.url).pathname != '/api')
      return fail('Invalid origin')
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (req.method !== 'POST' || !req.headers.get('content-type')?.startsWith('application/json'))
      return fail('Invalid request', 400)
    let u
    try {
      const project = env.PROJECT
      const { payload: p } = await jwtVerify(
        (req.headers.get('Authorization') || '').replace(/^Bearer /, ''),
        jwks,
        {
          issuer: 'https://securetoken.google.com/' + project,
          audience: project,
          algorithms: ['RS256'],
          requiredClaims: ['exp', 'iat', 'sub', 'auth_time'],
        },
      )
      const now = Date.now() / 1000
      if (
        !p.sub ||
        p.sub.length > 128 ||
        p.email_verified !== true ||
        !p.email ||
        p.firebase?.sign_in_provider !== 'google.com' ||
        !(p.iat <= now && p.auth_time <= now)
      )
        return fail('Verified Google sign-in required')
      if (
        p.email.toLowerCase() === env.MAINT_EMAIL ||
        p.firebase?.identities?.['google.com']?.includes(env.MAINT_SUB)
      )
        return fail('Maintenance identities have no tracker access.')
      u = { uid: p.sub, email: p.email, fresh: now - p.auth_time <= 300 }
    } catch {
      return fail('Please sign in again', 401)
    }
    try {
      if (Number(req.headers.get('Content-Length')) > 3500000) return fail('Request too large', 413)
      let body = await req.text()
      if (body.length > 3500000) return fail('Request too large', 413)
      const payload = JSON.parse(body)
      if (
        !payload ||
        typeof payload.action !== 'string' ||
        (!['restorePart'].includes(payload.action) && body.length > 600000)
      )
        return fail('Invalid request size', 400)
      if (payload.action === 'invite' && String(payload.email).trim().toLowerCase() === env.MAINT_EMAIL)
        return fail('Maintenance account reserved')
      if (payload.action === 'restorePoint') {
        const result = await object(env)
          .restorePoint(u, payload)
          .catch(() => ({
            error:
              'Recovery connection closed. Wait and reload to confirm the result before taking further action.',
          }))
        return Response.json(result, { headers })
      }
      const result = await object(env).execute(u, payload)
      if (payload.action === 'prepare' && result.data)
        result.data.tokens = await Promise.all(result.data.tokens.map(digest))
      return Response.json(result, { headers, status: result.throttled ? 429 : 200 })
    } catch (e) {
      return fail('Operation interrupted. Retry or check the service.', 503)
    }
  },
  async scheduled(event, env, ctx) {
    const db = object(env)
    ctx.waitUntil(
      (async () => {
        let alerts = []
        try {
          alerts = await db.routine(event.scheduledTime)
        } catch {
          alerts.push('Scheduled database work')
        }
        if (env.CLIENT_ID) {
          try {
            alerts = await maintenance(env, db, event.scheduledTime, fetch, alerts)
          } catch {
            alerts.push('Maintenance')
          }
        }
        await db.complete(event.scheduledTime, alerts)
      })(),
    )
  },
}
