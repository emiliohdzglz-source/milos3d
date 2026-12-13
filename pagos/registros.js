/* ==========================================================
   Libreta compartida del panel (12-dic-2026)
   Antes cada celular guardaba sus pedidos y cotizaciones solo para sí:
   lo que Ale anotaba no lo veía Emilio. Aquí vive una copia central en D1
   (tabla registros) y cada panel se sincroniza con ella.
     GET  /registros?desde=ISO          → { registros:[{col,id,datos,actualizado,borrado}], ahora }
     POST /registros  { cambios:[…] }    → guarda cada cambio si es más nuevo que lo guardado
   Solo con el panel abierto (X-Panel-Token). Colecciones permitidas: ver COLS.
   ========================================================== */
const COLS = new Set(["pedidos", "cotizaciones", "ventasLocales", "productosExtra"]);
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_DATOS = 200000;
const json = (data, status) => new Response(JSON.stringify(data), { status: status || 200, headers: { "Content-Type": "application/json; charset=utf-8" } });

let listo = false;
async function preparar(env) {
  if (listo) return;
  await env.CAJA.prepare(`CREATE TABLE IF NOT EXISTS registros (
    col TEXT NOT NULL, id TEXT NOT NULL, datos TEXT, actualizado TEXT NOT NULL, borrado INTEGER NOT NULL DEFAULT 0, quien TEXT,
    PRIMARY KEY (col, id))`).run();
  await env.CAJA.prepare("CREATE INDEX IF NOT EXISTS registros_act ON registros (actualizado)").run();
  listo = true;
}

const iso = v => { const d = new Date(String(v || "")); return isNaN(d) ? null : d.toISOString(); };

export async function registros(request, url, env, { panel }) {
  if (!env.CAJA) return json({ error: "El servicio aún no tiene base de datos." }, 503);
  if (!panel) return json({ error: "Abre el panel con tu código de 2 pasos." }, 401);
  await preparar(env);
  const ahora = new Date().toISOString();

  if (request.method === "GET") {
    const desde = iso(url.searchParams.get("desde")) || "2000-01-01T00:00:00.000Z";
    const r = await env.CAJA.prepare("SELECT col, id, datos, actualizado, borrado FROM registros WHERE actualizado > ?1 ORDER BY actualizado")
      .bind(desde).all();
    return json({
      ahora,
      registros: (r.results || []).map(x => ({ ...x, borrado: !!x.borrado, datos: x.datos ? JSON.parse(x.datos) : null }))
    });
  }

  if (request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    const cambios = Array.isArray(b.cambios) ? b.cambios.slice(0, 300) : [];
    const quien = String(b.quien || "").slice(0, 40) || null;
    const malos = [];
    const sentencias = [];
    for (const c of cambios) {
      const col = String(c?.col || ""), id = String(c?.id || "");
      if (!COLS.has(col) || !ID.test(id)) { malos.push(id); continue; }
      const datos = c.borrado ? null : JSON.stringify(c.datos ?? null);
      if (datos && datos.length > MAX_DATOS) { malos.push(id); continue; }
      // la hora la pone el servicio (los relojes de los celulares no coinciden); gana el último que llegó
      sentencias.push(env.CAJA.prepare(`INSERT INTO registros (col, id, datos, actualizado, borrado, quien) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
          ON CONFLICT (col, id) DO UPDATE SET datos = excluded.datos, actualizado = excluded.actualizado, borrado = excluded.borrado, quien = excluded.quien`)
        .bind(col, id, datos, ahora, c.borrado ? 1 : 0, quien));
    }
    if (sentencias.length) await env.CAJA.batch(sentencias);
    return json({ ok: true, guardados: sentencias.length, malos, ahora });
  }
  return json({ error: "No encontrado" }, 404);
}
