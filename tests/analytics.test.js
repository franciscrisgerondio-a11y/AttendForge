import test from 'node:test'
import assert from 'node:assert/strict'
import { analytics } from '../hub/analytics.js'
const env = { HEALTH_ACCOUNT: 'a'.repeat(32), HEALTH_TOKEN: 'fixture-only' }
const now = Date.parse('2027-01-01T00:05:00Z')
const dates = ['2026-12-31', '2027-01-01']
const groups = dates.map((date, i) => ({
  dimensions: { date },
  sum: { requests: 1015 - i * 918, rowsRead: 9600, rowsWritten: 224, duration: 4.74 },
  max: { storedBytes: 2810000 },
}))
const reply = (data) => Response.json({ data: { viewer: { accounts: [data] } } })
const reject = () => Response.json({ errors: [{ message: 'unknown field SECRET_VALUE' }] })
test('One batch uses UTC boundaries, the SQLite datasets and correct aggregates', async () => {
  let query
  const s = await analytics(env, now, async (url, init) => {
    query = JSON.parse(init.body).query
    return reply({
      requests: groups,
      storage: groups,
      sql: groups,
      objects: [{ dimensions: { objectId: 'a' }, sum: { rowsRead: 7, rowsWritten: 8 } }],
    })
  })
  assert.match(query, /durableObjectsPeriodicGroups.*sum\{rowsRead rowsWritten duration\}/)
  assert.match(query, /durableObjectsSqlStorageGroups.*max\{storedBytes\}/)
  assert.match(query, /date_geq:"2026-12-31",date_leq:"2027-01-01"/)
  assert.ok(!query.includes('fixture-only'))
  assert.deepEqual(s.metrics, {
    requests: [97, 1015],
    reads: [9600, 9600],
    writes: [224, 224],
    duration: [4.74, 4.74],
    bytes: [2810000, 2810000],
  })
  assert.equal(s.objects.get('a').writes, 8)
})
test('Missing days, malformed values and duplicate object IDs never become zero', async () => {
  const row = { dimensions: { objectId: 'ab' }, sum: { rowsRead: 1 } }
  const s = await analytics(env, now, async () =>
    reply({
      objects: [row, row],
      sql: [{ dimensions: { date: dates[0] }, sum: { rowsRead: 0, rowsWritten: -1 } }],
      storage: groups.concat(groups),
      requests: [],
    }),
  )
  assert.deepEqual(s.metrics.reads, [null, 0])
  assert.deepEqual(s.metrics.writes, [null, null])
  assert.deepEqual(s.metrics.bytes, [null, null])
  assert.equal(s.objects.get('ab'), null)
})
test('Schema rejection isolates a broken duration field without losing requests or SQL', async () => {
  let count = 0
  const s = await analytics(env, now, async (_, init) => {
    count++
    const q = JSON.parse(init.body).query
    if (q.includes('duration') || q.includes('requests:durable')) return reject()
    if (q.includes('yesterday:')) return reply({ today: [groups[1]], yesterday: [groups[0]] })
    return reply({ sql: groups, objects: [], storage: groups })
  })
  assert.equal(count, 9)
  assert.deepEqual(s.metrics.duration, [null, null])
  assert.deepEqual(s.metrics.writes, [224, 224])
  assert.deepEqual(s.metrics.requests, [97, 1015])
  assert.match(s.issues.duration, /rejected/)
  assert.ok(!JSON.stringify(s).includes('SECRET_VALUE'))
})
for (const [status, pattern] of [
  [403, /permission/],
  [429, /rate limit/],
  [503, /service error/],
]) {
  test('HTTP ' + status + ' gives safe advice without retrying', async () => {
    let count = 0
    const s = await analytics(env, now, async () => {
      count++
      return new Response('SECRET_VALUE', { status })
    })
    assert.equal(count, 1)
    assert.equal(s.unavailable, true)
    assert.match(s.reason, pattern)
    assert.ok(!JSON.stringify(s).includes('SECRET_VALUE'))
  })
}
test('Bad account configuration and network failure stay unavailable', async () => {
  let count = 0
  const offline = () => {
    count++
    throw Error('fixture-only')
  }
  assert.ok((await analytics({}, now, offline)).unavailable)
  assert.equal(count, 0)
  const s = await analytics(env, now, offline)
  assert.equal(count, 1)
  assert.ok(s.unavailable)
  assert.ok(!JSON.stringify(s).includes('fixture-only'))
})
