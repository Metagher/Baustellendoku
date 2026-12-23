// Hält nur die App Oberfläche vor. Daten kommen immer direkt vom Server.
const CACHE = 'baustellendoku-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const netz = async () => {
    const r = await fetch(e.request)
    if (r.ok) (await caches.open(CACHE)).put(e.request, r.clone())
    return r
  }
  // Dateien unter /assets/ tragen einen Hash im Namen und ändern sich nie.
  e.respondWith(
    url.pathname.includes('/assets/')
      ? caches.match(e.request).then((c) => c || netz())
      : netz().catch(async () => (await caches.match(e.request)) || Response.error()),
  )
})
