/* ==========================================================
   MILO'S 3D — ✨ Estudio
   ----------------------------------------------------------
   Herramientas que usan servicios de fuera, siempre a través de
   NUESTRO servicio (milos3d-pagos): las llaves de ChatGPT,
   Higgsfield y Tripo viven allá como secretos, nunca aquí.
   El servicio solo atiende al panel ya abierto con el código de
   2 pasos (manda el token que él mismo entregó).

     🧮 Cotizar   STL/3MF/OBJ → la Mac de la casa lo lamina con
                  Snapmaker Orca → gramos, tiempo y precio con la
                  regla de la casa ($1 por gramo + $5 por hora).
     📸 Foto      foto del celular → foto de catálogo (ChatGPT).
     🎬 Video     foto → video corto o imagen (Higgsfield).
     🧊 3D        foto o texto → modelo (Tripo) → STL/3MF → cotizar.
   Depende de admin.js (cargado antes).
   ========================================================== */
const ES_REGLA = { gramo: 1, hora: 5 };   // la regla de Emilio; no se toca desde aquí
const ES_FOTOS = { foto: [], video: [], tripo: [] };
let ES_SALUD = null;

/* ---------- Conexión con el servicio ---------- */
async function esPedir(ruta, { cuerpo, crudo, metodo } = {}) {
  const base = pagosBase();
  if (!base) throw new Error("Falta la dirección del servicio (Ajustes → Cobros con tarjeta).");
  if (!SECRETOS.ghToken) throw new Error("Abre el panel con tu código de 2 pasos para usar el estudio.");
  const h = { "X-Panel-Token": SECRETOS.ghToken };
  if (cuerpo) h["Content-Type"] = "application/json";
  if (crudo) h["Content-Type"] = "application/octet-stream";
  const r = await fetch(base + "/ia/" + ruta, {
    method: metodo || (cuerpo || crudo ? "POST" : "GET"), headers: h,
    body: crudo || (cuerpo ? JSON.stringify(cuerpo) : undefined)
  });
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    throw new Error(d.error || `El servicio respondió ${r.status}`);
  }
  return r;
}
const esJSON = async (ruta, op) => (await esPedir(ruta, op)).json();
const esDormir = (ms) => new Promise(r => setTimeout(r, ms));
const esTiempo = (s) => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
const esPrecio = (g, s) => Math.ceil(g * ES_REGLA.gramo + (s / 3600) * ES_REGLA.hora);
const esHace = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "ahorita" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };

/* ---------- Al abrir la pestaña ---------- */
async function estudioAbrir() {
  esPintarFotos();
  const caja = $("#es-salud");
  try {
    ES_SALUD = await esJSON("salud");
    const s = ES_SALUD, u = s.uso || {};
    const casa = s.casa ? (Date.now() - new Date(s.casa.visto) < 15 * 60000
      ? `<span class="m ok">●</span> Mac de la casa lista (${esc(esHace(s.casa.visto))})`
      : `<span class="m off">●</span> La Mac de la casa no se ha reportado desde ${esc(esHace(s.casa.visto))}: lo que mandes espera en la cola`)
      : `<span class="m off">●</span> El laminador de la casa no está instalado (taller/instalar-laminador.sh)`;
    const sv = (ok, n, k) => `<span class="m ${ok ? "ok" : "off"}">●</span> ${n}${ok ? ` <small>${u[k] || 0}/${u.tope} hoy</small>` : ` <small>falta la llave</small>`}`;
    caja.innerHTML = `<div class="es-salud">${casa}</div>
      <div class="es-salud">${sv(s.openai, "ChatGPT", "openai")} · ${sv(s.higgsfield, "Higgsfield", "higgsfield")} · ${sv(s.tripo, "Tripo", "tripo")}</div>`;
  } catch (e) {
    caja.innerHTML = `<p class="hint">⚠️ ${esc(e.message)}</p>`;
  }
  esHistorial();
}

/* ==========================================================
   🧮 COTIZAR (laminador)
   ========================================================== */
function esOpciones() {
  return {
    material: $("#es-material").value,
    calidad: $("#es-calidad .seg-btn.active")?.dataset.c || "normal",
    relleno: $("#es-relleno").value || 15,
    soportes: $("#es-soportes").checked ? 1 : "",
    piezas: $("#es-piezas").value || 1,
    tamano: $("#es-tamano").value || ""
  };
}

async function esLaminarArchivo(file) {
  if (!file) return;
  if (!/\.(stl|3mf|obj)$/i.test(file.name)) return toast("Sube un .stl, .3mf u .obj");
  if (file.size > 24 * 1024 * 1024) return toast("Pesa más de 24 MB");
  const op = esOpciones();
  const q = new URLSearchParams({ nombre: file.name, ...Object.fromEntries(Object.entries(op).filter(([, v]) => v !== "")) });
  busy("Subiendo la pieza…");
  try {
    const { id } = await esJSON("laminar?" + q, { crudo: await file.arrayBuffer() });
    unbusy();
    esSeguirLaminado(id);
  } catch (e) { unbusy(); toast(e.message); }
}

async function esSeguirLaminado(id) {
  const caja = $("#es-lam-res");
  caja.hidden = false;
  const fin = Date.now() + 20 * 60000;
  let avisado = false;
  while (Date.now() < fin) {
    let t;
    try { t = await esJSON("laminar/estado?id=" + encodeURIComponent(id)); }
    catch (e) { caja.innerHTML = `<p class="hint">⚠️ ${esc(e.message)}</p>`; return; }
    if (t.estado === "listo" || t.estado === "error") { caja.innerHTML = esTarjetaLam(t); esHistorial(); return; }
    const casaViva = ES_SALUD?.casa && Date.now() - new Date(ES_SALUD.casa.visto) < 15 * 60000;
    caja.innerHTML = `<div class="es-espera"><div class="spinner"></div><div><b>${esc(t.nombre)}</b><br>
      ${t.estado === "laminando" ? "Laminando en la Mac de la casa…" : casaViva ? "En la cola, la Mac lo toma en segundos…" : "En la cola. La Mac de la casa no está encendida: se lamina en cuanto la prendas."}</div></div>`;
    if (!casaViva && !avisado) { avisado = true; }
    await esDormir(3000);
  }
}

function esTarjetaLam(t) {
  if (t.estado === "error") return `<div class="es-res"><b>${esc(t.nombre)}</b><p class="hint">⚠️ No se pudo laminar: ${esc(t.detalle || "error")}</p></div>`;
  const r = t.resultado || {};
  const precio = esPrecio(r.gramos, r.segundos);
  const piezas = Number(t.opciones?.piezas) || 1;
  const objs = (r.objetos || []);
  return `<div class="es-res">
    <b>${esc(t.nombre)}</b>
    <div class="es-num"><div><small>Filamento</small><b>${(r.gramos || 0).toFixed(1)} g</b></div>
      <div><small>Tiempo</small><b>${esTiempo(r.segundos)}</b></div>
      <div><small>Con tu regla</small><b>${money(precio)}</b></div></div>
    ${piezas > 1 ? `<p class="hint">Son ${piezas} piezas: ${money(precio / piezas)} cada una.</p>` : ""}
    ${objs.length > 1 || objs.some(o => o.error) ? `<div class="es-objs">${objs.map(o => `<div><span>${esc(o.nombre)}</span>${o.error
      ? `<em>⚠️ ${esc(o.error)}</em>` : `<em>${o.gramos.toFixed(1)} g · ${esTiempo(o.segundos)}${o.medidas ? ` · ${o.medidas.map(v => Math.round(v)).join("×")} mm` : ""}</em>`}</div>`).join("")}</div>`
      : objs[0]?.medidas ? `<p class="hint">Medidas: ${objs[0].medidas.map(v => Math.round(v)).join(" × ")} mm</p>` : ""}
    <p class="hint">${esc(r.perfil || "")}</p>
    <button class="btn btn-primary btn-block" data-es-usar='${esc(JSON.stringify({ g: r.gramos, s: r.segundos, n: t.nombre, p: piezas }))}'>➕ Hacer cotización con esto</button>
  </div>`;
}

/* Pasa gramos y tiempo a la pestaña Nuevo (ahí se arma la cotización completa) */
function esUsarEnNuevo(d) {
  const h = Math.floor(d.s / 3600), m = Math.round((d.s % 3600) / 60);
  const pon = (sel, v) => { const el = $(sel); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); } };
  irA("nuevo");
  if (window.irPaso) irPaso(4);   // directo al precio
  pon("#f-gramos", Math.round(d.g * 10) / 10);
  pon("#f-horas", m === 60 ? h + 1 : h);
  pon("#f-min", m === 60 ? 0 : m);
  pon("#f-piezas", d.p || 1);
  const nom = $("#f-nombre");
  if (nom && !nom.value) pon("#f-nombre", d.n.replace(/\.(stl|3mf|obj)$/i, "").replace(/[_-]+/g, " ").trim());
  toast("Listo: gramos y tiempo del laminador");
}

async function esHistorial() {
  const caja = $("#es-historial");
  try {
    const { trabajos } = await esJSON("laminar/lista");
    const listos = trabajos.filter(t => t.estado === "listo").slice(0, 8);
    caja.innerHTML = listos.length ? `<h4 class="es-sub">Últimas cotizaciones</h4>` + listos.map(t => {
      const r = t.resultado || {};
      return `<button class="es-hist" data-es-usar='${esc(JSON.stringify({ g: r.gramos, s: r.segundos, n: t.nombre, p: Number(t.opciones?.piezas) || 1 }))}'>
        <span>${esc(t.nombre)}<small>${esc(t.opciones?.material || "")} · ${esc(esHace(t.creado))}</small></span>
        <em>${(r.gramos || 0).toFixed(0)} g · ${esTiempo(r.segundos)}<b>${money(esPrecio(r.gramos, r.segundos))}</b></em></button>`;
    }).join("") : "";
  } catch { caja.innerHTML = ""; }
}

/* ==========================================================
   Fotos que se mandan a ChatGPT / Higgsfield / Tripo
   ========================================================== */
async function esAgregarFotos(donde, files, max) {
  for (const f of [...files]) {
    if (ES_FOTOS[donde].length >= max) break;
    try { ES_FOTOS[donde].push(await comprimirImagen(f, 1536, 0.9)); } catch { toast("No pude leer una foto"); }
  }
  esPintarFotos();
}
function esPintarFotos() {
  for (const d of Object.keys(ES_FOTOS)) {
    const caja = $(`#es-${d}-fotos`);
    if (!caja) continue;
    const lados = ["frente", "izquierda", "atrás", "derecha"];
    caja.innerHTML = ES_FOTOS[d].map((u, i) => `<div class="es-mini"><img src="${u}" alt="">${d === "tripo" && ES_FOTOS.tripo.length > 1 ? `<small>${lados[i]}</small>` : ""}<button data-es-quitar="${d}:${i}" aria-label="Quitar">✕</button></div>`).join("");
  }
}

function esTarjetaImagen(url, nombre) {
  return `<div class="es-res"><img class="es-img" src="${esc(url)}" alt="">
    <div class="row es-acciones">
      <button class="btn btn-ghost grow" data-es-guardar="${esc(url)}" data-nombre="${esc(nombre)}">💾 Guardar</button>
      <button class="btn btn-ghost grow" data-es-mandar="video" data-url="${esc(url)}">🎬 Video</button>
      <button class="btn btn-ghost grow" data-es-mandar="tripo" data-url="${esc(url)}">🧊 3D</button>
    </div>
    <button class="btn btn-primary btn-block" data-es-feria="foto" data-url="${esc(url)}">🎄 Poner en un producto de la feria</button></div>`;
}

async function esGuardar(url, nombre) {
  try {
    const blob = await (await fetch(url)).blob();
    const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg").replace("quicktime", "mov");
    const archivo = new File([blob], `${nombre || "milos3d"}.${ext}`, { type: blob.type });
    if (navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo] }); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = archivo.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) {
    if (e.name === "AbortError") return;
    if (/^https?:/.test(url)) window.open(url, "_blank");   // video de otro sitio: se abre y se guarda desde ahí
    else toast("No se pudo guardar: " + e.message);
  }
}

/* ==========================================================
   📸 FOTO DE ESTUDIO (ChatGPT)
   ========================================================== */
const ES_ESTILOS = {
  catalogo: { t: "Fondo blanco de catálogo", p: "Professional e-commerce product photo of the EXACT 3D-printed object(s) in the image. Keep shape, colors, text, proportions, layer lines and every detail unchanged. Replace ONLY the background with seamless pure white, soft even studio lighting, a subtle natural shadow under the object, centered, square framing." },
  gris: { t: "Estudio gris suave", p: "Studio product photo of the EXACT 3D-printed object(s) in the image. Keep shape, colors, text, proportions and every detail unchanged. Replace ONLY the background with a seamless soft-gray sweep, softbox lighting, gentle shadow, centered." },
  navidad: { t: "Escena navideña", p: "Product photo of the EXACT 3D-printed object(s) in the image, unchanged in shape, colors and details, placed on a cozy wooden table with soft warm Christmas bokeh lights and a few pine branches in the background, shallow depth of field. The object stays the hero, sharp and centered." },
  recorte: { t: "Sin fondo (PNG)", p: "Cut out the EXACT 3D-printed object(s) from the image on a fully transparent background. Keep shape, colors, text and every detail unchanged. Clean edges, no shadow.", fondo: "transparent" },
  libre: { t: "Lo que yo escriba", p: "", libre: true }
};

async function esFoto() {
  const est = ES_ESTILOS[$("#es-foto-estilo").value];
  const extra = $("#es-foto-extra").value.trim();
  const prompt = [est.p, extra].filter(Boolean).join(" ");
  if (!prompt) return toast("Escribe qué quieres");
  if (!ES_FOTOS.foto.length && !est.libre) return toast("Toma o elige una foto");
  const caja = $("#es-foto-res");
  caja.hidden = false;
  caja.innerHTML = `<div class="es-espera"><div class="spinner"></div><div>ChatGPT está haciendo la foto… (hasta 2 minutos)</div></div>`;
  try {
    const d = await esJSON("imagen", { cuerpo: { prompt, imagenes: ES_FOTOS.foto, tamano: $("#es-foto-tam").value, calidad: "high", fondo: est.fondo || "opaque", libre: !!est.libre } });
    caja.innerHTML = esTarjetaImagen(d.imagen, "milos3d-foto");
  } catch (e) { caja.innerHTML = `<p class="hint">⚠️ ${esc(e.message)}</p>`; }
}

/* ==========================================================
   🎬 HIGGSFIELD
   ========================================================== */
const ES_HIGGS = {
  kling: { t: "Video 5 s · Kling 2.5 Turbo", modelo: "kling-video/v2.5-turbo/pro/image-to-video", cuerpo: { duration: 5 }, foto: "image_url" },
  hailuo: { t: "Video 6 s · Hailuo 2.3", modelo: "minimax/hailuo-2.3/standard/image-to-video", cuerpo: { duration: 6 }, foto: "image_url" },
  soul: { t: "Imagen · Soul V2 (solo texto)", modelo: "higgsfield-ai/soul/v2/standard", cuerpo: {}, foto: null },
  otro: { t: "Otro modelo (avanzado)", modelo: "", cuerpo: {}, foto: "image_url" }
};
const ES_VIDEO_PROMPT = "Slow smooth 360-degree turntable rotation of this exact 3D-printed product on a clean studio surface, soft lighting, the object keeps its exact shape, colors and details, no added text, no hands.";

async function esVideo() {
  const k = $("#es-video-modelo").value, m = ES_HIGGS[k];
  let modelo = m.modelo, cuerpo = { ...m.cuerpo };
  if (k === "otro") {
    modelo = $("#es-video-ruta").value.trim();
    try { cuerpo = JSON.parse($("#es-video-json").value || "{}"); } catch { return toast("El JSON extra no es válido"); }
  }
  cuerpo.prompt = $("#es-video-prompt").value.trim() || ES_VIDEO_PROMPT;
  if (m.foto && !ES_FOTOS.video.length && k !== "otro") return toast("Pon la foto de la pieza");
  const caja = $("#es-video-res");
  caja.hidden = false;
  caja.innerHTML = `<div class="es-espera"><div class="spinner"></div><div>Mandando a Higgsfield…</div></div>`;
  try {
    const { id } = await esJSON("higgsfield", { cuerpo: { modelo, cuerpo, imagenes: m.foto ? ES_FOTOS.video : [], campoImagenes: m.foto || "image_url" } });
    const fin = Date.now() + 15 * 60000;
    while (Date.now() < fin) {
      const d = await esJSON("higgsfield/estado?id=" + encodeURIComponent(id));
      if (d.estado === "completed") {
        caja.innerHTML = d.video
          ? `<div class="es-res"><video class="es-img" src="${esc(d.video)}" controls playsinline loop autoplay muted></video>
              <button class="btn btn-ghost btn-block" data-es-guardar="${esc(d.video)}" data-nombre="milos3d-video">💾 Guardar video</button>
              <button class="btn btn-primary btn-block" data-es-feria="video" data-url="${esc(d.video)}">🎄 Poner en un producto de la feria</button>
              <p class="hint">Higgsfield lo borra en 7 días: guárdalo.</p></div>`
          : d.imagenes.map(u => esTarjetaImagen(u, "milos3d-higgsfield")).join("");
        return;
      }
      if (["failed", "nsfw", "canceled"].includes(d.estado)) {
        caja.innerHTML = `<p class="hint">⚠️ Higgsfield: ${esc(d.estado === "nsfw" ? "lo rechazó por contenido" : d.estado === "failed" ? "falló (no se cobra)" : "cancelado")}</p>`;
        return;
      }
      caja.innerHTML = `<div class="es-espera"><div class="spinner"></div><div>Higgsfield: ${d.estado === "queued" ? "en fila" : "trabajando"}… (los videos tardan 1–5 min)</div></div>`;
      await esDormir(5000);
    }
    caja.innerHTML = `<p class="hint">Sigue en proceso. Vuelve a intentar en un rato.</p>`;
  } catch (e) { caja.innerHTML = `<p class="hint">⚠️ ${esc(e.message)}</p>`; }
}

/* ==========================================================
   🧊 TRIPO (foto/texto → modelo → STL/3MF → cotizar)
   ========================================================== */
async function esTripo() {
  const prompt = $("#es-tripo-texto").value.trim();
  if (!ES_FOTOS.tripo.length && !prompt) return toast("Pon una foto o describe la pieza");
  const caja = $("#es-tripo-res");
  caja.hidden = false;
  caja.innerHTML = `<div class="es-espera"><div class="spinner"></div><div>Mandando a Tripo…</div></div>`;
  try {
    const { id } = await esJSON("tripo", { cuerpo: { imagenes: ES_FOTOS.tripo, prompt, textura: $("#es-tripo-textura").checked, detalle: $("#es-tripo-detalle").checked } });
    const t = await esEsperarTripo(id, caja, "Haciendo el modelo 3D");
    if (!t) return;
    caja.innerHTML = `<div class="es-res">
      ${t.vista ? `<img class="es-img" src="${esc(t.vista)}" alt="Vista del modelo">` : ""}
      <p class="hint">Revisa que no salga deformado. Para imprimir se pasa a STL (plano por abajo).</p>
      <label>Tamaño para cotizar (mm, lado más largo)<input type="number" id="es-tripo-mm" inputmode="numeric" min="5" max="260" value="60"></label>
      <div class="row es-acciones">
        <button class="btn btn-primary grow" data-es-tripo="cotizar" data-id="${esc(id)}">🧮 Cotizar</button>
        <button class="btn btn-ghost grow" data-es-tripo="STL" data-id="${esc(id)}">⬇️ STL</button>
        <button class="btn btn-ghost grow" data-es-tripo="3MF" data-id="${esc(id)}">⬇️ 3MF</button>
      </div><div id="es-tripo-paso"></div></div>`;
  } catch (e) { caja.innerHTML = `<p class="hint">⚠️ ${esc(e.message)}</p>`; }
}

async function esEsperarTripo(id, caja, que) {
  const fin = Date.now() + 10 * 60000;
  while (Date.now() < fin) {
    const t = await esJSON("tripo/estado?id=" + encodeURIComponent(id));
    if (t.estado === "success") return t;
    if (["failed", "cancelled", "banned", "expired"].includes(t.estado)) { caja.innerHTML = `<p class="hint">⚠️ Tripo: ${esc(t.estado)}</p>`; return null; }
    caja.innerHTML = `<div class="es-espera"><div class="spinner"></div><div>${que}… ${t.progreso != null ? Math.round(t.progreso) + "%" : ""}</div></div>`;
    await esDormir(2500);
  }
  caja.innerHTML = `<p class="hint">Tripo está tardando. Intenta de nuevo en un rato.</p>`;
  return null;
}

const esConvertidos = {};   // id del modelo → { STL: idConversion, 3MF: … }
async function esTripoAccion(accion, id) {
  const paso = $("#es-tripo-paso");
  try {
    const formato = accion === "3MF" ? "3MF" : "STL";
    let conv = esConvertidos[id]?.[formato];
    if (!conv) {
      const d = await esJSON("tripo/convertir", { cuerpo: { id, formato } });
      if (!await esEsperarTripo(d.id, paso, `Pasando a ${formato}`)) return;
      conv = d.id;
      esConvertidos[id] = { ...esConvertidos[id], [formato]: conv };
      paso.innerHTML = "";
    }
    if (accion === "cotizar") {
      const mm = Number($("#es-tripo-mm").value) || 60;
      const { id: lam } = await esJSON("laminar/tripo", { cuerpo: { id: conv, nombre: "modelo-tripo-" + mm + "mm", opciones: { ...esOpciones(), tamano: mm } } });
      $("#es-lam-res").scrollIntoView({ behavior: "smooth", block: "center" });
      esSeguirLaminado(lam);
      return;
    }
    busy("Bajando el modelo…");
    const r = await esPedir(`tripo/bajar?id=${encodeURIComponent(conv)}&nombre=milos3d-modelo`);
    const blob = await r.blob();
    unbusy();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `milos3d-modelo.${formato.toLowerCase()}`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { unbusy(); paso.innerHTML = `<p class="hint">⚠️ ${esc(e.message)}</p>`; }
}

/* ==========================================================
   Eventos
   ========================================================== */
(function esConectar() {
  const v = $("#view-estudio");
  if (!v) return;
  $("#es-modelo").addEventListener("change", e => { esLaminarArchivo(e.target.files[0]); e.target.value = ""; });
  $("#es-calidad").addEventListener("click", e => {
    const b = e.target.closest(".seg-btn"); if (!b) return;
    $$("#es-calidad .seg-btn").forEach(x => x.classList.toggle("active", x === b));
  });
  for (const d of ["foto", "video", "tripo"]) {
    $(`#es-${d}-in`).addEventListener("change", e => { esAgregarFotos(d, e.target.files, d === "foto" ? 4 : d === "tripo" ? 4 : 1); e.target.value = ""; });
  }
  $("#es-foto-estilo").innerHTML = Object.entries(ES_ESTILOS).map(([k, s]) => `<option value="${k}">${s.t}</option>`).join("");
  $("#es-video-modelo").innerHTML = Object.entries(ES_HIGGS).map(([k, s]) => `<option value="${k}">${s.t}</option>`).join("");
  $("#es-video-modelo").addEventListener("change", e => { $("#es-video-avanzado").hidden = e.target.value !== "otro"; });
  $("#es-video-prompt").placeholder = "Si lo dejas vacío: la pieza girando despacio en un estudio.";
  $("#es-foto-go").addEventListener("click", esFoto);
  $("#es-video-go").addEventListener("click", esVideo);
  $("#es-tripo-go").addEventListener("click", esTripo);
  v.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.esUsar) esUsarEnNuevo(JSON.parse(b.dataset.esUsar));
    else if (b.dataset.esQuitar) { const [d, i] = b.dataset.esQuitar.split(":"); ES_FOTOS[d].splice(+i, 1); esPintarFotos(); }
    else if (b.dataset.esGuardar) esGuardar(b.dataset.esGuardar, b.dataset.nombre);
    else if (b.dataset.esFeria) ferDesdeEstudio(b.dataset.esFeria, b.dataset.url);   // feria.js
    else if (b.dataset.esMandar) {
      const d = b.dataset.esMandar;
      ES_FOTOS[d] = d === "video" ? [b.dataset.url] : [...ES_FOTOS[d], b.dataset.url].slice(-4);
      esPintarFotos();
      $(`#es-${d}-card`).scrollIntoView({ behavior: "smooth", block: "start" });
      toast(d === "video" ? "Foto lista para el video" : "Foto lista para el modelo 3D");
    } else if (b.dataset.esTripo) esTripoAccion(b.dataset.esTripo, b.dataset.id);
  });
})();
