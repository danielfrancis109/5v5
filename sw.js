// ===== Ascent Arena — offline service worker =====
// Lets the game install from Safari ("Add to Home Screen") and run with no connection.
// Code (index.html, js/) is network-first, so an online player always gets the version the
// server runs; art (assets/, icons/) is cache-first. precache.json lists every file to fetch
// at install time — run `node tools/precache.js` after adding files (a missing entry only
// means that file is cached the first time it is used).
const VERSION = 'aa-v1';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    let list = [];
    try { list = await (await fetch('precache.json', {cache: 'no-store'})).json() } catch (err) {}
    // one file at a time so a single missing file never breaks the install
    await Promise.all([...new Set([...CORE, ...list])].map(u => c.add(new Request(u, {cache: 'reload'})).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

const FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (FONT.test(r.url)) return e.respondWith(staleWhileRevalidate(r));
  if (u.origin !== location.origin) return;
  if (u.pathname.endsWith('/ws') || u.pathname.endsWith('/health') || u.pathname.endsWith('/sw.js')) return;
  if (u.pathname.includes('/api/')) return;   // accounts and ranked: always the server's answer, never a cached one
  if (/\/(assets|icons)\//.test(u.pathname)) return e.respondWith(cacheFirst(r));
  e.respondWith(networkFirst(r));
});

async function cacheFirst(r) {
  const hit = await caches.match(r, {ignoreSearch: true});
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok) (await caches.open(VERSION)).put(r, res.clone());
  return res;
}
async function networkFirst(r) {
  try {
    const res = await fetch(r);
    if (res.ok) (await caches.open(VERSION)).put(r.mode === 'navigate' ? new Request(new URL(r.url).pathname) : r, res.clone());
    return res;
  } catch (err) {
    // a room link (?room=CODE) or any page opened offline falls back to the cached game
    return (await caches.match(r, {ignoreSearch: true})) || (await caches.match('index.html')) || (await caches.match('./')) || Response.error();
  }
}
async function staleWhileRevalidate(r) {
  const c = await caches.open(VERSION), hit = await c.match(r);
  const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res }).catch(() => hit);
  return hit || net;
}
