// Rede primeiro, sem o cache do navegador (um refresh basta para atualizar), cópia local quando não há internet.
const CACHE = 'gospel-keys'
const FILES = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png']
self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)))
})
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const key = e.request.mode === 'navigate' ? './' : e.request
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    try {
      const res = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(5000) })
      if (res.ok) await cache.put(key, res.clone())
      return res
    } catch {
      return (await cache.match(key)) ?? Response.error()
    }
  })())
})
