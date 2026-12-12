/* MILO'S 3D — Caja de la feria (D1 "milos3d-caja", binding CAJA; esquema en caja.sql)
   Una sola libreta para TODO lo que se vende en la feria, se cobre como se cobre:
   - Las pantallas apuntan cada pedido al tocar «Voy a pagar» (estado pendiente) con sus piezas (items con clave de inventario).
   - Se marca pagado solo: terminal Point …8871 o QR (el servicio lo ve en Mercado Pago), o a mano: efectivo / transferencia
     (el equipo en la pantalla con su PIN, o Ale/Emilio desde el panel).
   - El inventario en vivo = lo publicado (Excel/panel) − lo vendido y pagado DESPUÉS de cada conteo: GET /caja/vendidos.
   - Egresos e ingresos sueltos (material, renta, cambio…) para el corte del día.
   Permisos: las pantallas con la llave del kiosco (FERIA_CLAVE) apuntan ventas y las marcan pagadas;
   el panel (X-Panel-Token, ya abierto con 2 pasos) ve todo, cancela, devuelve y anota egresos. */

const MAX_VENTA = 20000, MAX_ITEMS = 200;
const ID = /^[A-Za-z0-9-]{4,24}$/;
const ESTADOS = new Set(["pendiente", "pagado", "cancelado"]);
const METODOS = new Set(["terminal", "qr", "efectivo", "transferencia", "declarado", "tarjeta", "enlinea"]);
const texto = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const iso = v => { const d = new Date(String(v || "")); return isNaN(d) ? null : d.toISOString(); };
const json = (data, status) => new Response(JSON.stringify(data), { status: status || 200, headers: { "Content-Type": "application/json; charset=utf-8" } });

function leerItems(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.slice(0, MAX_ITEMS).map(x => ({
    clave: texto(x?.clave, 80), n: Math.max(1, Math.min(999, Math.round(Number(x?.n) || 1))),
    nombre: texto(x?.nombre, 80) || null, precio: Number.isFinite(Number(x?.precio)) ? Number(x.precio) : null,
  })).filter(x => x.clave);
}

async function nuevaVenta(request, env, quien) {
  const b = await request.json().catch(() => ({}));
  const id = texto(b.id, 24), total = Math.round((Number(b.total) || 0) * 100) / 100;
  if (!ID.test(id)) return json({ error: "folio inválido" }, 400);
  if (!(total > 0) || total > MAX_VENTA) return json({ error: "monto inválido" }, 400);
  const estado = b.estado === "pagado" ? "pagado" : "pendiente";
  const metodo = METODOS.has(b.metodo) ? b.metodo : null;
  if (estado === "pagado" && !metodo) return json({ error: "falta cómo se pagó" }, 400);
  const ahora = new Date().toISOString();
  const lineas = Array.isArray(b.lineas) ? b.lineas.slice(0, 80).map(l => texto(l, 200)) : [];
  const items = leerItems(b.items);
  const r = await env.CAJA.prepare(`INSERT OR IGNORE INTO ventas (id, folio, creado, origen, pantalla, titulo, lineas, total, metodo, estado, pagado, operacion, cobro, nota, bajo_pedido)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`)
    .bind(id, texto(b.folio, 20) || id, ahora, quien === "panel" ? "caja" : "pantalla", texto(b.pantalla, 30) || null, texto(b.titulo, 140) || "Venta",
      JSON.stringify(lineas), total, metodo, estado, estado === "pagado" ? ahora : null, texto(b.operacion, 40) || null,
      texto(b.cobro, 40) || null, texto(b.nota, 300) || null, b.bajoPedido ? 1 : 0).run();
  if (r.meta.changes && items.length) {
    await env.CAJA.batch(items.map(x => env.CAJA.prepare("INSERT INTO venta_items (venta, clave, n, nombre, precio) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(id, x.clave, x.n, x.nombre, x.precio)));
  }
  return json({ ok: true, id, nueva: !!r.meta.changes });
}

/* Cambia el estado. Las pantallas solo pueden pasar de pendiente → pagado/cancelado;
   el panel además puede cancelar (devolver) algo pagado o corregir cómo se pagó. */
async function cambiarEstado(request, env, quien) {
  const b = await request.json().catch(() => ({}));
  const id = texto(b.id, 24), estado = String(b.estado || "");
  if (!ID.test(id) || !ESTADOS.has(estado)) return json({ error: "datos inválidos" }, 400);
  const v = await env.CAJA.prepare("SELECT estado, metodo FROM ventas WHERE id = ?1").bind(id).first();
  if (!v) return json({ error: "No existe esa venta" }, 404);
  if (quien !== "panel" && v.estado !== "pendiente") return json({ ok: true, estado: v.estado, sinCambio: true });
  const metodo = METODOS.has(b.metodo) ? b.metodo : v.metodo;
  if (estado === "pagado" && !metodo) return json({ error: "falta cómo se pagó" }, 400);
  const ahora = new Date().toISOString();
  const nota = texto(b.nota, 300);
  await env.CAJA.prepare(`UPDATE ventas SET estado = ?2, metodo = ?3,
      pagado = CASE WHEN ?2 = 'pagado' THEN COALESCE(CASE WHEN estado = 'pagado' THEN pagado END, ?4) ELSE NULL END,
      operacion = COALESCE(?5, operacion), cobro = COALESCE(?6, cobro),
      nota = CASE WHEN ?7 IS NULL THEN nota ELSE TRIM(COALESCE(nota, '') || ' · ' || ?7, ' ·') END
    WHERE id = ?1`).bind(id, estado, metodo, ahora, texto(b.operacion, 40) || null, texto(b.cobro, 40) || null, nota || null).run();
  return json({ ok: true, estado });
}

/* Lo vendido y pagado desde una fecha: [clave, n, pagado] (las pantallas lo restan de su inventario). */
async function vendidos(url, env) {
  const desde = iso(url.searchParams.get("desde")) || new Date(Date.now() - 14 * 864e5).toISOString();
  const r = await env.CAJA.prepare(`SELECT i.clave, i.n, v.pagado FROM venta_items i JOIN ventas v ON v.id = i.venta
      WHERE v.estado = 'pagado' AND v.pagado > ?1 ORDER BY v.pagado`).bind(desde).all();
  return json({ ahora: new Date().toISOString(), vendidos: r.results.map(x => [x.clave, x.n, x.pagado]) });
}

async function listaVentas(url, env) {
  const desde = iso(url.searchParams.get("desde")) || new Date(Date.now() - 864e5).toISOString();
  const hasta = iso(url.searchParams.get("hasta")) || new Date(Date.now() + 864e5).toISOString();
  const [v, i, m] = await env.CAJA.batch([
    env.CAJA.prepare("SELECT * FROM ventas WHERE creado >= ?1 AND creado < ?2 ORDER BY creado DESC").bind(desde, hasta),
    env.CAJA.prepare("SELECT i.venta, i.clave, i.n, i.nombre, i.precio FROM venta_items i JOIN ventas v ON v.id = i.venta WHERE v.creado >= ?1 AND v.creado < ?2").bind(desde, hasta),
    env.CAJA.prepare("SELECT * FROM movimientos WHERE borrado IS NULL AND creado >= ?1 AND creado < ?2 ORDER BY creado DESC").bind(desde, hasta),
  ]);
  const porVenta = {};
  for (const x of i.results) (porVenta[x.venta] ||= []).push({ clave: x.clave, n: x.n, nombre: x.nombre, precio: x.precio });
  const ventas = v.results.map(x => ({ ...x, lineas: JSON.parse(x.lineas || "[]"), items: porVenta[x.id] || [] }));
  return json({ ventas, movimientos: m.results, ahora: new Date().toISOString() });
}

async function movimiento(request, env) {
  const b = await request.json().catch(() => ({}));
  if (b.borrar) {
    await env.CAJA.prepare("UPDATE movimientos SET borrado = ?2 WHERE id = ?1").bind(Number(b.borrar) || 0, new Date().toISOString()).run();
    return json({ ok: true });
  }
  const tipo = b.tipo === "ingreso" ? "ingreso" : "egreso", monto = Math.round((Number(b.monto) || 0) * 100) / 100;
  const concepto = texto(b.concepto, 120);
  if (!concepto || !(monto > 0) || monto > 500000) return json({ error: "Falta el concepto o el monto" }, 400);
  const r = await env.CAJA.prepare("INSERT INTO movimientos (creado, tipo, concepto, monto, metodo, quien, nota) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
    .bind(new Date().toISOString(), tipo, concepto, monto, METODOS.has(b.metodo) ? b.metodo : "efectivo", texto(b.quien, 40) || null, texto(b.nota, 300) || null).run();
  return json({ ok: true, id: r.meta.last_row_id });
}

export async function caja(request, url, env, { feria, panel }) {
  if (!env.CAJA) return json({ error: "La caja aún no está conectada al servicio." }, 503);
  if (!feria && !panel) return json({ error: "Esta pantalla no tiene la llave del kiosco." }, 401);
  const ruta = url.pathname.slice(6), m = request.method, quien = panel ? "panel" : "feria";
  try {
    if (ruta === "venta" && m === "POST") return await nuevaVenta(request, env, quien);
    if (ruta === "estado" && m === "POST") return await cambiarEstado(request, env, quien);
    if (ruta === "vendidos" && m === "GET") return await vendidos(url, env);
    if (!panel) return json({ error: "Eso solo se puede desde el panel." }, 403);
    if (ruta === "ventas" && m === "GET") return await listaVentas(url, env);
    if (ruta === "movimiento" && m === "POST") return await movimiento(request, env);
  } catch (e) {
    console.error("caja", ruta, e);
    return json({ error: "La caja no pudo guardar eso. Intenta otra vez." }, 500);
  }
  return json({ error: "No encontrado" }, 404);
}

/* ---------- Tienda en línea = la misma feria ----------
   milos3d.com vende lo mismo que el stand y del mismo inventario. Un pedido en línea entra a esta
   misma libreta en cuanto Mercado Pago lo aprueba (no antes, para no llenar la Caja de carritos
   abandonados) y desde ese momento se resta de las existencias de todas las pantallas. */
export function limpiarVentaTienda(v) {
  if (!v || typeof v !== "object") return null;
  const items = leerItems(v.items);
  return {
    entrega: v.entrega === "taller" ? "taller" : "stand",
    titulo: texto(v.titulo, 140) || "Pedido en línea",
    lineas: Array.isArray(v.lineas) ? v.lineas.slice(0, 80).map(l => texto(l, 200)) : [],
    items
  };
}

export async function ventaTiendaPagada(env, folio, reg, pago) {
  if (!env.CAJA || !reg?.venta) return;
  const id = String(folio || "").slice(0, 24), v = reg.venta;
  if (!ID.test(id)) return;
  const ahora = new Date().toISOString();
  const total = Math.round((Number(pago?.transaction_amount) || Number(reg.monto) || 0) * 100) / 100;
  try {
    const r = await env.CAJA.prepare(`INSERT OR IGNORE INTO ventas (id, folio, creado, origen, pantalla, titulo, lineas, total, metodo, estado, pagado, operacion, cobro, nota, bajo_pedido)
        VALUES (?1, ?2, ?3, 'tienda', 'tienda', ?4, ?5, ?6, 'enlinea', 'pagado', ?7, ?8, ?9, ?10, 0)`)
      .bind(id, id, reg.creado || ahora, v.titulo || "Pedido en línea", JSON.stringify(v.lineas || []), total, ahora,
        pago?.id ? String(pago.id).slice(0, 40) : null, v.entrega === "taller" ? "recoger en taller" : "recoger en stand",
        texto([reg.cliente, reg.tel].filter(Boolean).join(" · "), 300) || null).run();
    const items = leerItems(v.items);
    if (r.meta.changes && items.length) {
      await env.CAJA.batch(items.map(x => env.CAJA.prepare("INSERT INTO venta_items (venta, clave, n, nombre, precio) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(id, x.clave, x.n, x.nombre, x.precio)));
    }
  } catch (e) { console.error("caja tienda", e); }
}

/* Existencias públicas para la tienda (y para la app de la feria abierta en un celular sin llave):
   el archivo publicado menos lo vendido después de su conteo. No expone ventas, solo cuánto queda. */
const ARCHIVOS_PUBLICOS = new Set(["catalogo.json", "inventario-clickers.json"]);
function lugarEn(inv, clave) {
  const [t, a, b] = clave.split("|");
  const en = (o, k) => (o && typeof o === "object" && typeof o[k] === "number" ? [o, k] : null);
  if (t === "cat") return en((inv.productos || []).find(x => x.id === a), "hay");
  if (t === "base") return en(inv.bases?.[a], b);
  if (t === "jg") return en(inv.letras?.[a], b);
  if (t === "sim") return en(inv.simbolos, a);
  if (t === "lc") return en(inv.letrasClicker?.letras?.[a], b);
  if (t === "ll") return en(inv.letrasLlavero?.letras?.[a], b);
  if (t === "charm") return en(inv.charms, a);
  return null;
}
export async function existenciasPublicas(url, env) {
  const archivo = url.searchParams.get("archivo") || "";
  if (!ARCHIVOS_PUBLICOS.has(archivo)) return json({ error: "archivo inválido" }, 400);
  const sitio = (env.SITIO || "https://www.milos3d.com").replace(/\/+$/, "");
  const r = await fetch(`${sitio}/feria-datos/${archivo}?v=${Date.now()}`);
  if (!r.ok) return json({ error: "sin datos" }, 502);
  const inv = await r.json();
  if (env.CAJA) {
    const conteo = inv.conteo || {};
    const lista = (await env.CAJA.prepare(`SELECT i.clave, i.n, v.pagado FROM venta_items i JOIN ventas v ON v.id = i.venta
        WHERE v.estado = 'pagado' AND v.pagado > '2026-12-01T00:00:00Z'`).all()).results;
    for (const x of lista) {
      if (conteo[x.clave] && x.pagado <= conteo[x.clave]) continue;
      const l = lugarEn(inv, x.clave); if (l) l[0][l[1]] = Math.max(0, l[0][l[1]] - x.n);
    }
  }
  delete inv.conteo;
  return new Response(JSON.stringify(inv), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=10" } });
}

/* Lo llama el servicio cuando Mercado Pago confirma un cobro de la feria (terminal o QR).
   ref = feria-<id de la venta>-<8 al azar> */
export async function pagadoPorMercadoPago(env, ref, datos) {
  if (!env.CAJA || datos?.estado !== "pagado") return;
  const m = /^feria-([A-Za-z0-9-]+)-[0-9a-f]{8}$/.exec(String(ref || ""));
  if (!m) return;
  try {
    await env.CAJA.prepare(`UPDATE ventas SET estado = 'pagado', metodo = ?2, pagado = COALESCE(pagado, ?3), operacion = COALESCE(?4, operacion)
        WHERE id = ?1 AND estado = 'pendiente'`)
      .bind(m[1], datos.tipo === "qr" ? "qr" : "terminal", new Date().toISOString(), datos.operacion ? String(datos.operacion).slice(0, 40) : null).run();
  } catch (e) { console.error("caja MP", e); }
}
