const V = 'v16';
const SHELL = 'shell-' + V;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'default-tags.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const storable = res => res && (res.ok || res.type === 'opaque');

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (storable(res)) cache.put(req, res.clone());
  return res;
}
async function networkFirst(req, name) {
  const cache = await caches.open(name);
  try {
    const res = await fetch(req);
    if (storable(res)) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    if (hit) return hit;
    throw err;
  }
}
async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then(res => { if (storable(res)) cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return; // audio and video seeking is handled by the browser
  const url = new URL(req.url);
  if (url.hostname === 'ddragon.leagueoflegends.com') {
    e.respondWith(url.pathname.includes('/img/') ? cacheFirst(req, 'champ-img') : networkFirst(req, 'champ-data'));
  } else if (/\/(logcom_tags|default-tags)\.json$/.test(url.pathname)) {
    e.respondWith(networkFirst(req, 'tag-files'));
  } else if (url.origin === location.origin) {
    e.respondWith(staleWhileRevalidate(req));
  }
});
