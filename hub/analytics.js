// Account data and per-object rows must never be compared interchangeably.
// The previous UTC day is closed, while today's totals continue changing.
const definitions = {
  requests: ['durableObjectsInvocationsAdaptiveGroups', 'sum', { requests: 'requests' }],
  sql: [
    'durableObjectsPeriodicGroups',
    'sum',
    { reads: 'rowsRead', writes: 'rowsWritten', duration: 'duration' },
  ],
  storage: ['durableObjectsSqlStorageGroups', 'max', { bytes: 'storedBytes' }],
}
const auth = 'Check HEALTH_ACCOUNT, token expiry and Account Analytics read permission.'
const limited = 'Cloudflare rate limit reached. Try again later.'
const unsupported = 'Cloudflare rejected this analytics field or filter. Check dataset availability.'
const missing = 'No sample was returned. Check again after Cloudflare processes this period.'
const incomplete = 'Cloudflare returned incomplete data. Try again later.'
function issue(status, errors) {
  // Never echo an upstream error, request body, credential or identifier.
  const text = Array.isArray(errors) ? errors.map((e) => e?.message).join(' ') : ''
  if (status === 429 || /too many requests|rate limit/i.test(text)) return limited
  if (
    status === 401 ||
    status === 403 ||
    /unauthori|access denied|permission|forbidden|not authorized|invalid token/i.test(text)
  )
    return auth
  if (status >= 500) return 'Cloudflare analytics service error. Try again later.'
  if (
    status === 400 ||
    /unknown|unsupported|field|dataset|cannot query|filter|argument|syntax/i.test(text)
  )
    return unsupported
  return incomplete
}
function clean(v) {
  return Number.isFinite(v) && v >= 0 ? v : null
}
export async function analytics(env, at, http = fetch) {
  const { HEALTH_ACCOUNT: account, HEALTH_TOKEN: token } = env
  if (!token || !/^[a-f0-9]{32}$/i.test(account || ''))
    return {
      at,
      unavailable: true,
      reason: 'Configure HEALTH_ACCOUNT and HEALTH_TOKEN on the production Worker.',
    }
  const dates = [at, at - 86400000].map((t) => new Date(t).toISOString().slice(0, 10))
  const range = 'date_geq:"' + dates[1] + '",date_leq:"' + dates[0] + '"'
  const fragments = {}
  for (const [alias, [dataset, op, fields]] of Object.entries(definitions)) {
    fragments[alias] =
      alias +
      ':' +
      dataset +
      '(limit:2,filter:{' +
      range +
      '}){dimensions{date} ' +
      op +
      '{' +
      Object.values(fields).join(' ') +
      '}}'
  }
  fragments.objects =
    'objects:durableObjectsPeriodicGroups(limit:1000,filter:{date:"' +
    dates[1] +
    '"}){dimensions{objectId} sum{rowsRead rowsWritten}}'
  const signal = AbortSignal.timeout(12000)
  async function run(names) {
    const query =
      '{viewer{accounts(filter:{accountTag:"' +
      account +
      '"}){' +
      names.map((k) => fragments[k]).join(' ') +
      '}}}'
    try {
      const response = await http('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        redirect: 'manual',
        signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      })
      if (!response.ok) return { error: issue(response.status), split: response.status === 400 }
      const body = await response.json()
      const data = body?.data?.viewer?.accounts?.[0]
      if (body?.errors?.length) {
        const error = issue(200, body.errors)
        // Retry independently to isolate schema differences. Do not reuse a partial aggregate.
        return {
          error,
          split:
            error !== limited &&
            (error !== auth ||
              !!data ||
              body.errors.some?.((e) => e?.path?.length || /dataset|durableObjects/i.test(e?.message))),
        }
      }
      return data ? { data } : { error: auth }
    } catch {
      return {
        error: signal.aborted
          ? 'Analytics timed out. Try again later.'
          : 'Analytics connection or response failed. Try again later.',
      }
    }
  }
  const names = Object.keys(fragments)
  const batch = await run(names)
  const metrics = {},
    issues = {},
    objects = new Map()
  const results = batch.split ? await Promise.all(names.map((k) => run([k]))) : names.map(() => batch)
  // A plan may reject one field while still exposing the other SQL measures.
  const sqlIndex = names.indexOf('sql')
  const sqlErrors = {}
  if (results[sqlIndex].split) {
    const sql = dates.map((date) => ({ dimensions: { date }, sum: {} }))
    await Promise.all(
      Object.entries(definitions.sql[2]).map(async ([name, field]) => {
        fragments[name] = fragments.sql.replace('rowsRead rowsWritten duration', field)
        const part = await run([name])
        sqlErrors[name] = part.error
        for (const row of sql) {
          const data = part.data?.sql
          const matches = Array.isArray(data)
            ? data.filter((r) => r?.dimensions?.date === row.dimensions.date)
            : []
          if (matches.length === 1) row.sum[field] = matches[0]?.sum?.[field]
        }
      }),
    )
    results[sqlIndex] = { data: { sql } }
  }
  // Preserve the working timestamp filter on accounts that reject daily dimensions.
  if (results[0].split) {
    fragments.legacy = dates
      .map((date, i) => {
        const from = date + 'T00:00:00.000Z'
        const until = i ? dates[0] + 'T00:00:00.000Z' : new Date(at).toISOString()
        return (
          (i ? 'yesterday' : 'today') +
          ':durableObjectsInvocationsAdaptiveGroups(limit:1,filter:{datetime_geq:"' +
          from +
          '",datetime_lt:"' +
          until +
          '"}){sum{requests}}'
        )
      })
      .join(' ')
    const legacy = await run(['legacy'])
    if (legacy.data)
      results[0] = {
        data: {
          requests: dates.map((date, i) => ({
            dimensions: { date },
            sum: legacy.data[i ? 'yesterday' : 'today']?.[0]?.sum,
          })),
        },
      }
  }
  for (const [i, key] of names.entries()) {
    const { data, error } = results[i]
    const rows = data?.[key]
    if (key === 'objects') {
      if (!Array.isArray(rows)) issues.objects = error || missing
      else
        for (const row of rows) {
          const id = row?.dimensions?.objectId
          if (typeof id !== 'string' || !id) continue
          const k = id.toLowerCase()
          // Duplicate buckets have ambiguous scope.
          objects.set(
            k,
            objects.has(k)
              ? null
              : { reads: clean(row?.sum?.rowsRead), writes: clean(row?.sum?.rowsWritten) },
          )
        }
      continue
    }
    const [, op, fields] = definitions[key]
    for (const [name, field] of Object.entries(fields)) {
      metrics[name] = dates.map((date) => {
        const matches = Array.isArray(rows) ? rows.filter((row) => row?.dimensions?.date === date) : []
        return matches.length === 1 ? clean(matches[0]?.[op]?.[field]) : null
      })
      if (metrics[name].includes(null)) issues[name] = sqlErrors[name] || error || missing
    }
  }
  const unavailable = Object.values(metrics).every((pair) => pair.every((n) => n === null))
  return {
    at,
    dates,
    metrics,
    issues,
    objects,
    unavailable,
    reason: unavailable ? results.find((r) => r.error)?.error || missing : undefined,
  }
}
