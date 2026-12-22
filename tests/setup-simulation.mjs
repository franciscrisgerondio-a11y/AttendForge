// Loaded only by local deployment tests with --import. Never run any real account commands.
import { syncBuiltinESMExports } from 'node:module'
import child from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import readline from 'node:readline/promises'
const project = 'demo-attendforge'
const target = JSON.parse(fs.readFileSync('wrangler.json'))
const origin = 'https://' + project + '.firebaseapp.com'
const endpoint = 'https://' + target.name + '.local-school.workers.dev'
const file = (f) => fs.readFileSync(f, 'utf8')
const actions = []
const fresh = process.env.FIXTURE_CONSENT
const mockEmail = 'maintenance@example.org'
const localFetch = globalThis.fetch
let verifierChallenge
if (fresh) {
  const log = console.log
  console.log = (...args) => {
    if (!String(args[0]).includes('accounts.google.com/o/oauth2/v2/auth?')) return log(...args)
    const params = new URL(String(args[0]).split('\n').at(-1)).searchParams
    assert.equal(params.get('scope'), 'openid email')
    assert.equal(params.get('access_type'), 'offline')
    assert.equal(params.get('code_challenge_method'), 'S256')
    verifierChallenge = params.get('code_challenge')
    const callback = params.get('redirect_uri')
    assert.equal(callback, 'http://127.0.0.1:49217/consent')
    const state = params.get('state')
    assert.ok(state && state.length >= 40)
    void (async () => {
      const bad = await localFetch(callback + '?code=local&state=invalid')
      assert.equal(bad.status, 400)
      const result = await localFetch(callback + '?code=local&state=' + state)
      assert.equal(result.status, 200)
      assert.equal(result.headers.get('cache-control'), 'no-store')
      assert.ok(!(await result.text()).includes(state))
      log('Local callback passed')
    })()
  }
}

const answers = {
  'Firebase project ID': project,
  'Firebase web app API key': 'local_only_abcdefghijklmnopq',
  'Firebase web app ID': '1:100:web:test',
  'Google web client ID': 'local.apps.googleusercontent.com',
  'Type the project ID': project,
  'Updating this existing': fresh ? 'n' : 'y',
  'Path to the downloaded': 'private/fixture-client.json',
  'Configure an HTTPS': 'n',
  'Reauthorize maintenance': 'n',
  'This replaces the read-only': project,
  'Paste the https': endpoint,
}
readline.createInterface = () => ({
  async question(prompt) {
    const key = Object.keys(answers).find((k) => prompt.startsWith(k))
    assert.ok(key, 'Unexpected local setup prompt ' + prompt)
    return answers[key]
  },
  close() {},
})
child.execFileSync = (name, args, options) => {
  assert.match(name, /^npx(.cmd)?$/)
  assert.equal(args[0], '--yes')
  assert.match(args[1], /^(wrangler@4.176.0|firebase-tools@16.0.1)$/)
  actions.push(args.slice(2).join(' '))
  if (args[2] === 'secret' && args[3] === 'bulk') {
    const data = JSON.parse(options.input)
    if (process.argv.includes('--monitor')) {
      assert.deepEqual(Object.keys(data), ['STATUS_KEY'])
      assert.equal(data.STATUS_KEY.length, 43)
      fs.writeFileSync('test-monitor-key', data.STATUS_KEY)
    } else {
      const settings = JSON.parse(file('private/settings.json'))
      const original = JSON.parse(
        Buffer.from(
          Array.from({ length: +data.SETTINGS_COUNT }, (_, i) => data['PART_' + i]).join(''),
          'base64',
        ).toString(),
      )
      assert.deepEqual(settings, original)
      if (fresh) {
        assert.equal(data.ACTIVATION.length, 43)
        assert.equal(data.MAINT_EMAIL, mockEmail)
        assert.equal(data.MAINT_REFRESH, 'test-offline-access')
        assert.equal(data.OAUTH_SECRET, 'test-client-secret')
        assert.equal(data.MAINT_SUB, 'local-account')
      } else {
        assert.ok(!data.ACTIVATION, 'updates must not replace activation codes')
        assert.ok(!data.MAINT_REFRESH, 'a routine update must not change the maintenance identity')
      }
    }
  }
  fs.writeFileSync('command-test.json', JSON.stringify(actions))
}
globalThis.fetch = async (url, opts) => {
  assert.equal(opts.redirect, 'error')
  if (fresh && url === 'https://oauth2.googleapis.com/token') {
    assert.equal(opts.body.get('code'), 'local')
    assert.equal(opts.body.get('client_id'), answers['Google web client ID'])
    assert.equal(opts.body.get('grant_type'), 'authorization_code')
    assert.equal(opts.body.get('client_secret'), 'test-client-secret')
    const { createHash } = await import('node:crypto')
    assert.equal(
      createHash('sha256').update(opts.body.get('code_verifier')).digest('base64url'),
      verifierChallenge,
    )
    return Response.json({ access_token: 'fake-access', refresh_token: 'test-offline-access' })
  }
  if (fresh && url === 'https://openidconnect.googleapis.com/v1/userinfo') {
    assert.equal(opts.headers.Authorization, 'Bearer fake-access')
    return Response.json({
      email_verified: true,
      sub: 'local-account',
      email: fresh === 'owner' ? JSON.parse(file('private/settings.json')).owner : mockEmail,
    })
  }
  if (url === origin + '/health.json')
    return Response.json({
      ...JSON.parse(file('dist/health.json')),
      ...(process.env.FIXTURE_STALE ? { release: 'previous-version' } : {}),
    })
  if (url === origin + '/') return new Response(file('dist/index.html'))
  if (url === origin + '/service.json') return Response.json(JSON.parse(file('dist/service.json')))
  if (url === endpoint + '/api') {
    assert.equal(opts.method, 'POST')
    assert.equal(opts.headers.Origin, origin)
    return new Response(null, { status: 401, headers: { 'Access-Control-Allow-Origin': origin } })
  }
  throw Error('No external connections in local test')
}
syncBuiltinESMExports()
