const prefix = 'af-local-' + self.registration.scope + '-'
const cacheName = prefix + 'RELEASE_VERSION'
const assets = ['./', './index.html', './manifest.webmanifest', './icon.png', './small.png'].map(
  (path) => new URL(path, self.registration.scope).href,
)
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets))),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && assets.includes(e.request.url))
    e.respondWith(
      caches.open(cacheName).then(async (c) => (await c.match(e.request)) || fetch(e.request)),
    )
})
