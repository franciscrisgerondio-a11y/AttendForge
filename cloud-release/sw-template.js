const version = 'af-hub-RELEASE'
const files = [
  '/',
  '/config.js',
  '/auth.js',
  '/builder.js',
  '/app.css',
  '/manifest.webmanifest',
  '/icon.png',
  '/icon192.png',
  '/install.js',
]
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      await cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })))
      // Never replace the running page during a scan.
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('af-hub-') && k !== version) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method === 'GET' && url.origin === location.origin && files.includes(url.pathname)) {
    event.respondWith(
      (async () => {
        try {
          return await fetch(event.request, { cache: 'no-cache' })
        } catch {
          return (await caches.open(version)).match(url.pathname)
        }
      })(),
    )
  }
})
