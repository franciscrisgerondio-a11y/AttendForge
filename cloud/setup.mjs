import fs from 'node:fs'
import { createServer } from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const settings = JSON.parse(fs.readFileSync('private/settings.json'))
const profilePath = 'private/deployment.json'
const updating = process.argv.includes('--update')
const saved = updating && fs.existsSync(profilePath) ? JSON.parse(fs.readFileSync(profilePath)) : null
if (updating && saved?.id !== settings.id)
  throw Error(
    'Copy the matching private/deployment.json from the previous installation. For 0.1 upgrades use the regular setup and choose update.',
  )
if (saved?.groups?.some((g) => !settings.groups.includes(g)))
  throw Error(
    'This update removes existing groups. Keep the old group names to preserve enrollment and access.',
  )
if (saved?.fields?.some((name) => !settings.fields.some((f) => f.name === name)))
  throw Error('This update removes or renames student fields. Keep the existing field names.')
const expected = [
  'app.css',
  'app.js',
  'index.html',
  'manifest.webmanifest',
  'school.json',
  'sw.js',
  'icon.png',
  'icon192.png',
]
const sums = JSON.parse(fs.readFileSync('validation/checksums.json'))
if (fs.lstatSync('dist').isSymbolicLink()) throw Error('Use a freshly extracted distribution.')
for (const name of fs.readdirSync('dist')) {
  if (
    ![...expected, 'health.json', 'service.json'].includes(name) ||
    !fs.lstatSync('dist/' + name).isFile()
  )
    throw Error('Unexpected public file. Extract a fresh package.')
}
for (const path of [
  ...expected.map((name) => 'dist/' + name),
  'private/settings.json',
  'firebase.json',
  'worker.mjs',
  'setup.mjs',
  'monitor.gs',
]) {
  if (
    !fs.lstatSync(path).isFile() ||
    createHash('sha256').update(fs.readFileSync(path)).digest('hex') !== sums[path]
  )
    throw Error('Package check failed for ' + path + '. Extract a fresh package.')
}
const preflight = JSON.parse(fs.readFileSync('firebase.json'))
const school = JSON.parse(fs.readFileSync('dist/school.json'))
if (
  !/^[-a-z0-9]{36}$/i.test(settings.id) ||
  school.id !== settings.id ||
  preflight.hosting.public !== 'dist' ||
  fs.existsSync('dist/private') ||
  fs.existsSync('dist/settings.json') ||
  !fs.existsSync('worker.mjs')
)
  throw Error('Deployment package mismatch. Extract a fresh copy.')
if (process.argv.includes('--check')) {
  console.log(
    'Local package checks passed. No changes made.',
    'Groups',
    settings.groups.length,
    'Roles',
    settings.roles.length,
    'Schedules',
    settings.schedules.length,
  )
  process.exit(0)
}
function manifest(worker, project, origin, client) {
  return {
    name: worker,
    main: 'worker.mjs',
    compatibility_date: '2026-06-01',
    workers_dev: true,
    preview_urls: false,
    durable_objects: { bindings: [{ name: 'TRACKER', class_name: 'Tracker' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['Tracker'] }],
    vars: { PROJECT: project, ORIGIN: origin, CLIENT_ID: client, INTERVAL: String(settings.interval) },
    triggers: {
      crons:
        settings.autoBackup ||
        settings.maintenance ||
        settings.retain ||
        settings.autoClose ||
        settings.schedules?.length
          ? ['*/15 * * * *']
          : [],
    },
  }
}
if (process.argv.includes('--plan')) {
  console.log(
    JSON.stringify(
      manifest(
        'af-' + settings.id.slice(0, 12),
        'demo-attendforge',
        'https://demo-attendforge.firebaseapp.com',
        '',
      ),
    ),
  )
  process.exit(0)
}
const rl = createInterface({ input: process.stdin, output: process.stdout })
const ask = async (q) => (await rl.question(q + ' > ')).trim()
function cmd(name, args, input) {
  const tool = name === 'cf' ? 'wrangler@4.176.0' : 'firebase-tools@16.0.1'
  if (args.some((a) => !/^[\w.:-]+$/.test(a))) throw Error('Unsafe CLI argument')
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--yes', tool, ...args], {
    shell: process.platform === 'win32',
    stdio: input ? ['pipe', 'inherit', 'inherit'] : 'inherit',
    input,
  })
}
const write = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2))
const random = () => randomBytes(32).toString('base64url')
const callback = 'http://127.0.0.1:49217/consent'
async function authorize(client_id) {
  console.log(
    'Add this exact redirect URI to the same web OAuth client used by Firebase, then download its client JSON. Keep that file private.\n' +
      callback,
  )
  const { web } = JSON.parse(
    fs.readFileSync((await ask('Path to the downloaded Google client JSON')).replace(/^"|"$/g, '')),
  )
  if (web.client_id !== client_id || !web.client_secret) throw Error('Client mismatch')
  const state = random(),
    verifier = random(),
    srv = createServer()
  const params = new URLSearchParams({
    client_id,
    response_type: 'code',
    scope: 'openid email',
    access_type: 'offline',
    prompt: 'consent select_account',
    state,
    redirect_uri: callback,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  })
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      srv.close()
      reject(Error('Consent expired'))
    }, 300000)
    srv.once('error', () => {
      clearTimeout(timer)
      reject(
        Error(
          'Could not start local Google consent. Close other setup windows and check the loopback port.',
        ),
      )
    })
    srv.on('request', (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Referrer-Policy', 'no-referrer')
      if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:49217') {
        res.writeHead(400)
        res.end()
        return
      }
      const url = new URL(req.url, callback)
      if (url.pathname !== '/consent' || url.searchParams.get('state') !== state) {
        res.writeHead(400)
        res.end()
        return
      }
      res.end('Return to the setup terminal. You may close this window.')
      clearTimeout(timer)
      srv.close()
      if (!url.searchParams.get('code')) reject(Error('Authorization cancelled'))
      else resolve(url.searchParams.get('code'))
    })
    srv.listen(49217, '127.0.0.1', () =>
      console.log(
        'Open this link, then choose a dedicated account without tracker access.\nhttps://accounts.google.com/o/oauth2/v2/auth?' +
          params,
      ),
    )
  })
  const tokens = await (
    await fetch('https://oauth2.googleapis.com/token', {
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      method: 'POST',
      body: new URLSearchParams({
        client_id,
        client_secret: web.client_secret,
        code,
        code_verifier: verifier,
        redirect_uri: callback,
        grant_type: 'authorization_code',
      }),
    })
  ).json()
  if (!tokens.refresh_token || !tokens.access_token)
    throw Error('Google did not issue offline access. Review the consent settings.')
  const me = await (
    await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + tokens.access_token },
    })
  ).json()
  if (
    !me.sub ||
    me.email_verified !== true ||
    !me.email ||
    me.email.toLowerCase() === settings.owner.toLowerCase()
  )
    throw Error('Use a separate verified account.')
  console.log('Authorized. Remove the temporary loopback redirect URI after setup.')
  return {
    OAUTH_SECRET: web.client_secret,
    MAINT_REFRESH: tokens.refresh_token,
    MAINT_SUB: me.sub,
    MAINT_EMAIL: me.email.toLowerCase(),
  }
}
function readTarget() {
  const profile = JSON.parse(fs.readFileSync(profilePath))
  const cf = JSON.parse(fs.readFileSync('wrangler.json'))
  if (
    profile.id !== settings.id ||
    cf.name !== 'af-' + settings.id.slice(0, 12) ||
    cf.vars.PROJECT !== profile.project ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(profile.project) ||
    !new RegExp('^https://' + cf.name + '[.][a-z0-9-]+[.]workers[.]dev$').test(profile.endpoint)
  )
    throw Error('Use the deployed project folder with its original service addresses.')
  return {
    project: profile.project,
    origin: 'https://' + profile.project + '.firebaseapp.com',
    endpoint: profile.endpoint,
  }
}
async function monitor() {
  const deploy = readTarget()
  if (
    (await ask('This replaces the read-only monitor key. Type ' + deploy.project + ' to continue')) !==
    deploy.project
  )
    throw Error('Cancelled')
  cmd('cf', ['login'])
  const key = random()
  const clean = fs.readFileSync('monitor.gs', 'utf8')
  const marker = /\/\*CONFIG\*\/\s*null/
  if (!marker.test(clean)) throw Error('Invalid monitor template.')
  cmd('cf', ['secret', 'bulk'], JSON.stringify({ STATUS_KEY: key }))
  fs.writeFileSync(
    'private/AttendForgeMonitor.gs',
    clean.replace(marker, JSON.stringify({ ...deploy, key })),
    { mode: 0o600 },
  )
  console.log(
    'Keep private/AttendForgeMonitor.gs private. Paste the entire file into a new private Google Apps Script project and run installMonitor. Open START-HERE.html for instructions.',
  )
}
async function verifyLive() {
  const { project, origin, endpoint } = readTarget()
  const check = async (url, options = {}) =>
    fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(9000), ...options })
  const [web, landing, config, anonymous] = await Promise.all([
    check(origin + '/health.json'),
    check(origin + '/'),
    check(origin + '/service.json'),
    check(endpoint + '/api', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: '{}',
    }),
  ])
  const h = await web.json(),
    service = await config.json()
  if (
    !web.ok ||
    h.project !== project ||
    h.release !== JSON.parse(fs.readFileSync('dist/health.json')).release ||
    !landing.ok ||
    !(await landing.text()).includes('src="app.js"') ||
    !config.ok ||
    service.endpoint !== endpoint ||
    service.projectId !== project ||
    anonymous.status !== 401 ||
    anonymous.headers.get('access-control-allow-origin') !== origin
  )
    throw Error('Hosting version, service binding or sign-in boundary needs attention.')
  console.log(
    'Live release, public app configuration and API sign-in boundary verified. Test real Google sign-in and review Health separately.',
  )
}
async function enableRecovery() {
  const profile = JSON.parse(fs.readFileSync(profilePath)),
    cf = JSON.parse(fs.readFileSync('wrangler.json'))
  if (
    profile.id !== settings.id ||
    cf.name !== 'af-' + settings.id.slice(0, 12) ||
    cf.vars.PROJECT !== profile.project ||
    !settings.autoBackup
  )
    throw Error('Use the original deployed folder with recovery enabled.')
  console.log('Recovery authorization for', profile.project, cf.name)
  const t = Number(await ask('Numeric recovery point from Health'))
  if (!Number.isSafeInteger(t) || t > Date.now() || Date.now() - t > 28 * 86400000)
    throw Error('Review recovery point.')
  console.log('This permits the signed-in owner to roll back the database to', new Date(t).toISOString())
  if ((await ask('Type the Firebase project ID to authorize for ten minutes')) !== profile.project)
    throw Error('Cancelled')
  cmd('cf', ['login'])
  const code = random()
  cmd(
    'cf',
    ['secret', 'bulk'],
    JSON.stringify({
      RECOVERY_WINDOW: JSON.stringify({ id: settings.id, t, until: Date.now() + 600000, code }),
    }),
  )
  console.log('Give this temporary code privately to the verified owner.', code)
}
try {
  if (process.argv.includes('--monitor')) await monitor()
  else if (process.argv.includes('--verify')) await verifyLive()
  else if (process.argv.includes('--allow-recovery')) await enableRecovery()
  else {
    const project = saved?.project || (await ask('Firebase project ID for this institution'))
    if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) throw Error('Invalid Firebase project ID')
    const apiKey = saved?.apiKey || (await ask('Firebase web app API key (public)'))
    if (!/^[\w-]{20,}$/.test(apiKey)) throw Error('Invalid API key')
    const appId = saved?.appId || (await ask('Firebase web app ID'))
    if (!/^[\w:-]+$/.test(appId)) throw Error('Invalid app ID')
    const authDomain = project + '.firebaseapp.com',
      origin = 'https://' + authDomain
    const worker = 'af-' + settings.id.slice(0, 12)
    const client = settings.maintenance
      ? saved?.client || (await ask('Google web client ID from the Firebase Google provider settings'))
      : ''
    if (settings.maintenance && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(client))
      throw Error('Invalid Google OAuth web client')
    const update =
      updating || (await ask('Updating this existing installation? [y/N]')).toLowerCase() === 'y'
    console.log(
      'Target',
      origin,
      worker,
      '· Use only the Spark and Workers Free plans. Reuse the original Cloudflare account for updates.',
    )
    if ((await ask('Type the project ID again to publish')) !== project) throw Error('Cancelled')
    cmd('cf', ['login'])
    cmd('firebase', ['login'])
    const chunks = Buffer.from(JSON.stringify(settings))
      .toString('base64')
      .match(/.{1,4000}/g)
    if (chunks.length > 20) throw Error('Settings exceed 60 KB. Reduce the role or group count.')
    let secrets = { SETTINGS_COUNT: String(chunks.length) }
    chunks.forEach((part, i) => (secrets['PART_' + i] = part))
    if (!update) secrets.ACTIVATION = random()
    if (
      settings.maintenance &&
      (!update || !saved?.client || (await ask('Reauthorize maintenance? [y/N]')).toLowerCase() === 'y')
    )
      Object.assign(secrets, await authorize(client))
    const cmdAfter =
      settings.maintenance && (await ask('Configure an HTTPS alert webhook? [y/N]')) === 'y'
    const config = manifest(worker, project, origin, client)
    write('wrangler.json', config)
    cmd('cf', ['deploy'])
    cmd('cf', ['secret', 'bulk'], JSON.stringify(secrets))
    if (secrets.ACTIVATION)
      console.log(
        'Save this one-use owner activation code privately now. It is not saved to disk.\n' +
          secrets.ACTIVATION,
      )
    if (cmdAfter) cmd('cf', ['secret', 'put', 'ALERT_URL'])
    const endpoint =
      saved?.endpoint ||
      (
        await ask('Paste the https://' + worker + '.YOURNAME.workers.dev address printed by Wrangler')
      ).replace(/\/$/, '')
    if (!new RegExp('^https://' + worker + '\\.[a-z0-9-]+\\.workers\\.dev$').test(endpoint))
      throw Error('Unexpected Worker URL.')
    write(profilePath, {
      id: settings.id,
      project,
      apiKey,
      appId,
      endpoint,
      client,
      groups: settings.groups,
      fields: settings.fields.map((f) => f.name),
    })
    const release = random()
    write('dist/health.json', { project, release })
    write('dist/service.json', { apiKey, authDomain, appId, projectId: project, endpoint })
    cmd('firebase', ['deploy', '--only', 'hosting', '--project', project])
    let verified = false
    for (let i = 0; i < 5; i++) {
      try {
        const web = await fetch(origin + '/health.json', {
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
        })
        const probe = await fetch(endpoint + '/api', {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: '{}',
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
        })
        if (
          web.ok &&
          (await web.json()).release === release &&
          probe.status === 401 &&
          probe.headers.get('Access-Control-Allow-Origin') === origin
        ) {
          verified = true
          break
        }
      } catch {}
      await new Promise((done) => setTimeout(done, 3000))
    }
    if (!verified)
      throw Error(
        'Published but hosting or API verification failed. Check both provider dashboards before admitting users.',
      )
    console.log(
      'Hosting and API access checks passed. Run node setup.mjs --monitor to set up independent email alerts. Run node setup.mjs --verify to check a published release.',
    )
    console.log(
      'Open ' +
        origin +
        ' and sign in as the designated owner. Check the Health page after the scheduled checks.',
    )
  }
} finally {
  rl.close()
}
