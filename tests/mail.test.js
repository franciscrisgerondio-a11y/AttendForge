import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeMail, gmail } from '../src/gmail.js'
import { letter, sample, draftDefault } from '../src/qr-letter.js'
import { classify } from '../src/recipient.js'
test('one recipient, no injected headers, safe text and identical attachment', () => {
  const m = letter(
    { title: '<script>\nBcc: other@example.org' },
    sample,
    draftDefault,
    'data:image/png;base64,YWJj',
  )
  assert.ok(!m.html.includes('<script>'))
  for (const e of [
    'a@example.org,b@example.org',
    'a@example.org\nBcc:x@example.org',
    '<a@example.org>',
    'a@example.org\n',
  ])
    assert.throws(() => encodeMail(e, m))
  const raw = Buffer.from(encodeMail('a@example.org', m), 'base64url').toString()
  assert.match(raw, /^To: a@example.org\r\nSubject: /)
  assert.doesNotMatch(raw, /^(cc|bcc):/im)
  assert.equal(raw.match(/^YWJj$/gm).length, 2)
  assert.match(raw, /Content-Type: image\/png\r/)
})
test('shared addresses, expired credentials and archives excluded', () => {
  const members = [
    'Test.QR+tag@gmail.com',
    'testqr@googlemail.com',
    'a@x.org',
    'b@x.org',
    'bad',
    '',
  ].map((contactEmail, i) => ({ ...sample, contactEmail, active: i !== 2, expires: i === 3 ? 1 : 0 }))
  assert.deepEqual(
    classify(members).map((x) => x.reason),
    ['Shared', 'Shared', 'Archived', 'Expired', 'Invalid', 'Missing'],
  )
})
test('Gmail responses distinguish rejection from ambiguous acceptance', async (t) => {
  for (const [status, expected] of [
    [200, 'Sent'],
    [401, 'Failed'],
    [403, 'Failed'],
    [429, 'Failed'],
    [503, 'Uncertain'],
    [0, 'Uncertain'],
  ]) {
    const mock = t.mock.method(
      globalThis,
      'fetch',
      async () => new Response('{"id":"mock"}', { status }),
    )
    assert.equal((await gmail('fake', 'mock')).status, expected)
    mock.mock.restore()
  }
})
import { fixture } from './mail-fixture.js'
import { qrMail } from '../cloud/qr-mail.js'
import { deliver } from '../src/deliver.js'
test('claims reject unauthorized, stale and duplicate sends and recover safely', async () => {
  const f = fixture(),
    out = []
  assert.throws(() => qrMail(f.q, false, { op: 'load' }))
  f.q("UPDATE students SET qr='replaced' WHERE id='1'")
  f.q("UPDATE qr_contacts SET email='other@example.org' WHERE student='2'")
  const send = async (t, id) => {
    out.push(id)
    f.stop.current = true
    return { status: 'Sent' }
  }
  await deliver({ ...f, send })
  assert.deepEqual(out, ['0'])
  f.stop.current = false
  await deliver({ ...f, batch: f.call('load').batches[0], send })
  assert.deepEqual(out, ['0', '3'])
  assert.deepEqual(
    f.call('load').batches[0].targets.map((x) => x.status),
    ['Sent', 'Skipped', 'Skipped', 'Sent'],
  )
  assert.throws(() => f.call('claim', { student: '0', batch: f.batch.batch, retry: true }))
})
test('unknown remains locked across reloads until an explicit review', async () => {
  const f = fixture(1)
  const key = f.batch.batch
  await deliver({ ...f, send: async () => ({ status: 'Uncertain', stop: true }) })
  const b = f.call('load').batches[0]
  assert.equal(b.targets[0].status, 'Uncertain')
  assert.throws(() => f.call('cancel', { batch: key }))
  const review = { op: 'review', batch: key, student: '0', status: 'Failed' }
  assert.throws(() => qrMail(f.q, true, review))
  qrMail(f.q, true, review, Date.now() + 62000)
  await deliver({
    ...f,
    batch: f.call('load').batches[0],
    retry: true,
    send: async () => ({ status: 'Sent' }),
  })
  assert.deepEqual(f.call('load').sent, ['0'])
  f.call('cancel', { batch: key })
  assert.throws(() =>
    f.call('start', { draft: draftDefault, targets: [['0', f.students[0].mailStamp]] }),
  )
})
test('expiry, shared mailbox and archive rechecked before Gmail', async () => {
  const f = fixture()
  f.q("INSERT INTO profiles VALUES('0','{}',1)")
  f.q("UPDATE qr_contacts SET normalized='1@example.org',email='1@example.org' WHERE student='2'")
  f.q("UPDATE students SET active=0 WHERE id='3'")
  await deliver({ ...f, send: () => assert.fail('ineligible member') })
  assert.ok(f.call('load').batches[0].targets.every((x) => x.status === 'Skipped'))
})
