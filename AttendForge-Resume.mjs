// AttendForge 1.0.0 — resume a prepared setup.mjs --maintenance run.
// Keep in the operator folder, outside site/. No secrets are written to disk here.
import { createInterface } from 'node:readline/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import { createServer } from 'node:http'
import { randomBytes, createHash } from 'node:crypto'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const rl = createInterface({ input: process.stdin, output: process.stdout })
const ask = async (text) => (await rl.question(text + ' ')).trim()
const random = () => randomBytes(32).toString('base64url')
let active, callback
function closeServer() {
  active?.close()
  active?.closeAllConnections()
  active = undefined
}
rl.on('SIGINT', () => { closeServer(); rl.close(); process.exit(130) })
async function reserve() {
  for (const port of [49217, 42817, 37121, 0]) {
    const srv = createServer((_req, res) => { res.writeHead(404); res.end() })
    try {
      await new Promise((resolve,reject) => {
        srv.once('error', reject)
        srv.listen({ host:'127.0.0.1', port, exclusive:true }, () => {
          srv.off('error', reject)
          resolve()
        })
      })
      active = srv
      return srv
    } catch (e) {
      console.log('Cannot open 127.0.0.1 port ' + (port || 'auto') + ' (' + e.code + ').')
      if (!['EADDRINUSE', 'EACCES', 'EPERM'].includes(e.code)) break
    }
  }
  throw Error('Could not open a local port. Review the error codes above. No cloud changes were made.')
}
async function authorize(web, publishers, dedicated) {
  const client_id = web.client_id
  const state = random(), verifier = random(), srv = await reserve()
  callback = 'http://127.0.0.1:' + srv.address().port + '/consent'
  console.log('In https://console.cloud.google.com/auth/clients open the SAME Firebase web client.')
  console.log('Under Authorized redirect URIs, add this exact address if missing, then Save:')
  console.log(callback)
  console.log('Keep existing Firebase URLs. Leave this window open. No new JSON is needed.')
  await ask('Once saved, press Enter to get your Google sign-in link.')
  const params = new URLSearchParams({
    client_id, response_type: 'code', scope: 'openid email', access_type: 'offline',
    prompt: 'consent select_account', state, redirect_uri: callback,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  })
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(Error('Consent expired. Run the helper again.')), 600000)
    let done = false
    function finish(error, code) {
      if (done) return
      done = true
      clearTimeout(timer)
      srv.close()
      if (error) reject(error)
      else resolve(code)
    }
    srv.once('error', (e) => finish(Error('Local consent failed: ' + e.code)))
    srv.removeAllListeners('request')
    srv.on('request', (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('Connection','close')
      res.setHeader('Content-Type','text/plain; charset=utf-8')
      const bad = () => { res.writeHead(400); res.end('Invalid request.') }
      if (done || req.method !== 'GET' || req.headers.host !== new URL(callback).host ||
          !req.url.startsWith('/consent?')) return bad()
      const url = new URL(req.url, callback)
      if (url.pathname !== '/consent' || url.searchParams.get('state') !== state) return bad()
      const code = url.searchParams.get('code')
      res.end('Return to the AttendForge terminal. You may close this tab.')
      finish(code ? null : Error('Google authorization cancelled.'), code)
    })
    console.log('Open on THIS computer in your browser. Sign in with the dedicated account within 10 minutes.')
    console.log('https://accounts.google.com/o/oauth2/v2/auth?' + params)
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

function wrangler(args, input) {
  const windows = process.platform === 'win32'
  const result = spawnSync(windows ? 'npx.cmd' : 'npx', ['--yes','wrangler@4.176.0', ...args], {
    stdio: input ? ['pipe','inherit','inherit'] : 'inherit', input, shell: windows,
  })
  if (result.status !== 0) throw Error('Cloudflare step failed: ' + args.join(' ') + '. Check the Wrangler message above.')
}
function readJson(file, prefix = '') {
  try {
    const raw = fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').trim()
    if (!raw.startsWith(prefix)) throw Error()
    return JSON.parse(raw.slice(prefix.length))
  } catch { return null }
}
try {
  console.log('AttendForge 1.0.0 | Resume maintenance setup')
  const settings = readJson('wrangler.json')
  const config = readJson('site/config.js','window.AF_CONFIGURATION=')
  const project = settings?.vars?.PROJECT
  const creators = settings?.vars?.CREATORS
  if (!settings?.name || !project || !creators || config?.projectId !== project ||
      !config?.appId || !config?.apiKey || !fs.existsSync('worker.mjs') || !fs.existsSync('site/sw.js'))
    throw Error('Put this file beside setup.mjs and wrangler.json in the existing prepared AttendForge folder.')
  console.log('Worker:', settings.name, '| Firebase:', project)
  console.log('Publisher access:', creators === '*' ? 'PUBLIC' : creators)
  console.log('Check these settings match your intended deployment. Ctrl+C cancels.')
  const path = (await ask('Path to existing Google web client JSON:')).replace(/^"|"$/g,'')
  const web = readJson(path)?.web
  if (!web?.client_id?.endsWith?.('.apps.googleusercontent.com') || typeof web.client_secret !== 'string' || !web.client_secret)
    throw Error('Check the path and use the existing Google Web OAuth client JSON.')
  if (web.project_id && web.project_id !== project) throw Error('The JSON belongs to another Google project.')
  console.log('Confirm this matches the web client used by Firebase Google sign-in:',web.client_id)
  const publishers = creators.split(',').map(x => x.trim().toLowerCase())
  const email = (await ask('Dedicated maintenance email (denied tracker access, never use your owner account):')).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || publishers.includes(email))
    throw Error('Use a separate Google account without tracker access.')
  const secrets = { ...(await authorize(web, publishers, email)), CLIENT_ID: web.client_id }
  closeServer()
  console.log('Sign in to Cloudflare with the original Worker account.')
  rl.pause()
  if (process.stdin.isTTY) process.stdin.setRawMode(false)
  wrangler(['login'])
  wrangler(['whoami'])
  if (process.stdin.isTTY) process.stdin.setRawMode(true)
  rl.resume()
  console.log('Continuing deploys the prepared files to ' + settings.name + ' and sets the Google maintenance secrets.')
  console.log('Check the account above. Cancel with Ctrl+C if it is wrong or if a newer release is already live.')
  if ((await ask('To deploy, type the Worker name ' + settings.name + ':')) !== settings.name)
    throw Error('Cancelled before deployment.')
  rl.close()
  wrangler(['deploy'])
  wrangler(['secret','bulk'],JSON.stringify(secrets))
  console.log('Maintenance credentials uploaded. Save the workers.dev URL and check its hostname in Firebase Authorized domains.')
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  closeServer()
  rl.close()
  if (callback) console.log('Remove temporary AttendForge redirect URIs after use (including ' + callback + ' and any old 49217 entry). Keep the Firebase redirect.')
}
