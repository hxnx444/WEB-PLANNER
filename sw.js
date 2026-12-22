const CACHE = "diary75-shell-v40";
const CORE = [
  "./",
  "./index.html",
  "./stationery.css",
  "./weekly-planner.js",
  "./manifest.json",
  "./planner-core.js",
  "./firebase-client.js",
  "./friday-actions.js",
  "./friday-client.js",
  "./companion-faith.js",
  "./assets/pink-porsche.jpg",
  "./assets/collage-sassy-cat.jpg",
  "./icon-192.png",
  "./icon-512.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("./index.html")),
    );
    return;
  }
  const isCodeOrStyle = /\.(js|css|html|json|webmanifest)$/i.test(url.pathname) || url.pathname === "/";
  if (isCodeOrStyle) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(url.pathname === "/" ? "./index.html" : `.${url.pathname}`, copy));
          }
          return response;
        })
        .catch(() => caches.match(request, { ignoreSearch: true }).then((c) => c || caches.match("./index.html"))),
    );
    return;
  }
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(
      (cached) =>
        cached ||
        fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => caches.match("./index.html")),
    ),
  );
});
