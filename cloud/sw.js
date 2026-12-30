const version = 'attendforge-RELEASE_VERSION',
  paths = [
    '/',
    '/app.js',
    '/app.css',
    '/school.json',
    '/service.json',
    '/manifest.webmanifest',
    '/icon.png',
    '/icon192.png',
  ]
self.addEventListener('install', (event) =>
  event.waitUntil(caches.open(version).then((c) => c.addAll(paths))),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('attendforge-') && k !== version).map((k) => caches.delete(k)),
        ),
      ),
  ),
)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    url.origin === location.origin &&
    paths.includes(url.pathname) &&
    !url.search &&
    event.request.method === 'GET'
  )
    event.respondWith(
      caches.open(version).then(async (c) => (await c.match(event.request)) || fetch(event.request)),
    )
})
