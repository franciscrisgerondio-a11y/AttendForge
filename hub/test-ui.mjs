import { WebSocketServer } from 'ws'
import { chromium, webkit, firefox } from '@playwright/test'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { initial } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
export async function test(mf, origin, token, request) {
  const name = process.env.ENGINE || 'chromium'
  const browser = await { chromium, webkit, firefox }[name].launch(
    name === 'chromium' ? { args: ['--no-sandbox'], executablePath: process.env.CHROME } : {},
  )
  let dir = (process.env.AF_OPERATOR || 'operator') + '/site/'
  const creds = await Promise.all(
    ['owner@example.org', 'guest@example.org'].map(async (email) => ({
      uid: email,
      email,
      token: await token(email),
    })),
  )
  const headers = Object.fromEntries(
    readFileSync(dir + '_headers', 'utf8')
      .trim()
      .split('\n')
      .slice(1)
      .map((s) => s.trim().split(/: (.*)/)),
  )
  const server = createServer(async (req, res) => {
    const path = req.url === '/' ? 'index.html' : req.url.slice(1)
    if (path === 'api') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const response = await mf.dispatchFetch(origin + '/api', {
        method: 'POST',
        headers: {
          Origin: origin,
          Authorization: req.headers.authorization,
          'X-AF-Portal': req.headers['x-af-portal'] || '',
          'Content-Type': 'application/json',
        },
        body: Buffer.concat(chunks).toString(),
      })
      res.writeHead(response.status, { 'Content-Type': 'application/json' })
      res.end(await response.text())
      return
    }
    if (path === 'config.js' || path === 'sw.js') {
      res.writeHead(200, { ...headers, 'content-type': 'text/javascript' })
      return res.end(
        path === 'sw.js' ? readFileSync(dir + '../sw-template.js') : 'window.AF_CONFIGURATION={}',
      )
    }
    if (!/^[\w.-]+$/.test(path) || !existsSync(dir + path)) {
      res.writeHead(404)
      return res.end()
    }
    const type = {
      html: 'text/html',
      css: 'text/css',
      js: 'text/javascript',
      png: 'image/png',
      webmanifest: 'application/manifest+json',
    }[path.split('.').at(-1)]
    res.writeHead(200, { ...headers, 'content-type': type || 'text/plain' })
    if (path === 'auth.js')
      return res.end(
        'const u=' +
          JSON.stringify(creds) +
          '[Number(localStorage.actor||0)];u.getIdToken=async()=>u.token;window.afHosted={auth:{currentUser:localStorage.startSignedOut?null:u},ready:async()=>{},login:async()=>{window.afHosted.auth.currentUser=u;return u},logout:async()=>{window.afHosted.auth.currentUser=null}}',
      )
    res.end(readFileSync(dir + path))
  })
  const relay = new WebSocketServer({ noServer: true })
  server.on('upgrade', async (req, socket, head) => {
    try {
      const proxied = await mf.dispatchFetch(origin + req.url, {
        headers: {
          Origin: origin,
          Upgrade: 'websocket',
          'Sec-WebSocket-Protocol': req.headers['sec-websocket-protocol'],
        },
      })
      if (!proxied.webSocket) throw Error('WS ' + proxied.status + ' ' + (await proxied.text()))
      const inner = proxied.webSocket
      relay.handleUpgrade(req, socket, head, (outer) => {
        outer.on('message', (m) => inner.send(m.toString()))
        inner.addEventListener('message', (e) => outer.send(e.data))
        inner.addEventListener('close', (e) => outer.close(e.code === 4001 ? 4001 : 1000))
        outer.on('close', () => {
          try {
            inner.close()
          } catch {}
        })
        inner.accept()
      })
    } catch (e) {
      console.log(e.message)
      socket.destroy()
    }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  const errors = []
  const make = async (actor) => {
    const ctx = await browser.newContext({
      viewport: { width: actor ? 360 : 1280, height: 850 },
      reducedMotion: process.env.AF_CAPTURE ? 'reduce' : 'no-preference',
      timezoneId: 'Asia/Manila',
    })
    await ctx.addInitScript((i) => {
      if (window === window.top) localStorage.actor = i
    }, actor)
    const p = await ctx.newPage()
    p.setDefaultTimeout(24000)
    p.on('pageerror', (e) => {
      console.log('pageerror', e.stack?.slice(0, 420))
      errors.push(e.message)
    })
    p.on('console', (e) => {
      if (e.type() === 'error') console.log('console', e.text().slice(0, 128))
    })
    return p
  }
  const p = await make(0),
    g = await make(1)
  const click = async (name, root = p) => {
    const target = root.getByRole('button', { name, exact: true }).first()
    if (
      [
        'Settings',
        'Scan',
        'Records',
        'Members',
        'Overview',
        'Scanner',
        'Sessions',
        'Team',
        'Reports',
        'Health',
        'Activity',
        'Sign out',
        'Exit preview',
      ].includes(name) &&
      !(await target.isVisible())
    ) {
      const menu = root.getByRole('button', { name: 'Menu', exact: true }).first()
      if (await menu.isVisible()) await menu.click()
    }
    if (['Settings', 'Team', 'Activity', 'Health'].includes(name) && !(await target.isVisible())) {
      const drawer = root.locator('.afDrawer[open] .navExtra summary')
      if (await drawer.isVisible()) await drawer.click()
      else await root.getByRole('button', { name: 'More', exact: true }).first().click()
    }
    await target.click()
  }
  const see = (re, page = p) => page.getByText(re).first().waitFor()
  try {
    if (process.env.AF_NAV_TEST) {
      const old = process.env.AF_NAV_TEST === 'baseline'
      const capture = async (label) => {
        for (const width of [320, 390, 768, 1280]) {
          await p.setViewportSize({ width, height: 844 })
          await p.evaluate(() => document.fonts.ready)
          await p.waitForTimeout(200)
          const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
          if (!old) assert.ok(overflow <= 1, label + ' overflow ' + overflow + ' at ' + width)
          if (process.env.PROOF)
            await p.screenshot({
              path: process.env.PROOF + '/' + label + width + '.png',
              animations: 'disabled',
            })
        }
      }
      await p.goto(url + '#shared')
      await see('No shared trackers yet')
      await capture('New')
      const { data, error } = await request({
        action: 'publish',
        project: {
          ...initial(),
          studio: defaultStudio(),
          shared: false,
          scheduleEnabled: false,
          title: 'Robotics Club',
        },
      })
      assert.ok(data, error)
      const tid = data.tid
      await p.goto(url + '#t=' + tid)
      await p.locator('.trackerHeading h1').waitFor()
      await capture('Setup')
      if (!old) {
        await click('More')
        await p.keyboard.press('Escape')
        await p.waitForFunction(() => document.activeElement.getAttribute('aria-label') === 'More')
        await click('More')
        await click('Settings')
        await p.locator('.trackerHeading h1').getByText('Settings').waitFor()
        await click('Overview')
        await click('Add members')
        await p.locator('.memberTools').waitFor()
        await click('Add member')
        await p.getByLabel('Member ID', { exact: true }).first().fill('AB12')
        await p.getByLabel('Member name', { exact: true }).first().fill('Alex Rivera')
        await click('Save', p.locator('dialog[open]'))
        await p.locator('.afOnboard button.primary').getByText('Open session').waitFor()
        await click('Open session', p.locator('.afOnboard'))
        await p.getByLabel('Session name', { exact: true }).fill('Orientation')
        await click('Save', p.locator('dialog[open]'))
        await click('Start scanning', p.locator('.afOnboard'))
        await see('Start camera')
        await click('Dismiss checklist')
        await p.reload()
        await p.locator('.trackerHeading h1').waitFor()
        assert.equal(await p.locator('.afOnboard').count(), 0)
        await p.setViewportSize({ width: 390, height: 844 })
        await click('Reports')
        await p.locator('.trackerHeading h1').getByText('Reports').waitFor()
        await click('Scanner')
        await see('Start camera')
        await click('Team')
        await p.locator('.trackerHeading h1').getByText('Team').waitFor()
        await p.keyboard.press('Control+k')
        await p.locator('dialog[open] input').first().waitFor()
        await p.keyboard.press('Escape')
      }
      await click('My trackers')
      await p.locator('.afProjects').waitFor()
      await capture('Returning')
      if (!old) {
        await click('More')
        await click('List view')
        await p.keyboard.press('Escape')
        await p.locator('.afProjects[data-view=list]').waitFor()
        await p.locator('.afResume').click()
        await p.locator('.trackerHeading h1').waitFor()
        await p.locator('.trackerTools select').first().selectOption('fil')
        await click('Higit pa')
        await click('Mga setting')
        await p.locator('.trackerHeading h1').getByText('Mga setting').waitFor()
      }
      assert.deepEqual(errors, [])
      console.log('Navigation and onboarding passed')
      return
    }
    if (process.env.PASS_TEST || process.env.MEMBERGROUPS || process.env.THEME_SWITCH) {
      const { data, error } = await request({
        action: 'publish',
        project: {
          ...initial(),
          studio: defaultStudio(),
          shared: true,
          scheduleEnabled: false,
          ...(process.env.AF_CAPTURE
            ? {
                title: 'International Robotics Society • Annual Convention',
                brand: '#681F52',
                logo: 'data:image/png;base64,' + readFileSync(dir + 'icon192.png').toString('base64'),
              }
            : {}),
          groups: ['Blue', 'Gold'],
          defaultGroup: 'Gold',
        },
      })
      assert.ok(data, error)
      const { tid } = data
      const state = async () => (await request({ tid, action: 'state' })).data
      assert.equal((await state()).defaultGroup, 'Gold')
      await p.goto(url + '#t=' + tid)
      await see('My trackers')
      if (process.env.PASS_TEST) {
        await click('Members')
        await p
          .locator('input[accept=".csv"]')
          .first()
          .setInputFiles({
            name: 'portal.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from(
              'Member ID,Member Name,Email,Group\n001,Alex Li,guest@example.org,Gold\n002,Jo Lee,other@example.org,Blue\n003,No Address,,Blue',
            ),
          })
        await click('Save', p.locator('dialog[open]'))
        const toolbar = p.locator('.memberTools')
        await toolbar.getByRole('button', { name: 'Share QR portal' }).waitFor()
        const heights = await toolbar.evaluate((el) =>
          Array.from(el.children, (x) => x.offsetHeight).filter(Boolean),
        )
        assert.ok(heights.length >= 6 && heights.every((h) => h === 48), JSON.stringify(heights))
        await click('Share QR portal')
        const dialog = p.locator('dialog.passPanel')
        await dialog.locator('textarea').fill('Welcome, {{FirstName}}!')
        await click('Enable portal', dialog)
        const link = await dialog.getByLabel('Portal link').inputValue()
        const key = new URLSearchParams(new URL(link).hash.slice(1)).get('pass')
        if (process.env.AF_CAPTURE) {
          await click('Close', dialog)
          const guest = await make(1)
          await guest.addInitScript(() => (localStorage.startSignedOut = '1'))
          await guest.goto(link)
          await guest.waitForSelector('.afPortalName')
          for (const mode of ['Light', 'Dark']) {
            if (mode === 'Dark') await p.locator('.track .afMode').click()
            await p.locator('.hubBar.' + mode).waitFor()
            for (const width of [390, 1280]) {
              for (const page of [p, guest]) {
                await page.setViewportSize({ width, height: 844 })
                await page.evaluate(() => document.fonts.ready)
                await page.waitForTimeout(400)
              }
              const path = process.env.PROOF + '/' + mode + width
              await p.locator('.hubBar').screenshot({ path: path + 'bar.png', animations: 'disabled' })
              await guest.screenshot({ path: path + 'gate.png', animations: 'disabled' })
            }
          }
          assert.deepEqual(errors, [])
          console.log('Captured eight organizer views')
          return
        }
        const appearance = async (key, extra = '') => {
          const res = await mf.dispatchFetch(origin + '/api', {
            method: 'POST',
            headers: { Origin: origin, 'Content-Type': 'application/json', 'X-AF-Portal': 'appearance' },
            body: JSON.stringify({ tid, key, extra }),
          })
          assert.match(res.headers.get('cache-control'), /no-store/)
          return res.json()
        }
        const publicData = await appearance(key)
        assert.ok(publicData.theme?.title)
        assert.deepEqual(Object.keys(publicData), ['theme'])
        for (const name of ['card', 'members', 'students', 'owner', 'roles', 'message', 'key'])
          assert.equal(name in publicData.theme, false)
        assert.ok((await appearance(crypto.randomUUID())).error)
        assert.ok((await appearance(key, 'x'.repeat(513))).error)
        const claim = (account = 'guest@example.org') =>
          request({ tid, action: 'claimPass', key, student: '002', email: 'other@example.org' }, account)
        assert.ok((await claim('unknown@example.org')).error)
        assert.ok((await request({ tid, action: 'managePass', op: 'load' }, 'guest@example.org')).error)
        assert.ok((await request({ tid, action: 'state' }, 'guest@example.org')).error)
        assert.ok((await request({ tid, action: 'qrMail', op: 'load' })).error)
        async function download(page, label) {
          const event = page.waitForEvent('download')
          await click(label, page)
          const file = await event
          const { PNG } = await import('pngjs')
          const jsQR = (await import('jsqr')).default
          const { width, height, data } = PNG.sync.read(readFileSync(await file.path()))
          return jsQR(new Uint8ClampedArray(data), width, height)?.data
        }
        assert.equal(await download(p, 'Download poster'), link)
        const roster = (await state()).students
        const first = roster.find((x) => x.id === '001'),
          second = roster.find((x) => x.id === '002')
        await g.goto(link)
        await see('Welcome, Alex!', g)
        assert.equal(await download(g, 'Download PNG'), first.qr)
        for (const width of [390, 768, 1440]) {
          await g.setViewportSize({ width, height: 844 })
          assert.ok(await g.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
          if (process.env.PROOF)
            await g.screenshot({ path: process.env.PROOF + '/Portal-' + width + '.png' })
        }
        await g.emulateMedia({ media: 'print' })
        assert.ok(await g.locator('.pass').isVisible())
        assert.ok(!(await g.getByText('Download PNG').isVisible()))
        await g.emulateMedia({ media: 'screen' })
        await click('Refresh status', dialog)
        await see('1 of 2 eligible members claimed')
        if (process.env.PROOF) await p.screenshot({ path: process.env.PROOF + '/Portal-owner.png' })
        assert.equal((await claim('other@example.org')).data.member.qr, second.qr)
        const result = await claim()
        assert.equal(result.data.member.qr, first.qr)
        assert.ok(!JSON.stringify(result).includes(second.qr))
        assert.ok(!JSON.stringify(result).includes('other@example.org'))
        await click('Block', dialog)
        await see('Allow')
        assert.ok((await claim()).error)
        await click('Allow', dialog)
        await see('2 of 2 eligible members claimed')
        assert.ok((await request({ tid, action: 'rotate', id: first.id })).data)
        const replaced = (await claim()).data.member.qr
        assert.notEqual(replaced, first.qr)
        await click('Refresh pass', g)
        await see('Welcome, Alex!', g)
        assert.equal(await download(g, 'Download PNG'), replaced)
        p.once('dialog', (d) => d.accept())
        await click('Disable portal', dialog)
        await see('Enable portal')
        assert.ok((await appearance(key)).error)
        assert.ok((await claim()).error)
        await click('Enable portal', dialog)
        assert.notEqual(await dialog.getByLabel('Portal link').inputValue(), link)
        assert.ok((await claim()).error)
        await click('Close', dialog)
        const today = (await state()).sessions.find((s) => s.g === 'Gold' && !s.closed)
        assert.ok(today)
        const scan = await request({
          tid,
          action: 'scan',
          sid: today.id,
          value: replaced,
          event: crypto.randomUUID(),
        })
        assert.ok(scan.data, scan.error)
        await p.reload()
        await see('My trackers')
        await click('Reports')
        await p.evaluate(() => {
          Object.defineProperty(navigator, 'share', {
            configurable: true,
            value: async (data) => {
              window.sharedReport = data
            },
          })
        })
        await p.locator('.reportToolbox > summary').click()
        await p.locator('summary').filter({ hasText: 'My report layouts' }).click()
        await p.getByText(/No saved layouts yet/).waitFor()
        await p.getByLabel('Layout name', { exact: true }).fill('Daily view')
        await click('Save layout')
        await click('Apply Daily view')
        await p.getByText('Applied “Daily view”.').waitFor()
        await click('Share report')
        const share = p.locator('dialog[open]')
        await share.getByLabel('Member', { exact: true }).selectOption('001')
        await share.getByRole('region', { name: 'Report preview' }).waitFor()
        await p.setViewportSize({ width: 390, height: 844 })
        assert.ok(await share.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
        if (process.env.PROOF) await p.screenshot({ path: process.env.PROOF + '/Share-report-421.png' })
        await click('Choose app', share)
        const content = await p.evaluate(() => window.sharedReport.text)
        assert.match(content, /Alex Li/)
        assert.ok(
          !content.includes('Jo Lee') &&
            !content.includes(replaced) &&
            !content.includes('@example.org'),
        )
        const downloadEvent = p.waitForEvent('download')
        await click('Download report', share)
        assert.equal(readFileSync(await (await downloadEvent).path(), 'utf8'), content)
        console.log('Owner share menu payload, one-member isolation and text download passed.')
        assert.deepEqual(errors, [])
        console.log(
          'Hosted CSV, verified member isolation, poster and card decoding, print, claim status, revocation and rotation passed.',
        )
        return
      }
      if (process.env.THEME_SWITCH) {
        await p.locator('.track .afMode').waitFor()
        for (const mode of ['Dark', 'Light']) {
          await p.locator('.track .afMode').click()
          await p.locator('.hubBar.' + mode).waitFor()
          await p.locator('.track.' + mode).waitFor()
          await p.reload()
          await p.locator('.track.' + mode).waitFor()
          for (const label of ['Sync Center', 'Share & manage']) {
            await click(label)
            const dialog = p.locator('dialog[open]').first()
            await dialog.waitFor()
            assert.equal(
              await dialog.evaluate((e) => getComputedStyle(e).colorScheme),
              mode.toLowerCase(),
            )
            await p.waitForTimeout(400)
            if (process.env.PROOF)
              await p.screenshot({ path: process.env.PROOF + '/' + mode + label.slice(0, 4) + '.png' })
            await dialog.getByRole('button', { name: 'Close', exact: true }).click()
          }
          await p.setViewportSize({ width: 390, height: 844 })
          await click('Menu')
          const drawer = p.locator('dialog.afDrawer')
          await drawer.waitFor()
          assert.equal(await drawer.evaluate((e) => getComputedStyle(e).colorScheme), mode.toLowerCase())
          await p.waitForTimeout(400)
          if (process.env.PROOF)
            await p.screenshot({ path: process.env.PROOF + '/' + mode + 'Drawer.png' })
          await click('Close menu')
          await p.setViewportSize({ width: 1280, height: 850 })
        }
        assert.deepEqual(errors, [])
        console.log(
          'Hosted toggles, persistence across reloads, Sync Center, sharing and mobile drawer passed in both modes.',
        )
        return
      }
      await click('Members')
      const modal = p.locator('dialog:not(.afAsk)')
      await p
        .locator('input[accept=".csv"]')
        .first()
        .setInputFiles({
          name: 'list.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('Member ID,Member Name\n001,Alex\n002,Jo'),
        })
      const target = modal.getByLabel('Group for rows without one')
      await target.waitFor()
      assert.equal(await target.inputValue(), 'Gold')
      await target.selectOption({ label: 'No group' })
      await click('Save', modal)
      await p.getByRole('button', { name: 'Assign groups', exact: true }).waitFor()
      const before = await state()
      assert.deepEqual(
        before.students.map((x) => x.g),
        ['Everyone', 'Everyone'],
      )
      await p.context().setOffline(true)
      await click('Assign groups')
      await modal.getByLabel('Move selected members to').selectOption({ label: 'Blue' })
      await modal.getByText('Only members without a group').click()
      await click('Select all matching')
      await click('Apply group')
      await click('Confirm', p.locator('.afAsk'))
      await see(/1 pending/)
      await p.context().setOffline(false)
      await p.locator('.afPending').waitFor({ state: 'detached' })
      const after = await state()
      assert.deepEqual(
        after.students.map((x) => x.g),
        ['Blue', 'Blue'],
      )
      assert.deepEqual(
        after.students.map((x) => x.qr),
        before.students.map((x) => x.qr),
      )
      assert.deepEqual(errors, [])
      console.log('PASS shared default, CSV override, offline assignment and sync')
      return
    }
    if (process.env.BADGECAM) {
      const { examples } = await import('../tests/bar-patterns.js')
      const [, defaultStudent, bars] = examples[0]
      const photo = process.env.BADGE_PHOTO
      const student = photo ? process.env.EXPECTED_BADGE : defaultStudent
      assert.ok(student)
      const { data, error } = await request({
        action: 'publish',
        project: { ...initial(), studio: defaultStudio(), shared: true, scheduleEnabled: false },
        seed: {
          people: [
            { id: student, name: 'Ada', qr: 'unrelated-pass' },
            { id: 'other', name: 'Other', qr: student },
          ],
          rows: [],
        },
      })
      assert.ok(data, error)
      const { tid } = data
      await p.addInitScript((bars) => {
        Object.defineProperty(window, 'BarcodeDetector', { value: undefined })
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          value: async () => {
            const canvas = document.createElement('canvas')
            canvas.width = 960
            canvas.height = 540
            const ctx = canvas.getContext('2d')
            const stream = canvas.captureStream(10)
            const timer = setInterval(() => {
              if (stream.getVideoTracks()[0].readyState === 'ended') return clearInterval(timer)
              ctx.fillStyle = 'white'
              ctx.fillRect(0, 0, 960, 540)
              ctx.fillStyle = 'black'
              for (let i = 0; i < bars.length; i++)
                if (bars[i] === '1') ctx.fillRect(480 - 2 * bars.length + 4 * i, 210, 4, 120)
            }, 80)
            return stream
          },
        })
      }, bars)
      await p.goto(url + '#t=' + tid)
      await see('Start camera')
      await p.context().setOffline(true)
      if (photo) {
        const { readFileSync } = await import('node:fs')
        const jpeg = await p.evaluate(
          async (url) => {
            const im = new Image()
            im.src = url
            await im.decode()
            const c = document.createElement('canvas')
            c.width = 420
            c.height = 560
            const g = c.getContext('2d')
            g.filter = 'grayscale(1)'
            g.drawImage(im, 0, 0, 420, 560)
            return c.toDataURL('image/jpeg', 0.8).split(',')[1]
          },
          'data:image/webp;base64,' + readFileSync(photo).toString('base64'),
        )
        await click('Barcode')
        await p
          .locator('input[accept="image/*"]')
          .first()
          .setInputFiles({
            name: 'badge.jpg',
            mimeType: 'image/jpeg',
            buffer: Buffer.from(jpeg, 'base64'),
          })
        await see(/1 pending/)
      } else {
        await click('Start camera')
        await see(/1 pending/)
        await p.waitForTimeout(1250)
        await click('Stop camera')
      }
      await p.context().setOffline(false)
      await p.locator('.afPending').waitFor({ state: 'detached' })
      const day = (await request({ tid, action: 'state' })).data.sessions[0].day
      const rows = (await request({ tid, action: 'report', from: day, to: day })).data.rows
      assert.deepEqual(
        rows.filter((x) => x.arrival).map((x) => x.student),
        [student],
      )
      assert.deepEqual(errors, [])
      console.log(
        (photo ? 'PASS shared grayscale upload' : 'PASS shared camera') +
          ', offline barcode, exact roster ID despite QR collision, single mark and sync',
      )
      return
    }
    if (process.env.ROADMAP) {
      const pub = await request({
        action: 'publish',
        project: { ...initial(), studio: defaultStudio(), shared: true, scheduleEnabled: false },
        seed: { people: [{ id: '001', name: 'Ada', qr: 'test-card' }], rows: [] },
      })
      assert.ok(pub.data, pub.error)
      const { tid } = pub.data
      await p.goto(url + '#t=' + tid)
      await click('Search everything')
      await p.getByLabel('Find a page, person or session').fill('registration')
      await click('Public registration')
      await p.locator('textarea[name=questions]').fill('Year')
      await click('Open registration')
      const link = await p.getByLabel('Registration link').inputValue()
      const noOverflow = async (pg) =>
        assert.ok(
          await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'Mobile width ' + pg.url().split('#')[0],
        )
      await g.addInitScript(() => {
        if (!sessionStorage.testedGuestLogin) {
          localStorage.startSignedOut = '1'
          sessionStorage.testedGuestLogin = '1'
        } else delete localStorage.startSignedOut
      })
      await g.goto(link)
      await click('Continue with Google', g)
      await g.getByLabel('Name', { exact: true }).fill('Taylor')
      await g.getByLabel('Year').fill('2026')
      await noOverflow(g)
      await click('Submit for approval', g)
      await see(/Application sent/, g)
      await p.getByPlaceholder('Assign member ID').fill('002')
      await click('Approve and enroll')
      await p.getByPlaceholder('Assign member ID').waitFor({ state: 'detached' })
      const state = (await request({ tid, action: 'state' })).data
      const qr = state.students.find((x) => x.id === '002').qr
      await click('Scanner')
      await p.getByText(/^Participant self check/).click()
      await click('Display session QR')
      await p.getByAltText('Session QR').waitFor()
      const { build } = await import('esbuild')
      const script = (
        await build({
          stdin: {
            contents: "import decode from 'jsqr';window.decodeQR=decode",
            resolveDir: process.cwd(),
          },
          bundle: true,
          write: false,
        })
      ).outputFiles[0].text
      await p.evaluate(script)
      const target = await p.getByAltText('Session QR').evaluate(async (img) => {
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.naturalWidth
        c.height = img.naturalHeight
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0)
        return window.decodeQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height).data
      })
      await g.goto(target)
      await g.getByLabel('Personal pass').fill(qr)
      await noOverflow(g)
      await click('Record attendance', g)
      await see(/Recorded at/, g)
      await g.goto(url + '#guest=' + tid + '&token=portal')
      await see(/Taylor · Student/, g)
      await noOverflow(g)
      assert.doesNotMatch(await g.locator('body').innerText(), /Ada/)
      assert.deepEqual(errors, [])
      console.log(
        name,
        'Registration, approval, real session QR decoding, guest check-in and portal isolation passed',
      )
      return
    }
    if (process.env.AF_TEST_TRANSFER) {
      const other = await make(0)
      await other.goto(url + '#local')
      await other.getByRole('button', { name: /^Restore backup/ }).click()
      await other.locator('dialog input[type=file]').setInputFiles(process.env.AF_TEST_TRANSFER)
      await other.getByLabel('Password', { exact: true }).fill('test fixture only')
      await click('Preview restore', other)
      await click('Confirm', other.locator('.afAsk'))
      await see('José Cruz', other)
      await click('Settings', other)
      await click('Publish & share', other)
      if (await other.getByRole('button', { name: 'Use defaults & review' }).count()) {
        await click('Use defaults & review', other)
        await click('Publish tracker', other.locator('dialog'))
      } else await click('Publish & share', other.locator('dialog'))
      await see('Device access', other)
      await click('Open tracker', other)
      await click('Reports', other)
      await see('José Cruz', other)
      await other.context().close()
      console.log(
        name,
        'APK asset backup restored on separate origin, published and historical scan visible in reports.',
      )
    }
    const folder = process.env.AF_GUIDE
    const snap = async (label, page, el) => {
      if (!folder) return
      mkdirSync(folder, { recursive: true })
      await el.first().evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await page.waitForTimeout(350)
      const box = await el.first().boundingBox()
      assert.ok(box, label)
      const viewport = page.viewportSize()
      await page.screenshot({ path: folder + '/' + label + '.png' })
      writeFileSync(
        folder + '/' + label + '.json',
        JSON.stringify({ ...box, w: viewport.width, h: viewport.height }),
      )
    }
    const btn = (page, name) => page.getByRole('button', { name, exact: true }).first()
    if (process.env.PUBLIC10) {
      const messenger = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Android; Mobile) FBAN/Messenger; FBAV/1',
        viewport: { width: 360, height: 800 },
      })
      await messenger.addInitScript(() => {
        localStorage.startSignedOut = '1'
        Object.defineProperty(navigator, 'clipboard', { value: undefined })
      })
      const incoming = url + '#t=robotics&invite=' + 'x'.repeat(50)
      await messenger.goto(incoming)
      await btn(messenger, 'Copy full link').click({ timeout: 12000 })
      assert.equal(await messenger.getByLabel('Full invitation link').inputValue(), incoming)
      await messenger.close()
      console.log('Messenger handoff preserved invitation')
      const first = await make(0)
      // Persist the mock login across a real top-level reload during an upgrade.
      await first.addInitScript(() => {
        if (!sessionStorage.fixtureSignedIn) localStorage.startSignedOut = '1'
        else delete localStorage.startSignedOut
      })
      const downloads = []
      first.on('download', (d) => downloads.push(d.suggestedFilename()))
      await first.goto(url)
      for (const width of [320, 390, 768, 1280]) {
        await first.setViewportSize({ width, height: 820 })
        await btn(first, 'Continue with Google').waitFor()
        assert.ok(
          await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'signed out ' + width,
        )
      }
      await first.setViewportSize({ width: 420, height: 840 })
      await snap('login', first, btn(first, 'Continue with Google'))
      await click('Continue with Google', first)
      await see('No shared trackers yet', first)
      await first.evaluate(() => (sessionStorage.fixtureSignedIn = '1'))
      await snap('create', first, btn(first, 'Create tracker'))
      const setupCalls = []
      const trackSetup = (req) => {
        if (req.url() === url + 'api' && req.method() === 'POST')
          setupCalls.push(req.postDataJSON().action)
      }
      first.on('request', trackSetup)
      await click('Create tracker', first)
      await first.getByLabel('Tracker name', { exact: true }).fill('Robotics Club')
      const guided = await btn(first, 'Use defaults & review').isVisible()
      if (guided) await click('Use defaults & review', first)
      await first.getByLabel('Custom address (optional)').fill('robotics-club')
      await snap('name', first, first.getByLabel('Custom address (optional)'))
      if (guided) await click('Edit Staff roles', first)
      await first.getByText('Customize staff roles').first().click()
      await first.getByLabel('Role name', { exact: true }).fill('Coordinator')
      await snap('roles', first, first.getByLabel('Role name', { exact: true }))
      await first.getByText('Customize staff roles').first().click()
      if (guided) {
        await click('Return to review', first)
        await click('Edit Design', first)
      }
      await snap('style', first, btn(first, 'Brand & layout'))
      await click('Brand & layout', first)
      await see('Design Studio', first)
      await first.waitForTimeout(650)
      await first.locator('.viewportinner .track').waitFor()
      assert.ok(
        await first
          .locator('.viewportinner')
          .evaluate(
            (x) =>
              x.scrollWidth <= x.clientWidth + 2 &&
              x.querySelector('.org').getBoundingClientRect().top < x.getBoundingClientRect().bottom,
          ),
      )
      await first.screenshot({ path: '/tmp/afedit11' + name + '.png' })
      await first.setViewportSize({ width: 1366, height: 840 })
      await first.waitForTimeout(350)
      await first.screenshot({ path: '/tmp/afdesk11' + name + '.png' })
      if (await first.locator('.editGroups').isVisible())
        await click('QR cards', first.locator('.editGroups'))
      else {
        await click('Design menu', first)
        await click('QR cards', first.locator('.afDrawer'))
      }
      await click('Iris', first)
      await first.waitForTimeout(350)
      assert.equal(
        await first.locator('.qrCanvas .pass').evaluate((x) => getComputedStyle(x).backgroundColor),
        'rgb(255, 255, 255)',
      )
      await first.screenshot({ path: '/tmp/afqr11' + name + '.png' })
      for (const width of [320, 390, 768, 1024, 1440]) {
        await first.setViewportSize({ width, height: 820 })
        for (const label of [
          'Design',
          'Media',
          'Components',
          'Saved',
          'Brand',
          'Layout',
          'Motion',
          'Screens',
          'QR cards',
          'More',
        ]) {
          if (width <= 760) {
            await click('Design menu', first)
            await click(label, first.locator('.afDrawer'))
          } else await click(label, first.locator('.editGroups'))
          const problems = await first
            .locator('.editor11')
            .evaluate((x) =>
              [
                x,
                x.querySelector('.editSide .controls'),
                x.querySelector('.previewTools'),
                x.querySelector('.previewFrame'),
              ]
                .filter((t) => t.scrollWidth > t.clientWidth + 2)
                .map((t) => [t.className, t.scrollWidth, t.clientWidth]),
            )
          assert.deepEqual(problems, [], label + ' ' + width + ' ' + JSON.stringify(problems))
        }
      }
      if (await first.locator('.editGroups').isVisible())
        await click('QR cards', first.locator('.editGroups'))
      else {
        await click('Design menu', first)
        await click('QR cards', first.locator('.afDrawer'))
      }
      assert.equal(await first.getByLabel('QR pattern').inputValue(), 'Dots')
      console.log('50 design panel width checks passed')

      await first.setViewportSize({ width: 420, height: 840 })
      await snap('design', first, btn(first, 'Apply design'))
      await click('Apply design', first)
      if (guided) await click('Return to review', first)
      assert.equal(await first.getByLabel('Custom address (optional)').inputValue(), 'robotics-club')
      const publishLabel = guided ? 'Publish tracker' : 'Publish & share'
      await snap('publish', first, btn(first, publishLabel))
      if (guided) {
        assert.equal(setupCalls.filter((x) => x === 'publish').length, 0)
        await btn(first, publishLabel).evaluate((button) => {
          button.click()
          button.click()
        })
      } else await click(publishLabel, first)
      await see('Device access', first)
      first.off('request', trackSetup)
      assert.equal(setupCalls.filter((x) => x === 'publish').length, 1)
      assert.equal(
        await first.getByLabel('Shared tracker address').inputValue(),
        url + '#t=robotics-club',
      )
      await snap('link', first, btn(first, 'Copy link'))
      await snap('usage', first, first.locator('progress').first())
      await click('Open tracker', first)
      await click('Members', first)
      await first.locator('.syncStatus[data-live=true]').waitFor()
      assert.equal(await first.getByRole('columnheader', { name: 'Group' }).count(), 0)
      const groups = first.locator('.groupTools')
      await groups.locator('summary').click()
      await click('Add group', first)
      await first.getByLabel('Group name', { exact: true }).fill('Science')
      await click('Save', first.locator('dialog'))
      await groups.getByText('Manage groups').waitFor()
      if (!(await groups.getAttribute('open')) && !(await groups.locator('button').first().isVisible()))
        await groups.locator('summary').click()
      await click('Rename', groups)
      await first.getByLabel('Group name', { exact: true }).fill('Arts')
      await click('Save', first.locator('dialog'))
      await first.waitForFunction(() =>
        document.querySelector('.groupTools')?.textContent.includes('Arts'),
      )
      if (!(await groups.locator('button').first().isVisible())) await groups.locator('summary').click()
      await click('Delete', groups)
      await click('Confirm', first.locator('.afAsk'))
      await groups.getByText('Groups (optional)').waitFor()
      console.log('Hosted optional groups passed')
      await snap('roster', first, first.getByText('Import CSV', { exact: true }))
      await first
        .locator('input[accept=".csv"]')
        .first()
        .setInputFiles({
          name: 'names.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('Name\nMia Santos\nAlex Reyes'),
        })
      const form = first.locator('dialog')
      await snap('confirm', first, btn(form, 'Save'))
      await click('Save', form)
      await form.waitFor({ state: 'detached' })
      await see('Mia Santos', first)
      await snap('cards', first, btn(first, 'Print cards'))
      await click('Print cards', first)
      await btn(first, 'Print / PDF').waitFor()
      await snap('print', first, btn(first, 'Print / PDF'))
      await click('Close', form)
      const admin = await make(1)
      const dialogue = first.locator('dialog')
      await click('Team', first)
      await click('Invite staff', first)
      await dialogue.getByLabel('Recipient Google email').fill('guest@example.org')
      await dialogue.locator('select').first().selectOption({ label: 'Coordinator' })
      await click('Generate invitation', first)
      const url2 = await dialogue.getByLabel('Invitation link').inputValue()
      await click('Close', dialogue)
      await click('Members', first)
      await admin.goto(url2)
      await admin.locator('.syncStatus[data-live=true]').waitFor()
      await click('Members', admin)
      await click('Add member', admin)
      await admin.getByLabel('Member ID', { exact: true }).fill('number11')
      await admin.getByLabel('Member name', { exact: true }).fill('River Garcia')
      const at = Date.now()
      await click('Save', admin.locator('dialog'))
      await see('River Garcia', first)
      console.log('Multi-device admin to owner automatic roster update', Date.now() - at, 'ms')
      await admin.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      await admin.waitForFunction(() => !!navigator.serviceWorker.controller)
      await admin.context().setOffline(true)
      await admin.locator('.afPending').waitFor()
      await click('Add member', admin)
      await admin.getByLabel('Member ID', { exact: true }).fill('off23')
      await admin.getByLabel('Member name', { exact: true }).fill('Offline Student')
      await click('Save', admin.locator('dialog'))
      await see('Offline Student', admin)
      await admin
        .getByRole('row')
        .filter({ hasText: 'Offline Student' })
        .getByText('QR', { exact: true })
        .click()
      const qrImage = await admin.locator('dialog img[alt^="QR for"]').first().getAttribute('src')
      await click('Close', admin.locator('dialog'))
      await click('Sessions', admin)
      await click('+ Open session', admin)
      await admin.getByLabel('Session name', { exact: true }).fill('Offline lab')
      await click('Save', admin.locator('dialog'))
      await see(/2 pending/, admin)
      await admin.reload()
      await see(/2 pending/, admin)
      await see('Start camera', admin)
      await admin.locator('.sessionChoice select').selectOption({ index: 0 })
      await admin.locator('.sessionSummary').filter({ hasText: 'Offline lab' }).waitFor()
      await admin.locator('input[accept="image/*"]').setInputFiles({
        name: 'card.png',
        mimeType: 'image/png',
        buffer: Buffer.from(qrImage.split(',')[1], 'base64'),
      })
      await see(/3 pending/, admin)
      await click('Reports', admin)
      await see('Pending sync', admin.locator('main table'))
      assert.equal(await first.getByText('Offline Student').count(), 0)
      if (process.env.AF_SWITCH) {
        await mf.upgrade()
        dir = 'operator/site/'
        console.log('Worker switched with three pending changes')
      }
      await admin.context().setOffline(false)
      await admin
        .locator('.afPending')
        .waitFor({ state: 'detached', timeout: 20000 })
        .catch(async (e) => {
          console.log('review', await admin.locator('body').innerText())
          throw e
        })
      await see('Offline Student', first)
      await admin.locator('.afPending').waitFor({ state: 'detached' })
      await click('Reports', first)
      await first
        .getByRole('row')
        .filter({ hasText: 'Offline Student' })
        .filter({ hasText: 'Offline lab' })
        .getByText('Present', { exact: true })
        .waitFor()
      if (process.env.AF_SWITCH) {
        await first.reload()
        // Wait for the mobile drawer before the click helper chooses a navigation path.
        await first.getByRole('button', { name: 'Menu', exact: true }).waitFor()
        await click('Reports', first)
        await see('Offline Student', first)
        assert.equal(
          await first
            .getByRole('row')
            .filter({ hasText: 'Offline Student' })
            .filter({ hasText: 'Offline lab' })
            .count(),
          1,
        )
        assert.deepEqual(errors, [])
        console.log('One matching row after upgrade and reload')
        return
      }
      await click('Members', first)
      await click('Members', admin)
      console.log(
        'Offline student, new session, offline reload, new QR scan and automatic cross-device delivery passed',
      )

      const studentEdit = async (page, next) => {
        await page
          .getByRole('row')
          .filter({ hasText: 'Offline Student' })
          .getByText('Edit', { exact: true })
          .click()
        await page.getByLabel('Member name', { exact: true }).fill(next)
        await click('Save', page.locator('dialog'))
        await see(next, page)
      }
      await admin.context().setOffline(true)
      await studentEdit(admin, 'Local change')
      await studentEdit(first, 'Owner change')
      await admin.context().setOffline(false)
      await see(/Sync needs review/, admin)
      await admin.locator('.afPending button:enabled').first().waitFor()
      const discard = admin.getByRole('button', { name: 'Discard first change', exact: true })
      await discard.evaluate((button) => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await discard.click()
      await click('Confirm discard', admin.locator('dialog'))
      await see('Owner change', admin)
      assert.equal(await first.getByText('Local change').count(), 0)
      console.log('Conflicting student edit held for review and original owner change preserved')
      await click('Add member', first)
      await first.getByLabel('Member name', { exact: true }).fill('Unfinished entry')
      await admin
        .getByRole('row')
        .filter({ hasText: 'River Garcia' })
        .getByText('Edit', { exact: true })
        .click()
      await admin.getByLabel('Member name', { exact: true }).fill('River B Garcia')
      await click('Save', admin.locator('dialog'))
      await see('River B Garcia', first)
      assert.equal(
        await first.getByLabel('Member name', { exact: true }).inputValue(),
        'Unfinished entry',
      )
      await click('Close', dialogue)
      await click('Share & manage', first)
      await click('Brand & layout', first)
      if (await first.locator('.editGroups').isVisible())
        await click('QR cards', first.locator('.editGroups'))
      else {
        await click('Design menu', first)
        await click('QR cards', first.locator('.afDrawer'))
      }
      await first.getByLabel('QR pattern').waitFor()
      assert.equal(await first.getByLabel('QR pattern').inputValue(), 'Dots')
      await click('Lagoon', first)
      await click('Apply design', first)
      await first.locator('.editTop').waitFor({ state: 'detached' })
      await admin.waitForTimeout(1400)
      await admin
        .getByRole('row')
        .filter({ hasText: 'River B Garcia' })
        .getByText('QR', { exact: true })
        .click()
      await admin.locator('dialog img[alt^="QR for"]').first().waitFor()
      assert.equal(
        await admin
          .locator('dialog img[alt^="QR for"]')
          .first()
          .evaluate(async (img) => {
            await img.decode()
            const c = document.createElement('canvas').getContext('2d')
            c.drawImage(img, 0, 0)
            return [...c.getImageData(0, 0, 1, 1).data].join(',')
          }),
        '238,253,249,255',
      )
      await click('Close', admin.locator('dialog'))
      await click('Health', first)
      await first.locator('main progress').first().waitFor()
      await click('Reports', first)
      await see('River B Garcia', first)
      await click('My trackers', admin)
      await see('Robotics Club', admin)
      assert.equal(await admin.getByRole('button', { name: /Delete tracker/ }).count(), 0)
      await admin.locator('.afProjects button').first().click()
      await see('Start camera', admin)
      await click('My trackers', first)
      await see('Robotics Club', first)
      await click('Owned', first)
      const find = first.getByLabel('Find tracker')
      await find.fill('robotics')
      await snap('dashboard', first, first.locator('.afProjects button'))
      await click('Joined', first)
      await see('No matches', first)
      await first.getByRole('link', { name: 'AttendForge home' }).click()
      await first.getByRole('button', { name: 'All', exact: true, pressed: true }).waitFor()
      assert.equal(await find.inputValue(), '')
      await see('Robotics Club', first)
      console.log('Logo returns to unfiltered home')
      for (const width of [320, 375, 768, 1280]) {
        await first.setViewportSize({ width, height: 820 })
        assert.ok(
          await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'dashboard ' + width,
        )
      }
      await first.setViewportSize({ width: 420, height: 840 })
      await first.getByRole('button', { name: 'Delete tracker Robotics Club' }).click()
      await dialogue.getByLabel('Confirm tracker name').fill('wrong')
      assert.equal(await btn(dialogue, 'Permanently delete').isDisabled(), true)
      await dialogue.getByLabel('Confirm tracker name').fill('Robotics Club')
      await click('Permanently delete', dialogue)
      await see('No shared trackers yet', first)
      await see(/unavailable/i, admin)
      await admin.close()
      console.log('Delete tracker, concurrent editing, access closure and owner permissions passed')
      await snap('developer', first, btn(first, 'Developer settings'))
      await click('Developer settings', first)
      await snap('kit', first, first.locator('a[download]'))
      await snap('advanced', first, btn(first, 'Advanced builder'))
      await click('Close', first)
      await snap('install', first, first.getByText('Install app', { exact: true }))
      await first.getByText('Install app', { exact: true }).click()
      await first.evaluate(() => {
        const ev = new Event('beforeinstallprompt', { cancelable: true })
        ev.prompt = async () => {
          window.installCount = (window.installCount || 0) + 1
        }
        ev.userChoice = Promise.resolve({ outcome: 'accepted' })
        dispatchEvent(ev)
      })
      await click('Install on this device', first)
      assert.equal(await first.evaluate(() => window.installCount), 1)
      await first.evaluate(() => dispatchEvent(new Event('appinstalled')))
      await first.getByText('Already running as an app').waitFor()
      await click('Close', first)
      await click('Sign out', first)
      await btn(first, 'Continue with Google').waitFor()
      assert.deepEqual(downloads, [])
      if (folder) {
        await click('Developer settings', first)
        await click('Advanced builder', first)
        await first.getByLabel('Tracker name', { exact: true }).fill('Club attendance')
        await first.getByLabel('Google account', { exact: true }).fill('owner@example.org')
        await snap('owner', first, first.getByLabel('Google account', { exact: true }))
        await click('Maintenance', first)
        const maintenance = first.getByText('Schedule maintenance on Workers Free', { exact: true })
        await maintenance.click()
        await snap('maintenance', first, maintenance)
        await click('Export', first)
        await snap('generate', first, btn(first, 'Generate tracker ZIP'))
        const downloaded = first.waitForEvent('download')
        await click('Generate tracker ZIP', first)
        await (await downloaded).saveAs(folder + '/tracker.zip')
      }
      await first.close()
      console.log(
        name,
        'Signup, browser-only publishing, editable roles, brand editor, alias, filtering, dashboard widths and sign-out passed',
      )
    }
    await p.setViewportSize({ width: 420, height: 840 })
    await p.goto(url + '#local')
    await snap('local', p, p.getByText('Import participants').first())
    await p
      .locator('input[accept*="csv"]')
      .first()
      .setInputFiles({
        name: 'names.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('ID,Name,Code\n15,Kai,MYCODE\n16,Lia,OTHER'),
      })
    await p.getByLabel('Existing QR value').selectOption('Code')
    await snap('import', p, btn(p, 'Import 2 valid rows'))
    await click('Import 2 valid rows')
    await see('Kai')
    await click('Settings')
    await snap('localpublish', p, btn(p, 'Publish & share'))
    await click('Publish & share')
    if (await p.getByRole('button', { name: 'Use defaults & review' }).count()) {
      await click('Use defaults & review', p)
      await click('Publish tracker', p.locator('dialog'))
    } else await click('Publish & share', p.locator('dialog'))
    await see('Device access')
    const tracker = await p.getByLabel('Shared tracker address').inputValue()
    assert.ok(tracker.startsWith(url + '#t='))
    await click('Open tracker')
    await click('Team')
    await snap('team', p, btn(p, 'Invite staff'))
    await click('Invite staff')
    const modal = p.locator('dialog')
    await modal.getByLabel('Recipient Google email').fill('guest@example.org')
    await modal.locator('select').first().selectOption({ label: 'Scanner' })
    await modal.getByText('Everyone', { exact: true }).last().click()
    await snap('invite', p, btn(p, 'Generate invitation'))
    await click('Generate invitation')
    const invite = await modal
      .getByLabel('Invitation link', { exact: true })
      .inputValue()
      .catch(() => modal.locator('input[readonly]').inputValue())
    assert.ok(invite.startsWith(tracker + '&invite='))
    await snap('joinqr', p, modal.locator('img.joinCode'))
    await click('Close', modal)
    await g.goto(invite)
    await see('Start camera', g)
    assert.equal(await g.getByText('Team', { exact: true }).count(), 0)
    assert.equal(await g.locator('.afOnboard').count(), 0)
    await click('Menu', g)
    const scanMenu = g.locator('dialog.afDrawer[open]')
    await scanMenu.getByRole('button', { name: 'Scanner', exact: true }).waitFor()
    for (const name of ['Team', 'Settings', 'Reports', 'Members', 'Activity', 'Health'])
      assert.equal(await scanMenu.getByRole('button', { name, exact: true }).count(), 0)
    await g.keyboard.press('Escape')
    await click('My trackers', g)
    await click('Joined', g)
    await g.locator('.afProjects button').first().waitFor()
    assert.equal(await g.locator('.afProjects .projectTile').count(), 1)
    assert.equal(await g.locator('.afProjects .pinTracker').count(), 1)
    assert.equal(await g.locator('.afProjects .removeProject').count(), 0)
    await snap('joined', g, g.locator('.afProjects button').first())
    await g.locator('.afProjects button').first().click()
    await see('Start camera', g)
    await snap('scanner', g, btn(g, 'Start camera'))
    await click('Reports')
    await see('Kai')
    await g.getByLabel('QR credential').fill('MYCODE')
    await click('Submit', g)
    await see(/Kai · Present/, g)
    await p.getByRole('row').filter({ hasText: 'Kai' }).getByText('Present', { exact: true }).waitFor()
    await click('Export report')
    await snap('reports', p, btn(p, 'Export CSV'))
    const report = p.waitForEvent('download')
    await click('Export CSV')
    assert.match(readFileSync(await (await report).path(), 'utf8'), /Kai/)
    await g.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await g.waitForFunction(() => !!navigator.serviceWorker.controller)
    await snap('prepare', g, btn(g, 'Prepare offline session'))
    await click('Prepare offline session', g)
    await g.locator('.afAsk input').fill('sample-password-99')
    await click('Continue', g.locator('.afAsk'))
    await click('Got it', g)
    await g.waitForFunction(() => !document.querySelector('button[disabled].primary'))
    await g.context().setOffline(true)
    await g.reload()
    await click('Open offline scanner', g)
    await g.getByLabel('Offline passphrase').fill('sample-password-99')
    await snap('unlock', g, btn(g, 'Unlock'))
    await click('Unlock', g)
    await g.getByLabel('QR credential').fill('OTHER')
    await click('Submit', g)
    await see(/1 pending/, g)
    await snap('sync', g, btn(g, 'Sync now'))
    await g.context().setOffline(false)
    await g
      .getByText(/All scans synchronized/)
      .first()
      .waitFor({ timeout: 16000 })
    await click('Share & manage')
    await see('guest@example.org')

    await snap('revoke', p, btn(p, 'Revoke'))
    await click('Revoke')
    await click('Confirm', p.locator('.afAsk'))
    await see(/Revoked/)
    await g.goto(tracker)
    await g.reload()
    await see(/revoked/, g)
    assert.deepEqual(errors, [])
    console.log(
      name,
      'Published a local roster, joined via invitation, enforced scanner permissions, scanned across two devices, reloaded offline, queued, auto-synced and revoked access.',
    )
  } catch (e) {
    console.log('connected', await g.evaluate(() => navigator.onLine).catch(() => false))
    for (const t of [p, g])
      console.log(
        (
          await t
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-650),
        errors.slice(0, 3),
      )
    throw e
  } finally {
    server.close()
    await browser.close()
  }
}
