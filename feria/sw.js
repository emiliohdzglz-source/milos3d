/* MILO'S 3D · feria — trabajador para usarla instalada y sin internet.
   - Páginas: primero la red (para ver cambios), si no hay red, la copia guardada.
   - Archivos con huella (assets/), fotos, íconos, fuentes: de la copia, se guardan al primer uso.
   - Videos: se guardan COMPLETOS y se sirven por rangos (Safari y Chrome piden el video a pedazos). */
const VERSION = 'feria-v18';
const CASCARON = ['./', './armar/', './catalogo/', './disenar/', './logo/', './manifest.webmanifest', './icons/icono-192.png', './img/logo.webp', './fx/pelicula.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CASCARON).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const esVideo = u => /\.mp4$/i.test(u.pathname);
const guardandoVideo = new Map();

async function videoCompleto(url) {
  const c = await caches.open(VERSION);
  const hay = await c.match(url);
  if (hay) return hay;
  if (!guardandoVideo.has(url)) {
    guardandoVideo.set(url, fetch(url, { cache: 'no-store' }).then(async r => {
      if (r.ok && r.status === 200) await c.put(url, r.clone());
      return r;
    }).finally(() => guardandoVideo.delete(url)));
  }
  return null;
}

async function porRango(req, completo) {
  const buf = await completo.clone().blob();
  const total = buf.size;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return new Response(buf, { status: 200, headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(total), 'Accept-Ranges': 'bytes' } });
  let ini = m[1] === '' ? total - Number(m[2]) : Number(m[1]);
  let fin = m[1] !== '' && m[2] !== '' ? Number(m[2]) : total - 1;
  ini = Math.max(0, ini); fin = Math.min(fin, total - 1);
  return new Response(buf.slice(ini, fin + 1), { status: 206, headers: {
    'Content-Type': 'video/mp4', 'Content-Length': String(fin - ini + 1),
    'Content-Range': `bytes ${ini}-${fin}/${total}`, 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin || !/^\/feria(-datos)?\//.test(u.pathname)) {
    // fuentes de Google: copia guardada
    if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
      e.respondWith(caches.open(VERSION).then(async c => (await c.match(req)) || fetch(req).then(r => { c.put(req, r.clone()); return r; })));
    }
    return;
  }
  if (esVideo(u)) {
    const url = u.origin + u.pathname;
    e.respondWith(videoCompleto(url).then(r => r ? porRango(req, r) : fetch(req)));
    return;
  }
  // datos (catálogo, inventario, lista de canciones): primero la red, para que los cambios se vean al momento
  if (/\.json$/i.test(u.pathname) && !u.pathname.endsWith('manifest.webmanifest')) {
    const clave = u.origin + u.pathname;
    e.respondWith(fetch(req).then(r => { if (r.ok) { const k = r.clone(); caches.open(VERSION).then(c => c.put(clave, k)); } return r; })
      .catch(() => caches.match(clave).then(r => r || new Response('null', { status: 404 }))));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const k = r.clone(); caches.open(VERSION).then(c => c.put(u.pathname, k)); return r; })
      .catch(() => caches.match(u.pathname).then(r => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {
    const hay = await c.match(req, { ignoreSearch: true });
    if (hay) return hay;
    const r = await fetch(req);
    if (r.ok && r.status === 200) c.put(req, r.clone());
    return r;
  }));
});
