import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { schema } from '../cloud/engine.js'
import { passSchema, passPortal } from '../cloud/pass-portal.js'
import { mailbox } from '../src/recipient.js'
function setup() {
  const db = new DatabaseSync(':memory:')
  const q = (s, ...args) => db.prepare(s).all(...args)
  for (const sql of [...schema, ...passSchema]) q(sql)
  const add = (id, email) => {
    q('INSERT INTO students VALUES(?,?,?,?,1)', id, 'Name ' + id, 'All', 'qr-' + id)
    q('INSERT INTO qr_contacts VALUES(?,?,?,?)', id, email, mailbox(email), 'stamp' + id)
  }
  const manage = (op, body = {}) => passPortal(q, {}, {}, true, { action: 'managePass', op, ...body })
  const { key } = manage('save', { enabled: true, message: 'Welcome', current: '' })
  const claim = (email) =>
    passPortal(q, { owner: 'private', groups: ['private'] }, { email }, false, {
      action: 'claimPass',
      key,
      student: 'bad',
    })
  return { q, add, manage, claim }
}
test('Portal refuses aliases, ambiguous contacts, expired and archived credentials', () => {
  const { q, add, claim, manage } = setup()
  add('A', 'a.b@gmail.com')
  assert.throws(() => claim('ab@gmail.com'))
  add('B', 'ab+tag@gmail.com')
  assert.throws(() => claim('a.b@gmail.com'))
  q("DELETE FROM students WHERE id='B'")
  q("INSERT INTO profiles VALUES('A','{}',1)")
  assert.throws(() => claim('a.b@gmail.com'))
  q('UPDATE profiles SET expires=0')
  q('UPDATE students SET active=0')
  assert.throws(() => claim('a.b@gmail.com'))
  q('UPDATE students SET active=1')
  assert.equal(claim('A.B@gmail.com').member.id, 'A')
  assert.ok(manage('load').claims[0].claimed)
  q("UPDATE students SET qr='new'")
  assert.equal(manage('load').claims[0].claimed, null)
  assert.equal(claim('a.b@gmail.com').member.qr, 'new')
  q('DELETE FROM students')
  assert.deepEqual(manage('load').claims, [])
})
test('1,000 independent account lookups return just their own pass without a staff assignment', () => {
  const { q, add, claim } = setup()
  for (let i = 0; i < 1000; i++) add(String(i), i + '@example.org')
  for (let i = 0; i < 1000; i++) {
    const result = claim(i + '@example.org')
    assert.equal(result.member.id, String(i))
    assert.equal(result.member.qr, 'qr-' + i)
    assert.ok(!JSON.stringify(result).includes('private'))
    assert.deepEqual(Object.keys(result).sort(), ['member', 'message', 'theme'])
  }
  assert.equal(q('select count(*) n from staff')[0].n, 0)
})
