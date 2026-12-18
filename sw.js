// وصل: يستقبل التنبيهات، ويحفظ واجهة التطبيق ليفتح بسرعة
const C = 'wasl-4';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
  await clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // صور المستخدمين لا تُحفظ هنا
  e.respondWith((async () => {
    const c = await caches.open(C), big = /\.(jpg|webp|woff2|png)$/.test(u.pathname), hit = await c.match(e.request, { ignoreSearch: true });
    if (big && hit) return hit;
    try {
      const r = await fetch(e.request, big ? {} : { cache: 'no-cache' });
      if (r.ok && r.status === 200) c.put(e.request, r.clone());
      return r;
    } catch (x) { if (hit) return hit; throw x; }
  })());
});

self.addEventListener('push', e => e.waitUntil((async () => {
  let d = {}; try { d = e.data.json(); } catch {}
  await self.registration.showNotification(d.title || 'وصل', { tag: d.tag || 'wasl', renotify: true, icon: 'icon-192.png', lang: 'ar', dir: 'rtl' });
  try { await navigator.setAppBadge?.(); } catch {}
  for (const c of await clients.matchAll({ type: 'window' })) c.postMessage('fresh');
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const l = await clients.matchAll({ type: 'window' });
    if (l[0]) { await l[0].focus(); l[0].postMessage('fresh'); } else await clients.openWindow('./');
  })());
});
