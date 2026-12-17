// Service worker: appka funguje offline. Neprepisuje prihlásenie Cloudflare Access:
// navigácie vždy idú najprv na sieť, medzipamäť sa použije len pri výpadku siete.
const CACHE = 'odhad-mzdy-firma-v1';
const FILES = ['./', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const f of FILES) {
      try {
        const r = await fetch(f, { credentials: 'same-origin' });
        if (r.ok && !r.redirected && r.type === 'basic') await c.put(f, r);
      } catch (_) {}
    }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;           // cudzie adresy (napr. prihlásenie) nechaj na prehliadač

  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(r);                    // presmerovanie na prihlásenie prejde bez zásahu
        if (res.ok && !res.redirected && res.type === 'basic') {
          const c = await caches.open(CACHE); c.put('./', res.clone());
        }
        return res;
      } catch (_) {
        const c = await caches.open(CACHE);
        return (await c.match('./')) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const m = await c.match(r, { ignoreSearch: true });
    if (m) return m;
    try {
      const res = await fetch(r);
      if (res.ok && res.type === 'basic' && !res.redirected) c.put(r, res.clone());
      return res;
    } catch (_) { return Response.error(); }
  })());
});
