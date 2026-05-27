const CACHE_NAME = 'poke-randomizer-v1';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/settings-builder.js',
  '/crc32.js',
  '/manifest.json',
  '/PokeRandoZX.jar',
];

// In-memory store for virtual files (ROM + settings) shared via Cache API
// The main page writes to the cache, this SW serves them when CheerpJ fetches

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(
      STATIC_ASSETS.filter(a => !a.endsWith('.jar')) // jar cached separately on first use
    ))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Serve virtual input files (ROM + settings) that the main page stored in cache
  if (url.pathname.startsWith('/vfs/')) {
    e.respondWith(
      caches.open(CACHE_NAME).then((cache) => cache.match(e.request))
        .then((r) => r || new Response('Not found', { status: 404 }))
    );
    return;
  }

  // Cache-first for all app assets; network fallback for everything else
  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;

      return fetch(e.request).then((response) => {
        if (response.ok && (e.request.url.includes('/cjrtnc.leaningtech.com') || e.request.url.endsWith('.jar'))) {
          caches.open(CACHE_NAME).then((c) => c.put(e.request, response.clone()));
        }
        return response;
      }).catch(() => new Response('Offline', { status: 503 }));
    })
  );
});
