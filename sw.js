/* Foxo · Flexi Job — service worker (V2.41.0)
   - L'écran (index.html) : toujours la dernière version quand il y a du réseau,
     sinon la copie gardée sur le téléphone (ouverture même sans réseau).
   - Les demandes à Google (tes données) ne passent jamais par ce cache. */
const CACHE = 'foxo-v2.41.0';
const SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const LOGO = 'https://www.foxo.be/web/image/website/3/logo/FOXO';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('foxo-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function freshPage(req) {
  return fetch(req, { cache: 'no-store' }).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
    return res;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1) Ouverture de l'app : réseau d'abord (3,5 s max), sinon copie du téléphone.
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    const net = freshPage(req);
    e.waitUntil(net.catch(() => {}));
    e.respondWith(new Promise(resolve => {
      let done = false;
      const fromCache = () => caches.match('./').then(r => r || net).then(r => { if (!done) { done = true; resolve(r); } })
        .catch(() => { if (!done) { done = true; resolve(new Response('<meta charset="utf-8"><p style="font-family:sans-serif;padding:20px">Pas de réseau, et Foxo n’a pas encore été ouverte une première fois avec internet.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })); } });
      const timer = setTimeout(fromCache, 3500);
      net.then(r => { if (done) return; if (r && r.ok) { done = true; clearTimeout(timer); resolve(r); } else { clearTimeout(timer); fromCache(); } })
         .catch(() => { clearTimeout(timer); fromCache(); });
    }));
    return;
  }

  // 2) Manifest et icônes : copie du téléphone d'abord.
  if (url.origin === self.location.origin && !url.search) {
    e.respondWith(caches.match(req).then(r => r || fetch(req)));
    return;
  }

  // 3) Logo FOXO : gardé pour l'affichage hors ligne.
  if (req.url.indexOf(LOGO) === 0) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; });
      return hit || net;
    })));
  }
  // Tout le reste (Google, météo…) : comportement normal du navigateur.
});
