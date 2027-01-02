const CACHE = "diary75-shell-v74";
const CORE = [
  "./",
  "./index.html",
  "./stationery.css",
  "./weekly-planner.js",
  "./desktop-os.js",
  "./manifest.json",
  "./planner-core.js",
  "./firebase-client.js",
  "./friday-persona.js",
  "./friday-memory.js",
  "./friday-actions.js",
  "./friday-self-model.js",
  "./friday-storage.js",
  "./friday-toolkit.js",
  "./friday-client.js",
  "./companion-faith.js",
  "./challenge75.js",
  "./scrapbook.js",
  "./assets/pink-porsche.jpg",
  "./assets/collage-sassy-cat.jpg",
  "./assets/friday-orb-garden.jpg",
  "./assets/pink-hour-valley.jpg",
  "./assets/pink-hearts-wallpaper.png",
  "./icon-192.png",
  "./icon-512.png",
];
function getScopeBase() {
  const raw = (self.registration && self.registration.scope) || self.location.href;
  const u = new URL(raw);
  return u.href.endsWith("/") ? u.href : `${u.href.replace(/\/[^/]*$/, "")}/`;
}
function scopeUrl(rel) {
  return new URL(rel, getScopeBase()).href;
}
function isApiPathInScope(requestUrl) {
  const scopeBase = getScopeBase();
  const relPath = requestUrl.href.startsWith(scopeBase)
    ? requestUrl.href.slice(scopeBase.length).split(/[?#]/)[0]
    : requestUrl.pathname.replace(/^\/+/, "");
  return relPath === "api" || relPath.startsWith("api/") || relPath === "ws" || relPath.startsWith("ws/");
}
function normalizeAssetCacheKey(requestUrl) {
  const scopeBase = getScopeBase();
  if (requestUrl.href.startsWith(scopeBase)) {
    const rel = requestUrl.href.slice(scopeBase.length).split(/[?#]/)[0];
    if (!rel) return scopeUrl("./index.html");
    return scopeUrl(`./${rel}`);
  }
  return requestUrl.href.split(/[?#]/)[0];
}
self.addEventListener("install", (event) => {
  const urls = CORE.map(scopeUrl);
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(urls))
      .catch((err) => caches.delete(CACHE).then(() => { throw err; })),
  );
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
    url.pathname.startsWith("/api/") ||
    isApiPathInScope(url)
  )
    return;
  const indexKey = scopeUrl("./index.html");
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(indexKey, copy));
          }
          return response;
        })
        .catch(() => caches.match(indexKey)),
    );
    return;
  }
  const isCodeOrStyle = /\.(js|css|html|json|webmanifest)$/i.test(url.pathname) || url.href.split(/[?#]/)[0] === getScopeBase();
  const cacheKey = normalizeAssetCacheKey(url);
  if (isCodeOrStyle) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(cacheKey, copy));
          }
          return response;
        })
        .catch(() => caches.match(cacheKey, { ignoreSearch: true }).then((c) => c || new Response("", { status: 503, statusText: "Offline" }))),
    );
    return;
  }
  event.respondWith(
    caches.match(cacheKey, { ignoreSearch: true }).then(
      (cached) =>
        cached ||
        fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(cacheKey, copy));
            }
            return response;
          })
          .catch(() => new Response("", { status: 503, statusText: "Offline" })),
    ),
  );
});

self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "CRON_ALERT" && msg.title && self.registration?.showNotification) {
    event.waitUntil(
      self.registration.showNotification(String(msg.title).slice(0, 90), {
        body: String(msg.body || "").slice(0, 220),
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        tag: String(msg.tag || "friday-cron").slice(0, 60),
        data: { url: msg.url || "./" },
      }).catch(() => {})
    );
  }
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag !== "friday-cron-check") return;
  event.waitUntil((async () => {
    const winClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (winClients.length) {
      for (const c of winClients) {
        c.postMessage({ type: "RUN_FRIDAY_CRONS" });
      }
      return;
    }
    if (self.Notification?.permission === "granted" && self.registration?.showNotification) {
      await self.registration.showNotification("FRIDAY · Daily check-in ready", {
        body: "Open DIARY75 to review today's Uni deadlines, habits, and briefing.",
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        tag: "friday-periodic-checkin",
        data: { url: "./" },
      }).catch(() => {});
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification?.close();
  const targetUrl = event.notification?.data?.url || "./";
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) {
      if ("focus" in c) {
        await c.focus();
        c.postMessage({ type: "OPEN_FRIDAY_TAB" });
        return;
      }
    }
    if (self.clients.openWindow) {
      await self.clients.openWindow(targetUrl);
    }
  })());
});

