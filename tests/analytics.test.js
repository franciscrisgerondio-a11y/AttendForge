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