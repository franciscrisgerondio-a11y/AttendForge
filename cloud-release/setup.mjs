import { createInterface } from 'node:readline/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import { createServer } from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const check = process.argv.includes('--check')
const rl = createInterface({ input: process.stdin, output: process.stdout })
const ask = async (text) => (await rl.question(text + ' ')).trim()
const random = () => randomBytes(32).toString('base64url')
const callback = 'http://127.0.0.1:49217/consent'
async function authorize(client_id, publishers, dedicated) {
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
    me.email.toLowerCase() !== dedicated ||
    publishers.includes(me.email.toLowerCase())
  )
    throw Error('Use a separate verified account matching the dedicated email you entered.')
  console.log('Authorized. Remove the temporary loopback redirect URI after setup.')
  return {
    OAUTH_SECRET: web.client_secret,
    MAINT_REFRESH: tokens.refresh_token,
    MAINT_SUB: me.sub,
    MAINT_EMAIL: me.email.toLowerCase(),
  }
}

const cmd = (args, input) => {
  const supplied = process.env.WRANGLER
  const res = spawnSync(
    supplied || (process.platform === 'win32' ? 'npx.cmd' : 'npx'),
    supplied ? args : ['--yes', 'wrangler@4.176.0', ...args],
    {
      stdio: input ? ['pipe', 'inherit', 'inherit'] : 'inherit',
      input,
      shell: !supplied && process.platform === 'win32',
    },
  )
  if (res.status !== 0) throw Error('Check Wrangler access, Node 24 and your network.')
}
try {
  console.log(
    'AttendForge shared service · one-time operator setup. Use a dedicated Workers Free account and Firebase Spark project. No billing setup is required.',
  )
  const read = (name) => fs.readFileSync(name, 'utf8')
  const prior = fs.existsSync('wrangler.json') ? JSON.parse(read('wrangler.json')) : null
  if (check && prior) throw Error('Run --check in a fresh copy to keep your settings.')
  const name = check
    ? 'attendforge-test'
    : prior?.name || (await ask('Choose a new Worker name (lowercase letters, digits and hyphens).'))
  const project = check ? 'attendance-test' : prior?.vars.PROJECT || (await ask('Firebase project ID'))
  const apiKey = check ? 'local-key' : await ask('Firebase web API key')
  const appId = check ? 'local-app' : await ask('Firebase web app ID')
  const creators = check
    ? 'owner@example.org'
    : await ask(
        'Allowed publishers · type PUBLIC for any verified Google account, or enter approved Google emails separated by commas',
      )
  if (
    !/^[a-z][a-z0-9-]{2,52}$/.test(name) ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
    !apiKey ||
    !appId ||
    (creators !== 'PUBLIC' &&
      !creators.split(',').every((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())))
  )
    throw Error('Review the project details and creator emails.')
  if (
    prior &&
    prior.vars?.CREATORS !== '*' &&
    creators === 'PUBLIC' &&
    (await ask('Open registration to every verified Google account? Type PUBLIC again to confirm.')) !==
      'PUBLIC'
  )
    throw Error('Cancelled before changing registration.')
  const settings = {
    name,
    main: 'worker.mjs',
    compatibility_date: '2026-06-01',
    workers_dev: true,
    preview_urls: false,
    assets: { directory: './site', binding: 'ASSETS', run_worker_first: ['/api'] },
    vars: { PROJECT: project, CREATORS: creators === 'PUBLIC' ? '*' : creators },
    durable_objects: { bindings: [{ name: 'HUB', class_name: 'Hub' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['Hub'] }],
    triggers: { crons: ['*/15 * * * *'] },
  }
  await (await import('./kit.cjs')).default()
  fs.writeFileSync('wrangler.json', JSON.stringify(settings, null, 2))
  fs.writeFileSync('site/health.json', JSON.stringify({ project }))
  fs.writeFileSync(
    'site/config.js',
    'window.AF_CONFIGURATION=' +
      JSON.stringify({ projectId: project, apiKey, appId, authDomain: project + '.firebaseapp.com' }),
  )
  const hash = createHash('sha256')
  for (const f of fs.readdirSync('site').sort())
    if (f !== 'sw.js') hash.update(fs.readFileSync('site/' + f))
  fs.writeFileSync(
    'site/sw.js',
    read('sw-template.js').replace('RELEASE', hash.digest('hex').slice(0, 24)),
  )
  if (!check) {
    console.log(
      creators === 'PUBLIC'
        ? 'Public registration enabled. Each verified Google account can publish up to three trackers.'
        : 'Only the listed Google accounts can publish.',
    )
    console.log(
      'Publishing updates the named Worker. Check that you control it and are using the right account. Preserve the same name and Firebase project for upgrades.',
    )
    if ((await ask('Type ' + name + ' to continue.')) !== name)
      throw Error('Cancelled before deployment.')
  }
  let secrets
  if (!check && process.argv.includes('--maintenance')) {
    const client = await ask('Web OAuth client ID used for Firebase Google sign-in')
    if (!client.endsWith('.apps.googleusercontent.com')) throw Error('Invalid client ID.')
    const dedicated = (
      await ask(
        'Dedicated Google maintenance email (this account will be denied access to all trackers)',
      )
    ).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dedicated))
      throw Error('Enter the dedicated Google account email.')
    secrets = {
      ...(await authorize(
        client,
        creators.split(',').map((x) => x.trim().toLowerCase()),
        dedicated,
      )),
      CLIENT_ID: client,
    }
  }
  rl.close()
  if (!check) cmd(['login'])
  if (check) {
    try {
      cmd(['deploy', '--dry-run'])
    } finally {
      for (const f of ['wrangler.json', 'site/config.js', 'site/health.json', 'site/sw.js'])
        fs.rmSync(f, { force: true })
    }
  } else cmd(['deploy'])
  if (secrets) cmd(['secret', 'bulk'], JSON.stringify(secrets))
  if (!check)
    console.log(
      'Add the displayed workers.dev hostname to Firebase Authentication → Settings → Authorized domains. Open the address and run a sample publish before sharing.',
    )
} finally {
  rl.close()
}
