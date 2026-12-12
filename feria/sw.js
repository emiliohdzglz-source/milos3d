/* MILO'S 3D · feria — trabajador para usarla instalada y sin internet.
   - Páginas: primero la red (para ver cambios), si no hay red, la copia guardada.
   - Archivos con huella (assets/), fotos, íconos, fuentes: de la copia, se guardan al primer uso.
   - Videos: se guardan COMPLETOS y se sirven por rangos (Safari y Chrome piden el video a pedazos). */
const VERSION = 'feria-v32';
const CASCARON = ['./', './armar/', './catalogo/', './disenar/', './logo/', './manifest.webmanifest', './icons/icono-192.png', './img/logo.webp', './fx/pelicula.jpg'];

// Todo lo que la app necesita para abrir sin internet (la lista la escribe herramientas/lista-sw.py al publicar).
const ARCHIVOS = ["./armar/index.html", "./assets/BufferGeometryUtils-CfEpzKTS.js", "./assets/FontLoader-B_UR57Yw.js", "./assets/RoomEnvironment-Bty_JQ64.js", "./assets/armar-0swl0xpd.js", "./assets/armar-D49eSpC8.css", "./assets/catalogo-DMjHYvD6.js", "./assets/catalogo-DZ_VVpgB.css", "./assets/cotizar-B2spUr09.css", "./assets/cotizar-D_RbzwCk.js", "./assets/datos-Dhqq_0d6.js", "./assets/disenar-CoNAy-zE.css", "./assets/disenar-DjewNytx.js", "./assets/esfera-UYtNKuTF.js", "./assets/estudio-pztLwnmh.js", "./assets/fredoka-hebrew-500-normal-BtShCMVp.woff", "./assets/fredoka-hebrew-500-normal-DdMTjgiE.woff2", "./assets/fredoka-hebrew-600-normal-BiVDObXj.woff", "./assets/fredoka-hebrew-600-normal-CTBxhdlE.woff2", "./assets/fredoka-hebrew-700-normal-DBqnFHCe.woff2", "./assets/fredoka-hebrew-700-normal-DiqR04Vd.woff", "./assets/fredoka-latin-500-normal-B0JifZgm.woff2", "./assets/fredoka-latin-500-normal-BL692wg7.woff", "./assets/fredoka-latin-600-normal-C4zohCW5.woff2", "./assets/fredoka-latin-600-normal-CcrEjrB4.woff", "./assets/fredoka-latin-700-normal-BOIZVyIN.woff2", "./assets/fredoka-latin-700-normal-C8FeHd3X.woff", "./assets/kiosco-BET2Z-cx.css", "./assets/kiosco-CJmuGqNA.js", "./assets/logo-BWtnB_ig.css", "./assets/logo-pmPA7t3W.js", "./assets/main-Cmw-r8-u.css", "./assets/main-FkB_mC7C.js", "./assets/pedido-pcJ0-fVk.js", "./assets/pedido-sww_RN3s.css", "./assets/sonido-96sCZRYY.js", "./assets/visor-J3-S5-ka.js", "./catalogo/index.html", "./disenar/index.html", "./favicon.png", "./fotos/abrelatas-flor.webp", "./fotos/alcancia-casete.webp", "./fotos/bandeja.webp", "./fotos/cajita-bloque.webp", "./fotos/clicker-corazon.webp", "./fotos/clicker-futbol.webp", "./fotos/fichas-conchita.webp", "./fotos/fidget-cierre.webp", "./fotos/gatitos.webp", "./fotos/gato-arbol.webp", "./fotos/gato-bota.webp", "./fotos/gato-letra.webp", "./fotos/gato-regalo.webp", "./fotos/giant-beads.webp", "./fotos/huesito.webp", "./fotos/llavero-cordon.webp", "./fotos/maletita.webp", "./fotos/mascota.webp", "./fotos/nacimiento.webp", "./fotos/pluma-lapiz.webp", "./fotos/portacepillo-bloque.webp", "./fotos/portacepillo-gatito.webp", "./fotos/portalapices.webp", "./fotos/portalatas.webp", "./fotos/portaligas.webp", "./fotos/puerta.webp", "./fotos/renos.webp", "./fotos/sacapuntas.webp", "./fotos/separador-cierre.webp", "./fotos/separador-clip.webp", "./fotos/slinky.webp", "./fotos/sueter.webp", "./fotos/tv-retro.webp", "./fotos/varita-pulpo.webp", "./fx/03504.svg", "./fx/060e8.svg", "./fx/0b28f.svg", "./fx/19fec.svg", "./fx/2d9dc.svg", "./fx/35993.svg", "./fx/44f99.svg", "./fx/51d83.svg", "./fx/5936d.svg", "./fx/5c7bd.svg", "./fx/5c8aa.svg", "./fx/5ffe9.svg", "./fx/65c2d.svg", "./fx/6cfac.svg", "./fx/6e6dd.svg", "./fx/78128.svg", "./fx/79ede.svg", "./fx/7f264.svg", "./fx/9b156.svg", "./fx/9e7f6.svg", "./fx/9fc79.svg", "./fx/a2bed.svg", "./fx/a57b3.svg", "./fx/a8e68.svg", "./fx/ab978.svg", "./fx/aba91.svg", "./fx/b2abe.svg", "./fx/b5822.svg", "./fx/b7ddf.svg", "./fx/cd608.svg", "./fx/domo.webp", "./fx/e4361.svg", "./fx/e7208.svg", "./fx/e7e76.svg", "./fx/ebc98.svg", "./fx/esfera.webp", "./fx/esfera/entorno.webp", "./fx/esfera/nogal-color.webp", "./fx/esfera/nogal-normal.webp", "./fx/esfera/nogal-rugosidad.webp", "./fx/f4ebd.svg", "./fx/f5110.svg", "./fx/fb0a0.svg", "./fx/foto-a.webp", "./fx/foto-b.webp", "./fx/pelicula-v.jpg", "./fx/pelicula.jpg", "./icons/apple-180.png", "./icons/icono-192.png", "./icons/icono-512.png", "./icons/icono-mascara-512.png", "./img/donas.webp", "./img/fondo-armar.webp", "./img/logo.webp", "./img/madera.webp", "./index.html", "./logo/index.html", "./manifest.webmanifest"];

// Una respuesta buena de verdad (no la página de "acepta los términos" del Wi-Fi del recinto).
const buena = r => r && r.ok && r.status === 200 && !r.redirected && r.type === 'basic';

/* Instalar = guardar TODO antes de soltar la versión anterior. Si falla algo, la versión vieja sigue
   (antes se borraba la copia vieja con la nueva a medias y la tablet se quedaba sin app). */
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    const todo = [...CASCARON, ...ARCHIVOS];
    let fallas = 0;
    for (let i = 0; i < todo.length; i += 6) {
      await Promise.all(todo.slice(i, i + 6).map(async a => {
        try { const r = await fetch(a, { cache: 'no-store' }); if (buena(r)) await c.put(a, r); else fallas++; } catch { fallas++; }
      }));
    }
    if (fallas > 3) throw new Error('internet incompleto: se queda la versión anterior');
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k.startsWith('feria-')).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* La red, pero sin esperarla para siempre: con internet lento se usa la copia guardada (y la red la refresca
   por detrás). Antes, con el Wi-Fi lento de la feria, la app «se quedaba cargando». */
function redOCopia(e, req, clave, ms) {
  const red = fetch(req).then(r => { if (buena(r)) { const k = r.clone(); caches.open(VERSION).then(c => c.put(clave, k)); } return r; });
  e.waitUntil(red.catch(() => {}));
  const copia = () => caches.match(clave, { ignoreSearch: true });
  return new Promise(ok => {
    let listo = false;
    const dar = r => { if (!listo && r) { listo = true; ok(r); } };
    setTimeout(async () => dar(await copia()), ms);
    red.then(async r => dar(buena(r) ? r : ((await copia()) || r)))
      .catch(async () => dar((await copia()) || (await caches.match('./')) || Response.error()));
  });
}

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
    e.respondWith(redOCopia(e, req, clave, 4000).then(r => r.type === 'error' ? new Response('null', { status: 404 }) : r));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(redOCopia(e, req, u.pathname, 3000));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {
    const hay = await c.match(req, { ignoreSearch: true });
    if (hay) return hay;
    const r = await fetch(req);
    if (buena(r)) c.put(req, r.clone());
    return r;
  }));
});
