/* ==========================================================
   MILO'S 3D — 🎄 Feria (KRISTALL, 11–18 dic)
   ----------------------------------------------------------
   Lo que ve milos3d.com/feria vive en /feria-datos/:
     catalogo.json             precios, existencias, fotos
     inventario-clickers.json  bases y letras de clickers
     fotos/                    fotos que se toman desde aquí
   Esta pantalla edita esos dos archivos y sube fotos. Usa el
   mismo token y el mismo escritor de GitHub que el resto del
   panel (ghFetch / ghEscribir) y NUNCA escribe fuera de
   feria-datos/.
   Lo que se edita se guarda en el celular (borrador) hasta
   que se publica: si se cierra la app a medias, no se pierde.
   Depende de admin.js (cargado antes) y de xlsx.js.
   ========================================================== */
const FERIA_LS = "milos3d_feria_borrador_v1";
const FER_CAT = "feria-datos/catalogo.json";
const FER_INV = "feria-datos/inventario-clickers.json";
const FER_CATEGORIAS = ["Navidad", "Llaveros", "Clickers", "Escuela", "Casa", "Juegos", "Otro"];
const FER_TIPOS = ["Inicio", "Inicio sin llavero", "Medio", "Final", "Una pieza"];
// Lo único que esta pantalla tiene permitido escribir en el repositorio.
const FER_PERMITIDO = /^feria-datos\/(catalogo\.json|inventario-clickers\.json|fotos\/[a-z0-9][a-z0-9-]*\.(webp|jpg)|videos\/[a-z0-9][a-z0-9-]*\.mp4)$/;

/* FER = { base: {catalogo, inventario}, catalogo, inventario, fotos: { id: {archivo, dataURL} }, cambiado } */
let FER = null;
let ferFiltro = "todos";
let ferBusca = "";
let ferGuardarT = null;

const ferClon = (o) => o == null ? o : JSON.parse(JSON.stringify(o));
const ferIgual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const ferHoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ferPrecio = (n) => n == null ? "sin precio" : money(n);
const ferHay = (n) => n == null ? "pregunta" : `${n}`;

/* Sello de conteo (12-dic-2026): la caja resta de cada existencia lo vendido y pagado DESPUÉS de su último conteo.
   Lo que cambia al publicar = recién contado → lleva la hora; lo demás conserva su sello.
   Mismas claves que feria-fuente/scripts/conteo.py y la app (comun/caja.ts). */
function ferClavesInv(inv) {
  const r = {}, num = (n) => typeof n === "number";
  if (!inv) return r;
  (inv.productos || []).forEach(p => { if (num(p.hay)) r["cat|" + p.id] = p.hay; });
  Object.entries(inv.bases || {}).forEach(([c, t]) => Object.entries(t || {}).forEach(([k, n]) => { if (num(n)) r[`base|${c}|${k}`] = n; }));
  Object.entries(inv.letras || {}).forEach(([j, l]) => Object.entries(l || {}).forEach(([L, n]) => { if (num(n)) r[`jg|${j}|${L}`] = n; }));
  Object.entries(inv.simbolos || {}).forEach(([k, n]) => { if (num(n)) r["sim|" + k] = n; });
  [["lc", "letrasClicker"], ["ll", "letrasLlavero"]].forEach(([pre, h]) =>
    Object.entries(inv[h]?.letras || {}).forEach(([L, cs]) => Object.entries(cs || {}).forEach(([c, n]) => { if (num(n)) r[`${pre}|${L}|${c}`] = n; })));
  Object.entries(inv.charms || {}).forEach(([k, n]) => { if (num(n)) r["charm|" + k] = n; });
  return r;
}
function ferSellar(viejo, nuevo) {
  const ahora = new Date().toISOString().replace(/\.\d+Z$/, "Z"), antes = ferClavesInv(viejo), despues = ferClavesInv(nuevo);
  const previo = viejo?.conteo || {}, conteo = {};
  Object.entries(despues).forEach(([k, n]) => { if (antes[k] !== n) conteo[k] = ahora; else if (previo[k]) conteo[k] = previo[k]; });
  return { ...nuevo, conteo };
}

/* El orden de los campos es el mismo que escribe catalogo.py, para que el
   archivo publicado se lea igual venga de donde venga. */
function ferNorm(p) {
  const { id, hoja, nombre, categoria, hay, precio, bajoPedido, foto, notas, enlace, oculto, ...resto } = p;
  const o = {
    id, hoja: hoja ?? FeriaXLSX.clave(nombre), nombre: nombre || "", categoria: categoria || "Otro",
    hay: hay ?? null, precio: precio ?? null, bajoPedido: !!bajoPedido
  };
  if (foto) o.foto = foto;
  if (notas) o.notas = notas;
  if (enlace) o.enlace = enlace;     // liga a un diseñador: no se toca
  if (oculto) o.oculto = true;
  return { ...o, ...resto };
}

/* ---------- Borrador en el celular ---------- */
function ferGuardar() {
  if (!FER) return;
  FER.cambiado = Date.now();
  try {
    if (ferCambios().total) localStorage.setItem(FERIA_LS, JSON.stringify(FER));
    else localStorage.removeItem(FERIA_LS);
  } catch (e) {
    console.error(e);
    toast("El celular ya no tiene espacio para el borrador: publica pronto");
  }
}
function ferGuardarLuego() { clearTimeout(ferGuardarT); ferGuardarT = setTimeout(ferGuardar, 350); }
function ferLeerBorrador() {
  try { const d = JSON.parse(localStorage.getItem(FERIA_LS) || "null"); return d && d.base && d.catalogo ? d : null; }
  catch (e) { return null; }
}

/* ---------- Leer lo publicado ---------- */
// Sin caché: si el navegador guarda la respuesta de GitHub, el sha sale viejo y GitHub rechaza la escritura.
async function ferLeerGH(path) {
  const g = gh();
  const r = await ghFetch(`${path}?ref=${encodeURIComponent(g.branch || "main")}`, { cache: "no-store" });
  if (r.status === 404) return { sha: null, datos: null };
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const j = await r.json();
  return { sha: j.sha, datos: JSON.parse(b64dec(j.content)) };
}
async function ferLeerSitio(path) {
  const r = await fetch(new URL(`../${path}?v=${Date.now()}`, location.href), { cache: "no-store" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function ferLeerRemoto() {
  let catalogo, inventario;
  if (ghOk()) {
    try {
      [catalogo, inventario] = (await Promise.all([ferLeerGH(FER_CAT), ferLeerGH(FER_INV)])).map(x => x.datos);
    } catch (e) { console.warn("GitHub no respondió, leo el sitio", e); catalogo = undefined; }
  }
  if (catalogo === undefined) [catalogo, inventario] = await Promise.all([ferLeerSitio(FER_CAT), ferLeerSitio(FER_INV)]);
  catalogo = catalogo || { fecha: ferHoy(), productos: [] };
  return { catalogo, inventario: inventario || null };
}

async function ferCargar(forzar) {
  if (!forzar) {
    const b = ferLeerBorrador();
    if (b) { FER = b; FER.fotos = FER.fotos || {}; return ferPintar(); }
  }
  $("#fer-list").innerHTML = `<p class="empty">Cargando lo que está en la feria…</p>`;
  try {
    const remoto = await ferLeerRemoto();
    FER = { base: ferClon(remoto), catalogo: ferClon(remoto.catalogo), inventario: ferClon(remoto.inventario), fotos: {}, cambiado: Date.now() };
    localStorage.removeItem(FERIA_LS);
    ferPintar();
  } catch (e) {
    console.error(e);
    $("#fer-list").innerHTML = `<p class="empty">No pude leer el catálogo de la feria. Revisa el internet y toca <b>🔄 Traer lo último</b>.</p>`;
  }
}

function feriaAbrir() {
  if (FER) return ferPintar();
  ferCargar(false);
}

/* ==========================================================
   QUÉ CAMBIÓ (contra lo que está publicado)
   ========================================================== */
function ferCambiosProducto(p, b) {
  const l = [];
  if (!b) { l.push(`Producto nuevo · ${ferPrecio(p.precio)}`); return l; }
  if (!ferIgual(p.precio, b.precio)) l.push(`Precio: ${ferPrecio(b.precio)} → ${ferPrecio(p.precio)}`);
  if (!ferIgual(p.hay, b.hay)) l.push(`Hay: ${ferHay(b.hay)} → ${ferHay(p.hay)}`);
  if (!ferIgual(p.nombre, b.nombre)) l.push(`Nombre: “${b.nombre}” → “${p.nombre}”`);
  if (!ferIgual(p.categoria, b.categoria)) l.push(`Categoría: ${b.categoria} → ${p.categoria}`);
  if (!ferIgual(p.notas || "", b.notas || "")) l.push(p.notas ? `Notas: “${p.notas}”` : "Sin notas");
  if (!!p.bajoPedido !== !!b.bajoPedido) l.push(p.bajoPedido ? "Ahora es bajo pedido" : "Ya no es bajo pedido");
  if (!!p.oculto !== !!b.oculto) l.push(p.oculto ? "Se oculta en la feria" : "Vuelve a verse en la feria");
  if (!ferIgual(p.foto, b.foto)) l.push(FER.fotos[p.id] ? "Foto nueva" : "Cambia la foto");
  if (!ferIgual(p.video, b.video)) l.push(p.video ? "Video nuevo" : "Se quita el video");
  if (!ferIgual(p.hoja, b.hoja)) l.push(`Nombre en el Excel: “${p.hoja}”`);
  return l;
}

function ferCambiosInventario(nuevo, viejo) {
  const l = [];
  if (!nuevo) return l;
  if (!viejo) return ["Inventario de clickers nuevo"];
  if (nuevo.fecha !== viejo.fecha) l.push(`Fecha del conteo: ${viejo.fecha || "—"} → ${nuevo.fecha}`);
  const hexV = Object.fromEntries((viejo.colores || []).map(c => [c.nombre, c.hex]));
  const nombresN = (nuevo.colores || []).map(c => c.nombre);
  (nuevo.colores || []).forEach(c => {
    if (!(c.nombre in hexV)) { l.push(`Color nuevo: ${c.nombre}`); return; }
    if (hexV[c.nombre] !== c.hex) l.push(`${c.nombre}: cambia el tono`);
    FER_TIPOS.forEach(t => {
      const a = viejo.bases?.[c.nombre]?.[t] ?? 0, d = nuevo.bases?.[c.nombre]?.[t] ?? 0;
      if (a !== d) l.push(`${c.nombre} · ${t}: ${a} → ${d}`);
    });
  });
  Object.keys(hexV).filter(n => !nombresN.includes(n)).forEach(n => l.push(`Ya no viene en el Excel: ${n}`));
  [["ninas", "Niñas"], ["ninos", "Niños"]].forEach(([k, t]) => {
    const a = viejo.letras?.[k] || {}, d = nuevo.letras?.[k] || {};
    new Set([...Object.keys(a), ...Object.keys(d)]).forEach(L => {
      if (a[L] !== d[L]) l.push(`Letras ${t} ${L}: ${a[L] ?? "—"} → ${d[L] ?? "—"}`);
    });
  });
  // letras de clicker (hoja LETRAS CLICKERS)
  const ca0 = viejo.letrasClicker?.letras || {}, cd0 = nuevo.letrasClicker?.letras || {};
  new Set([...Object.keys(ca0), ...Object.keys(cd0)]).forEach(L => {
    const a = ca0[L], d = cd0[L];
    if (JSON.stringify(a) === JSON.stringify(d)) return;
    if (d == null) { l.push(`Letra de clicker ${L}: sin contar`); return; }
    const cambios = Object.keys(d).filter(c => (a?.[c] ?? null) !== d[c]).map(c => `${c} ${a?.[c] ?? "—"}→${d[c]}`);
    if (cambios.length) l.push(`Letra de clicker ${L}: ${cambios.slice(0, 3).join(", ")}${cambios.length > 3 ? "…" : ""}`);
  });
  // letras de llavero (por combinación de colores) y charms
  const la = viejo.letrasLlavero?.letras || {}, ld = nuevo.letrasLlavero?.letras || {};
  new Set([...Object.keys(la), ...Object.keys(ld)]).forEach(L => {
    const a = la[L], d = ld[L];
    if (JSON.stringify(a) === JSON.stringify(d)) return;
    if (d == null) { l.push(`Letra de llavero ${L}: sin contar`); return; }
    const cambios = Object.keys(d).filter(c => (a?.[c] ?? null) !== d[c]).map(c => `${c} ${a?.[c] ?? "—"}→${d[c]}`);
    if (cambios.length) l.push(`Letra de llavero ${L}: ${cambios.slice(0, 3).join(", ")}${cambios.length > 3 ? "…" : ""}`);
  });
  const ca = viejo.charms || {}, cd = nuevo.charms || {};
  new Set([...Object.keys(ca), ...Object.keys(cd)]).forEach(k => {
    if ((ca[k] ?? null) !== (cd[k] ?? null)) l.push(`Charm ${k.replace(/-/g, " ")}: ${ca[k] ?? "sin contar"} → ${cd[k] ?? "sin contar"}`);
  });
  return l;
}

function ferCambios() {
  const r = { productos: [], inventario: [], fotos: 0, total: 0 };
  if (!FER) return r;
  const base = Object.fromEntries(FER.base.catalogo.productos.map(p => [p.id, p]));
  FER.catalogo.productos.forEach(p => {
    const l = ferCambiosProducto(p, base[p.id]);
    if (l.length) r.productos.push({ p, lineas: l });
  });
  r.inventario = ferIgual(FER.inventario, FER.base.inventario) ? [] : ferCambiosInventario(FER.inventario, FER.base.inventario);
  r.fotos = Object.keys(FER.fotos || {}).length;
  r.total = r.productos.length + (r.inventario.length ? 1 : 0);
  return r;
}

/* ==========================================================
   PANTALLA
   ========================================================== */
/* GitHub Pages tarda 1–2 minutos en servir una foto recién subida: mientras,
   se enseña la copia que ya está en memoria. */
const ferRecienSubidas = {};
function ferFotoSrc(p) {
  if (FER.fotos?.[p.id]) return FER.fotos[p.id].dataURL;
  if (!p.foto) return "";
  if (ferRecienSubidas[p.foto]) return ferRecienSubidas[p.foto];
  return p.foto.startsWith("/") ? p.foto : "/feria/fotos/" + p.foto;
}

function ferBadges(p) {
  const b = FER.base.catalogo.productos.find(x => x.id === p.id);
  const cambios = ferCambiosProducto(p, b);
  return [
    !p.foto ? `<span class="badge fer-falta">Falta foto</span>` : "",
    FER.fotos?.[p.id] ? `<span class="badge enviada">Foto nueva</span>` : "",
    p.oculto ? `<span class="badge fer-oculto">Oculto</span>` : "",
    !b ? `<span class="badge borrador">Nuevo</span>` : (cambios.length ? `<span class="badge borrador">Sin publicar</span>` : ""),
    p.enlace ? `<span class="badge publicado">Diseñador</span>` : ""
  ].join(" ");
}

function ferTarjeta(p) {
  const src = ferFotoSrc(p);
  const esNuevo = !FER.base.catalogo.productos.some(x => x.id === p.id);
  return `<div class="fer-card${p.oculto ? " fer-apagado" : ""}" data-id="${esc(p.id)}">
    <div class="fer-top">
      ${src ? `<img class="item-img" src="${esc(src)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'item-img',textContent:'📷'}))">`
            : `<div class="item-img">📷</div>`}
      <div class="item-body">
        <div class="item-name">${esc(p.nombre || "(sin nombre)")}</div>
        <div class="item-meta">${esc(p.categoria)}${p.notas ? " · " + esc(p.notas) : ""}</div>
        <div class="fer-badges">${ferBadges(p)}</div>
      </div>
    </div>
    <div class="fer-campos">
      <label>Precio $
        <input type="number" inputmode="numeric" min="0" step="1" data-k="precio" value="${p.precio ?? ""}" placeholder="—">
      </label>
      <label>Hay
        <input type="number" inputmode="numeric" min="0" step="1" data-k="hay" value="${p.hay ?? ""}" placeholder="?" ${p.hay == null ? "disabled" : ""}>
      </label>
      <label class="check fer-nose"><input type="checkbox" data-k="nose" ${p.hay == null ? "checked" : ""}> No sé / pregunta</label>
    </div>
    <div class="fer-acciones">
      <label class="btn btn-ghost">📷 Foto<input type="file" accept="image/*" data-k="foto" hidden></label>
      <button class="btn btn-ghost${p.oculto ? " fer-on" : ""}" data-accion="ocultar">${p.oculto ? "👁️ Mostrar" : "🙈 Ocultar en la feria"}</button>
    </div>
    <details class="det">
      <summary>Más datos</summary>
      <label>Nombre en la feria
        <input type="text" data-k="nombre" value="${esc(p.nombre)}" maxlength="60">
      </label>
      <label>Categoría
        <select data-k="categoria">${FER_CATEGORIAS.map(c => `<option${c === p.categoria ? " selected" : ""}>${c}</option>`).join("")}</select>
      </label>
      <label>Notas (sale chiquito abajo del nombre)
        <input type="text" data-k="notas" value="${esc(p.notas || "")}" maxlength="80" placeholder="Ej. 4 piezas">
      </label>
      <label class="check"><input type="checkbox" data-k="bajoPedido" ${p.bajoPedido ? "checked" : ""}> Bajo pedido</label>
      <label>Cómo se llama en el Excel de precios
        <input type="text" data-k="hoja" value="${esc(p.hoja || "")}" placeholder="Así se empareja al subir el Excel">
      </label>
      ${esNuevo ? `<button class="btn btn-danger btn-block" data-accion="quitar">Quitar este producto nuevo</button>` : ""}
    </details>
  </div>`;
}

function ferVisibles() {
  const q = FeriaXLSX.clave(ferBusca);
  const base = Object.fromEntries(FER.base.catalogo.productos.map(p => [p.id, p]));
  return FER.catalogo.productos.filter(p => {
    if (q && !FeriaXLSX.clave(`${p.nombre} ${p.hoja} ${p.categoria} ${p.notas || ""}`).includes(q)) return false;
    if (ferFiltro === "sinfoto") return !p.foto;
    if (ferFiltro === "ocultos") return !!p.oculto;
    if (ferFiltro === "cambios") return ferCambiosProducto(p, base[p.id]).length > 0;
    return true;
  });
}

function ferPintarResumen() {
  if (!FER) return;
  const c = ferCambios();
  const prods = FER.catalogo.productos;
  $("#fer-totales").innerHTML = `
    <div class="tot"><span>Productos</span><strong>${prods.filter(p => !p.oculto).length}</strong></div>
    <div class="tot"><span>Falta foto</span><strong class="${prods.some(p => !p.foto) ? "alerta" : ""}">${prods.filter(p => !p.foto).length}</strong></div>
    <div class="tot"><span>Sin publicar</span><strong class="${c.total ? "alerta" : ""}">${c.total}</strong></div>`;
  const aviso = $("#fer-aviso");
  aviso.hidden = !c.total;
  aviso.innerHTML = c.total
    ? `<p>Tienes <b>${c.total} cambio${c.total === 1 ? "" : "s"} sin publicar</b>${c.fotos ? ` (${c.fotos} foto${c.fotos === 1 ? "" : "s"})` : ""}. Se guardan en este celular; la feria no los ve hasta que toques <b>Publicar</b>.</p>
       <button class="btn btn-mini btn-ghost" id="fer-descartar">Descartar mis cambios</button>`
    : "";
  $("#fer-descartar")?.addEventListener("click", () => {
    if (!confirm("¿Borrar los cambios que no has publicado? Se vuelve a lo que está en la feria.")) return;
    ferCargar(true);
  });
  ["#fer-publicar", "#fer-publicar2"].forEach(s => {
    const b = $(s); if (!b) return;
    b.disabled = !c.total;
    b.textContent = c.total ? `🚀 Publicar en la feria (${c.total})` : "✅ Todo está publicado";
  });
}

function ferPintarInventario() {
  const i = FER.inventario;
  const caja = $("#fer-clickers");
  if (!i) { caja.innerHTML = `<p class="hint">Todavía no hay inventario de clickers. Sube el Excel para crearlo.</p>`; return; }
  const total = (c) => FER_TIPOS.reduce((s, t) => s + num(i.bases?.[c]?.[t]), 0);
  const letras = (k) => Object.entries(i.letras?.[k] || {}).map(([L, n]) => `<span class="${n ? "" : "inv-alerta"}">${esc(L)} ${n}</span>`).join(" · ") || "—";
  caja.innerHTML = `
    <p class="hint" style="margin-top:0">Conteo del <b>${esc(fechaBonita(i.fecha) || i.fecha || "—")}</b>. Toca el circulito para cambiar el tono de un color.</p>
    <div class="list-mini">${(i.colores || []).map(c => `
      <div class="mini">
        <input type="color" class="fer-hex" data-color="${esc(c.nombre)}" value="${esc(c.hex || "#cccccc")}" aria-label="Tono de ${esc(c.nombre)}">
        <span class="grow"><b>${esc(c.nombre)}</b><br><small class="muted">${FER_TIPOS.map(t => `${t.replace("Inicio sin llavero", "Sin llavero")} ${num(i.bases?.[c.nombre]?.[t])}`).join(" · ")}</small></span>
        <b>${total(c.nombre)}</b>
      </div>`).join("")}</div>
    ${["ninas", "ninos"].filter(k => Object.keys(i.letras?.[k] || {}).length).map(k =>
      `<p class="small"><b>Letras ${k === "ninas" ? "niñas" : "niños"}:</b> ${letras(k)}</p>`).join("")}${ferPintarLetrasClicker(i)}${ferPintarLlavero(i)}`;
}

/* Letras de clicker de la hoja «LETRAS CLICKERS»: total por letra (sumando combinaciones) y total por combinación. */
function ferPintarLetrasClicker(i) {
  const LC = i.letrasClicker; if (!LC?.combos?.length) return "";
  const celdas = Object.entries(LC.letras || {}).map(([L, v]) => {
    if (v == null) return `<span class="inv-sin" title="Sin contar">${esc(L)} ?</span>`;
    const n = Object.values(v).reduce((a, b) => a + num(b), 0);
    const por = Object.entries(v).filter(([, k]) => k > 0).map(([c, k]) => `${c}: ${k}`).join("\n");
    return `<span class="${n ? "" : "inv-alerta"}" title="${esc(por || "No hay")}">${esc(L)} ${n}</span>`;
  }).join(" · ");
  const porCombo = LC.combos.map(c => `${esc(c.nombre)} ${Object.values(LC.letras || {}).reduce((a, v) => a + num(v?.[c.nombre]), 0)}`).join(" · ");
  return `<p class="small"><b>Letras de clicker</b> (${LC.combos.length} combinaciones):<br>${celdas}<br><small class="muted">${porCombo}</small></p>`;
}

/* Letras de llavero (cuántas hay de cada letra, sumando todas las combinaciones de color) y charms.
   Gris = todavía sin contar; rojo = se acabó. Se actualizan con el Excel "inventario clickers". */
function ferPintarLlavero(i) {
  const LL = i.letrasLlavero;
  let h = "";
  if (LL) {
    const celdas = Object.entries(LL.letras || {}).map(([L, v]) => {
      if (v == null) return `<span class="inv-sin" title="Sin contar">${esc(L)} ?</span>`;
      const n = Object.values(v).reduce((a, b) => a + num(b), 0);
      const por = Object.entries(v).filter(([, k]) => k > 0).map(([c, k]) => `${c}: ${k}`).join("\n");
      return `<span class="${n ? "" : "inv-alerta"}" title="${esc(por || "No hay")}">${esc(L)} ${n}</span>`;
    }).join(" · ");
    h += `<p class="small"><b>Letras de llavero</b> (${(LL.combos || []).length} combinaciones de color):<br>${celdas}</p>`;
  }
  if (i.charms) {
    const lista = Object.entries(i.charms);
    const sin = lista.filter(([, n]) => n == null).length;
    h += `<p class="small"><b>Charms:</b> ${lista.filter(([, n]) => n != null).map(([k, n]) => `<span class="${n ? "" : "inv-alerta"}">${esc(k.replace(/-/g, " "))} ${n}</span>`).join(" · ") || ""}
      ${sin ? `<span class="inv-sin">${sin} sin contar</span>` : ""}</p>`;
  }
  return h;
}

function ferPintar() {
  if (!FER) return;
  const lista = ferVisibles();
  $("#fer-list").innerHTML = lista.length ? lista.map(ferTarjeta).join("")
    : `<p class="empty">${ferBusca || ferFiltro !== "todos" ? "Nada con ese filtro." : "No hay productos todavía."}</p>`;
  ferPintarInventario();
  ferPintarResumen();
}

function ferRepintarTarjeta(id) {
  const el = $(`#fer-list .fer-card[data-id="${CSS.escape(id)}"]`);
  const p = FER.catalogo.productos.find(x => x.id === id);
  if (!el || !p) return;
  el.querySelector(".fer-badges").innerHTML = ferBadges(p);
  el.querySelector(".item-name").textContent = p.nombre || "(sin nombre)";
  el.querySelector(".item-meta").textContent = p.categoria + (p.notas ? " · " + p.notas : "");
  ferPintarResumen();
}

/* ---------- Editar en la tarjeta ---------- */
function ferProd(id) { return FER.catalogo.productos.find(p => p.id === id); }
function ferPoner(id, cambio) {
  const i = FER.catalogo.productos.findIndex(p => p.id === id);
  if (i < 0) return;
  FER.catalogo.productos[i] = ferNorm({ ...FER.catalogo.productos[i], ...cambio });
}
const ferEntero = (v) => { const s = String(v).trim(); if (s === "") return null; const n = Math.round(Number(s)); return isNaN(n) || n < 0 ? null : n; };

function ferEditar(e) {
  const el = e.target, k = el.dataset?.k;
  const card = el.closest?.(".fer-card");
  if (!k || !card) return;
  const id = card.dataset.id;
  if (k === "foto") { if (e.type === "change" && el.files[0]) ferTomarFoto(id, el.files[0]); el.value = ""; return; }
  if (k === "precio") ferPoner(id, { precio: ferEntero(el.value) });
  else if (k === "hay") {
    const n = ferEntero(el.value);
    ferPoner(id, { hay: n });
    if (e.type === "change" && n == null) { el.disabled = true; card.querySelector('[data-k="nose"]').checked = true; }
  } else if (k === "nose") {
    const campo = card.querySelector('[data-k="hay"]');
    if (el.checked) { ferPoner(id, { hay: null }); campo.value = ""; campo.disabled = true; }
    else { ferPoner(id, { hay: 0 }); campo.disabled = false; campo.value = "0"; campo.focus(); campo.select?.(); }
  } else if (k === "nombre") ferPoner(id, { nombre: el.value.trim() || ferProd(id).nombre });
  else if (k === "categoria") ferPoner(id, { categoria: el.value });
  else if (k === "notas") ferPoner(id, { notas: el.value.trim() });
  else if (k === "bajoPedido") ferPoner(id, { bajoPedido: el.checked });
  else if (k === "hoja") ferPoner(id, { hoja: FeriaXLSX.clave(el.value) });
  ferRepintarTarjeta(id);
  ferGuardarLuego();
}

function ferClick(e) {
  const b = e.target.closest?.("[data-accion]");
  if (!b) return;
  const id = b.closest(".fer-card")?.dataset.id;
  const p = id && ferProd(id);
  if (!p) return;
  if (b.dataset.accion === "ocultar") {
    ferPoner(id, { oculto: !p.oculto });
    ferGuardar();
    const el = b.closest(".fer-card");
    el.outerHTML = ferTarjeta(ferProd(id));
    ferPintarResumen();
  }
  if (b.dataset.accion === "quitar") {
    if (!confirm(`¿Quitar “${p.nombre}”? Todavía no estaba en la feria.`)) return;
    FER.catalogo.productos = FER.catalogo.productos.filter(x => x.id !== id);
    delete FER.fotos[id];
    ferGuardar(); ferPintar();
  }
}

function ferAgregar() {
  mostrarHoja("➕ Agregar producto", `
    <label>Nombre (como lo ve el cliente)<input type="text" id="fer-n-nombre" maxlength="60" placeholder="Ej. Esfera con nombre"></label>
    <div class="grid2">
      <label>Precio $<input type="number" inputmode="numeric" min="0" id="fer-n-precio"></label>
      <label>Categoría<select id="fer-n-cat">${FER_CATEGORIAS.map(c => `<option>${c}</option>`).join("")}</select></label>
    </div>
    <p class="hint">La foto se la pones después con el botón 📷 de su tarjeta.</p>`,
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Cancelar</button>
     <button class="btn btn-primary" id="fer-n-ok">Agregar</button>`);
  $("#fer-n-nombre").focus();
  $("#fer-n-ok").addEventListener("click", () => {
    const nombre = $("#fer-n-nombre").value.trim();
    if (!nombre) return toast("Ponle nombre");
    const ids = new Set(FER.catalogo.productos.map(p => p.id));
    let id = slug(nombre), n = 2;
    while (ids.has(id)) id = `${slug(nombre)}-${n++}`;
    // Va al final, como los nuevos del Excel; el buscador lo deja a la vista.
    FER.catalogo.productos.push(ferNorm({
      id, hoja: FeriaXLSX.clave(nombre), nombre, categoria: $("#fer-n-cat").value,
      hay: null, precio: ferEntero($("#fer-n-precio").value), bajoPedido: false
    }));
    ferGuardar(); cerrarHoja();
    ferFiltro = "todos"; ferBusca = nombre; $("#fer-busca").value = nombre;
    $$("#fer-filtro .seg-btn").forEach(x => x.classList.toggle("active", x.dataset.f === "todos"));
    ferPintar(); window.scrollTo(0, $("#fer-list").offsetTop - 70);
    toast("Agregado. Ponle foto 📷");
  });
}

/* ==========================================================
   FOTO DESDE EL CELULAR
   Cuadrada 900×900, recortada al centro, derecha aunque el
   celular la haya guardado de lado (EXIF), en WebP.
   ========================================================== */
async function ferProcesarFoto(file) {
  let img, w, h;
  try {
    img = await createImageBitmap(file, { imageOrientation: "from-image" });
    w = img.width; h = img.height;
  } catch (e) {
    // Navegadores viejos: <img> ya respeta la orientación EXIF por sí solo.
    img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
    w = img.naturalWidth; h = img.naturalHeight;
  }
  const lado = Math.min(w, h), L = 900;
  const cv = document.createElement("canvas"); cv.width = cv.height = L;
  const cx = cv.getContext("2d");
  cx.imageSmoothingQuality = "high";
  cx.drawImage(img, (w - lado) / 2, (h - lado) / 2, lado, lado, 0, 0, L, L);
  img.close?.();
  const aBlob = (c, tipo, q) => new Promise(r => c.toBlob(r, tipo, q));
  let blob = await aBlob(cv, "image/webp", 0.82), ext = "webp";
  if (!blob || blob.type !== "image/webp") {
    // Sin WebP (Safari viejo): JPEG con fondo blanco donde había transparencia.
    const cj = document.createElement("canvas"); cj.width = cj.height = L;
    const x = cj.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, L, L); x.drawImage(cv, 0, 0);
    blob = await aBlob(cj, "image/jpeg", 0.85); ext = "jpg";
  }
  const dataURL = await new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = mal; fr.readAsDataURL(blob); });
  return { dataURL, ext, kb: Math.round(blob.size / 1024) };
}

async function ferTomarFoto(id, file) {
  const p = ferProd(id); if (!p) return;
  busy("Preparando la foto…");
  let f;
  try { f = await ferProcesarFoto(file); }
  catch (e) { console.error(e); unbusy(); return toast("No se pudo leer esa foto"); }
  unbusy();
  mostrarHoja(`📷 ${p.nombre}`, `
    <img src="${f.dataURL}" alt="" class="fer-previa">
    <p class="hint">Así se va a ver en la feria (cuadrada, ${f.kb} KB). Se sube cuando toques <b>Publicar en la feria</b>.</p>`,
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Otra</button>
     <button class="btn btn-primary" id="fer-foto-ok">Usar esta foto</button>`);
  $("#fer-foto-ok").addEventListener("click", () => {
    const archivo = `${slug(id)}-${Date.now()}.${f.ext}`;
    FER.fotos[id] = { archivo, dataURL: f.dataURL };
    ferPoner(id, { foto: "/feria-datos/fotos/" + archivo });
    ferGuardar(); cerrarHoja();
    const el = $(`#fer-list .fer-card[data-id="${CSS.escape(id)}"]`);
    if (el) el.outerHTML = ferTarjeta(ferProd(id));
    ferPintarResumen();
    toast("Foto lista · falta publicar");
  });
}

/* ==========================================================
   EXCEL DESDE EL CELULAR
   ========================================================== */
async function ferLeerExcel(file, hoja) {
  if (!/\.xlsx$/i.test(file.name) && !/spreadsheetml/.test(file.type))
    throw new Error("Ese archivo no es .xlsx. Si lo tienes en Numbers: Compartir → Exportar → Excel.");
  try { return await FeriaXLSX.leerHoja(await file.arrayBuffer(), hoja); }
  catch (e) { console.error(e); throw new Error("No pude abrir ese Excel. ¿Es el archivo correcto, en formato .xlsx?"); }
}

async function ferExcelPrecios(file) {
  busy("Leyendo el Excel de precios…");
  let res, avisos;
  try {
    const filas = await ferLeerExcel(file);
    const r = FeriaXLSX.leerPrecios(filas);
    avisos = r.avisos;
    if (!r.renglones.length) throw new Error("El Excel no trae productos en la columna A (desde la fila 2).");
    res = FeriaXLSX.aplicarPrecios(FER.catalogo, r.renglones);
    res.leidos = r.renglones.length;
  } catch (e) { unbusy(); return mostrarHoja("📗 Excel de precios", `<p class="alerta">${esc(e.message)}</p>`, `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>`); }
  unbusy();
  const ocultar = new Set();
  const lineaCambio = (c) => {
    const l = [];
    if (c.antes.precio !== c.despues.precio) l.push(`${ferPrecio(c.antes.precio)} → <b>${ferPrecio(c.despues.precio)}</b>`);
    if (c.antes.hay !== c.despues.hay) l.push(`hay ${ferHay(c.antes.hay)} → <b>${ferHay(c.despues.hay)}</b>`);
    return `<div class="mini"><span class="grow">${esc(c.nombre)}</span><span>${l.join(" · ")}</span></div>`;
  };
  mostrarHoja("📗 Excel de precios", `
    <p class="hint" style="margin-top:0">Leí <b>${res.leidos}</b> productos. Sólo cambia <b>precio</b> (y existencia si la columna C trae número): nombres, fotos, categorías y notas se quedan como están.</p>
    ${avisos.length ? `<div class="fer-aviso">${avisos.map(a => `<p>⚠️ ${esc(a)}</p>`).join("")}</div>` : ""}
    <h4 class="fer-h4">Cambian (${res.cambios.length})</h4>
    <div class="list-mini">${res.cambios.map(lineaCambio).join("") || `<p class="hint">Ningún precio cambia.</p>`}</div>
    ${res.nuevos.length ? `<h4 class="fer-h4">Nuevos (${res.nuevos.length})</h4>
      <p class="hint">Entran en “Otro” y sin foto. Después les pones foto y categoría.</p>
      <div class="list-mini">${res.nuevos.map(p => `<div class="mini"><span class="grow">${esc(p.nombre)}</span><b>${ferPrecio(p.precio)}</b></div>`).join("")}</div>` : ""}
    ${res.faltan.length ? `<h4 class="fer-h4">Ya no están en el Excel (${res.faltan.length})</h4>
      <p class="hint">No se borran. Si ya no los vas a vender, tócales <b>Ocultar</b>.</p>
      <div class="list-mini">${res.faltan.map(p => `<div class="mini"><span class="grow">${esc(p.nombre)}</span>
        <button class="btn btn-mini btn-ghost" data-ocultar="${esc(p.id)}">Ocultar</button></div>`).join("")}</div>` : ""}`,
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Cancelar</button>
     <button class="btn btn-primary" id="fer-precios-ok">Usar estos precios</button>`);
  $$("#sheet-body [data-ocultar]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.ocultar;
    if (ocultar.has(id)) { ocultar.delete(id); b.textContent = "Ocultar"; b.classList.remove("fer-on"); }
    else { ocultar.add(id); b.textContent = "✓ Se oculta"; b.classList.add("fer-on"); }
  }));
  $("#fer-precios-ok").addEventListener("click", () => {
    FER.catalogo = { ...res.catalogo, productos: res.catalogo.productos.map(p => ferNorm(ocultar.has(p.id) ? { ...p, oculto: true } : p)) };
    ferGuardar(); cerrarHoja(); ferPintar();
    toast("Listo. Revisa y toca Publicar");
  });
}

async function ferExcelClickers(file) {
  busy("Leyendo el Excel de clickers…");
  let r;
  try {
    const filas = await ferLeerExcel(file);
    const filasLC = await ferLeerExcel(file, "LETRAS CLICKER");
    r = FeriaXLSX.leerClickers(filas, FER.inventario || FER.base.inventario || { colores: [] }, filasLC);
    if (!r.inventario.colores.length) throw new Error(r.avisos.join(". ") || "No encontré colores en el Excel.");
  } catch (e) { unbusy(); return mostrarHoja("🔘 Excel de clickers", `<p class="alerta">${esc(e.message)}</p>`, `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>`); }
  unbusy();
  const inv = r.inventario;
  // Para el resumen, los colores nuevos llevan ya un tono sugerido.
  inv.colores.forEach(c => { if (!c.hex) c.hex = hexSugerido(c.nombre); });
  const cambios = ferCambiosInventario(inv, FER.inventario);
  mostrarHoja("🔘 Excel de clickers", `
    <p class="hint" style="margin-top:0">Conteo del <b>${esc(fechaBonita(inv.fecha) || inv.fecha || "—")}</b>:
      ${inv.colores.length} colores${inv.letrasClicker?.combos?.length ? `, letras de clicker en ${inv.letrasClicker.combos.length} combinaciones` : `, ${Object.keys(inv.letras.ninas).length} letras de niñas y ${Object.keys(inv.letras.ninos).length} de niños`}.</p>
    ${r.avisos.length ? `<div class="fer-aviso">${r.avisos.map(a => `<p>⚠️ ${esc(a)}</p>`).join("")}
      ${r.repetidas.length ? `<p>Mientras tanto se queda el primer número.</p>` : ""}</div>` : ""}
    ${r.nuevos.length ? `<h4 class="fer-h4">Colores nuevos: ¿de qué tono son?</h4>
      <div class="list-mini">${r.nuevos.map(n => `<div class="mini"><span class="grow">${esc(n)}</span>
        <input type="color" class="fer-hex" data-nuevo="${esc(n)}" value="${esc(inv.colores.find(c => c.nombre === n).hex)}" aria-label="Tono de ${esc(n)}"></div>`).join("")}</div>` : ""}
    <h4 class="fer-h4">Qué cambia (${cambios.length})</h4>
    <div class="list-mini">${cambios.map(l => `<div class="mini"><span class="grow">${esc(l)}</span></div>`).join("") || `<p class="hint">Todo igual que lo que ya tienes.</p>`}</div>`,
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Cancelar</button>
     <button class="btn btn-primary" id="fer-clickers-ok">Usar este inventario</button>`);
  $("#fer-clickers-ok").addEventListener("click", () => {
    $$("#sheet-body [data-nuevo]").forEach(el => { const c = inv.colores.find(x => x.nombre === el.dataset.nuevo); if (c) c.hex = el.value; });
    FER.inventario = inv;
    ferGuardar(); cerrarHoja(); ferPintar();
    toast("Listo. Revisa y toca Publicar");
  });
}

/* ==========================================================
   PUBLICAR
   ========================================================== */
async function ferEscribir(path, contenidoB64, mensaje, sha) {
  if (!FER_PERMITIDO.test(path)) throw new Error("Ruta no permitida: " + path);
  return ghEscribir(path, contenidoB64, mensaje, sha);
}

/* Lee lo último, le aplica lo mío y escribe. Si alguien publicó en medio
   (GitHub contesta 409/422 por el sha), vuelve a leer y reintenta una vez. */
async function ferEscribirJSON(path, construir, mensaje) {
  for (let intento = 1; ; intento++) {
    const { sha, datos } = await ferLeerGH(path);
    const nuevo = construir(datos);
    try {
      await ferEscribir(path, b64enc(JSON.stringify(nuevo, null, 1)), mensaje, sha);
      return nuevo;
    } catch (e) {
      if (intento < 2 && /GitHub (409|422)\b/.test(e.message)) continue;
      throw e;
    }
  }
}

/* Mezcla de tres: si Ale publicó desde su celular mientras yo editaba, sus
   cambios se quedan y encima van sólo los campos que yo moví. */
function ferMezclarCatalogo(remoto) {
  const mios = FER.catalogo.productos, base = FER.base.catalogo.productos;
  if (!remoto) return { ...FER.catalogo, fecha: ferHoy() };
  const porId = (l) => Object.fromEntries(l.map(p => [p.id, p]));
  const M = porId(mios), B = porId(base), R = porId(remoto.productos || []);
  const productos = (remoto.productos || []).map(r => {
    const m = M[r.id], b = B[r.id];
    if (!m) return r;                // nunca lo toqué (o lo agregaron en otro celular)
    if (!b) return m;
    const res = { ...r };
    new Set([...Object.keys(m), ...Object.keys(b)]).forEach(k => {
      if (!ferIgual(m[k], b[k])) { if (m[k] === undefined) delete res[k]; else res[k] = m[k]; }
    });
    return ferNorm(res);
  });
  mios.forEach(p => { if (!R[p.id] && !B[p.id]) productos.push(p); });
  return { ...remoto, fecha: ferHoy(), productos };
}

function ferRevisarYPublicar() {
  const c = ferCambios();
  if (!c.total) return toast("No hay nada nuevo que publicar");
  if (!ghOk()) {
    return mostrarHoja("🚀 Publicar en la feria", `
      <p>Para publicar, este celular tiene que estar conectado al sitio.</p>
      <p class="hint">Entra con tu código de 2 pasos, o pega el token en <b>Ajustes → Publicación en el sitio</b>.
        Tus cambios no se pierden: se quedan guardados aquí.</p>`,
      `<button class="btn btn-ghost" onclick="cerrarHoja()">Entendido</button>`);
  }
  mostrarHoja("🚀 Revisar antes de publicar", `
    ${c.productos.map(({ p, lineas }) => `
      <div class="mini fer-rev"><span class="grow"><b>${esc(p.nombre)}</b><br>
        <small>${lineas.map(esc).join("<br>")}</small></span></div>`).join("")}
    ${c.inventario.length ? `<h4 class="fer-h4">Clickers</h4>
      <div class="list-mini">${c.inventario.slice(0, 60).map(l => `<div class="mini"><span class="grow">${esc(l)}</span></div>`).join("")}
      ${c.inventario.length > 60 ? `<p class="hint">…y ${c.inventario.length - 60} más.</p>` : ""}</div>` : ""}
    <p class="hint">Sólo se escriben los archivos de la feria${c.fotos ? ` y ${c.fotos} foto${c.fotos === 1 ? "" : "s"}` : ""}. La tienda normal no se toca.</p>`,
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Volver</button>
     <button class="btn btn-primary" id="fer-pub-ok">🚀 Publicar</button>`);
  $("#fer-pub-ok").addEventListener("click", ferPublicar);
}

async function ferPublicar() {
  cerrarHoja();
  const quien = yo();
  try {
    // 1) Fotos primero: así el catálogo nunca apunta a una foto que no existe.
    const pendientes = Object.entries(FER.fotos || {});
    for (let i = 0; i < pendientes.length; i++) {
      const [id, f] = pendientes[i];
      busy(`Subiendo foto ${i + 1} de ${pendientes.length}…`);
      await ferEscribir(`feria-datos/fotos/${f.archivo}`, f.dataURL.split(",")[1],
        `Feria: foto de ${ferProd(id)?.nombre || id} (${quien})`);
      ferRecienSubidas["/feria-datos/fotos/" + f.archivo] = f.dataURL;
      delete FER.fotos[id];
      ferGuardar();   // si se cae a la mitad, ésta ya no se vuelve a subir
    }
    // 2) Catálogo
    if (!ferIgual(FER.catalogo, FER.base.catalogo)) {
      busy("Publicando precios y productos…");
      const pub = await ferEscribirJSON(FER_CAT, (remoto) => ferSellar(remoto, ferMezclarCatalogo(remoto)), `Feria: catálogo (${quien})`);
      FER.base.catalogo = ferClon(pub); FER.catalogo = ferClon(pub);
      ferGuardar();
    }
    // 3) Clickers (el Excel es el conteo completo: va tal cual, con los símbolos que haya allá)
    if (FER.inventario && !ferIgual(FER.inventario, FER.base.inventario)) {
      busy("Publicando el inventario de clickers…");
      const mio = FER.inventario;
      const pub = await ferEscribirJSON(FER_INV, (remoto) =>
        ferSellar(remoto, (remoto && "simbolos" in remoto) ? { ...mio, simbolos: remoto.simbolos } : mio),
        `Feria: inventario de clickers (${quien})`);
      FER.base.inventario = ferClon(pub); FER.inventario = ferClon(pub);
    }
    localStorage.removeItem(FERIA_LS);
    unbusy(); ferPintar();
    mostrarHoja("✅ Publicado", `
      <p style="font-size:19px"><b>Listo, en 1–2 minutos se ve en la feria.</b></p>
      <p class="hint">Es lo que tarda GitHub en actualizar el sitio. Si la pantalla del stand ya estaba abierta, recárgala.</p>`,
      `<button class="btn btn-primary" onclick="cerrarHoja()">OK</button>`);
  } catch (e) {
    console.error(e); unbusy(); ferGuardar(); ferPintar();
    mostrarHoja("❌ No se pudo publicar", `
      <p>${esc(e.message)}</p>
      <p class="hint">Tus cambios siguen guardados en este celular. Revisa el internet y vuelve a tocar <b>Publicar</b>.</p>`,
      `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>`);
  }
}

/* ==========================================================
   CONEXIONES
   ========================================================== */
(function ferConectar() {
  const lista = $("#fer-list");
  if (!lista) return;
  lista.addEventListener("input", (e) => { if (e.target.type !== "file" && e.target.type !== "checkbox") ferEditar(e); });
  lista.addEventListener("change", ferEditar);
  lista.addEventListener("click", ferClick);
  $("#fer-busca").addEventListener("input", (e) => { ferBusca = e.target.value; ferPintar(); });
  $$("#fer-filtro .seg-btn").forEach(b => b.addEventListener("click", () => {
    ferFiltro = b.dataset.f;
    $$("#fer-filtro .seg-btn").forEach(x => x.classList.toggle("active", x === b));
    ferPintar();
  }));
  $("#fer-agregar").addEventListener("click", ferAgregar);
  $("#fer-traer").addEventListener("click", () => {
    if (ferCambios().total && !confirm("Tienes cambios sin publicar. Si traes lo último, se borran. ¿Seguir?")) return;
    ferCargar(true);
  });
  ["#fer-publicar", "#fer-publicar2"].forEach(s => $(s).addEventListener("click", ferRevisarYPublicar));
  $("#fer-xls-precios").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f && FER) ferExcelPrecios(f); });
  $("#fer-xls-clickers").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f && FER) ferExcelClickers(f); });
  $("#fer-clickers").addEventListener("change", (e) => {
    const n = e.target.dataset?.color;
    if (!n || !FER.inventario) return;
    const c = FER.inventario.colores.find(x => x.nombre === n);
    if (c) { c.hex = e.target.value; ferGuardar(); ferPintarResumen(); }
  });
})();


/* ==========================================================
   DESDE EL ESTUDIO: una foto o un video hecho con IA va directo
   a un producto de la feria.
   · La foto se recorta cuadrada igual que las del celular y se
     sube al tocar Publicar.
   · El video pesa demasiado para guardarlo en el celular: se sube
     a feria-datos/videos/ en ese momento, y el producto apunta a él
     en cuanto se publique.
   ========================================================== */
async function ferDesdeEstudio(tipo, url) {
  let blob;
  try {
    busy(tipo === "video" ? "Bajando el video…" : "Preparando la foto…");
    blob = await (await fetch(url)).blob();
  } catch (e) {
    unbusy();
    return mostrarHoja("No pude traer el archivo", `
      <p class="hint">El servicio no deja bajarlo directo desde aquí. Toca <b>💾 Guardar</b>
        y luego súbelo desde la tarjeta del producto en <b>Feria</b>.</p>`,
      `<button class="btn btn-primary" onclick="cerrarHoja()">Entendido</button>`);
  }
  if (tipo === "video") {
    if (!ghOk()) { unbusy(); return toast("Conecta el sitio primero (entra con tu código de 2 pasos)"); }
    if (blob.size > 40e6) { unbusy(); return toast("El video pesa más de 40 MB: hazlo más corto"); }
  }
  if (!FER) { busy("Abriendo el catálogo de la feria…"); await ferCargar(false); }
  unbusy();
  if (!FER) return toast("No pude abrir el catálogo de la feria");

  let foto = null;
  if (tipo === "foto") {
    try { foto = await ferProcesarFoto(new File([blob], "estudio", { type: blob.type || "image/png" })); }
    catch (e) { return toast("No se pudo leer esa imagen"); }
  }
  const muestra = foto ? `<img src="${foto.dataURL}" alt="" class="fer-previa">`
    : `<video src="${URL.createObjectURL(blob)}" class="fer-previa" autoplay muted loop playsinline></video>`;
  mostrarHoja(tipo === "video" ? "¿A qué producto va el video?" : "¿A qué producto va la foto?", `
    ${muestra}
    <input type="search" id="fer-dest-busca" placeholder="Buscar producto…" autocomplete="off" style="margin:14px 0 10px">
    <div class="list-mini" id="fer-dest-lista"></div>`);
  const pintar = (q) => {
    const n = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const lista = FER.catalogo.productos.filter(p => !q || n(p.nombre).includes(n(q))).slice(0, 40);
    $("#fer-dest-lista").innerHTML = lista.map(p => `
      <button class="mini" data-dest="${esc(p.id)}" style="border:none;width:100%;text-align:left;cursor:pointer;font:inherit">
        <span class="grow"><b>${esc(p.nombre)}</b><small>${esc(p.categoria || "")}${p.foto ? " · ya tiene foto" : ""}${p.video ? " · ya tiene video" : ""}</small></span>
      </button>`).join("") || `<p class="hint">No hay productos con ese nombre.</p>`;
  };
  pintar("");
  $("#fer-dest-busca").addEventListener("input", e => pintar(e.target.value));
  $("#fer-dest-lista").addEventListener("click", async e => {
    const b = e.target.closest("[data-dest]"); if (!b) return;
    const id = b.dataset.dest, p = ferProd(id); if (!p) return;
    cerrarHoja();
    if (foto) {
      const archivo = `${slug(id)}-${Date.now()}.${foto.ext}`;
      FER.fotos[id] = { archivo, dataURL: foto.dataURL };
      ferPoner(id, { foto: "/feria-datos/fotos/" + archivo });
    } else {
      try {
        busy("Subiendo el video…");
        const datos = await new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = mal; fr.readAsDataURL(blob); });
        const archivo = `${slug(id)}-${Date.now()}.mp4`;
        await ferEscribir(`feria-datos/videos/${archivo}`, String(datos).split(",")[1], `Feria: video de ${p.nombre} (${yo()})`);
        ferPoner(id, { video: "/feria-datos/videos/" + archivo });
        unbusy();
      } catch (err) { unbusy(); return toast("No se pudo subir el video: " + err.message); }
    }
    ferGuardar(); ferPintar();
    irA("feria");
    toast((foto ? "Foto" : "Video") + ` lista para ${p.nombre} · falta publicar`);
  });
}
