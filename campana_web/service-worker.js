// Service worker de la aplicaciÃ³n de campaÃ±a.
// Cachea el shell para que la app funcione sin conexiÃ³n despuÃ©s de la primera visita.
const CACHE = 'kv-campana-derechos-v12';
const ASSETS = [
  './registro.html',
  './manifest.webmanifest',
  './css/styles.css?v=52',
  './css/registro.css?v=6',
  './js/data.js?v=46',
  './js/map-paths.js?v=46',
  './js/app.js?v=48',
  './js/pwa.js?v=4',
  './js/registro.js?v=3',
  './assets/ruta-violeta-flor-ruta-logo-totem.png',
  './assets/ruta-violeta-flyer.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png',
  './assets/favicon-32.png',
  './assets/bogota-localidades.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if(request.method !== 'GET') return;

  const url = new URL(request.url);
  if(url.origin !== self.location.origin) return;

  // El cierre de sesión depende del servidor: nunca se cachea.
  if(url.pathname.endsWith('/campana/salir')) return;

  if(request.mode === 'navigate'){
    // La aplicación interna exige sesión: siempre se pide al servidor.
    if(url.pathname === '/campana/' || url.pathname === '/campana/index.html'){
      return;
    }
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
          return response;
        })
        .catch(() => {
          return caches.match(request, { ignoreSearch: true })
            .then(hit => hit || caches.match('./registro.html'));
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request)
      .then(hit => hit || fetch(request).then(response => {
        if(response && response.ok){
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }))
  );
});
