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

