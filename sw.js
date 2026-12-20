// Offline režim: soubory aplikace se uloží do mezipaměti, aplikace pak běží i bez internetu.
const CACHE = 'keyboard-v6';
const FILES = ['./', './index.html', './styles.css', './app.js', './pitch.js', './pisnicky.js', './vzhled.js', './manifest.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
// nejdřív síť (aby se projevily úpravy), bez internetu mezipaměť
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
