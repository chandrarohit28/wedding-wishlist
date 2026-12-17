// The production build injects the version and complete, same-origin asset list.
const CACHE = 'wedding-planner-__VERSION__'
const SHELL = [/* ASSETS */]
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(SHELL.map(path => new Request(path, { cache: 'reload' })))))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('wedding-planner-') && key !== CACHE) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  const path = url.pathname === '/' ? '/index.html' : url.pathname
  if (!SHELL.includes(path)) return
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(path)) || fetch(request)))
})
