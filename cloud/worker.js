import { digest } from '../src/model.js'
import { DurableObject } from 'cloudflare:workers'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { run, schema } from './engine.js'
import { maintenance } from './maintenance.js'
const jwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)
const object = (env) => env.TRACKER.get(env.TRACKER.idFromName('school-v1'))
export class Tracker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.q = (s, ...args) => Array.from(ctx.storage.sql.exec(s, ...args))
    for (const s of schema) this.q(s)
    this.q('CREATE INDEX IF NOT EXISTS observations ON monitor(t)')
  }
  execute(user, body) {
    const raw = Array.from(
      { length: Number(this.env.SETTINGS_COUNT) },
      (_, i) => this.env['PART_' + i],
    ).join('')
    const config = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))),
    )
    try {
      return this.ctx.storage.transactionSync(() => ({
        data: run(
          this.q,
          config,
          user,
          body,
          !!this.env.ACTIVATION && body.code === this.env.ACTIVATION,
        ),
      }))
    } catch (e) {
      return {
        error: /SQL|sqlite|constraint|undefined|typeerror/i.test(e.message)
          ? 'Invalid data or conflicting change'
          : e.message,
      }
    }
  }
  observe(kind, status, at) {
    this.q('INSERT INTO monitor VALUES(?,?,?)', at, kind, status)
    this.q(
      'DELETE FROM monitor WHERE rowid IN (SELECT rowid FROM monitor WHERE t<? LIMIT 100)',
      at - 90 * 86400000,
    )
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
      if (payload.action === 'invite' && String(payload.email).trim().toLowerCase() === env.MAINT_EMAIL)
        return fail('Maintenance account reserved')
      const result = await object(env).execute(u, payload)
      if (payload.action === 'prepare' && result.data)
        result.data.tokens = await Promise.all(result.data.tokens.map(digest))
      return Response.json(result, { headers })
    } catch (e) {
      return fail('Operation interrupted. Retry or check the service.', 503)
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(maintenance(env, object(env), event.scheduledTime))
  },
}
