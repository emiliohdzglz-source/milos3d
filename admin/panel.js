/* ==========================================================
   MILO'S 3D — Panel: Inicio, menú Crear / Más y producto por pasos.
   Se carga después de admin.js y usa sus funciones (irA, DB, money…).
   ========================================================== */

const SECCIONES = {
  inicio: "Inicio", nuevo: "Producto nuevo", catalogo: "Catálogo", cotiza: "Cotizaciones",
  inventario: "Inventario", pedidos: "Pedidos", feria: "Feria", caja: "Caja", estudio: "Estudio", ajustes: "Ajustes"
};
const FERIA_INICIO = "2026-12-11", FERIA_FIN = "2026-12-18";

const ICONOS = {
  caja: '<path d="M4 7l8-4 8 4-8 4z"/><path d="M4 7v10l8 4 8-4V7"/><path d="M12 11v10"/>',
  billete: '<rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
  recibo: '<path d="M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21z"/><path d="M10 8h4M10 12h4"/>',
  rejilla: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  pino: '<path d="M12 3l3 5h-2l3 5h-2l3 5H7l3-5H8l3-5H9z"/><path d="M12 18v3"/>',
  chispa: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  bobina: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 4v5.5"/>',
  cubo: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  camara: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  mano: '<path d="M7 11V6a2 2 0 0 1 4 0v4"/><path d="M11 10V4.5a2 2 0 0 1 4 0V10"/><path d="M15 10V6.5a2 2 0 0 1 4 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 14a2 2 0 0 1 3.2-2.4L7 12"/>',
  engrane: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  candado: '<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  mas: '<path d="M12 5v14M5 12h14"/>'
};
const ico = (n) => `<svg class="ico" viewBox="0 0 24 24">${ICONOS[n] || ""}</svg>`;

/* ---------- Al cambiar de sección ---------- */
function panelSeccion(v) {
  const t = $("#brand-sec"); if (t) t.textContent = SECCIONES[v] || "";
  if (v === "inicio") pintarInicio();
  if (v === "nuevo") { irPaso(pasoActual); pintarResumen(); }
}

/* ==========================================================
   INICIO: la mesa de trabajo con números de verdad
   ========================================================== */
function saludo() {
  const h = new Date().getHours();
  const quien = DB.ajustes.usuario ? ", " + DB.ajustes.usuario.split(" ")[0] : "";
  return (h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches") + quien;
}

function diasFeria() {
  const hoy = hoyLocal();
  if (hoy > FERIA_FIN) return { num: "✓", tit: "Feria", det: "Ya terminó. Revisa lo vendido" };
  if (hoy >= FERIA_INICIO) {
    const dia = Math.round((fechaLocal(hoy) - fechaLocal(FERIA_INICIO)) / 86400000) + 1;
    return { num: "Día " + dia, tit: "Feria en curso", det: "11 al 18 de diciembre" };
  }
  const faltan = Math.round((fechaLocal(FERIA_INICIO) - fechaLocal(hoy)) / 86400000);
  return { num: faltan, tit: faltan === 1 ? "día para la feria" : "días para la feria", det: "Precios, fotos y clickers" };
}
function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fechaLocal(iso) { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); }

function pintarInicio() {
  const tab = $("#ini-tablero"); if (!tab) return;
  $("#ini-hola").textContent = saludo();
  $("#ini-fecha").textContent = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });

  const pedidos = DB.pedidos || [];
  const abiertos = pedidos.filter(abierto);
  const tarde = abiertos.filter(p => p.compromiso && diasPara(p.compromiso) < 0).length;
  const listos = pedidos.filter(p => p.estado === "listo").length;
  const horas = abiertos.reduce((s, p) => s + num(p.horas), 0);
  const corte = corteDelDia(hoyISO());
  const cots = DB.cotizaciones || [];
  const cotAbiertas = cots.filter(c => c.estado === "borrador" || c.estado === "enviada" || c.estado === "aprobada");
  const porCobrar = cots.filter(c => c.estado === "enviada" || c.estado === "aprobada")
    .reduce((s, c) => s + totalesCot(c).saldo, 0);
  const prods = DB.productos || [];
  const publicados = prods.filter(p => p.estado === "publicado").length;
  const borradores = prods.filter(p => p.estado !== "publicado").length;
  const fil = (DB.filamentos || []);
  const feria = diasFeria();

  const det = [];
  if (tarde) det.push(`${tarde} atrasado${tarde === 1 ? "" : "s"}`);
  if (listos) det.push(`${listos} listo${listos === 1 ? "" : "s"} para entregar`);
  if (horas) det.push(`${horas.toFixed(1)} h en cola`);

  const tiles = [
    { cls: "lila grande" + (tarde ? " alerta-tile" : ""), ir: "pedidos", icono: "caja", num: abiertos.length,
      tit: abiertos.length === 1 ? "Pedido abierto" : "Pedidos abiertos", det: det.join(" · ") || "Nada atrasado" },
    { cls: "amarillo", ir: "pedidos", ancla: "#vl-fecha", icono: "billete", num: money(corte.total),
      tit: "Vendido hoy", det: corte.porCobrar ? `${money(corte.porCobrar)} por cobrar` : "Toca para anotar una venta" },
    { cls: "coral", ir: "cotiza", icono: "recibo", num: cotAbiertas.length,
      tit: "Cotizaciones vivas", det: porCobrar ? `${money(porCobrar)} por cobrar` : "Ninguna pendiente de pago" },
    { cls: "menta", ir: "feria", icono: "pino", num: feria.num, tit: feria.tit, det: feria.det },
    { cls: "azul", ir: "catalogo", icono: "rejilla", num: publicados,
      tit: "En la tienda", det: borradores ? `${borradores} borrador${borradores === 1 ? "" : "es"}` : "Todo publicado" },
    { cls: "blanco", ir: "estudio", icono: "chispa", num: "", tit: "Estudio", det: "Cotiza con la Mac, fotos y videos" },
    { cls: "blanco", ir: "inventario", icono: "bobina", num: fil.length || "",
      tit: "Inventario", det: fil.length ? `bobina${fil.length === 1 ? "" : "s"} en casa` : "Letras, figuras y filamento" }
  ];
  tab.innerHTML = tiles.map((t, i) => `
    <button class="tile ${t.cls}" data-i="${i}">
      <span class="tile-ico">${ico(t.icono)}</span>
      <span>
        ${t.num !== "" ? `<span class="tile-num">${esc(String(t.num))}</span>` : ""}
        <span class="tile-tit">${esc(t.tit)}</span>
        <span class="tile-det">${esc(t.det)}</span>
      </span>
    </button>`).join("");
  tab.querySelectorAll(".tile").forEach(b => b.addEventListener("click", () => {
    const t = tiles[b.dataset.i];
    irA(t.ir);
    if (t.ancla) setTimeout(() => $(t.ancla)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  }));

  pintarAgenda(abiertos.concat(pedidos.filter(p => p.estado === "listo")), cots);
}

function pintarAgenda(peds, cots) {
  const cont = $("#ini-agenda");
  const filas = [];
  peds.slice().sort((a, b) => (a.compromiso || "9999").localeCompare(b.compromiso || "9999")).slice(0, 6).forEach(p => {
    const d = diasPara(p.compromiso);
    const cuando = p.estado === "listo" ? "listo para entregar"
      : d === null ? "sin fecha" : d < 0 ? `atrasado ${-d} día${-d === 1 ? "" : "s"}`
      : d === 0 ? "se entrega hoy" : d === 1 ? "se entrega mañana" : `se entrega en ${d} días`;
    const punto = p.estado === "listo" ? "" : d !== null && d < 0 ? "mal" : d === 0 ? "am" : "";
    filas.push(`<button class="agenda-it" data-ped="${esc(p.id)}">
      <i class="punto ${punto}"></i>
      <span><b>${esc(p.cliente || "Sin nombre")}</b><small>${esc(p.descripcion || "Pedido")} · ${cuando}</small></span>
      ${p.total ? `<span class="monto">${money(p.total)}</span>` : ""}</button>`);
  });
  cots.filter(c => c.estado === "enviada").slice(0, 3).forEach(c => {
    filas.push(`<button class="agenda-it" data-cot="1">
      <i class="punto co"></i>
      <span><b>${esc(c.cliente || "Sin nombre")}</b><small>Cotización #${esc(c.folio)} enviada, esperando respuesta</small></span>
      <span class="monto">${money(totalesCot(c).total ?? 0)}</span></button>`);
  });
  cont.innerHTML = filas.join("") ||
    `<div class="empty">No hay entregas pendientes. Toca <b>+</b> para crear un pedido o una cotización.</div>`;
  cont.querySelectorAll("[data-ped]").forEach(b => b.addEventListener("click", () => { irA("pedidos"); menuPedido(b.dataset.ped); }));
  cont.querySelectorAll("[data-cot]").forEach(b => b.addEventListener("click", () => irA("cotiza")));
}

/* ==========================================================
   MENÚ CREAR y MÁS
   ========================================================== */
function irYHacer(vista, fn) { cerrarHoja(); irA(vista); setTimeout(fn, 60); }
function enfocar(sel) {
  const el = $(sel); if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => el.focus?.({ preventScroll: true }), 350);
}

const CREAR = [
  { cls: "amarillo", icono: "cubo", tit: "Producto nuevo", det: "Foto, precio y a la tienda",
    hacer: () => { cerrarHoja(); irA("nuevo"); irPaso(1); } },
  { cls: "coral", icono: "recibo", tit: "Cotización", det: "Para un cliente",
    hacer: () => irYHacer("cotiza", () => $("#btn-nueva-cot")?.click()) },
  { cls: "lila", icono: "caja", tit: "Pedido", det: "Algo que ya te encargaron",
    hacer: () => irYHacer("pedidos", () => $("#btn-nuevo-ped")?.click()) },
  { cls: "menta", icono: "billete", tit: "Venta en persona", det: "Mostrador, WhatsApp o feria",
    hacer: () => irYHacer("pedidos", () => enfocar("#vl-concepto")) },
  { cls: "azul", icono: "engrane", tit: "Cotizar una pieza", det: "La Mac la lamina",
    hacer: () => irYHacer("estudio", () => $("#es-lam-card")?.scrollIntoView({ behavior: "smooth" })) },
  { cls: "blanco", icono: "camara", tit: "Foto o video", det: "Con IA, para la tienda",
    hacer: () => irYHacer("estudio", () => $("#es-foto-card")?.scrollIntoView({ behavior: "smooth" })) }
];
const MAS = [
  { cls: "azul", icono: "rejilla", tit: "Catálogo", det: "Lo que hay en la tienda", hacer: () => { cerrarHoja(); irA("catalogo"); } },
  { cls: "coral", icono: "recibo", tit: "Cotizaciones", det: "Enviadas y por cobrar", hacer: () => { cerrarHoja(); irA("cotiza"); } },
  { cls: "azul", icono: "chispa", tit: "Estudio", det: "Laminador, fotos, videos, 3D", hacer: () => { cerrarHoja(); irA("estudio"); } },
  { cls: "blanco", icono: "bobina", tit: "Inventario", det: "Letras, figuras y filamento", hacer: () => { cerrarHoja(); irA("inventario"); } },
  { cls: "blanco", icono: "engrane", tit: "Ajustes", det: "Precios, cobros y acceso", hacer: () => { cerrarHoja(); irA("ajustes"); } },
  { cls: "blanco", icono: "candado", tit: "Bloquear", det: "Cierra el panel ya", hacer: () => location.reload() }
];
function menuGrande(titulo, items) {
  mostrarHoja(titulo, `<div class="crear-grid">${items.map((it, i) => `
    <button class="crear-it ${it.cls}" data-i="${i}">
      <span class="tile-ico">${ico(it.icono)}</span>
      <span><b>${it.tit}</b><small>${it.det}</small></span>
    </button>`).join("")}</div>`);
  $$("#sheet-body .crear-it").forEach(b => b.addEventListener("click", () => items[b.dataset.i].hacer()));
}

/* ==========================================================
   PRODUCTO NUEVO POR PASOS
   ========================================================== */
let pasoActual = 1;
const TOTAL_PASOS = 6;

function irPaso(n) {
  pasoActual = Math.min(TOTAL_PASOS, Math.max(1, n));
  $$("#view-nuevo .paso-card").forEach(c => {
    if (Number(c.dataset.paso) === pasoActual) c.removeAttribute("data-oculto");
    else c.setAttribute("data-oculto", "");
  });
  $$("#np-pasos li").forEach((li, i) => {
    li.classList.toggle("actual", i + 1 === pasoActual);
    li.classList.toggle("hecho", i + 1 < pasoActual);
  });
  $("#np-atras").hidden = pasoActual === 1;
  $("#np-sig").hidden = pasoActual === TOTAL_PASOS;
  $("#np-sig").textContent = pasoActual === TOTAL_PASOS - 1 ? "Revisar" : "Siguiente";
  if (vistaActual === "nuevo") window.scrollTo({ top: 0, behavior: "smooth" });
}

function pintarResumen() {
  const precio = num($("#f-precio")?.value) || num(String($("#calc-precio")?.textContent).replace(/[^\d.]/g, ""));
  const txt = money(precio);
  if ($("#np-precio")) $("#np-precio").textContent = txt;
  if (!$("#np-resumen")) return;
  $("#np-r-precio").textContent = txt;
  $("#np-r-nombre").textContent = ($("#f-nombre").value || "").trim() || "Sin nombre todavía";
  const g = num($("#f-gramos").value), h = num($("#f-horas").value), m = num($("#f-min").value);
  const pz = Math.max(1, num($("#f-piezas").value));
  $("#np-r-meta").textContent = g || h || m
    ? `${g} g · ${h ? h + " h " : ""}${m ? m + " min" : ""}${pz > 1 ? ` · ${pz} piezas por placa` : ""}`
    : "Pon gramos y tiempo en Impresión";
  const foto = $("#photo-preview");
  const caja = $("#np-r-img");
  if (foto && !foto.hidden && foto.getAttribute("src")) {
    if (caja.querySelector("img")?.src !== foto.src) caja.innerHTML = `<img alt="" src="${foto.src}">`;
  } else caja.textContent = "📷";
}

/* ==========================================================
   ARRANQUE
   ========================================================== */
function panelArrancar() {
  $$(".tab[data-accion=crear]").forEach(b => b.addEventListener("click", () => menuGrande("¿Qué quieres crear?", CREAR)));
  $$(".tab[data-accion=mas]").forEach(b => b.addEventListener("click", () => menuGrande("Más secciones", MAS)));

  $$("#np-pasos [data-ir]").forEach(b => b.addEventListener("click", () => irPaso(Number(b.dataset.ir))));
  $("#np-atras").addEventListener("click", () => irPaso(pasoActual - 1));
  $("#np-sig").addEventListener("click", () => irPaso(pasoActual + 1));

  // Resumen y precio siempre a la vista mientras se llena el producto
  $("#view-nuevo").addEventListener("input", () => setTimeout(pintarResumen, 0));
  $("#view-nuevo").addEventListener("change", () => setTimeout(pintarResumen, 0));
  const obs = new MutationObserver(() => pintarResumen());
  obs.observe($("#calc-precio"), { childList: true, characterData: true, subtree: true });
  obs.observe($("#photo-preview"), { attributes: true, attributeFilter: ["src", "hidden"] });

  // Ajustes: el índice baja a cada grupo sin tocar la dirección
  $$(".aj-indice [data-aj]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault(); $("#" + a.dataset.aj)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));

  irPaso(1);
  setTimeout(() => irA(vistaActual || "inicio"), 0);
}
