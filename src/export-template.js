// Only the hosted build imports this module. Cache public template bytes, never a user's ZIP.
const hash = AF_EXPORT_HASH
const url = '/export-template.json?v=' + hash
let pending

async function decode(response) {
  const bytes = await response.arrayBuffer()
  const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  if (actual !== hash) throw Error('The export template changed. Reload AttendForge online and retry.')
  return JSON.parse(new TextDecoder().decode(bytes))
}

async function load() {
  let cache
  try {
    cache = await caches.open('af-export-templates-v1')
    const stored = await cache.match(url)
    if (stored) return { bundle: await decode(stored), saved: true }
  } catch {
    // Corrupt storage and private browsing must not block an online export.
  }
  let response
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60000)
  let bundle
  try {
    response = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: controller.signal })
    if (!response.ok) throw Error()
    bundle = await decode(response.clone())
  } catch (error) {
    if (error.message?.startsWith('The export template changed')) throw error
    throw Error('Export files unavailable. Reconnect and retry to prepare the ZIP.')
  } finally {
    clearTimeout(timer)
  }
  if (cache) {
    try {
      await cache.put(url, response)
      // Retain the prior template for a tab still running the previous release.
      const keys = await cache.keys()
      for (const key of keys.slice(0, -2)) await cache.delete(key)
      return { bundle, saved: true }
    } catch {
      // Continue with the verified in-memory copy if quota is exhausted.
    }
  }
  return { bundle, saved: false }
}

export default function loadTemplate() {
  if (!pending)
    pending = load().catch((error) => {
      pending = undefined
      throw error
    })
  return pending
}
