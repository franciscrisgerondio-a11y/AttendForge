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
