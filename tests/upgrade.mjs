import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'
import { spawnSync } from 'node:child_process'
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { initial, id } from '../src/model.js'
import { defaultStudio, snapshot } from '../src/themes.js'
const base = fs.mkdtempSync(path.join(tmpdir(), 'attendforge upgrade '))
const old = path.join(base, 'AttendForge'),
  current = path.join(base, 'New')
const read = (f) => fs.readFileSync(f, 'utf8')
const cli = (dir, args, env = {}) => {
  const res = spawnSync(process.execPath, args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
  if (res.status !== 0) throw Error((res.stdout + res.stderr).slice(-1800))
  return res.stdout
}
try {
  const zip = await JSZip.loadAsync(fs.readFileSync(process.argv[2]))
  for (const item of Object.values(zip.files)) {
    if (item.dir) continue
    const f = path.join(old, item.name)
    assert.ok(f.startsWith(old + path.sep))
    fs.mkdirSync(path.dirname(f), { recursive: true })
    fs.writeFileSync(f, await item.async('nodebuffer'))
  }
  fs.cpSync('operator', current, { recursive: true })
  const mock = path.join(base, 'simulate.mjs')
  fs.writeFileSync(
    mock,
    `
 import {syncBuiltinESMExports} from 'node:module'
 import readline from 'node:readline/promises'
 import proc from 'node:child_process'
 import fs from 'node:fs'
 const a=['attendforge','demo-attendforge','test-key','web-app','PUBLIC','attendforge']
 readline.createInterface=()=>({close(){},question:async(prompt)=>prompt.startsWith('Type')?'attendforge':a.shift()})
 proc.spawnSync=(exe,args)=>{
  fs.appendFileSync('calls.log',args.join(' ')+'\\n')
  return {status:0,stdout:JSON.stringify(['CLIENT_ID','OAUTH_SECRET','MAINT_SUB','MAINT_EMAIL','MAINT_REFRESH'].map(name=>({name})))}
 }
 syncBuiltinESMExports()
 `,
  )
  cli(old, ['--import', new URL('file:' + mock).href, 'setup.mjs'])
  const original = read(old + '/wrangler.json')
  const sample = read(old + '/site/config.js')
  const report = cli(current, ['--import', new URL('file:' + mock).href, 'update.mjs', '--from=' + old])
  assert.match(report, /Existing secret names verified/)
  assert.equal(read(current + '/wrangler.json'), original)
  assert.equal(read(current + '/site/config.js'), sample)
  assert.equal(read(old + '/wrangler.json'), original)
  assert.notEqual(read(current + '/site/sw.js'), read(old + '/site/sw.js'))
  const calls = read(current + '/calls.log')
  assert.match(calls, /deploy --keep-vars/)
  assert.doesNotMatch(calls, /secret (bulk|put|delete)/)
  const clean = await JSZip.loadAsync(fs.readFileSync(current + '/site/self-host.zip'))
  assert.ok(!clean.file('site/config.js') && !clean.file('wrangler.json') && !clean.file('site/sw.js'))
  console.log(
    'Old setup → simulated updater preserved name, bindings, Firebase and permissions. Cached assets changed and public ZIP stayed clean.',
  )
  if (process.env.AF_WRANGLER) {
    const bin = path.join(base, 'bin')
    fs.mkdirSync(bin)
    fs.writeFileSync(bin + '/npx', '#!/bin/sh\nshift 2\nexec "$AF_WRANGLER" "$@"\n', { mode: 0o755 })
    const v = cli(current, ['update.mjs', '--from=' + old, '--dry-run'], {
      PATH: bin + ':' + process.env.PATH,
    })
    assert.match(v, /Local dry run only/)
    console.log('Actual Wrangler deploy --dry-run passed locally, including static assets.')
  }
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'local', alg: 'RS256' }
  const now = Math.floor(Date.now() / 1000),
    project = 'demo-attendforge',
    origin = 'https://test.example.org'
  const options = (dir) =>
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'attendforge',
          modules: true,
          script: read(dir + '/worker.mjs'),
          compatibilityDate: '2026-06-01',
          bindings: { PROJECT: project, CREATORS: '*' },
          durableObjects: { HUB: { className: 'Hub', useSQLite: true } },
          outboundService: async () => Response.json({ keys: [jwk] }),
        },
      ],
    })
  const mf = new Miniflare(options(old)),
    device = id()
  const call = async (body, email = 'owner@example.org') => {
    const jwt = await new SignJWT({
      firebase: { sign_in_provider: 'google.com' },
      email,
      email_verified: true,
      auth_time: now,
    })
      .setIssuedAt()
      .setProtectedHeader({ alg: 'RS256', kid: 'local' })
      .setIssuer('https://securetoken.google.com/' + project)
      .setAudience(project)
      .setSubject(email)
      .setExpirationTime('10m')
      .sign(privateKey)
    const data = await (
      await mf.dispatchFetch(origin + '/api', {
        method: 'POST',
        headers: { Origin: origin, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, device }),
      })
    ).json()
    assert.ok(data.data, data.error)
    return data.data
  }
  try {
    const design = { ...initial(), shared: true, scheduleEnabled: false, studio: defaultStudio() }
    const { tid } = await call({
      action: 'publish',
      slug: 'upgrade-test',
      project: design,
      seed: { people: [{ id: 'A', name: 'Test person', qr: 'original-card' }], rows: [] },
    })
    const { code } = await call({
      action: 'invite',
      tid,
      email: 'staff@example.org',
      role: design.roles[0].id,
      groups: [],
    })
    await call({ action: 'accept', tid, code }, 'staff@example.org')
    const session = (await call({ action: 'state', tid })).sessions[0]
    await call({ action: 'scan', value: 'original-card', sid: session.id, event: id(), tid })
    const capabilities = new Set((process.env.AF_CAPABILITIES || 'contacts,portal').split(','))
    const hasContacts = capabilities.has('contacts')
    let priorKey
    if (hasContacts) {
      const oldRow = (await call({ action: 'state', tid })).students[0]
      await call({
        action: 'edit',
        tid,
        id: oldRow.id,
        name: oldRow.name,
        g: oldRow.g,
        contactEmail: 'pass@example.org',
      })
    }
    if (capabilities.has('portal')) {
      priorKey = (
        await call({
          action: 'managePass',
          tid,
          op: 'save',
          current: '',
          enabled: true,
          message: 'Welcome',
        })
      ).key
    }
    const before = await call({ action: 'profile', tid })
    await mf.setOptions(options(current))
    const after = await call({ action: 'profile', tid })
    assert.deepEqual(after.studio, before.studio)
    assert.equal(after.title, before.title)
    if (hasContacts) {
      const config = await call({ action: 'managePass', op: 'load', tid })
      assert.equal(config.key, priorKey || '')
      const { key } = await call({
        action: 'managePass',
        op: 'save',
        current: config.key,
        enabled: true,
        message: 'Welcome',
        tid,
      })
      const result = await call({ action: 'claimPass', tid, key }, 'pass@example.org')
      assert.equal(result.member.qr, 'original-card')
      console.log('QR email and portal state preserved, existing QR retrieved.')
    }
    const state = await call({ action: 'state', tid: 'upgrade-test' }, 'staff@example.org')
    assert.equal(state.students[0].qr, 'original-card')
    assert.equal(state.role.id, design.roles[0].id)
    assert.equal(state.designVersion, 'initial')
    assert.equal(
      (await call({ action: 'report', from: session.day, to: session.day, tid })).rows[0].status,
      'Present',
    )
    if (process.env.MEDIA_TEST) {
      const film = 'data:video/webm;base64,' + fs.readFileSync(process.env.MEDIA_TEST).toString('base64')
      const profile = await call({ action: 'profile', tid })
      const theme = snapshot({ ...design, ...profile })
      theme.studio.easy = { ...theme.studio.easy, film, framed: true, mobileLayers: [1, 0, 2, 3, 4] }
      const saved = await call({ action: 'design', tid, theme, version: profile.designVersion })
      const live = await call({ action: 'profile', tid }, 'staff@example.org')
      assert.equal(live.studio.easy.film, film)
      assert.equal(JSON.stringify(await call({ action: 'state', tid })).includes(film), false)
      theme.studio.easy.film = ''
      await call({ action: 'design', tid, theme, version: saved.version })
      assert.ok(!(await call({ action: 'profile', tid })).studio.easy.film)
      console.log('Hosted media save, staff profile, routine state separation and removal passed.')
    }
    if (process.env.CHECK_ROLLBACK) {
      await mf.setOptions(options(old))
      const prior = await call({ action: 'state', tid: 'upgrade-test' }, 'staff@example.org')
      assert.equal(prior.students[0].qr, 'original-card')
      assert.equal(prior.role.id, design.roles[0].id)
      assert.equal(
        (await call({ action: 'report', from: session.day, to: session.day, tid })).rows[0].status,
        'Present',
      )
      assert.deepEqual((await call({ action: 'profile', tid })).studio, before.studio)
      console.log('Previous Worker read the upgraded tracker, saved design, permissions and attendance.')
    }
    console.log(
      'Local Previous release → current Worker upgrade retained the existing URL alias, staff assignment, QR credential and attendance record.',
    )
  } finally {
    await mf.dispose()
  }
} finally {
  fs.rmSync(base, { recursive: true, force: true })
}
