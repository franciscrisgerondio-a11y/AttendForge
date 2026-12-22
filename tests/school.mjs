import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import JSZip from 'jszip'
import { quota } from '../src/policy.js'
const zip = await JSZip.loadAsync(readFileSync(process.env.AF_ZIP || 'smoke.zip'))
const worker = await zip.file('worker.mjs').async('text')
const original = JSON.parse(await zip.file('private/settings.json').async('text'))
const project = 'demo-school',
  origin = 'https://demo-school.firebaseapp.com',
  key = crypto.randomUUID()
const owner = original.owner,
  g = original.groups[0],
  zone = new Date().getUTCHours() >= 20 ? 'Asia/Manila' : 'UTC'
const config = {
  ...original,
  zone,
  days: [0, 1, 2, 3, 4, 5, 6],
  start: '00:00',
  end: '23:59',
  checkout: true,
  schedules: [],
  autoBackup: false,
  maintenance: true,
}
const parts = Buffer.from(JSON.stringify(config))
  .toString('base64')
  .match(/.{1,4000}/g)
const { privateKey, publicKey } = await generateKeyPair('RS256')
const jwk = { ...(await exportJWK(publicKey)), kid: 'local', alg: 'RS256' }
const mock = { grants: 0 }
function instance() {
  return new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'school',
          modules: true,
          script: worker,
          compatibilityDate: '2026-06-01',
          bindings: {
            PROJECT: project,
            ORIGIN: origin,
            SETTINGS_COUNT: String(parts.length),
            ...Object.fromEntries(parts.map((v, i) => ['PART_' + i, v])),
            ACTIVATION: 'local',
            STATUS_KEY: key,
            MAINT_EMAIL: 'service@example.org',
            MAINT_REFRESH: 'mock',
            CLIENT_ID: 'mock',
            OAUTH_SECRET: 'mock',
            MAINT_SUB: 'fixture',
            INTERVAL: '30',
          },
          durableObjects: { TRACKER: { className: 'Tracker', useSQLite: true } },
          outboundService: async (r) => {
            if (r.url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/'))
              return Response.json({ keys: [jwk] })
            if (r.url === origin + '/health.json') return Response.json({ project })
            if (r.url === 'https://accounts.google.com/.well-known/openid-configuration')
              return Response.json({ issuer: 'https://accounts.google.com' })
            if (r.url === 'https://oauth2.googleapis.com/token') {
              mock.grants++
              return Response.json({ access_token: 'temporary' })
            }
            if (r.url === 'https://openidconnect.googleapis.com/v1/userinfo')
              return Response.json({ sub: 'fixture' })
            return new Response('No network', { status: 400 })
          },
        },
      ],
    }),
  )
}
const ids = new Map()
async function token(email) {
  if (!ids.has(email))
    ids.set(
      email,
      await new SignJWT({
        email,
        email_verified: true,
        auth_time: Math.floor(Date.now() / 1000),
        firebase: { sign_in_provider: 'google.com' },
      })
        .setIssuedAt()
        .setProtectedHeader({ alg: 'RS256', kid: 'local' })
        .setSubject(email)
        .setIssuer('https://securetoken.google.com/' + project)
        .setAudience(project)
        .setExpirationTime('1h')
        .sign(privateKey),
    )
  return ids.get(email)
}
function client(mf) {
  return async (body, email = owner) => {
    const res = await mf.dispatchFetch('https://school.example/api', {
      method: 'POST',
      headers: {
        Origin: origin,
        Authorization: 'Bearer ' + (await token(email)),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    const r = await res.json()
    if (!r.data) throw Error('Local ' + body.action + ' failed, ' + res.status + ' ' + r.error)
    return r.data
  }
}
const tmp = mkdtempSync(join(tmpdir(), 'school-'))
async function browserTools() {
  const out = join(tmp, 'tools.cjs')
  await build({
    stdin: {
      contents:
        "export {archive,recover,allRows} from './src/management.jsx';export {seal,unseal} from './src/scanner.jsx'",
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: out,
  })
  return import(pathToFileURL(out))
}
const main = instance(),
  restored = instance(),
  api = client(main),
  copy = client(restored)
const scanTimes = []
const format = (ms) => Math.round(ms * 10) / 10
try {
  const { archive, recover, allRows, seal, unseal } = await browserTools()
  const status = async () => {
    const r = await main.dispatchFetch('https://school.example/status', {
      headers: { Authorization: 'Bearer ' + key },
    })
    assert.equal(r.status, 200)
    return r.json()
  }
  assert.equal((await main.dispatchFetch('https://school.example/status')).status, 404)
  assert.deepEqual((await status()).issues, ['scheduler'])
  const event = await main.getWorker('school')
  const run = (at) => event.scheduled({ scheduledTime: at, cron: '*/15 * * * *' })
  await run(Date.now() - 3600000)
  assert.deepEqual((await status()).issues, ['scheduler'])
  await run(Date.now())
  assert.deepEqual(await status(), { version: 1, issues: [] })
  assert.equal(mock.grants, 1)
  console.log(
    'Local Worker detected a stale schedule, recovered and completed one mocked Google exchange.',
  )
  await api({ action: 'activate', code: 'local' })
  const scanners = Array.from({ length: 24 }, (_, i) => 'staff' + i + '@example.org')
  const role = config.roles.find((r) => r.name === 'Scanner').id
  for (const email of scanners) {
    const invite = await api({ action: 'invite', email, role, groups: [g] })
    await api({ action: 'accept', ...invite }, email)
  }
  for (let i = 0; i < 1200; i += 100)
    await api({
      action: 'import',
      rows: Array.from({ length: 100 }, (_, j) => ({
        id: 's' + (i + j),
        name: 'Student ' + (i + j),
        g,
        extra: { House: 'North' },
      })),
    })
  const { sid } = await api({ action: 'open', g, name: 'Morning' })
  const roster = (await api({ action: 'state' })).students
  assert.equal(roster.length, 1200)
  const credentials = (await api({ action: 'prepare', sid }, scanners[0])).tokens
  assert.equal(credentials.length, 1200)
  assert.ok(!credentials.includes(roster[0].qr))
  const before = (await api({ action: 'usage' })).current
  const start = performance.now()
  for (const out of [false, true]) {
    for (let round = 0; round < 50; round++) {
      await Promise.all(
        scanners.map(async (email, i) => {
          const index = round * 24 + i,
            body = { action: 'scan', value: roster[index].qr, event: crypto.randomUUID(), out, sid }
          if (index % 10 === 0) body.device = Date.now()
          const t = performance.now()
          const saved = await api(body, email)
          assert.ok(saved.message)
          scanTimes.push(performance.now() - t)
          if (index % 100 === 0) assert.match((await api(body, email)).message, /Previously/)
        }),
      )
    }
  }
  const elapsed = performance.now() - start
  const after = (await api({ action: 'usage' })).current
  scanTimes.sort((a, b) => a - b)
  console.log(
    '1,200 students, 24 local staff clients, 2,400 arrival/departure events, 240 device timestamps, 24 safe replay attempts.',
  )
  console.log(
    'Local elapsed ' +
      format(elapsed / 1000) +
      ' s. Median ' +
      format(scanTimes[1200]) +
      ' ms. p95 ' +
      format(scanTimes[2280]) +
      ' ms.',
  )
  console.log(
    'Scan phase delta',
    JSON.stringify({
      requests: after.requests - before.requests,
      reads: after.reads - before.reads,
      writes: after.writes - before.writes,
    }),
  )
  await api({ action: 'close', sid })
  const report = { action: 'report', from: '2020-01-01', to: '2099-12-31', export: true }
  const initial = await allRows(api, report)
  assert.equal(initial.length, 1200)
  assert.equal(new Set(initial.map((x) => x.student)).size, 1200)
  assert.ok(initial.every((x) => x.closed && x.arrival && x.departure && x.visits === 1))
  const data = await archive(api)
  assert.equal(data.staff.length, 25)
  assert.equal(data.visits.length, 1200)
  const pw = crypto.randomUUID()
  const vault = await seal(pw, data)
  assert.ok(!JSON.stringify(vault).includes(roster[0].qr))
  await copy({ action: 'activate', code: 'local' })
  const started = performance.now()
  await recover(copy, await unseal(pw, vault))
  console.log(
    'Local recovery into separate empty storage in ' +
      format(performance.now() - started) +
      ' ms. Encrypted backup ' +
      JSON.stringify(vault).length +
      ' characters.',
  )
  assert.deepEqual(await allRows(copy, report), initial)
  assert.deepEqual((await copy({ action: 'state' })).students, roster)
  assert.equal((await copy({ action: 'state' }, scanners[0])).role.id, role)
  const archived = await archive(copy)
  for (const name of [
    'students',
    'sessions',
    'marks',
    'profiles',
    'enrollments',
    'staff',
    'policy',
    'visits',
    'roles',
  ])
    assert.deepEqual(archived[name], data[name], name)
  const counts = (await api({ action: 'usage' })).current
  const target = (await copy({ action: 'usage' })).current
  for (const k of Object.keys(quota)) assert.ok(counts[k] + target[k] < quota[k], k)
  console.log('Source SQL usage snapshot', JSON.stringify(counts))
  console.log('Recovery SQL usage snapshot', JSON.stringify(target))
  console.log(
    'All restored rows, visit records, credentials, staff roles and enrollments matched. Local runtime only.',
  )
} finally {
  await Promise.all([main.dispose(), restored.dispose()])
  rmSync(tmp, { recursive: true, force: true })
}
