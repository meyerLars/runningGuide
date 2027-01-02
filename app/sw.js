// Jede Version liegt komplett in einem eigenen Cache. VERSION setzt der Workflow.
const CACHE = 'rg-VERSION';
const SHELL = ['./', 'styles.css', 'js/app.js', 'js/plan.js', 'js/metrics.js', 'js/store.js', 'js/player.js', 'js/sync.js', 'js/widget-data.js', 'fonts/archivo.woff2', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('rg-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/data/')) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  }));
});
