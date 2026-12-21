export async function maintenance(env, db, at, http = fetch, initial = []) {
  const day = 86400000,
    alerts = [...initial]
  async function request(url, options = {}) {
    for (let i = 0; i < 3; i++) {
      try {
        const r = await http(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(9000) })
        if (r.ok) return r
        if (r.status < 500 && r.status !== 429) break
      } catch {}
      if (i < 2) await new Promise((ok) => setTimeout(ok, 500 * (i + 1)))
    }
    throw Error('Service unavailable')
  }
  async function probe(kind, fn) {
    let status = 'OK'
    try {
      await fn()
    } catch {
      status = 'Check required'
      alerts.push(kind)
    }
    try {
      await db.observe(kind, status, at)
    } catch {
      alerts.push('Database')
    }
  }
  await probe('Hosting', async () => {
    const r = await request(env.ORIGIN + '/health.json', { cache: 'no-store' })
    if ((await r.json()).project !== env.PROJECT) throw Error()
  })
  if ((new Date(at).getUTCHours() === 0 && new Date(at).getUTCMinutes() < 15) || env.TEST_NOW === true) {
    await probe('Google configuration', async () => {
      const r = await request('https://accounts.google.com/.well-known/openid-configuration')
      if ((await r.json()).issuer !== 'https://accounts.google.com') throw Error()
    })
    const kind = 'Google token exchange'
    let last = 0
    try {
      last = await db.latest(kind)
    } catch {
      alerts.push('Database')
    }
    if (at - last >= Number(env.INTERVAL || 30) * day)
      await probe(kind, async () => {
        if (!env.MAINT_REFRESH || !env.OAUTH_SECRET || !env.MAINT_SUB || !env.CLIENT_ID) throw Error()
        const token = await (
          await request('https://oauth2.googleapis.com/token', {
            method: 'POST',
            body: new URLSearchParams({
              client_id: env.CLIENT_ID,
              client_secret: env.OAUTH_SECRET,
              refresh_token: env.MAINT_REFRESH,
              grant_type: 'refresh_token',
            }),
          })
        ).json()
        if (!token.access_token) throw Error()
        const profile = await (
          await request('https://openidconnect.googleapis.com/v1/userinfo', {
            headers: { Authorization: 'Bearer ' + token.access_token },
          })
        ).json()
        if (profile.sub !== env.MAINT_SUB) throw Error()
      })
  }
  if (alerts.length && env.ALERT_URL?.startsWith('https://')) {
    let last = 0
    try {
      last = await db.latest('Alert sent')
    } catch {}
    if (at - last >= 6 * 3600000) {
      await request(env.ALERT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: 'AttendForge · ' + env.PROJECT + ' · Check ' + [...new Set(alerts)].join(', '),
        }),
      })
      await db.observe('Alert sent', 'OK', at)
    }
  }
  return alerts
}
