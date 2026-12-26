import { maintenance } from '../cloud/maintenance.js'
import { DurableObject } from 'cloudflare:workers'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { run, schema } from '../cloud/engine.js'
import { tick, getValue, putValue } from '../cloud/operations.js'
import { check, validate, normalized, id, digest } from '../src/model.js'
import { checkTheme } from '../src/theme-engine.js'
import { snapshot } from '../src/themes.js'

const keys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const caps = { requests: 5000, reads: 250000, writes: 4800, bytes: 100000000 }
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
    this.get = (k) => getValue(this.q, k)
    this.set = (k, v) => putValue(this.q, k, v)
    this.one = (...args) => this.q(...args)[0]
  }
  observe(kind, status, at) {
    this.init()
    this.q('INSERT INTO monitor VALUES(?,?,?)', at, kind, status)
    this.q('DELETE FROM monitor WHERE t<?', at - 90 * 86400000)
  }
  latest(kind) {
    this.init()
    return this.one("SELECT MAX(t) t FROM monitor WHERE kind=? AND status='OK'", kind)?.t || 0
  }
  lastAttempt(kind) {
    this.init()
    return this.one('SELECT MAX(t) t FROM monitor WHERE kind=?', kind)?.t || 0
  }
  directory() {
    this.q(
      'CREATE TABLE IF NOT EXISTS projects (tid TEXT PRIMARY KEY,creator TEXT, draft TEXT,created INTEGER,ready INTEGER, UNIQUE(creator,draft))',
    )
  }
  reserve(uid, draft) {
    this.directory()
    this.q('DELETE FROM projects WHERE ready=0 AND created<?', Date.now() - 3600000)
    const old = this.one('SELECT * FROM projects WHERE creator=? AND draft=?', uid, draft)
    if (old) return old
    if (this.one('SELECT count(*) n FROM projects').n >= 16)
      return { error: 'Free pilot capacity reached. Use Quick Attendance or a separate deployment.' }
    if (this.one('SELECT count(*) n FROM projects WHERE creator=?', uid).n >= 5)
      return { error: 'Five trackers per creator in this free pilot.' }
    const tid = id()
    this.q('INSERT INTO projects VALUES(?,?,?,?,0)', tid, uid, draft, Date.now())
    return { tid }
  }
  finish(tid, ok) {
    this.directory()
    if (ok) this.q('UPDATE projects SET ready=1 WHERE tid=?', tid)
    else this.q('DELETE FROM projects WHERE tid=?', tid)
  }
  all() {
    this.directory()
    return this.q('SELECT tid FROM projects WHERE ready=1').map((x) => x.tid)
  }
  init() {
    if (this.initialized) return
    for (const s of schema) this.q(s)
    this.q(
      'CREATE TABLE IF NOT EXISTS devices (device TEXT PRIMARY KEY, ref TEXT UNIQUE, uid TEXT, label TEXT, seen INTEGER, revoked INTEGER)',
    )
    this.q('CREATE TABLE IF NOT EXISTS revocations (uid TEXT PRIMARY KEY, stamp INTEGER)')
    this.initialized = true
  }
  usage() {
    const v = this.one(
      'INSERT INTO usage VALUES(?,?,?,?) ON CONFLICT(day) DO UPDATE SET requests=requests+1,reads=reads+excluded.reads,writes=writes+excluded.writes RETURNING *',
      day(),
      1,
      this.reads + 1,
      this.writes + 1,
    )
    this.reads = this.writes = 0
    return { ...v, bytes: this.ctx.storage.sql.databaseSize }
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
        validate(p)
        checkTheme(p)
        check(
          new TextEncoder().encode(JSON.stringify(p)).length <= 1600000,
          'Reduce your logo or banner size.',
        )
        this.set('configuration', p)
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
  summary(user) {
    const uid = user.uid
    this.init()
    if (this.get('deleted')) return { deleted: true }
    if (this.one('SELECT revoked FROM devices WHERE device=?', user.device)?.revoked) return {}
    const p = this.get('configuration')
    if (!p) return {}
    const owner = this.get('owner') === uid
    const member = this.one('SELECT role FROM staff WHERE uid=?', uid)
    return member &&
      (owner ||
        (!this.get('paused') && this.get('roles').some((x) => x.id === member.role && x.enabled)))
      ? { tid: p.id, title: p.title, owner, paused: !!this.get('paused') }
      : {}
  }
  authorize(u, meta) {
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
      this.q('INSERT INTO devices VALUES(?,?,?,?,?,0)', u.device, id(), u.uid, u.label, Date.now())
    } else if (Date.now() - device.seen > 300000)
      this.q('UPDATE devices SET seen=? WHERE device=?', Date.now(), u.device)
    return owner
  }
  execute(u, b) {
    this.init()
    const q = this.q,
      one = this.one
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
        const owner = this.authorize(u)
        const total = one('SELECT * FROM usage WHERE day=?', day()) || {}
        total.bytes = this.ctx.storage.sql.databaseSize
        const admin = ['dashboard', 'pause', 'resume', 'deleteTracker', 'revoke', 'restoreDevice']
        if (![...admin, 'profile', 'backupPage', 'backup', 'accept'].includes(a)) {
          check(!this.get('paused'), 'Resume publishing to use this tracker.')
          check(
            !Object.keys(caps).some((k) => total[k] >= caps[k]),
            'Pilot limit reached. Keep pending scans and check usage.',
          )
        }
        if (a === 'profile' || a === 'accept') {
          return {
            data: {
              ...snapshot(p),
              id: p.id,
              title: p.title,
              school: p.school,
              zone: p.zone,
              shared: p.shared,
              ownerLabel: p.ownerLabel,
              type: p.type,
              privacy: p.privacy,
              warning: p.warning,
              threshold: p.threshold,
              start: p.start,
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
                usage: { ...total },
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
              this.get('paused') && b.confirm === p.title,
              'Unpublish and confirm the tracker name first.',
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
            if (a === 'revoke')
              q('INSERT OR REPLACE INTO revocations VALUES(?,?)', target.uid, Date.now())
          } else {
            this.set('paused', a === 'pause')
            if (a === 'pause') {
              q('DELETE FROM invites')
              this.set('transfer', null)
            }
          }
          q('INSERT INTO audit VALUES(?,?,?,?)', Date.now(), u.email, a, b.ref || '')
          return { data: { ok: true } }
        }
        check(
          !['restorePoint', 'activate', 'quickMigration'].includes(a),
          'Unavailable in managed mode.',
        )
        const data = run(q, p, u, b)
        if (a === 'remove') q('DELETE FROM devices WHERE uid=?', b.uid)
        return { data }
      }),
    )
    if (!result.data?.deleted) this.usage()
    return result
  }
  maintain(at, alerts = []) {
    this.init()
    const p = this.get('configuration')
    if (!p || this.get('deleted')) return false
    this.ctx.storage.transactionSync(() => {
      if (!this.get('paused')) tick(this.q, p, at)
      this.q('DELETE FROM invites WHERE expires<?', at)
      this.q('DELETE FROM devices WHERE revoked=0 AND seen<?', at - 90 * 86400000)
      this.q('DELETE FROM usage WHERE day<?', new Date(at - 90 * 86400000).toISOString().slice(0, 10))
      this.set('heartbeat', { at, alerts })
      this.q(
        'INSERT INTO monitor VALUES(?,?,?)',
        at,
        'Scheduled maintenance',
        alerts.length ? 'Check required' : 'OK',
      )
      this.q('DELETE FROM monitor WHERE t<?', at - 30 * 86400000)
      this.usage()
    })
    return true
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
    if (url.pathname !== '/api') return new Response(null, { status: 404 })
    if (
      req.method !== 'POST' ||
      req.headers.get('Origin') !== url.origin ||
      !req.headers.get('content-type')?.startsWith('application/json')
    )
      return fail('Invalid request.')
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
        fresh: now - p.auth_time <= 300,
      }
    } catch {
      return fail('Sign in again with your verified Google account.', 401)
    }
    try {
      if (+req.headers.get('Content-Length') > 3500000) return fail('Reduce the upload size.', 413)
      const raw = await req.text()
      if (raw.length > 3500000) return fail('Reduce the upload size.', 413)
      const { action, tid, device, label, ...body } = JSON.parse(raw)
      if (!uuid.test(device) || typeof action !== 'string') return fail('Invalid device or action.', 400)
      u.device = await digest(JSON.stringify([u.uid, device]))
      u.label = String(label || 'Web browser').slice(0, 60)
      const directory = index(env)
      if (action === 'invite' && String(body.email).trim().toLowerCase() === env.MAINT_EMAIL)
        return fail('Maintenance account reserved.')
      if (action === 'publish') {
        if (!u.fresh) return fail('Sign back in before publishing.')
        if (
          !String(env.CREATORS || '')
            .toLowerCase()
            .split(',')
            .map((x) => x.trim())
            .includes(u.email)
        )
          return fail(
            'Ask the service operator for publishing access. You can still use Quick Attendance.',
          )
        if (!uuid.test(body.project?.id)) return fail('Invalid draft identifier.', 400)
        if (body.project.owner && body.project.owner.toLowerCase().trim() !== u.email)
          return fail('Sign in as the designated owner.')
        const slot = await directory.reserve(u.uid, body.project.id)
        if (slot.error) return reply(slot)
        const result = await hub(env, slot.tid).start(u, slot.tid, body)
        if (result.data) await directory.finish(slot.tid, true)
        return reply(result)
      }
      const list = await directory.all()
      if (action === 'list') {
        const results = await Promise.all(list.map(async (key) => await hub(env, key).summary(u)))
        return reply({ data: results.filter((x) => x?.tid) })
      }
      if (!uuid.test(tid) || !list.includes(tid)) return fail('Tracker unavailable.', 404)
      if (action !== 'restorePart' && raw.length > 600000) return fail('Request too large.', 413)
      const result = await hub(env, tid).execute(u, { ...body, action })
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
          url === monitor.ORIGIN + '/health.json'
            ? env.ASSETS.fetch(new Request(url))
            : fetch(url, options)
        const alerts = env.MAINT_REFRESH
          ? await maintenance(monitor, directory, event.scheduledTime, http)
          : []
        for (const tid of await directory.all()) {
          try {
            if (!(await hub(env, tid).maintain(event.scheduledTime, alerts)))
              await directory.finish(tid, false)
          } catch {
            console.error('Scheduled maintenance failed for a workspace.')
          }
        }
      })(),
    )
  },
}
