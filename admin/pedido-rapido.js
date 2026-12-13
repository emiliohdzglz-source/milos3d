/* ==========================================================
   PEDIDO RÁPIDO (12-dic-2026)
   ----------------------------------------------------------
   Levantar un pedido sin cotizar: se escoge el producto (catálogo
   de la feria, tienda o lo que ya se ha hecho a la medida), se pone
   el precio y listo. Si no existe, se escribe y se guarda como
   «hecho a la medida» para la próxima vez, sin tocar el catálogo.
   ========================================================== */
let prCatalogo = null;    // productos de la feria (feria-datos/catalogo.json)
let prLineas = [];

const PR_FIJOS = [
  { nombre: "Suéter navideño con nombre", precio: 30, hint: "nombre(s)" },
  { nombre: "Clicker con nombre (por letra, con base)", precio: 20, hint: "nombre y colores" },
  { nombre: "Llavero de cordón con nombre", precio: 20, hint: "nombre, $10 por letra/charm" },
];

async function prTraerCatalogo() {
  if (prCatalogo) return prCatalogo;
  try {
    const r = await fetch("../feria-datos/catalogo.json?t=" + Date.now(), { cache: "no-store" });
    const d = await r.json();
    prCatalogo = (d.productos || []).filter(p => p.nombre).map(p => ({ nombre: p.nombre, precio: num(p.precio), origen: "feria" }));
  } catch { prCatalogo = []; }
  return prCatalogo;
}

function prOpciones() {
  const vistos = new Set(), out = [];
  const meter = (nombre, precio, origen, hint) => {
    const k = normNombre(nombre);
    if (!nombre || vistos.has(k)) return;
    vistos.add(k); out.push({ nombre, precio: num(precio), origen, hint });
  };
  (DB.productosExtra || []).forEach(p => meter(p.nombre, p.precio, "medida", p.hint));
  PR_FIJOS.forEach(p => meter(p.nombre, p.precio, "armador", p.hint));
  (prCatalogo || []).forEach(p => meter(p.nombre, p.precio, "feria"));
  (DB.productos || []).forEach(p => meter(p.nombre, p.precio, "tienda"));
  return out;
}

const PR_ORIGEN = { medida: "hecho a la medida", armador: "se arma", feria: "feria", tienda: "tienda" };

function prTotal() { return prLineas.reduce((s, l) => s + num(l.precio) * Math.max(1, num(l.qty)), 0); }

function prPintarLineas() {
  const cont = $("#pr-lineas");
  if (!cont) return;
  cont.innerHTML = prLineas.length ? prLineas.map((l, i) => `
    <div class="pr-linea">
      <div class="pr-l-arriba"><b>${esc(l.nombre)}</b>${l.nuevo ? `<span class="pr-nuevo">nuevo</span>` : ""}
        <button class="icon-btn pr-quita" data-pr-quita="${i}" aria-label="Quitar">✕</button></div>
      <div class="pr-l-campos">
        <div class="pr-qty"><button data-pr-menos="${i}" aria-label="Uno menos">−</button><span>${Math.max(1, num(l.qty))}</span><button data-pr-mas="${i}" aria-label="Uno más">+</button></div>
        <label class="pr-precio">$ c/u<input type="number" inputmode="decimal" min="0" value="${num(l.precio) || ""}" data-pr-precio="${i}" placeholder="precio"></label>
      </div>
      <input type="text" class="pr-nota" value="${esc(l.nota || "")}" data-pr-nota="${i}" placeholder="${esc(l.hint ? "Detalle: " + l.hint : "Detalle: nombre, colores…")}">
    </div>`).join("") : `<p class="hint">Escoge arriba lo que pidió. Puedes poner varias cosas.</p>`;
  $("#pr-total").textContent = money(prTotal());
  cont.querySelectorAll("[data-pr-quita]").forEach(b => b.onclick = () => { prLineas.splice(+b.dataset.prQuita, 1); prPintarLineas(); });
  cont.querySelectorAll("[data-pr-menos]").forEach(b => b.onclick = () => { const l = prLineas[+b.dataset.prMenos]; l.qty = Math.max(1, num(l.qty) - 1); prPintarLineas(); });
  cont.querySelectorAll("[data-pr-mas]").forEach(b => b.onclick = () => { const l = prLineas[+b.dataset.prMas]; l.qty = num(l.qty) + 1; prPintarLineas(); });
  cont.querySelectorAll("[data-pr-precio]").forEach(inp => inp.oninput = () => { prLineas[+inp.dataset.prPrecio].precio = num(inp.value); $("#pr-total").textContent = money(prTotal()); });
  cont.querySelectorAll("[data-pr-nota]").forEach(inp => inp.oninput = () => { prLineas[+inp.dataset.prNota].nota = inp.value; });
}

function prPintarOpciones() {
  const q = normNombre($("#pr-buscar")?.value || "");
  const cont = $("#pr-opciones");
  if (!cont) return;
  const todas = prOpciones();
  const hallados = q ? todas.filter(o => normNombre(o.nombre).includes(q)) : todas.filter(o => o.origen !== "tienda").slice(0, 12);
  const texto = ($("#pr-buscar")?.value || "").trim();
  const exacto = todas.some(o => normNombre(o.nombre) === q);
  cont.innerHTML = hallados.slice(0, 30).map((o, i) => `
    <button class="pr-op" data-pr-op="${i}"><span>${esc(o.nombre)}<small>${PR_ORIGEN[o.origen]}</small></span><b>${o.precio ? money(o.precio) : "—"}</b></button>`).join("")
    + (texto && !exacto ? `<button class="pr-op pr-op-nuevo" data-pr-otro="1"><span>＋ «${esc(texto)}»<small>no existe: se manda a hacer y se guarda para la próxima</small></span></button>` : "")
    || `<p class="hint">Nada con ese nombre.</p>`;
  cont.querySelectorAll("[data-pr-op]").forEach(b => b.onclick = () => {
    const o = hallados[+b.dataset.prOp];
    prLineas.push({ nombre: o.nombre, precio: o.precio, qty: 1, nota: "", hint: o.hint });
    $("#pr-buscar").value = ""; prPintarOpciones(); prPintarLineas();
    setTimeout(() => $("#pr-lineas .pr-linea:last-child .pr-nota")?.focus(), 50);
  });
  const otro = cont.querySelector("[data-pr-otro]");
  if (otro) otro.onclick = () => {
    prLineas.push({ nombre: texto.slice(0, 80), precio: 0, qty: 1, nota: "", nuevo: true });
    $("#pr-buscar").value = ""; prPintarOpciones(); prPintarLineas();
    setTimeout(() => $("#pr-lineas .pr-linea:last-child [data-pr-precio]")?.focus(), 50);
  };
}

async function pedidoRapido() {
  prLineas = [];
  const manana = new Date(); manana.setDate(manana.getDate() + 1);
  const fecha = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, "0")}-${String(manana.getDate()).padStart(2, "0")}`;
  mostrarHoja("Nuevo pedido", `
    <label>¿Qué pidió?<input type="search" id="pr-buscar" placeholder="Busca: suéter, clicker, portallaves… o escribe algo nuevo" autocomplete="off"></label>
    <div class="pr-opciones" id="pr-opciones"><p class="hint">Cargando productos…</p></div>
    <div id="pr-lineas"></div>
    <div class="pr-total-fila"><span>Total</span><b id="pr-total">$0</b></div>
    <div class="grid2">
      <label>Cliente<input type="text" id="pr-cliente" placeholder="Nombre" autocomplete="off"></label>
      <label>WhatsApp<input type="tel" id="pr-tel" inputmode="numeric" placeholder="442 123 4567"></label>
    </div>
    <div class="grid2">
      <label>Entrega<input type="date" id="pr-fecha" value="${fecha}"></label>
      <label>¿Ya pagó?<select id="pr-pago"><option value="no">Todavía no</option><option value="anticipo">Dejó anticipo</option><option value="si">Sí, todo</option></select></label>
    </div>
    <label id="pr-anticipo-l" hidden>Anticipo $<input type="number" id="pr-anticipo" inputmode="decimal" min="0"></label>
    <p class="hint">Se guarda para todo el equipo. Lo que no existía queda en «hecho a la medida» para la próxima; el catálogo no cambia.</p>`,
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Cancelar</button><button class="btn btn-primary" id="pr-guardar">💾 Guardar pedido</button>`);
  $("#pr-buscar").addEventListener("input", prPintarOpciones);
  $("#pr-pago").addEventListener("change", () => { $("#pr-anticipo-l").hidden = $("#pr-pago").value !== "anticipo"; });
  $("#pr-guardar").addEventListener("click", prGuardar);
  prPintarLineas();
  await prTraerCatalogo();
  prPintarOpciones();
}

function prGuardar() {
  const texto = ($("#pr-buscar").value || "").trim();
  if (!prLineas.length && texto) prLineas.push({ nombre: texto.slice(0, 80), precio: 0, qty: 1, nota: "", nuevo: true });
  if (!prLineas.length) return toast("Escoge qué pidió");
  if (prLineas.some(l => !(num(l.precio) > 0))) {
    if (!confirm("Hay cosas sin precio. ¿Guardar así y ponerlo después?")) return;
  }
  // lo nuevo se guarda como opción para la próxima (sin tocar el catálogo)
  DB.productosExtra = Array.isArray(DB.productosExtra) ? DB.productosExtra : [];
  for (const l of prLineas.filter(x => x.nuevo)) {
    if (!DB.productosExtra.some(p => normNombre(p.nombre) === normNombre(l.nombre)))
      DB.productosExtra.unshift({ id: "x" + Date.now() + Math.random().toString(36).slice(2, 6), nombre: l.nombre, precio: num(l.precio), creado: new Date().toISOString(), quien: yo() });
  }
  const total = prTotal();
  const pago = $("#pr-pago").value;
  const pagado = pago === "si" ? total : pago === "anticipo" ? num($("#pr-anticipo").value) : 0;
  const descripcion = prLineas.map(l => `${Math.max(1, num(l.qty))}× ${l.nombre}${l.nota.trim() ? ` (${l.nota.trim()})` : ""}`).join(", ");
  const p = nuevoPedido({
    cliente: $("#pr-cliente").value.trim(), tel: $("#pr-tel").value.trim(),
    descripcion, total, compromiso: $("#pr-fecha").value, compromisoFijo: true,
    lineas: prLineas.map(l => ({ nombre: l.nombre, precio: num(l.precio), qty: Math.max(1, num(l.qty)), nota: l.nota.trim() })),
    pagado, pagoEstado: pago
  });
  cerrarHoja();
  if (typeof irA === "function" && vistaActual !== "pedidos") irA("pedidos"); else renderPedidos();
  toast(`✓ Pedido ${p.folio} guardado${pagado ? ` · pagado ${money(pagado)}` : ""}`);
}

/* ----------------------------------------------------------
   Lo que se pidió en las pantallas de la feria y es BAJO PEDIDO
   (p. ej. un suéter con nombre): aparece arriba de Pedidos para
   volverlo pedido con un toque. Se lee de la Caja central.
   ---------------------------------------------------------- */
async function prFeriaPorHacer() {
  const lista = $("#ped-list");
  if (!lista || !SECRETOS.ghToken) return;
  let caja = $("#ped-feria");
  if (!caja) { caja = document.createElement("div"); caja.id = "ped-feria"; caja.className = "ventas"; lista.parentNode.insertBefore(caja, lista); }
  try {
    const d = await cjPedir(`/caja/ventas?desde=${encodeURIComponent("2026-12-10T00:00:00Z")}&hasta=${encodeURIComponent(new Date(Date.now() + 864e5).toISOString())}`);
    const yaSon = new Set((DB.pedidos || []).map(p => p.ventaFolio).filter(Boolean));
    const nuevas = (d.ventas || []).filter(v => v.bajo_pedido && v.estado !== "cancelado" && !yaSon.has(v.id));
    if (!nuevas.length) { caja.hidden = true; return; }
    caja.hidden = false;
    caja.innerHTML = `<h3 class="ventas-tit">🎄 De la feria, sobre pedido · ${nuevas.length}</h3>` + nuevas.map(v => `
      <div class="venta">
        <div class="venta-top"><b>${esc(v.titulo)}</b><span class="badge ${v.estado === "pagado" ? "listo" : "recibido"}">${v.estado === "pagado" ? "pagado" : "sin pagar"}</span></div>
        <div class="venta-det">${(v.lineas || []).map(esc).join("<br>")}</div>
        <div class="venta-det"><b>${money(v.total)}</b> · folio ${esc(v.folio)}</div>
        <button class="btn btn-ghost btn-block" data-feria-ped="${esc(v.id)}">➕ Convertir en pedido</button>
      </div>`).join("");
    caja.querySelectorAll("[data-feria-ped]").forEach(b => b.onclick = () => {
      const v = nuevas.find(x => x.id === b.dataset.feriaPed); if (!v) return;
      const manana = new Date(); manana.setDate(manana.getDate() + 1);
      const p = nuevoPedido({
        descripcion: ((v.lineas || []).length ? v.lineas.map(l => String(l).trim()).join(" · ") : v.titulo).slice(0, 400),
        total: num(v.total), ventaFolio: v.id, pagado: v.estado === "pagado" ? num(v.total) : 0, pagoEstado: v.estado === "pagado" ? "si" : "no",
        compromiso: manana.toISOString().slice(0, 10), compromisoFijo: true
      });
      renderPedidos(); toast(`Pedido ${p.folio} creado · ponle nombre y WhatsApp`);
      setTimeout(() => menuPedido(p.id), 300);
    });
  } catch (e) { caja.hidden = true; console.warn("feria por hacer", e); }
}

(function prEnganchar() {
  const original = window.renderPedidos;
  if (typeof original === "function") window.renderPedidos = function () { original.apply(this, arguments); prFeriaPorHacer(); };
})();
