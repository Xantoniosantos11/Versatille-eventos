const CACHE = "versatille-pwa-v46";
const CACHE = "versatille-pwa-v47";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=17",
  "./app.js?v=52",
  "./config.js?v=2",
  "./assets/vendor/sentry-bundle.min.js",
  "./sentry-config.js",
  "./sentry.js",
  "./print-service.js?v=6",
  "./vendor/html-to-image.min.js?v=1",
  "./manifest.json?v=3",
  "./logo.png",
  "./icon.svg?v=3",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async cache => {
        // A falha de um asset opcional não deve impedir a instalação do shell.
        await Promise.all(ASSETS.map(async asset => {
          try {
            const response = await fetch(asset, { cache: "no-cache" });
            if (response.ok) await cache.put(asset, response);
          } catch (_) {}
        }));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith("versatille-pwa-") && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  // Navegações usam a versão mais recente quando online e o shell quando offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then(cache => cache.put("./index.html", copy)));
          }
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  if (new URL(request.url).origin !== self.location.origin) return;

  // Assets versionados ficam rápidos no cache, com fallback de rede para primeira carga.
  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
      }
      return response;
    }))
  );
});
