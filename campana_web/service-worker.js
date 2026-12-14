// Service worker de la aplicación de campaña.
// Cachea el shell para que la app funcione sin conexión después de la primera visita.
const CACHE = 'kv-campana-derechos-v37';
const ASSETS = [
  './registro.html',
  './registro-equipo.html',
  './informe.html',
  './analitica-bogota-informe.html',
  './manifest.webmanifest',
  './css/styles.css?v=61',
  './css/analitica-bogota.css?v=1',
  './css/bogota-como-vamos.css?v=1',
  './css/analitica-bogota-informe.css?v=1',
  './css/informe.css?v=2',
  './css/registro.css?v=9',
  './js/data.js?v=53',
  './js/map-paths.js?v=46',
  './js/censo.js?v=2',
  './js/puestos.js?v=2',
  './js/excel.js?v=8',
  './js/informe.js?v=2',
  './js/analitica-bogota.js?v=2',
  './js/bogota-como-vamos.js?v=1',
  './js/analitica-bogota-informe.js?v=1',
  './js/app.js?v=66',
  './js/campana-estado.js?v=2',
  './js/pwa.js?v=4',
  './js/registro.js?v=7',
  './js/registro-equipo.js?v=4',
  './assets/ruta-violeta-flor-ruta-logo-totem.png',
  './assets/ruta-violeta-flyer.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png',
  './assets/favicon-32.png',
  './assets/bogota-localidades.svg',
  './assets/identidad/logo-horizontal.svg',
  './assets/identidad/logo-horizontal.png',
  './assets/identidad/logo-horizontal-oscuro.svg',
  './assets/identidad/logo-vertical-totem.svg',
  './assets/identidad/isotipo.svg',
  './assets/identidad/flyer-horizontal-violeta.svg',
  './assets/identidad/flyer-horizontal-claro.svg',
  './assets/identidad/credencial-bog-2027.svg'
  // La instantánea de datos se cachea al consultarse; no bloquea el shell offline.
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
  // Las consultas a la API de la campaña nunca se cachean (el estado cambia).
  if(url.pathname.indexOf('/campana/api/') !== -1) return;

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
