import fs from 'node:fs'
import { createServer } from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const settings = JSON.parse(fs.readFileSync('private/settings.json'))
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
    srv.on('request', (req, res) => {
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
  if (!tokens.refresh_token)
    throw Error('Google did not issue offline access. Review the consent settings.')
  const me = await (
    await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: 'Bearer ' + tokens.access_token },
    })
  ).json()
  if (!me.sub || !me.email_verified || me.email.toLowerCase() === settings.owner.toLowerCase())
    throw Error('Use a separate verified account.')
  console.log('Authorized. Remove the temporary loopback redirect URI after setup.')
  return {
    OAUTH_SECRET: web.client_secret,
    MAINT_REFRESH: tokens.refresh_token,
    MAINT_SUB: me.sub,
    MAINT_EMAIL: me.email.toLowerCase(),
  }
}
try {
  const project = await ask('Firebase project ID for this institution')
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) throw Error('Invalid Firebase project ID')
  const apiKey = await ask('Firebase web app API key (public)')
  if (!/^[\w-]{20,}$/.test(apiKey)) throw Error('Invalid API key')
  const appId = await ask('Firebase web app ID')
  if (!/^[\w:-]+$/.test(appId)) throw Error('Invalid app ID')
  const authDomain = project + '.firebaseapp.com',
    origin = 'https://' + authDomain
  const worker = 'af-' + settings.id.slice(0, 12)
  const client = settings.maintenance
    ? await ask('Google web client ID from the Firebase Google provider settings')
    : ''
  if (settings.maintenance && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(client))
    throw Error('Invalid Google OAuth web client')
  const update = (await ask('Updating this existing installation? [y/N]')).toLowerCase() === 'y'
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
  if (settings.maintenance && (!update || (await ask('Reauthorize maintenance? [y/N]')) === 'y'))
    Object.assign(secrets, await authorize(client))
  const cmdAfter = settings.maintenance && (await ask('Configure an HTTPS alert webhook? [y/N]')) === 'y'
  const config = {
    name: worker,
    main: 'worker.mjs',
    compatibility_date: '2026-06-01',
    workers_dev: true,
    preview_urls: false,
    durable_objects: { bindings: [{ name: 'TRACKER', class_name: 'Tracker' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['Tracker'] }],
    vars: { PROJECT: project, ORIGIN: origin, CLIENT_ID: client, INTERVAL: String(settings.interval) },
    triggers: { crons: settings.maintenance ? ['*/15 * * * *'] : [] },
  }
  write('wrangler.json', config)
  cmd('cf', ['deploy'])
  cmd('cf', ['secret', 'bulk'], JSON.stringify(secrets))
  if (secrets.ACTIVATION)
    console.log(
      'Save this one-use owner activation code privately now. It is not saved to disk.\n' +
        secrets.ACTIVATION,
    )
  if (cmdAfter) cmd('cf', ['secret', 'put', 'ALERT_URL'])
  const endpoint = (
    await ask('Paste the https://' + worker + '.YOURNAME.workers.dev address printed by Wrangler')
  ).replace(/\/$/, '')
  if (!new RegExp('^https://' + worker + '\\.[a-z0-9-]+\\.workers\\.dev$').test(endpoint))
    throw Error('Unexpected Worker URL.')
  write('dist/health.json', { project })
  write('dist/service.json', { apiKey, authDomain, appId, projectId: project, endpoint })
  cmd('firebase', ['deploy', '--only', 'hosting', '--project', project])
  console.log(
    'Open ' +
      origin +
      ' and sign in as the designated owner. Check the Health page after the scheduled checks.',
  )
} finally {
  rl.close()
}
