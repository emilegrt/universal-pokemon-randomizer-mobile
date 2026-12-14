const CACHE_NAME = 'poke-randomizer-v3';
const STATIC_ASSETS = ['./index.html','./styles.css?v=3','./app.js?v=3','./settings-builder.js','./crc32.js','./manifest.json'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS.map(p => new URL(p,self.registration.scope).href))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('poke-randomizer-') && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  const url = new URL(event.request.url);
  // Preserve browser range requests (important for JAR and other binary assets).
  if (event.request.headers.has('range') || url.pathname.endsWith('.jar')) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok && STATIC_ASSETS.some(p => new URL(p,self.registration.scope).href === event.request.url)) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(event.request,copy)));
    }
    return response;
  }).catch(async () => (await caches.match(event.request)) || new Response('Offline',{status:503})));
});
