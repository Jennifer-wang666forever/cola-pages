/* Mental Scene Library — offline cache. First visit downloads once, every visit after is instant. */
const VERSION = "msl-v1";
const SCOPE = self.registration.scope;

const CORE = [
  "web/",
  "web/index.html",
  "web/library.css",
  "web/library.js",
  "web/catalog.js",
  "web/journey-photos.js",
  "web/homepage-photos.js",
  "web/homepage-photos/hero.webp",
  "web/thumbnails/001.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.allSettled(CORE.map((p) => cache.add(new Request(SCOPE + p, { cache: "reload" }))));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const MEDIA = /\.(webp|png|jpe?g|gif|mp3|wav|m4a)$/i;

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL(SCOPE).pathname)) return;

  // 图片、音频：先给缓存的，同时后台更新
  if (MEDIA.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match(req);
      if (hit) {
        event.waitUntil(fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); }).catch(() => {}));
        return hit;
      }
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch (e) {
        return hit || Response.error();
      }
    })());
    return;
  }

  // 页面与脚本：先用网络，网络不行再用缓存（离线也能打开）
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      const hit = await cache.match(req) || await cache.match(SCOPE + "web/");
      return hit || Response.error();
    }
  })());
});
