// Run from a fresh @VERSION@ folder. The original operator folder stays untouched.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const dry = process.argv.includes('--dry-run')
const verify = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const ask = async (prompt) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await rl.question(prompt + ' ')).trim()
  } finally {
    rl.close()
  }
}
const has = fs.existsSync,
  read = (f) => fs.readFileSync(f, 'utf8')
function wrangler(args, output = false) {
  const bin = process.platform === 'win32' ? 'cmd.exe' : 'npx'
  // Only constant argument lists are executed. User input never enters a command.
  const fixed = ['--yes', 'wrangler@4.176.0', ...args]
  const result = spawnSync(bin, bin === 'cmd.exe' ? ['/d', '/c', 'npx.cmd', ...fixed] : fixed, {
    stdio: ['inherit', output ? 'pipe' : 'inherit', 'inherit'],
    encoding: 'utf8',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  })
  verify(
    result.status === 0,
    'Cloudflare could not complete ' +
      args.slice(0, 2).join(' ') +
      '. Check the message above and the selected account.',
  )
  return result.stdout
}
try {
  console.log('AttendForge @VERSION@ | Upgrade the existing shared service')
  const defaults = [
    path.join(os.homedir(), 'Documents', 'AttendForge'),
    path.resolve('..', 'AttendForge'),
    process.cwd(),
  ]
  const guess = defaults.find(
    (f) => has(path.join(f, 'wrangler.json')) && has(path.join(f, 'site', 'config.js')),
  )
  const dir =
    process.argv.find((v) => v.startsWith('--from='))?.slice(7) ||
    (
      await ask('Existing AttendForge folder' + (guess ? ' (Enter for ' + guess + ')' : '') + ':')
    ).replace(/^"|"$/g, '') ||
    guess
  verify(
    dir && has(path.join(dir, 'wrangler.json')) && has(path.join(dir, 'site', 'config.js')),
    'Choose your original configured folder containing wrangler.json and site/config.js. Run Update-Windows.cmd again.',
  )
  const prior = JSON.parse(read(path.join(dir, 'wrangler.json')))
  const prefix = 'window.AF_CONFIGURATION='
  const raw = read(path.join(dir, 'site', 'config.js')).trim()
  verify(raw.startsWith(prefix), 'Unexpected format in site/config.js.')
  let web
  try {
    web = JSON.parse(raw.slice(prefix.length))
  } catch {
    throw Error('Cannot read site/config.js. Use your original operator folder.')
  }
  verify(
    /^[a-z][a-z0-9-]{2,52}$/.test(prior.name) &&
      prior.main === 'worker.mjs' &&
      prior.vars?.PROJECT === web.projectId &&
      /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(web.projectId) &&
      web.authDomain === web.projectId + '.firebaseapp.com' &&
      typeof web.apiKey === 'string' &&
      web.apiKey &&
      typeof web.appId === 'string' &&
      web.appId &&
      typeof prior.vars.CREATORS === 'string' &&
      prior.vars.CREATORS,
    'Worker or Firebase settings do not match. No deployment made.',
  )
  const settings = {
    name: prior.name,
    main: 'worker.mjs',
    compatibility_date: '2026-06-01',
    workers_dev: true,
    preview_urls: false,
    assets: { directory: './site', binding: 'ASSETS', run_worker_first: ['/api'] },
    vars: { PROJECT: web.projectId, CREATORS: prior.vars.CREATORS },
    durable_objects: { bindings: [{ name: 'HUB', class_name: 'Hub' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['Hub'] }],
    triggers: { crons: ['*/15 * * * *'] },
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  verify(
    same(settings, prior),
    'Custom Worker configuration found. This updater accepts the standard @OLDEST@ through @PREVIOUS@ configuration only. No deployment made.',
  )
  if (has('wrangler.json'))
    verify(
      same(settings, JSON.parse(read('wrangler.json'))),
      'Different target already configured. Extract a fresh copy.',
    )
  console.log(
    'Worker:',
    settings.name,
    '| Firebase:',
    web.projectId,
    '| Registration:',
    prior.vars.CREATORS === '*' ? 'PUBLIC' : 'Restricted',
  )
  await (await import('./kit.cjs')).default()
  fs.writeFileSync('wrangler.json', JSON.stringify(settings, null, 2))
  const { projectId, apiKey, appId, authDomain } = web
  fs.writeFileSync('site/config.js', prefix + JSON.stringify({ projectId, apiKey, appId, authDomain }))
  fs.writeFileSync('site/health.json', JSON.stringify({ project: projectId }))
  const hash = createHash('sha256')
  for (const f of fs.readdirSync('site').sort())
    if (f !== 'sw.js') hash.update(fs.readFileSync('site/' + f))
  fs.writeFileSync(
    'site/sw.js',
    read('sw-template.js').replace('RELEASE', hash.digest('hex').slice(0, 24)),
  )
  wrangler(['deploy', '--dry-run', '--keep-vars'])
  if (!dry) {
    wrangler(['login'])
    wrangler(['whoami'])
    console.log('Verify the original Cloudflare account above. Keep the old folder as a rollback copy.')
    verify(
      (await ask(
        'Type ' + settings.name + ' to upgrade the existing Worker, or press Enter to cancel:',
      )) === settings.name,
      'Cancelled before deployment.',
    )
    const list = () =>
      JSON.parse(wrangler(['secret', 'list', '--format', 'json'], true)).map((s) => s.name)
    const before = list()
    const expected = ['MAINT_EMAIL', 'MAINT_SUB', 'CLIENT_ID', 'MAINT_REFRESH', 'OAUTH_SECRET']
    if (!expected.every((k) => before.includes(k))) {
      console.log('The five monitoring secrets were not all found. Check your Cloudflare account.')
      verify(
        !before.some((k) => expected.includes(k)) &&
          (await ask('Only for sites without Google monitoring, type SKIP to continue:')) === 'SKIP',
        'Stopped before deployment.',
      )
    }
    wrangler(['deploy', '--keep-vars'])
    console.log('Worker deployed. Checking existing secret names…')
    const after = list()
    verify(
      before.every((k) => after.includes(k)),
      'Update published. Review secrets in Cloudflare before sharing.',
    )
    console.log(
      'Update complete. Existing secret names verified. Reopen the same URL on each device and check for @VERSION@.',
    )
  } else console.log('Local dry run only. No changes to Cloudflare.')
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
