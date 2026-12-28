// The operator wizard in a disposable directory. No account, network login or real Wrangler invocation.
import assert from 'node:assert/strict'
import proc from 'node:child_process'
import readline from 'node:readline/promises'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
const prior = process.cwd(),
  dir = fs.mkdtempSync(join(tmpdir(), 'af-operator-'))
const client_id = 'test-client.apps.googleusercontent.com'
const nonce = crypto.randomUUID()
const email = nonce + 'publisher-setup-fixture-93@example.org'
const answers = {
  'Choose a new': 'example-test',
  'Firebase project ID': 'demo-attendforge',
  'Firebase web API': 'example-key',
  'Firebase web app ID': 'example-app',
  'Allowed publisher': process.env.PUBLIC10 ? 'PUBLIC' : email,
  'Type example-test': 'example-test',
  'Web OAuth': client_id,
  'Dedicated Google': nonce + 'service-setup-fixture-47@example.org',
  'Path to': 'fixture.json',
}
readline.createInterface = () => ({
  close() {},
  async question(q) {
    const key = Object.keys(answers).find((k) => q.startsWith(k))
    assert.ok(key, q)
    return answers[key]
  },
})
const commands = []
proc.spawnSync = (command, args, options) => {
  const tail = args.filter((a) => a !== '--yes' && !a.startsWith('wrangler@'))
  commands.push(tail.join(' '))
  if (tail[0] === 'secret') {
    const data = JSON.parse(options.input)
    assert.equal(data.CLIENT_ID, client_id)
    assert.equal(data.MAINT_REFRESH, nonce + 'fixture-refresh')
    assert.equal(data.OAUTH_SECRET, nonce + 'fixture-secret')
    assert.equal(data.MAINT_EMAIL, nonce + 'service-setup-fixture-47@example.org')
    assert.equal(data.MAINT_SUB, nonce + 'fixture-id')
  }
  return { status: 0 }
}
syncBuiltinESMExports()
const log = console.log
const localFetch = globalThis.fetch
const local = (url) => localFetch(url, { headers: { Connection: 'close' } })
let user = email,
  callbackTest
console.log = (...args) => {
  const msg = String(args[0])
  if (!msg.includes('accounts.google.com/o/oauth2')) return
  const p = new URL(msg.split('\n').at(-1)).searchParams
  const target = p.get('redirect_uri')
  assert.equal(target, 'http://127.0.0.1:49217/consent')
  assert.equal(p.get('access_type'), 'offline')
  assert.equal(p.get('scope'), 'openid email')
  assert.equal(p.get('client_id'), client_id)
  callbackTest = (async () => {
    const reply = await local(target + '?code=demo&state=other')
    assert.equal(reply.status, 400)
    const ok = await local(target + '?code=demo&state=' + p.get('state'))
    assert.equal(ok.status, 200)
    assert.equal(ok.headers.get('cache-control'), 'no-store')
    await ok.text()
  })()
}
globalThis.fetch = async (url, options) => {
  if (url === 'https://oauth2.googleapis.com/token') {
    assert.equal(options.body.get('code'), 'demo')
    assert.equal(options.body.get('client_secret'), nonce + 'fixture-secret')
    return Response.json({
      refresh_token: nonce + 'fixture-refresh',
      access_token: nonce + 'fixture-access',
    })
  }
  assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo')
  assert.equal(options.headers.Authorization, 'Bearer ' + nonce + 'fixture-access')
  return Response.json({ sub: nonce + 'fixture-id', email: user, email_verified: true })
}
try {
  fs.cpSync('operator', dir, { recursive: true })
  const file = pathToFileURL(join(dir, 'setup.mjs')).href
  fs.writeFileSync(
    join(dir, 'fixture.json'),
    JSON.stringify({ web: { client_id, client_secret: nonce + 'fixture-secret' } }),
  )
  process.argv.push('--maintenance')
  await assert.rejects(import(file + '?publisher'), /separate verified account/)
  await callbackTest
  assert.deepEqual(commands, [])
  fs.rmSync('wrangler.json')
  user = nonce + 'service-setup-fixture-47@example.org'
  await import(file + '?operator')
  await callbackTest
  assert.deepEqual(commands, ['login', 'deploy', 'secret bulk'])
  const config = JSON.parse(fs.readFileSync('wrangler.json'))
  assert.equal(config.name, 'example-test')
  assert.equal(config.vars.CREATORS, process.env.PUBLIC10 ? '*' : email)
  assert.deepEqual(config.triggers.crons, ['*/15 * * * *'])
  assert.deepEqual(config.migrations[0].new_sqlite_classes, ['Hub'])
  const file1 = fs.readFileSync('site/sw.js', 'utf8')
  process.argv.pop()
  fs.appendFileSync('site/app.css', '\n/* update */')
  await import(file + '?upgrade')
  assert.deepEqual(commands.slice(3), ['login', 'deploy'])
  assert.deepEqual(JSON.parse(fs.readFileSync('wrangler.json')), config)
  assert.notEqual(fs.readFileSync('site/sw.js', 'utf8'), file1)
  for (const name of fs.readdirSync('site')) {
    const data = fs.readFileSync('site/' + name, 'utf8')
    for (const term of [
      nonce + 'fixture-refresh',
      nonce + 'fixture-secret',
      nonce + 'fixture-access',
      email,
      user,
    ])
      assert.ok(!data.includes(term), name)
  }
  log(
    'Shared service setup passed simulated deployment, real loopback consent with mock Google, separate account enforcement, secret isolation and upgrade cache refresh.',
  )
} finally {
  process.chdir(prior)
  fs.rmSync(dir, { recursive: true, force: true })
}
