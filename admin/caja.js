/* ==========================================================
   MILO'S 3D — 🧾 Caja de la feria (12-dic-2026)
   ----------------------------------------------------------
   Una sola libreta para todo lo que se vende en la feria, se cobre como se cobre:
   - Lo que piden los clientes en las pantallas llega solo (pendiente) y se marca pagado solo
     con la terminal Point …8871 o el QR; en efectivo/transferencia lo marca quien atiende
     (en la pantalla con su PIN o aquí).
   - Aquí también se cobra directo («Cobrar venta»): productos del catálogo u otro concepto,
     en efectivo, transferencia o mandándolo a la terminal.
   - Gastos (egresos) e ingresos sueltos para el corte del día.
   - Inventario en vivo: lo publicado menos lo vendido y pagado desde su último conteo.
   Todo vive en el servicio de pagos (pagos/caja.js, base D1) y se ve desde cualquier celular
   con el panel abierto con 2 pasos. Depende de admin.js (cargado antes).
   ========================================================== */
let CJ = null;            // { ventas, movimientos, cuando }
let cjRango = "hoy";
let cjReloj = null;
let cjVivo = null;        // { inv, cat, vendidos }

const CJ_METODO = { terminal: "💳 Terminal", qr: "📱 QR", efectivo: "💵 Efectivo", transferencia: "🏦 Transferencia", declarado: "❓ Por confirmar", tarjeta: "💳 Tarjeta" };
const CJ_PANTALLA = { armar: "Clickers", disenar: "Llaveros/suéter", catalogo: "Catálogo", logo: "Tu logo", cotizar: "Cotizar", caja: "Caja" };

async function cjPedir(ruta, cuerpo) {
  if (!SECRETOS.ghToken) throw new Error("Abre el panel con tu código de 2 pasos para usar la caja.");
  const r = await fetch(pagosBase() + ruta, {
    method: cuerpo ? "POST" : "GET",
    headers: { "X-Panel-Token": SECRETOS.ghToken, ...(cuerpo ? { "Content-Type": "application/json" } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `El servicio respondió ${r.status}`);
  return d;
}

function cjDesdeHasta() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (cjRango === "ayer") { const a = new Date(d); a.setDate(a.getDate() - 1); return [a, d]; }
  if (cjRango === "feria") return [new Date(2026, 11, 11), new Date(2026, 11, 19)];
  const m = new Date(d); m.setDate(m.getDate() + 1); return [d, m];
}
const cjHora = (iso) => iso ? new Date(iso).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" }) : "";
const cjHace = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "ahorita" : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };

async function cajaAbrir() {
  clearInterval(cjReloj);
  cjReloj = setInterval(() => { if (vistaActual === "caja" && !document.hidden) cjTraer(true); else clearInterval(cjReloj); }, 15000);
  cjTermEstado();
  await cjTraer();
}

async function cjTraer(callado) {
  const [desde, hasta] = cjDesdeHasta();
  try {
    const d = await cjPedir(`/caja/ventas?desde=${encodeURIComponent(desde.toISOString())}&hasta=${encodeURIComponent(hasta.toISOString())}`);
    CJ = { ...d, cuando: Date.now() };
    $("#cj-error").hidden = true;
  } catch (e) {
    if (!callado || !CJ) { $("#cj-error").hidden = false; $("#cj-error").innerHTML = `⚠️ ${esc(e.message)}`; }
  }
  cjPintar();
  cjInventario(callado);
}

function cjCorte() {
  const v = (CJ?.ventas || []), m = (CJ?.movimientos || []);
  const pagadas = v.filter(x => x.estado === "pagado");
  const por = {}; pagadas.forEach(x => { por[x.metodo || "efectivo"] = (por[x.metodo || "efectivo"] || 0) + x.total; });
  const sum = (l) => l.reduce((s, x) => s + x.monto, 0);
  const egresos = m.filter(x => x.tipo === "egreso"), ingresos = m.filter(x => x.tipo === "ingreso");
  const efectivo = (por.efectivo || 0) + sum(ingresos.filter(x => x.metodo === "efectivo")) - sum(egresos.filter(x => x.metodo === "efectivo"));
  return { pagadas, pendientes: v.filter(x => x.estado === "pendiente"), canceladas: v.filter(x => x.estado === "cancelado"),
    vendido: pagadas.reduce((s, x) => s + x.total, 0), por, egresos, ingresos, gastos: sum(egresos), entradas: sum(ingresos), efectivo };
}

function cjPintar() {
  const c = cjCorte();
  $$("#cj-rango .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.r === cjRango));
  $("#cj-totales").innerHTML = `
    <div class="tot"><span>Vendido</span><strong>${money(c.vendido)}</strong></div>
    <div class="tot"><span>Ventas</span><strong>${c.pagadas.length}</strong></div>
    <div class="tot"><span>Gastos</span><strong class="${c.gastos ? "alerta" : ""}">${money(c.gastos)}</strong></div>
    <div class="tot"><span>Efectivo en caja</span><strong>${money(c.efectivo)}</strong></div>`;
  $("#cj-metodos").innerHTML = Object.keys(CJ_METODO).filter(k => c.por[k]).map(k =>
    `<div class="mini"><span class="grow">${CJ_METODO[k]}</span><b>${money(c.por[k])}</b></div>`).join("")
    || `<p class="hint">Todavía no hay ventas pagadas${cjRango === "hoy" ? " hoy" : ""}.</p>`;

  $("#cj-pend-n").textContent = c.pendientes.length ? `(${c.pendientes.length})` : "";
  $("#cj-pendientes").innerHTML = c.pendientes.length ? c.pendientes.map(v => `
    <div class="cj-venta cj-pend">
      <div class="cj-v-arriba"><b>${esc(v.folio)}</b><span>${esc(v.titulo)}</span><strong>${money(v.total)}</strong></div>
      <small>${esc(CJ_PANTALLA[v.pantalla] || v.pantalla || "")} · ${cjHace(v.creado)}${v.bajo_pedido ? " · bajo pedido" : ""}</small>
      <div class="cj-acciones">
        <button class="btn btn-mini btn-primary" data-cj-pagar="${esc(v.id)}" data-m="efectivo">💵 Efectivo</button>
        <button class="btn btn-mini btn-primary" data-cj-pagar="${esc(v.id)}" data-m="transferencia">🏦 Transferencia</button>
        <button class="btn btn-mini btn-ghost" data-cj-terminal="${esc(v.id)}">💳 Terminal</button>
        <button class="btn btn-mini btn-ghost" data-cj-ver="${esc(v.id)}">Ver</button>
      </div>
    </div>`).join("") : `<p class="hint">Nadie está esperando para pagar.</p>`;

  $("#cj-lista").innerHTML = c.pagadas.length || c.canceladas.length ? [...c.pagadas, ...c.canceladas].sort((a, b) => (b.pagado || b.creado).localeCompare(a.pagado || a.creado)).map(v => `
    <button class="mini cj-fila ${v.estado === "cancelado" ? "cj-cancelada" : ""}" data-cj-ver="${esc(v.id)}">
      <span class="grow"><b>${esc(v.titulo)}</b><small>${esc(v.folio)} · ${cjHora(v.pagado || v.creado)} · ${v.estado === "cancelado" ? "cancelada" : esc(CJ_METODO[v.metodo] || v.metodo || "")}${v.metodo === "declarado" ? " (revisar)" : ""}</small></span>
      <b>${money(v.total)}</b>
    </button>`).join("") : `<p class="hint">Sin ventas pagadas.</p>`;

  $("#cj-gastos").innerHTML = [...c.egresos, ...c.ingresos].sort((a, b) => b.creado.localeCompare(a.creado)).map(m => `
    <div class="mini"><span class="grow">${m.tipo === "egreso" ? "➖" : "➕"} ${esc(m.concepto)}<small>${cjHora(m.creado)} · ${esc(CJ_METODO[m.metodo] || m.metodo)}${m.quien ? " · " + esc(m.quien) : ""}</small></span>
      <b class="${m.tipo === "egreso" ? "cj-menos" : ""}">${m.tipo === "egreso" ? "−" : ""}${money(m.monto)}</b>
      <button class="icon-btn" data-cj-borrar="${m.id}" aria-label="Borrar">✕</button></div>`).join("")
    || `<p class="hint">Sin gastos anotados.</p>`;
  $("#cj-act").textContent = CJ ? `Al día · ${cjHora(new Date(CJ.cuando).toISOString())}` : "";
}

/* ---------- Acciones sobre una venta ---------- */
async function cjMarcar(id, estado, metodo, nota) {
  busy(estado === "pagado" ? "Anotando el pago…" : "Cancelando…");
  try { await cjPedir("/caja/estado", { id, estado, metodo, cobro: yo(), nota }); unbusy(); toast(estado === "pagado" ? "✓ Pagado" : "Cancelada"); await cjTraer(); }
  catch (e) { unbusy(); toast(e.message); }
}

function cjVer(id) {
  const v = CJ?.ventas.find(x => x.id === id); if (!v) return;
  mostrarHoja(`Folio ${esc(v.folio)} · ${money(v.total)}`, `
    <p><b>${esc(v.titulo)}</b></p>
    <p class="hint" style="margin-top:0">${esc(CJ_PANTALLA[v.pantalla] || v.pantalla || "")} · apuntada ${cjHora(v.creado)}
      ${v.estado === "pagado" ? ` · pagada ${cjHora(v.pagado)} con ${esc(CJ_METODO[v.metodo] || v.metodo)}` : v.estado === "cancelado" ? " · CANCELADA" : " · esperando pago"}
      ${v.operacion ? ` · operación ${esc(v.operacion)}` : ""}${v.cobro ? ` · ${esc(v.cobro)}` : ""}</p>
    ${v.nota ? `<p class="fer-aviso">${esc(v.nota)}</p>` : ""}
    <div class="list-mini">${(v.lineas || []).map(l => `<div class="mini"><span class="grow">${esc(l)}</span></div>`).join("")}</div>
    ${v.items?.length ? `<h4 class="fer-h4">Piezas que salen del inventario</h4><div class="list-mini">${v.items.map(i =>
      `<div class="mini"><span class="grow">${esc(i.nombre || i.clave)}</span><b>× ${i.n}</b></div>`).join("")}</div>` : ""}`,
    v.estado === "pendiente"
      ? `<button class="btn btn-ghost" id="cj-h-cancelar">Cancelar venta</button><button class="btn btn-primary" onclick="cerrarHoja()">Cerrar</button>`
      : v.estado === "pagado"
        ? `<button class="btn btn-ghost" id="cj-h-cancelar">Devolver (cancelar)</button>
           ${v.metodo === "declarado" ? `<button class="btn btn-primary" id="cj-h-ok">Sí llegó ✓</button>` : `<button class="btn btn-primary" onclick="cerrarHoja()">Cerrar</button>`}`
        : `<button class="btn btn-primary" onclick="cerrarHoja()">Cerrar</button>`);
  $("#cj-h-cancelar")?.addEventListener("click", () => {
    if (v.estado === "pagado" && !confirm(`¿Devolver ${money(v.total)} del folio ${v.folio}? Las piezas regresan al inventario. Si se pagó con tarjeta, la devolución del dinero se hace en Mercado Pago.`)) return;
    cerrarHoja(); cjMarcar(v.id, "cancelado", undefined, v.estado === "pagado" ? `devuelta por ${yo()}` : `cancelada por ${yo()}`);
  });
  $("#cj-h-ok")?.addEventListener("click", () => {
    const m = prompt("¿Cómo pagó? Escribe: terminal, qr, efectivo o transferencia", "terminal");
    if (!m || !CJ_METODO[m.trim().toLowerCase()]) return;
    cerrarHoja(); cjMarcar(v.id, "pagado", m.trim().toLowerCase(), `confirmado por ${yo()}`);
  });
}

/* Manda el cobro a la terminal Point de la feria (…8871) y espera a que pase. */
async function cjTerminal(id, total, titulo) {
  let orden;
  busy(`Mandando ${money(total)} a la terminal…`);
  try { orden = (await cjPedir("/feria/terminal", { folio: id, total, titulo })).orden; }
  catch (e) { unbusy(); return toast(e.message); }
  $("#busy-msg").textContent = `Pasa la tarjeta en la terminal (${money(total)})…`;
  for (let i = 0; i < 120; i++) {
    await new Promise(r => setTimeout(r, 2500));
    let e; try { e = await cjPedir(`/feria/terminal/estado?orden=${encodeURIComponent(orden)}`); } catch { continue; }
    if (e.estado === "pagado") { unbusy(); toast("✓ Pagado en la terminal"); return cjTraer(); }
    if (["cancelado", "expirado", "fallido", "rechazado"].includes(e.estado)) { unbusy(); return toast({ cancelado: "Se canceló en la terminal", expirado: "Se venció el cobro", fallido: "El pago no pasó", rechazado: "El banco lo rechazó" }[e.estado]); }
  }
  unbusy(); toast("La terminal no contestó. Revisa la venta en un momento.");
}

/* ---------- Cobrar una venta desde aquí ---------- */
let cjCarrito = [];
async function cjNueva() {
  let cat = [];
  try { cat = ((await (await fetch("/feria-datos/catalogo.json?v=" + Date.now(), { cache: "no-store" })).json()).productos || []).filter(p => !p.oculto && p.precio != null); } catch { }
  cjCarrito = [];
  const pinta = () => {
    const busca = ($("#cj-n-busca")?.value || "").toLowerCase();
    const total = cjCarrito.reduce((s, x) => s + x.precio * x.n, 0);
    $("#cj-n-carrito").innerHTML = cjCarrito.length ? cjCarrito.map((x, i) => `
      <div class="mini"><span class="grow">${esc(x.nombre)}<small>${money(x.precio)} c/u</small></span>
        <button class="icon-btn" data-cj-menos="${i}">−</button><b>${x.n}</b><button class="icon-btn" data-cj-mas="${i}">+</button></div>`).join("")
      : `<p class="hint">Toca los productos que se lleva.</p>`;
    $("#cj-n-total").textContent = money(total);
    $$("#sheet-foot [data-cj-cobrar]").forEach(b => b.disabled = !total);
    $("#cj-n-productos").innerHTML = cat.filter(p => !busca || p.nombre.toLowerCase().includes(busca)).slice(0, 60).map(p =>
      `<button class="mini cj-fila" data-cj-add="${esc(p.id)}"><span class="grow">${esc(p.nombre)}</span><b>${money(p.precio)}</b></button>`).join("");
  };
  mostrarHoja("➕ Cobrar venta", `<div id="cj-n-hoja">
    <div id="cj-n-carrito" class="list-mini"></div>
    <div class="cj-total-n"><span>Total</span><strong id="cj-n-total">$0</strong></div>
    <details class="cj-otro"><summary>Otro concepto (lo que no está en el catálogo)</summary>
      <div class="row2"><input id="cj-o-txt" placeholder="Ej. clicker de 5 letras"><input id="cj-o-monto" type="number" inputmode="decimal" placeholder="$"></div>
      <button class="btn btn-ghost btn-block" id="cj-o-add">Agregar</button></details>
    <input type="search" id="cj-n-busca" placeholder="🔎 Buscar producto…" autocomplete="off" style="margin-top:12px">
    <div id="cj-n-productos" class="list-mini"></div></div>`,
    `<button class="btn btn-primary" data-cj-cobrar="efectivo">💵 Efectivo</button>
     <button class="btn btn-primary" data-cj-cobrar="transferencia">🏦 Transf.</button>
     <button class="btn btn-primary" data-cj-cobrar="terminal">💳 Terminal</button>`);
  pinta();
  $("#cj-n-busca").addEventListener("input", pinta);
  $("#cj-o-add").addEventListener("click", () => {
    const t = $("#cj-o-txt").value.trim(), m = Number($("#cj-o-monto").value);
    if (!t || !(m > 0)) return toast("Escribe qué es y cuánto");
    cjCarrito.push({ id: null, nombre: t, precio: m, n: 1 }); $("#cj-o-txt").value = $("#cj-o-monto").value = ""; pinta();
  });
  $("#cj-n-hoja").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.cjAdd) { const p = cat.find(x => x.id === b.dataset.cjAdd); const y = cjCarrito.find(x => x.id === p.id); y ? y.n++ : cjCarrito.push({ id: p.id, nombre: p.nombre, precio: p.precio, n: 1 }); pinta(); }
    if (b.dataset.cjMas) { cjCarrito[+b.dataset.cjMas].n++; pinta(); }
    if (b.dataset.cjMenos) { const x = cjCarrito[+b.dataset.cjMenos]; if (--x.n <= 0) cjCarrito.splice(+b.dataset.cjMenos, 1); pinta(); }
  });
  $$("#sheet-foot [data-cj-cobrar]").forEach(b => b.addEventListener("click", () => cjCobrar(b.dataset.cjCobrar)));
}

async function cjCobrar(metodo) {
  const total = cjCarrito.reduce((s, x) => s + x.precio * x.n, 0); if (!total) return;
  const d = new Date(), a = "abcdefghjkmnpqrstuvwxyz23456789";
  const folio = `C${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  const id = `caja-${String(d.getDate()).padStart(2, "0")}-${[...crypto.getRandomValues(new Uint8Array(4))].map(x => a[x % a.length]).join("")}`;
  const titulo = cjCarrito.length === 1 ? cjCarrito[0].nombre + (cjCarrito[0].n > 1 ? ` × ${cjCarrito[0].n}` : "") : `${cjCarrito.reduce((s, x) => s + x.n, 0)} piezas`;
  const venta = {
    id, folio, titulo, total, pantalla: "caja", cobro: yo(),
    lineas: cjCarrito.map(x => `${x.n} × ${x.nombre} (${money(x.precio)})`),
    items: cjCarrito.map(x => ({ clave: x.id ? "cat|" + x.id : "otro|" + x.nombre, n: x.n, nombre: x.nombre, precio: x.precio })),
    ...(metodo === "terminal" ? {} : { estado: "pagado", metodo })
  };
  cerrarHoja();
  busy("Anotando la venta…");
  try { await cjPedir("/caja/venta", venta); unbusy(); }
  catch (e) { unbusy(); return toast(e.message); }
  if (metodo === "terminal") return cjTerminal(id, total, titulo);
  toast(`✓ Venta ${money(total)} anotada`); cjTraer();
}

/* Cobro rápido: solo monto (y si quieres, qué es). Queda en la Caja como «otro». */
function cjRapido() {
  mostrarHoja("💳 Cobro rápido", `
    <label>Monto<input id="cj-r-monto" type="number" inputmode="decimal" placeholder="$" style="font-size:28px"></label>
    <label>¿Qué es? (opcional)<input id="cj-r-txt" placeholder="Ej. clicker, llavero, pedido especial"></label>`,
    `<button class="btn btn-primary" data-cj-r="efectivo">💵 Efectivo</button>
     <button class="btn btn-primary" data-cj-r="transferencia">🏦 Transf.</button>
     <button class="btn btn-primary" data-cj-r="terminal">💳 Terminal</button>`);
  setTimeout(() => $("#cj-r-monto")?.focus(), 50);
  $$("#sheet-foot [data-cj-r]").forEach(b => b.addEventListener("click", () => {
    const m = Number($("#cj-r-monto").value), term = b.dataset.cjR === "terminal";
    if (!(m >= (term ? 5 : 1))) return toast(term ? "La terminal cobra mínimo $5" : "Escribe el monto");
    cjCarrito = [{ id: null, nombre: $("#cj-r-txt").value.trim() || "Cobro rápido", precio: m, n: 1 }];
    cjCobrar(b.dataset.cjR);
  }));
}

/* Modo de la terminal de la feria: Integrada (cobra lo que manda la app) o Normal (botón «Cobrar» en la terminal). */
async function cjTermEstado() {
  const c = $("#cj-term"); if (!c) return;
  let modo = "?";
  try { const d = await cjPedir("/feria/terminales"); modo = (d.terminales || []).find(t => t.id === d.omision)?.modo || "?"; }
  catch { c.hidden = true; return; }
  c.hidden = false;
  const integrada = modo === "PDV";
  c.innerHTML = `<div class="mini"><span class="grow"><b>Terminal …8871: ${integrada ? "🔗 Integrada" : "✋ Normal"}</b>
    <small>${integrada ? "Cobra lo que mandan las pantallas y la Caja. En la terminal no sale «Cobrar»." : "Cobras escribiendo el monto en la terminal. Esos cobros NO se anotan solos en la Caja ni descuentan inventario."}</small></span>
    <button class="btn btn-mini btn-ghost" id="cj-term-cambiar">Cambiar a ${integrada ? "normal" : "integrada"}</button></div>`;
  $("#cj-term-cambiar").addEventListener("click", async () => {
    const nuevo = integrada ? "STANDALONE" : "PDV";
    if (!confirm(`¿Cambiar la terminal …8871 a modo ${integrada ? "NORMAL" : "INTEGRADA"}?\n\nDespués hay que APAGARLA Y PRENDERLA para que tome el cambio.`)) return;
    busy("Cambiando la terminal…");
    try { await cjPedir("/feria/terminal/modo", { modo: nuevo }); unbusy(); alert("Listo. Ahora apaga y prende la terminal …8871."); }
    catch (e) { unbusy(); toast(e.message); }
    cjTermEstado();
  });
}

/* ---------- Gastos ---------- */
function cjGasto(tipo) {
  mostrarHoja(tipo === "egreso" ? "➖ Anotar gasto" : "➕ Anotar entrada de dinero", `
    <label>Concepto<input id="cj-g-txt" placeholder="${tipo === "egreso" ? "Ej. filamento, comida, estacionamiento" : "Ej. fondo de caja, cambio"}"></label>
    <label>Monto<input id="cj-g-monto" type="number" inputmode="decimal" placeholder="$"></label>
    <div class="seg" id="cj-g-met"><button class="seg-btn active" data-m="efectivo">💵 Efectivo</button><button class="seg-btn" data-m="transferencia">🏦 Transferencia</button><button class="seg-btn" data-m="tarjeta">💳 Tarjeta</button></div>`,
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Cancelar</button><button class="btn btn-primary" id="cj-g-ok">Anotar</button>`);
  let met = "efectivo";
  $$("#cj-g-met .seg-btn").forEach(b => b.addEventListener("click", () => { met = b.dataset.m; $$("#cj-g-met .seg-btn").forEach(x => x.classList.toggle("active", x === b)); }));
  $("#cj-g-ok").addEventListener("click", async () => {
    const concepto = $("#cj-g-txt").value.trim(), monto = Number($("#cj-g-monto").value);
    if (!concepto || !(monto > 0)) return toast("Escribe el concepto y el monto");
    cerrarHoja(); busy("Anotando…");
    try { await cjPedir("/caja/movimiento", { tipo, concepto, monto, metodo: met, quien: yo() }); unbusy(); toast("✓ Anotado"); cjTraer(); }
    catch (e) { unbusy(); toast(e.message); }
  });
}

/* ---------- Inventario en vivo ----------
   Mismas claves que la app y scripts/conteo.py. Se lee lo publicado y se le resta lo vendido después de su conteo. */
function cjLugar(inv, clave) {
  const [t, a, b] = clave.split("|"), en = (o, k) => (o && typeof o[k] === "number" ? [o, k] : null);
  if (t === "cat") return en((inv.productos || []).find(p => p.id === a), "hay");
  if (t === "base") return en(inv.bases?.[a], b);
  if (t === "jg") return en(inv.letras?.[a], b);
  if (t === "sim") return en(inv.simbolos, a);
  if (t === "lc") return en(inv.letrasClicker?.letras?.[a], b);
  if (t === "ll") return en(inv.letrasLlavero?.letras?.[a], b);
  if (t === "charm") return en(inv.charms, a);
  return null;
}
const cjNombre = (clave) => {
  const [t, a, b] = clave.split("|");
  return { base: `Base ${b} ${a}`, lc: `Letra clicker ${a} (${b})`, jg: `Letra ${b} (${a})`, sim: `Símbolo ${a}`, ll: `Letra llavero ${a} (${b})`, charm: `Charm ${a}`, cat: a, cordon: `Cordón ${a}`, aro: `Aro ${a}` }[t] || clave;
};

async function cjInventario(callado) {
  const caja = $("#cj-inv"); if (!caja) return;
  try {
    const leer = async (f) => { try { return await (await fetch(`/feria-datos/${f}?v=${Date.now()}`, { cache: "no-store" })).json(); } catch { return null; } };
    const [inv, cat, vend] = await Promise.all([leer("inventario-clickers.json"), leer("catalogo.json"), cjPedir("/caja/vendidos?desde=2026-12-01T00:00:00Z")]);
    cjVivo = { inv, cat, vendidos: vend.vendidos || [] };
  } catch (e) { if (!callado) caja.innerHTML = `<p class="hint">⚠️ ${esc(e.message)}</p>`; return; }
  const { inv, cat, vendidos } = cjVivo;
  const [desde] = cjDesdeHasta();
  const vivo = {}, hoy = {};
  for (const [clave, n, cuando] of vendidos) {
    if (new Date(cuando) >= desde) hoy[clave] = (hoy[clave] || 0) + n;
    for (const f of [inv, cat]) {
      if (!f) continue;
      const l = cjLugar(f, clave); if (!l) continue;
      const sello = f.conteo?.[clave];
      if (!(clave in vivo)) vivo[clave] = l[0][l[1]];
      if (!sello || cuando > sello) vivo[clave] = Math.max(0, vivo[clave] - n);
    }
  }
  const vendidoHoy = Object.entries(hoy).sort((a, b) => b[1] - a[1]);
  const seAcaban = Object.entries(vivo).filter(([, n]) => n <= 2).sort((a, b) => a[1] - b[1]);
  caja.innerHTML = `
    <h4 class="fer-h4">Se vendió ${cjRango === "hoy" ? "hoy" : cjRango === "ayer" ? "ayer" : "en la feria"} (${vendidoHoy.reduce((s, x) => s + x[1], 0)} piezas)</h4>
    <div class="list-mini">${vendidoHoy.slice(0, 40).map(([k, n]) => `<div class="mini"><span class="grow">${esc(cjNombre(k))}${k in vivo ? `<small>quedan ${vivo[k]}</small>` : ""}</span><b>× ${n}</b></div>`).join("") || `<p class="hint">Nada todavía.</p>`}</div>
    ${seAcaban.length ? `<h4 class="fer-h4">⚠️ Se están acabando (de lo que se ha vendido)</h4>
      <div class="list-mini">${seAcaban.map(([k, n]) => `<div class="mini"><span class="grow">${esc(cjNombre(k))}</span><b class="${n ? "" : "cj-menos"}">${n ? `quedan ${n}` : "agotado"}</b></div>`).join("")}</div>` : ""}
    <p class="hint">Las pantallas ya restan esto solas. Cuando resurtas o cuentes, cambia el número en el Excel (o aquí en Feria) con lo que hay en la mesa: desde ese momento cuenta de nuevo.</p>`;
}

/* ---------- Conexiones ---------- */
(function cjConectar() {
  if (!$("#view-caja")) return;
  $("#cj-rango").addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (!b) return; cjRango = b.dataset.r; cjTraer(); });
  $("#cj-traer").addEventListener("click", () => cjTraer());
  $("#cj-nueva").addEventListener("click", cjNueva);
  $("#cj-rapido").addEventListener("click", cjRapido);
  $("#cj-gasto").addEventListener("click", () => cjGasto("egreso"));
  $("#cj-entrada").addEventListener("click", () => cjGasto("ingreso"));
  $("#view-caja").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.cjPagar) {
      const v = CJ.ventas.find(x => x.id === b.dataset.cjPagar);
      if (confirm(`¿Recibiste ${money(v.total)} en ${b.dataset.m} por el folio ${v.folio}?`)) cjMarcar(v.id, "pagado", b.dataset.m);
    }
    if (b.dataset.cjTerminal) { const v = CJ.ventas.find(x => x.id === b.dataset.cjTerminal); cjTerminal(v.id, v.total, v.titulo); }
    if (b.dataset.cjVer) cjVer(b.dataset.cjVer);
    if (b.dataset.cjBorrar && confirm("¿Borrar este movimiento?")) cjPedir("/caja/movimiento", { borrar: +b.dataset.cjBorrar }).then(() => cjTraer()).catch(err => toast(err.message));
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && vistaActual === "caja") cjTraer(true); });
})();
