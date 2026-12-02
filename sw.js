// Blast Off! offline cache.
// The page itself is fetched fresh whenever there's signal (so updates arrive straight away),
// and the saved copy is used when the network is slow or missing.
const CACHE = 'blastoff-v1';
const CORE = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Fonts: use the saved copy, refresh it in the background.
  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // Only handle our own files. Leaderboard, multiplayer and QR libraries always go to the network.
  if (url.origin !== location.origin) return;

  // Network first (with a short wait on bad signal), fall back to the saved copy.
  e.respondWith(caches.open(CACHE).then(async c => {
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
    const timeout = new Promise(res => setTimeout(res, 3500));
    try {
      const r = await Promise.race([net, timeout]);
      if (r) return r;
      return (await c.match(req, { ignoreSearch: true })) || await net;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await c.match('index.html'));
      if (hit) return hit;
      throw err;
    }
  }));
});
