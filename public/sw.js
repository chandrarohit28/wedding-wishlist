// Simple offline-first PWA service worker.
// Caches the app shell so the PWA opens with no network; data itself is
// stored per-device (localStorage now, cloud sync later).
const CACHE = 'wedding-planner-v1'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return

  // For same-origin navigation + assets: network-first, fall back to cache.
  e.respondWith(
    (async () => {
      try {
        const net = await fetch(req)
        if (net && net.status === 200) {
          const cache = await caches.open(CACHE)
          cache.put(req, net.clone())
        }
        return net
      } catch {
        const cached = await caches.match(req, { ignoreSearch: true })
        if (cached) return cached
        if (req.mode === 'navigate') {
          const shell = await caches.match('/index.html')
          if (shell) return shell
        }
        return Response.error()
      }
    })()
  )
})
