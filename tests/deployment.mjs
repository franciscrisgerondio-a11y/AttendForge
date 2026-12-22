import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join, dirname, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
const z = await JSZip.loadAsync(readFileSync(process.env.AF_ZIP || 'smoke.zip'))
const folder = mkdtempSync(join(tmpdir(), 'attendforge-check-'))
const file = (name) => join(folder, name)
function run(...args) {
  return execFileSync(process.execPath, args, { cwd: folder, encoding: 'utf8', timeout: 10000 })
}
function rejected(args, expected) {
  const r = spawnSync(process.execPath, ['setup.mjs', ...args], {
    cwd: folder,
    encoding: 'utf8',
    timeout: 7000,
  })
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, expected)
}
try {
  for (const f of Object.values(z.files)) {
    if (f.dir || f.name.startsWith('source/')) continue
    assert.ok(resolve(folder, f.name).startsWith(folder + sep))
    mkdirSync(dirname(file(f.name)), { recursive: true })
    writeFileSync(file(f.name), await f.async('nodebuffer'))
  }
  assert.match(run('setup.mjs', '--check'), /passed/)
  run('--check', 'worker.mjs')
  const plan = JSON.parse(run('setup.mjs', '--plan'))
  assert.deepEqual(plan.triggers.crons, ['*/15 * * * *'])
  assert.equal(plan.migrations[0].new_sqlite_classes[0], 'Tracker')
  assert.equal(plan.workers_dev, true)
  assert.equal(plan.preview_urls, false)
  const config = JSON.parse(readFileSync(file('firebase.json')))
  assert.equal(config.hosting.public, 'dist')
  const headers = Object.fromEntries(config.hosting.headers[0].headers.map((h) => [h.key, h.value]))
  assert.equal(headers['X-Frame-Options'], 'DENY')
  assert.match(headers['Content-Security-Policy'], /frame-ancestors 'none'/)
  const school = JSON.parse(readFileSync(file('dist/school.json')))
  for (const key of ['groups', 'roles', 'owner', 'fields', 'statuses', 'schedules', 'units'])
    assert.ok(!(key in school))
  if (process.env.WRANGLER) {
    writeFileSync(file('wrangler.json'), JSON.stringify(plan))
    const out = execFileSync(process.env.WRANGLER, ['deploy', '--dry-run', '--outdir', 'result'], {
      cwd: folder,
      encoding: 'utf8',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    })
    assert.match(out, /dry-run/)
    console.log('Generated Worker configuration and Wrangler dry run passed.')
  }
  rejected(['--update', '--check'], /matching private/)
  const saveProfile = (cfg) =>
    writeFileSync(file('private/deployment.json'), JSON.stringify({ id: school.id, ...cfg }))
  saveProfile({ groups: ['Deleted grade'] })
  rejected(['--update', '--check'], /removes existing groups/)
  saveProfile({ fields: ['Former field'] })
  rejected(['--update', '--check'], /renames student fields/)
  saveProfile({ groups: [], fields: [] })
  assert.match(run('setup.mjs', '--update', '--check'), /passed/)
  writeFileSync(file('wrangler.json'), JSON.stringify(plan))
  writeFileSync(file('simulation.mjs'), readFileSync('tests/setup-simulation.mjs'))
  const project = plan.vars.PROJECT,
    endpoint = 'https://' + plan.name + '.local-school.workers.dev'
  writeFileSync(
    file('private/fixture-client.json'),
    JSON.stringify({
      web: { client_id: 'local.apps.googleusercontent.com', client_secret: 'test-client-secret' },
    }),
  )
  const fresh = (kind) =>
    spawnSync(process.execPath, ['--import', './simulation.mjs', 'setup.mjs'], {
      cwd: folder,
      env: { ...process.env, FIXTURE_CONSENT: kind },
      encoding: 'utf8',
      timeout: 13000,
    })
  const deny = fresh('owner')
  assert.notEqual(deny.status, 0)
  assert.match(deny.stderr, /Use a separate verified account/)
  const first = fresh('dedicated')
  assert.equal(first.status, 0, first.stderr)
  assert.match(first.stdout, /Local callback passed/)
  assert.match(first.stdout, /one-use owner activation code/)
  assert.match(first.stdout, /checks passed/)
  for (const key of ['test-client-secret', 'test-offline-access', 'fake-access']) {
    assert.ok(!first.stdout.includes(key))
    for (const path of [
      'dist/service.json',
      'dist/health.json',
      'private/deployment.json',
      'wrangler.json',
    ])
      assert.ok(!readFileSync(file(path), 'utf8').includes(key))
  }
  console.log(
    'First deployment with real local consent callback, simulated Google responses, distinct identity requirement and credential isolation passed.',
  )
  saveProfile({
    project,
    endpoint,
    apiKey: 'local_only_abcdefghijklmnopq',
    appId: '1:100:web:test',
    client: 'local.apps.googleusercontent.com',
    groups: [],
    fields: [],
  })
  const simulate = (arg) => run('--import', './simulation.mjs', 'setup.mjs', arg)
  assert.match(simulate('--update'), /checks passed/)
  const log = () => JSON.parse(readFileSync(file('command-test.json')))
  assert.deepEqual(log(), [
    'login',
    'login',
    'deploy',
    'secret bulk',
    'deploy --only hosting --project ' + project,
  ])
  assert.match(simulate('--verify'), /boundary verified/)
  const stale = spawnSync(process.execPath, ['--import', './simulation.mjs', 'setup.mjs', '--verify'], {
    cwd: folder,
    encoding: 'utf8',
    timeout: 12000,
    env: { ...process.env, FIXTURE_STALE: '1' },
  })
  assert.notEqual(stale.status, 0)
  assert.match(stale.stderr, /Hosting version/)
  assert.match(simulate('--monitor'), /installMonitor/)
  assert.deepEqual(log(), ['login', 'secret bulk'])
  const monitorKey = readFileSync(file('test-monitor-key'), 'utf8')
  const monitor = readFileSync(file('private/AttendForgeMonitor.gs'), 'utf8')
  assert.ok(monitor.includes(monitorKey) && monitor.includes(endpoint))
  assert.ok(!monitor.includes('owner@example.org'))
  for (const f of Object.keys(z.files)
    .filter((f) => f.startsWith('dist/') && !f.endsWith('/'))
    .concat('dist/health.json', 'dist/service.json', 'private/deployment.json', 'wrangler.json')) {
    assert.ok(!readFileSync(file(f), 'utf8').includes(monitorKey))
  }
  console.log(
    'Simulated update, live verification, stale release detection and monitor setup with isolated secret passed.',
  )
  writeFileSync(file('dist/settings.json'), '{}')
  rejected(['--check'], /Unexpected public file/)
  rmSync(file('dist/settings.json'))
  writeFileSync(file('dist/app.js'), '')
  rejected(['--check'], /Package check failed/)
  console.log(
    'Local preflight, headers, public/private boundary, update protection and checksum checks passed.',
  )
} finally {
  rmSync(folder, { recursive: true, force: true })
}
