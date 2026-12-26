// Keeps the whole app on the phone so it opens without signal. FILES and VERSION are filled in by tools/build.js.
const VERSION = 'gym-225e3a68c585', FILES = ["./","app.js","archivo-LICENSE.txt","archivo.woff2","body.js","charts.js","data.js","engine.js","figure.js","hero-lower-phone.webp","hero-lower-wide.webp","hero-upper-phone.webp","hero-upper-wide.webp","icon-180.png","icon-192.png","icon-512.png","manifest.webmanifest","poses.js","site.js","store.js","style.css","three.min.js","viewer.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// A new version waits until the app is closed, so it never changes in the middle of a workout.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION && x.startsWith('gym-')).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
