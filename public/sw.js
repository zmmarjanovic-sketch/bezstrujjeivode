// Service worker: rad bez interneta (poslednji poznati podaci) i obaveštenja.
const VERSION = "bsv-22";
const SHELL = ["/", "/index.html", "/app.js", "/streetmap.js", "/addr.js", "/ulice.js", "/sr.js", "/vreme.js", "/bgmap.js", "/qr.js", "/manifest.webmanifest", "/icons/icon-192.png", "/data/snapshot.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// /api/data: prvo mreža, a bez interneta poslednji sačuvani odgovor
// ostalo sa našeg sajta: keš, pa osvežavanje u pozadini
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname === "/api/data") {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((ch) => ch.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  if (url.pathname.startsWith("/api/")) return;
  e.respondWith(caches.match(e.request).then((hit) => {
    const net = fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((ch) => ch.put(e.request, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

// obaveštenje stiže sa servera (Web Push)
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Bez struje i vode", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Bez struje i vode", {
    body: d.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: d.tag,
    data: { url: d.url || "/#spisak" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data && e.notification.data.url || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if ("focus" in w) { w.navigate(url); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
