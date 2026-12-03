// כרטיס - Service Worker: מאפשר התקנה כאפליקציה ופתיחה גם בלי רשת.
// קודם רשת (כדי שתמיד תקבלו את הגרסה האחרונה), ואם אין - מהמטמון.
const CACHE = "card-v4";
const SHELL = ["./", "./index.html", "./style.css?v=4", "./app.js?v=4", "./common.js?v=4", "./core.js?v=4", "./importers.js?v=4", "./receipt.js?v=4", "./icon.svg", "./icon-192.png", "./manifest.webmanifest", "../firebase/config.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match("./"))));
});
