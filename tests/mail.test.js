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
import { DatabaseSync } from 'node:sqlite'
import { schema } from '../cloud/engine.js'
import { qrMail, mailSchema } from '../cloud/qr-mail.js'
import { deliver } from '../src/deliver.js'
export function fixture(n = 4) {
  const db = new DatabaseSync(':memory:')
  const q = (s, ...a) => db.prepare(s).all(...a)
  for (const sql of [...schema, ...mailSchema]) q(sql)
  const students = Array.from({ length: n }, (_, i) => {
    const x = {
      id: String(i),
      name: 'Member ' + i,
      active: 1,
      qr: 'AF1-' + crypto.randomUUID(),
      g: 'A',
      mailStamp: i.toString(16).toUpperCase().padStart(32, '0'),
      contactEmail: i + '@example.org',
    }
    q('INSERT INTO students VALUES(?,?,?,?,1)', x.id, x.name, x.g, x.qr)
    q('INSERT INTO qr_contacts VALUES(?,?,?,?)', x.id, x.contactEmail, x.contactEmail, x.mailStamp)
    return x
  })
  const call = (op, b) => qrMail(q, true, { op, ...b })
  call('start', { draft: draftDefault, targets: students.map((x) => [x.id, x.mailStamp]) })
  const batch = call('load').batches[0]
  return {
    call,
    batch,
    students,
    q,
    wait: async () => {},
    stop: { current: false },
    prepare: async (p, x) => x.id,
    update: () => {},
  }
}
test('claims reject unauthorized, stale and duplicate sends; pause and recover safely', async () => {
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
