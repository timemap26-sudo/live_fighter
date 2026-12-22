// 大檔（模型、函式庫）快取優先；程式碼網路優先，離線時才用快取，避免玩到舊版。
const BIG = 'lf-big-1', APP = 'lf-app-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('lf-') && k !== BIG && k !== APP) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const big = /\/(vendor|models)\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(big ? BIG : APP);
    const hit = await c.match(e.request);
    if (big && hit) return hit;
    try {
      const r = await fetch(e.request);
      if (r.ok && r.status === 200) c.put(e.request, r.clone()).catch(() => {});
      return r;
    } catch (err) { if (hit) return hit; throw err; }
  })());
});
