/* ==========================================================
   LIBRETA COMPARTIDA (12-dic-2026)
   ----------------------------------------------------------
   Pedidos, cotizaciones, ventas del día y productos hechos a la
   medida viven ahora también en el servicio (pagos/registros.js),
   así lo que anota Ale lo ve Emilio y al revés.

   No hay que tocar cada botón del panel: después de cada guardar()
   se compara cada registro con la última copia que ya está en el
   servicio (huella) y se manda solo lo que cambió. Lo que llega de
   otros celulares se mezcla aquí y se repinta la vista.
   ========================================================== */
const LB_COLS = ["pedidos", "cotizaciones", "ventasLocales", "productosExtra"];
const LB_HUELLAS = "milos-libreta-huellas";
const LB_DESDE = "milos-libreta-desde";
let lbEnCurso = false, lbOtraVez = false, lbReloj = 0, lbListo = false;

function lbHash(o) {
  const s = JSON.stringify(o);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + ":" + s.length;
}
const lbLeer = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const lbLista = (col) => { if (!Array.isArray(DB[col])) DB[col] = []; return DB[col]; };

/* Mayor número de folio que ya existe, para que el siguiente no choque con el de otro celular. */
function lbAjustarFolios() {
  const nPed = Math.max(0, ...lbLista("pedidos").map(p => parseInt(String(p.folio || "").replace(/\D/g, ""), 10) || 0));
  if (nPed > (DB.folioPed || 0)) DB.folioPed = nPed;
  const nCot = Math.max(1000, ...lbLista("cotizaciones").map(c => Number(c.folio) || 0));
  if (nCot > (DB.folio || 1000)) DB.folio = nCot;
}

async function lbFetch(metodo, cuerpo, query = "") {
  const r = await fetch(pagosBase() + "/registros" + query, {
    method: metodo,
    headers: { "X-Panel-Token": SECRETOS.ghToken, ...(cuerpo ? { "Content-Type": "application/json" } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `El servicio respondió ${r.status}`);
  return d;
}

async function lbSincronizar() {
  if (!SECRETOS.ghToken) return;
  if (lbEnCurso) { lbOtraVez = true; return; }
  lbEnCurso = true;
  try {
    const huellas = lbLeer(LB_HUELLAS, {});
    // 1) lo que cambió aquí
    const cambios = [];
    for (const col of LB_COLS) {
      const vistos = huellas[col] || {};
      const aqui = new Set();
      for (const x of lbLista(col)) {
        if (!x || !x.id) continue;
        aqui.add(String(x.id));
        if (vistos[x.id] !== lbHash(x)) cambios.push({ col, id: String(x.id), datos: x });
      }
      for (const id of Object.keys(vistos)) if (!aqui.has(id)) cambios.push({ col, id, borrado: true });
    }
    for (let i = 0; i < cambios.length; i += 100) {
      await lbFetch("POST", { cambios: cambios.slice(i, i + 100), quien: yo() });
    }
    for (const c of cambios) {
      huellas[c.col] = huellas[c.col] || {};
      if (c.borrado) delete huellas[c.col][c.id]; else huellas[c.col][c.id] = lbHash(c.datos);
    }

    // 2) lo que cambió en otros celulares (con un minuto de traslape: repetir no hace daño)
    const desde = localStorage.getItem(LB_DESDE) || "";
    const q = desde ? "?desde=" + encodeURIComponent(new Date(new Date(desde).getTime() - 60000).toISOString()) : "";
    const d = await lbFetch("GET", null, q);
    let llegaron = 0;
    for (const r of d.registros || []) {
      if (!LB_COLS.includes(r.col)) continue;
      const lista = lbLista(r.col);
      const i = lista.findIndex(x => String(x.id) === r.id);
      huellas[r.col] = huellas[r.col] || {};
      if (r.borrado) {
        if (i >= 0) { lista.splice(i, 1); llegaron++; }
        delete huellas[r.col][r.id];
        continue;
      }
      if (!r.datos) continue;
      const h = lbHash(r.datos);
      // si aquí hay un cambio que todavía no sube, gana el de aquí (se manda en la siguiente vuelta)
      if (i >= 0 && huellas[r.col][r.id] !== lbHash(lista[i]) && !cambios.some(c => c.col === r.col && c.id === r.id)) continue;
      if (i >= 0) { if (lbHash(lista[i]) !== h) { lista[i] = r.datos; llegaron++; } }
      else { lista.push(r.datos); llegaron++; }
      huellas[r.col][r.id] = h;
    }
    if (llegaron) {
      lbLista("pedidos").sort((a, b) => String(b.creado || "").localeCompare(String(a.creado || "")));
      lbLista("cotizaciones").sort((a, b) => String(b.creada || "").localeCompare(String(a.creada || "")));
      lbLista("ventasLocales").sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")) || String(b.id).localeCompare(String(a.id)));
    }
    lbAjustarFolios();
    localStorage.setItem(LB_HUELLAS, JSON.stringify(huellas));
    localStorage.setItem(LB_DESDE, d.ahora || new Date().toISOString());
    lbGuardarLocal();
    lbPill(true);
    if (llegaron) lbRepintar();
  } catch (e) {
    console.warn("libreta", e);
    lbPill(false, e.message);
  } finally {
    lbEnCurso = false;
    if (lbOtraVez) { lbOtraVez = false; setTimeout(lbSincronizar, 300); }
  }
}

function lbRepintar() {
  try {
    if (vistaActual === "pedidos") { renderPedidos(); if (window.pintarCorte) pintarCorte(); }
    if (vistaActual === "cotiza") renderCotizaciones();
    if (vistaActual === "inicio" && window.pintarInicio) pintarInicio();
  } catch (e) { console.warn("libreta repintar", e); }
}

function lbPill(ok, msg) {
  const el = document.getElementById("lb-estado");
  if (!el) return;
  el.textContent = ok ? `✓ Compartido con todo el equipo · ${new Date().toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" })}`
    : `⚠ Sin compartir todavía: ${msg || "sin conexión"}. Se reintenta solo.`;
  el.className = "lb-estado " + (ok ? "ok" : "mal");
}

/* guardar() original sin volver a programar otra sincronización */
let lbGuardarLocal = () => localStorage.setItem(LS_KEY, JSON.stringify(DB));

function lbProgramar() {
  clearTimeout(lbReloj);
  lbReloj = setTimeout(lbSincronizar, 1200);
}

(function lbEnganchar() {
  const original = window.guardar;
  if (typeof original === "function") {
    lbGuardarLocal = original;
    window.guardar = function () { original.apply(this, arguments); if (lbListo) lbProgramar(); };
  }
  // arranca en cuanto el panel tenga su llave
  const espera = setInterval(() => {
    if (!SECRETOS.ghToken || !window.__arrancado) return;
    clearInterval(espera);
    lbListo = true;
    lbSincronizar();
    setInterval(lbSincronizar, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) lbSincronizar(); });
    addEventListener("online", lbSincronizar);
  }, 700);
})();
