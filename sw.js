const PUSH = 'https://lp-push.baselbadawood17.workers.dev';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil((async () => {
  let m = { title: 'LOSS PREVENTION', body: '' };
  try { const sub = await self.registration.pushManager.getSubscription(); const r = await fetch(PUSH + '/last?ep=' + encodeURIComponent(sub.endpoint), { cache: 'no-store' }); m = await r.json() } catch (err) { }
  await self.registration.showNotification(m.title || 'LOSS PREVENTION', { body: m.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: 'lp-' + (m.at || Date.now()), vibrate: [300, 150, 300], data: { url: '/' } });
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => { const L = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of L) { if ('focus' in c) return c.focus() } return self.clients.openWindow('/') })()) });
