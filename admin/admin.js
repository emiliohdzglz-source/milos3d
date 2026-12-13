/* ==========================================================
   MILO'S 3D — Panel de administración
   Sin servidor: guarda en el celular y publica a GitHub Pages.
   ========================================================== */

/* ---------- Constantes ---------- */
const LS_KEY = "milos3d_admin_v1";
const PALETA = [
  "#4a7c3a", "#f2d33c", "#8aa84f", "#4a90d9", "#d93025", "#f2f2f2",
  "#7fd8c8", "#e91e78", "#f7a8c4", "#8e6bc8", "#b9a6e0", "#ff7a2f",
  "#1b1b1b", "#c0c8d8", "#4cc9ff"
];

/* ==========================================================
   QUIÉNES PUEDEN USAR EL PANEL
   ----------------------------------------------------------
   Lista cerrada: nadie más se puede dar de alta. La copia que
   manda está en el servicio (pagos/worker.js): aunque alguien
   editara este archivo en su navegador, el token de GitHub no
   sale del Worker si el nombre no está en la lista de allá.
   Ésta de aquí evita el alta por error y mantiene honestas las
   firmas de "quién hizo qué".
   Para cambiarla hay que editar el código y volver a publicar.
   ========================================================== */
const ADMINS = ["Ale", "Emilio papá", "Milo"];

const normNombre = (n) => String(n || "").toUpperCase()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]/g, "");
const nombreAdmin = (n) => ADMINS.find(a => normNombre(a) === normNombre(n)) || "";

const DEFAULTS = {
  usuario: "",
  autolock: 5,
  precioKg: 300,
  tarifaHora: 20,          // sólo de respaldo: hoy la tarifa la calcula cada máquina
  /* Lo que cuesta el kilowatt-hora, sacado del recibo de CFE de la casa
     (Aguascalientes, tarifa 1, bimestre mayo–julio 2026): 2,724 kWh, de
     los cuales 2,444 cayeron en EXCEDENTE a $4.004 + IVA = $4.645/kWh.

     Se usa el precio del excedente, no el promedio del recibo ($4.315),
     porque con tres minisplits y dos coches cargando en casa todos los
     días cada kWh que suma una impresora se paga al precio más alto del
     recibo, no al promedio. Si algún bimestre el consumo baja y ya no
     hay excedente, se cambia aquí y toda la flota se recalcula sola. */
  precioKwh: 4.65,
  /* Lo que vale una hora de armado. No es un sueldo: es lo que costaría
     que alguien más se sentara a meterle los baleros a los clickers. */
  tarifaMano: 120,
  /* Fallos, soportes, purga del AMS al cambiar de color. El 10% es
     conservador para pieza de un solo color; con multicolor la purga
     sola se come más, pero esa sí aparece en los gramos del laminador. */
  merma: 10,
  /* Margen sobre el costo. Está puesto para que QUEPA EL 3x2: un 3x2 es
     33% de descuento, y para que después de ese 33% todavía quede el 20%
     de utilidad del piso, el precio de lista tiene que ser al menos
     costo × 1.25 ÷ 0.667 = costo × 1.875, o sea 88% de margen.

     Cuesta algo: la bola clicker de una pieza pasa de $65 a $75. A
     cambio, tres por el precio de dos es un precio que sí se puede
     anunciar sin perder dinero. Si se cambia el piso o el descuento más
     hondo, Ajustes recalcula este número y avisa. */
  margen: 88,
  redondeo: 5,
  /* Ningún descuento puede dejar la utilidad por debajo de este porcentaje
     DEL PRECIO. Es la red que permite ser el más barato de la región sin
     acabar regalando el trabajo: el panel recorta solo el descuento que
     rompa este piso y lo dice en pantalla. */
  pisoUtilidad: 20,
  /* Por abajo de esto no se cotiza aunque la cuenta dé menos. Un charm de
     $4 cuesta más en la plática, la bolsita y la entrega que en filamento,
     y cotizarlo en $4 no es ser barato: es perder dinero. */
  precioMinimo: 20,
  /* Gramos que el AMS tira al cambiar de color, por cada color extra.
     Sólo se usa si los gramos capturados NO vienen del laminador: Bambu
     Studio ya reporta la purga dentro del total de filamento. */
  purgaPorColor: 12,
  /* Descuento por cantidad del pedido (no por placa). Se aplica solo
     mientras respete el piso de utilidad. */
  escalaDescuentos: [
    { desde: 2, pct: 15 },
    { desde: 3, pct: 33.3 }   // 3x2: tres por el precio de dos
  ],
  anticipo: 50,
  linkPago: "",
  datosPago: "",
  pagosURL: "",
  proxy: "https://r.jina.ai/",
  materiales: [
    { nombre: "PLA", precioKg: 300 },
    { nombre: "PLA Seda", precioKg: 420 },
    { nombre: "PETG", precioKg: 360 },
    { nombre: "TPU flexible", precioKg: 520 }
  ],
  /* Para proponer la fecha de entrega: cuántas horas de impresión caben
     en un día de verdad (no 24: hay que montar, despegar y dormir) y
     cuántos días de colchón se dejan antes de prometer. */
  horasDia: 10,
  colchonDias: 1,
  /* La flota. El costo por hora YA NO SE TECLEA: sale de tres datos que
     sí conoces —lo que pagaste por la máquina, las horas que esperas que
     dure, y lo que gastas en refacciones— más la luz, que se calcula con
     los watts y tu tarifa de CFE.

       costo/hora = precio ÷ vidaHoras + (watts ÷ 1000 × precioKwh) + refacciones/hora

     Los watts son un promedio estimado sobre una impresión completa, no
     el pico de arranque: la cama y la cámara sólo jalan fuerte al
     principio. Son editables, como todo lo demás.

     Mientras `precio` sea 0 se respeta la `tarifaHora` que ya estaba
     guardada: nadie quiere que se le muevan los precios solos. En cuanto
     pongas lo que te costó la máquina, el costo empieza a calcularse.

     Los precios de abajo son los de la flota real, convertidos a pesos
     a $18.50 por dólar e incluyendo los 120 USD de envío de cada una:
       X1C           1000 USD + 120 de envío = $20,720
       P2S            799 USD + 120 de envío = $17,002
       Snapmaker U1   849 USD + 120 de envío = $17,927
       A1          $8,000 MXN + 120 de envío = $10,220
     Si pagaste impuestos de importación además del envío, súmalos al
     precio en Ajustes → Mis máquinas y el costo/hora se reacomoda. */
  maquinas: [
    { nombre: "X1C", precio: 20720, vidaHoras: 6000, watts: 150, refaccionesHora: 1.5, tarifaHora: 20 },
    { nombre: "P2S", precio: 17002, vidaHoras: 6000, watts: 140, refaccionesHora: 1.5, tarifaHora: 20 },
    { nombre: "A1", precio: 10220, vidaHoras: 5000, watts: 110, refaccionesHora: 1.0, tarifaHora: 20 },
    { nombre: "Snapmaker U1", precio: 17927, vidaHoras: 6000, watts: 150, refaccionesHora: 1.5, tarifaHora: 20 }
  ],
  gh: { owner: "emiliohdzglz-source", repo: "milos3d", branch: "main", token: "" },
  whatsapp: "524427831563"
};

/* ---------- Estado ---------- */
let DB = { ajustes: { ...DEFAULTS }, productos: [], cotizaciones: [], pedidos: [], inventario: null,
  /* Las bobinas que hay en casa, lo que se imprimió cada día y lo que
     se vendió fuera de la tienda. Nada de esto sale del celular salvo
     lo que se publique a propósito. */
  filamentos: [], impresiones: [], ventasLocales: [], terminados: [],
  folio: 1000, folioPed: 0 };
let form = nuevoForm();
let editandoId = null;
let vistaActual = "inicio";
let filtroCat = "todos";
let filtroCot = "todas";
let filtroPed = "abiertos";
let colorAbierto = null;        // qué color se está viendo en el inventario

/* Sólo en memoria: se pierden al bloquear o cerrar. Nunca tocan el disco. */
let LLAVE = null;        // llave que abre la bóveda
let SECRETOS = {};       // { ghToken }
let temporizadorLock = null;

function nuevoForm() {
  return {
    id: null, nombre: "", descripcion: "", link: "", imagen: "", imagenPath: "",
    gramos: 0, piezas: 1, horas: 0, minutos: 0, mano: 0, extras: 0, purga: 0,
    materialIdx: 0, maquinaIdx: 0,
    colores: [], etiquetas: "", badge: "", precioManual: null,
    creadoPor: "", costosPor: "", publicadoPor: ""
  };
}

/* ---------- Utilidades ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const money = (n) => "$" + Math.round(n).toLocaleString("es-MX");
// Para cantidades chicas, donde redondear a pesos miente: el costo de luz
// de una hora de impresión son centavos, y "$0 de luz" no dice nada.
const centavos = (n) => "$" + num(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function slug(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "producto";
}

function b64enc(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = ""; const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}
function b64dec(b64) {
  const bin = atob(String(b64).replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
const b64url = (s) => b64enc(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2600);
}
function busy(msg) { $("#busy-msg").textContent = msg || "Trabajando…"; $("#busy").hidden = false; }
function unbusy() { $("#busy").hidden = true; }

/* ---------- Persistencia ---------- */
function guardar() { localStorage.setItem(LS_KEY, JSON.stringify(DB)); }
function cargar() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      DB = { ...DB, ...d };
      DB.ajustes = { ...DEFAULTS, ...(d.ajustes || {}) };
      DB.ajustes.gh = { ...DEFAULTS.gh, ...(d.ajustes?.gh || {}) };
      // Un nombre fuera de la lista (guardado antes, o traído en un
      // respaldo) se limpia: hay que volver a elegir de los tres.
      DB.ajustes.usuario = nombreAdmin(DB.ajustes.usuario);
      // Los pedidos son nuevos: un celular que venga de antes no los trae.
      if (!Array.isArray(DB.pedidos)) DB.pedidos = [];
      if (typeof DB.folioPed !== "number") DB.folioPed = 0;
      if (!DB.inventario) DB.inventario = inventarioVacio();
      // Listas nuevas: un celular que venga de antes no las trae.
      ["filamentos", "impresiones", "ventasLocales", "terminados"].forEach(k => {
        if (!Array.isArray(DB[k])) DB[k] = [];
      });
      // Antes había una sola tarifa por hora para todo. Si este celular
      // viene de esa época, la flota arranca con ese mismo número en las
      // cuatro: así nada cambia de precio hasta que se ajuste a mano.
      if (!Array.isArray(d.ajustes?.maquinas) || !d.ajustes.maquinas.length) {
        DB.ajustes.maquinas = DEFAULTS.maquinas.map(m =>
          ({ ...m, tarifaHora: num(d.ajustes?.tarifaHora) || m.tarifaHora }));
      } else {
        // Flota de antes del desglose: se le agregan los campos nuevos.
        //
        // A las cuatro máquinas de la casa se les reconoce el nombre y se
        // les pone lo que costaron, así el costo por hora se calcula solo
        // sin que nadie teclee nada. Una máquina que no esté en la lista
        // (una que se agregó a mano) se queda con precio 0 y conserva su
        // tarifa: no se le inventa un precio de compra que no se conoce.
        DB.ajustes.maquinas = DB.ajustes.maquinas.map(m => {
          const conocida = DEFAULTS.maquinas.find(x => normNombre(x.nombre) === normNombre(m.nombre));
          const base = conocida || { precio: 0, vidaHoras: 6000, watts: 120, refaccionesHora: 1.5 };
          const fundida = { ...base, ...m };
          // `precio` sólo se hereda cuando el panel todavía no tenía uno:
          // si ya se corrigió a mano, ese número manda.
          if (!num(m.precio)) fundida.precio = num(base.precio);
          return fundida;
        });
      }
      if (!num(DB.ajustes.precioKwh)) DB.ajustes.precioKwh = DEFAULTS.precioKwh;
    }
  } catch (e) { console.error("No se pudo leer el guardado", e); }
}

/* ==========================================================
   CANDADO
   ========================================================== */
function paso(cual) {
  ["registro", "entrar", "codigo"].forEach(x => $("#paso-" + x).hidden = x !== cual);
}

function initLock() {
  const registrado = !!DB.seguridad;
  paso(registrado ? "entrar" : "registro");

  if (registrado) {
    $("#entrar-saludo").textContent = DB.ajustes.usuario ? `Hola, ${DB.ajustes.usuario}` : "Bienvenido";
    if (DB.seguridad.porPasskey) {
      $("#btn-bio").hidden = false;
      $("#o-bien").hidden = false;
      SEG.hayBiometrico().then(hay => {
        $("#bio-txt").textContent = hay ? "Entrar con Face ID o huella" : "Entrar con mi passkey";
      });
    }
    setTimeout(() => $("#ent-clave").focus(), 300);
  } else {
    setTimeout(() => $("#reg-nombre").focus(), 300);
  }

  /* ---------- Registro ---------- */
  $("#reg-clave").addEventListener("input", () => {
    const f = SEG.fuerza($("#reg-clave").value);
    const colores = ["var(--bad)", "var(--bad)", "var(--warn)", "var(--warn)", "var(--ok)", "var(--ok)"];
    $("#fuerza-barra").style.width = (f.puntos / 5 * 100) + "%";
    $("#fuerza-barra").style.background = colores[f.puntos];
    $("#fuerza-txt").textContent = $("#reg-clave").value
      ? `${f.etiqueta}${f.ok ? "" : " — usa al menos 8 caracteres y mezcla letras y números"}`
      : "Mínimo 8 caracteres.";
  });

  $("#reg-go").addEventListener("click", async () => {
    const nombre = nombreAdmin($("#reg-nombre").value);
    const clave = $("#reg-clave").value;
    const clave2 = $("#reg-clave2").value;
    if (!nombre) return toast("Elige tu nombre de la lista");
    if (!SEG.fuerza(clave).ok) return toast("La contraseña está muy débil");
    if (clave !== clave2) return toast("Las contraseñas no coinciden");

    busy("Creando tu acceso…");
    try {
      const { seguridad, boveda } = await SEG.crear(clave, {});
      DB.ajustes.usuario = nombre;
      DB.seguridad = seguridad;
      DB.boveda = boveda;
      guardar();
      LLAVE = await SEG.abrirConContrasena(seguridad, clave);
      SECRETOS = {};
      unbusy();
      entrarAlPanel();
      setTimeout(() => ofrecerBiometrico(clave), 700);
    } catch (e) {
      unbusy(); console.error(e); toast("No se pudo crear el acceso");
    }
  });

  /* ---------- Entrar con contraseña ---------- */
  const entrarConClave = async () => {
    const clave = $("#ent-clave").value;
    if (!clave) return;
    busy("Abriendo…");
    const llave = await SEG.abrirConContrasena(DB.seguridad, clave);
    unbusy();
    if (!llave) {
      $("#ent-clave").value = "";
      $("#ent-error").textContent = "Contraseña incorrecta.";
      return;
    }
    $("#ent-error").textContent = "";
    await abrirBoveda(llave);
  };
  $("#ent-go").addEventListener("click", entrarConClave);
  $("#ent-clave").addEventListener("keydown", e => { if (e.key === "Enter") entrarConClave(); });

  /* ---------- Entrar con Face ID / huella ---------- */
  $("#btn-bio").addEventListener("click", async () => {
    $("#ent-error").textContent = "";
    try {
      const llave = await SEG.abrirConPasskey(DB.seguridad);
      if (!llave) { $("#ent-error").textContent = "No se reconoció. Usa tu contraseña."; return; }
      await abrirBoveda(llave);
    } catch (e) {
      $("#ent-error").textContent = "No se pudo usar la huella. Usa tu contraseña.";
    }
  });

  /* ---------- Segundo factor ---------- */
  const verificar = async () => {
    const codigo = $("#cod-2fa").value.replace(/\D/g, "");
    if (codigo.length !== 6) return toast("Son 6 dígitos");
    busy("Verificando…");
    const r = await pedirTokenAlServicio(codigo);
    unbusy();
    if (!r.ok) { $("#cod-2fa").value = ""; $("#cod-error").textContent = r.error; return; }
    SECRETOS.ghToken = r.token;
    await recordarAparato(r.aparato);
    $("#cod-error").textContent = "";
    entrarAlPanel();
  };
  $("#cod-go").addEventListener("click", verificar);
  $("#cod-2fa").addEventListener("input", e => { if (e.target.value.replace(/\D/g, "").length === 6) verificar(); });
  $("#cod-cancelar").addEventListener("click", () => { LLAVE = null; paso("entrar"); });

  $("#btn-olvide").addEventListener("click", () => {
    alert("La contraseña no se guarda en ningún lado, así que no se puede recuperar.\n\n" +
      "Lo que puedes hacer: entrar desde el celular de alguien más de la familia, o empezar de nuevo " +
      "en este celular desde Ajustes → Respaldo.\n\n" +
      "Tus productos publicados y el sitio NO se pierden: viven en milos3d.com.");
  });
}

/* ---------- Abrir la bóveda y decidir si falta el 2º paso ---------- */
async function abrirBoveda(llave) {
  LLAVE = llave;
  SECRETOS = (await SEG.leerBoveda(llave, DB.boveda)) || {};
  // Si este aparato aún no sabe que hay 2 pasos, se lo pregunta al servicio
  if (!DB.ajustes.dosPasos && !SECRETOS.ghToken && pagosBase()) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
      const j = await (await fetch(pagosBase() + "/salud", { signal: ctl.signal })).json();
      clearTimeout(t);
      DB.ajustes.dosPasos = !!(j.panel && j.usuarios2FA?.length);
      guardar();
    } catch (e) { /* sin servicio: sigue como antes */ }
  }
  if (DB.ajustes.dosPasos && pagosBase()) {   // el token lo entrega el servicio, no el celular
    if (SECRETOS.aparato) {                     // aparato recordado: basta la huella / contraseña
      busy("Abriendo…");
      const r = await pedirTokenAlServicio(null, SECRETOS.aparato);
      unbusy();
      if (r.ok) { SECRETOS.ghToken = r.token; await recordarAparato(r.aparato); entrarAlPanel(); return; }
      if (r.vencido) await recordarAparato(null);
    }
    paso("codigo");
    setTimeout(() => $("#cod-2fa").focus(), 250);
    return;
  }
  entrarAlPanel();
}

function entrarAlPanel() {
  $("#lock").style.display = "none";
  $("#app").hidden = false;
  reiniciarAutolock();
  if (!window.__arrancado) { window.__arrancado = true; arrancar(); }
  else { pintarForm(); renderCatalogo(); }
  if (!DB.ajustes.usuario) {
    setTimeout(() => toast("Elige tu nombre en Ajustes → Seguridad"), 900);
  }
}

function yo() { return DB.ajustes.usuario || "alguien"; }

/* ---------- Aparato recordado 30 días (va cifrado en la bóveda, sin el token) ---------- */
async function recordarAparato(aparato) {
  if (!LLAVE) return;
  try {
    const guardado = (await SEG.leerBoveda(LLAVE, DB.boveda)) || {};
    if (aparato) guardado.aparato = aparato; else delete guardado.aparato;
    DB.boveda = await SEG.escribirBoveda(LLAVE, guardado);
    if (aparato) SECRETOS.aparato = aparato; else delete SECRETOS.aparato;
    guardar();
  } catch (e) { console.warn("no se pudo recordar el aparato", e); }
}

/* ---------- Guardar un secreto en la bóveda ---------- */
async function guardarSecretos() {
  if (!LLAVE) return;
  DB.boveda = await SEG.escribirBoveda(LLAVE, SECRETOS);
  guardar();
}

/* ---------- Bloqueo automático ---------- */
function bloquear() {
  LLAVE = null; SECRETOS = {};
  clearTimeout(temporizadorLock);
  location.reload();
}

function reiniciarAutolock() {
  clearTimeout(temporizadorLock);
  const min = Number(DB.ajustes.autolock);
  if (!min) return;
  temporizadorLock = setTimeout(bloquear, min * 60000);
}

["click", "keydown", "touchstart", "scroll"].forEach(ev =>
  addEventListener(ev, () => { if (LLAVE) reiniciarAutolock(); }, { passive: true }));

document.addEventListener("visibilitychange", () => {
  if (document.hidden && LLAVE && Number(DB.ajustes.autolock)) reiniciarAutolock();
});

/* ---------- Ofrecer Face ID justo después de registrarse ---------- */
async function ofrecerBiometrico(clave) {
  if (!(await SEG.hayBiometrico())) return;
  if (!confirm("¿Quieres entrar con Face ID o tu huella la próxima vez?\n\nTu contraseña seguirá funcionando como respaldo.")) return;
  await activarBiometrico(clave);
}

async function activarBiometrico(clave) {
  const c = clave || prompt("Confirma tu contraseña para activar la huella:");
  if (!c) return;
  const dek = await SEG.bytesDeDek(DB.seguridad, c);
  if (!dek) return toast("Contraseña incorrecta");
  try {
    busy("Registrando tu huella…");
    DB.seguridad.porPasskey = await SEG.registrarPasskey(DB.ajustes.usuario || "Milo's 3D", dek);
    guardar(); unbusy();
    toast("Listo: ya puedes entrar con Face ID 👤");
    pintarEstadoSeguridad();
  } catch (e) {
    unbusy();
    if (String(e.message).includes("PRF_NO_SOPORTADO")) {
      alert("Este navegador reconoce tu huella, pero no permite derivar una llave de ella " +
        "(le falta la extensión PRF).\n\nNo voy a activarla: sería una pantalla bonita que no protege nada. " +
        "Tu contraseña sí cifra el token de verdad.\n\nPrueba con Safari en iPhone (iOS 18 o más nuevo) " +
        "o Chrome actualizado en Android.");
    } else {
      toast("No se pudo registrar la huella");
    }
  }
}

/* ==========================================================
   NAVEGACIÓN
   ========================================================== */
function irA(v) {
  vistaActual = v;
  $$(".view").forEach(el => el.hidden = el.id !== "view-" + v);
  $$(".tab[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === v));
  $$(".tab[data-mas]").forEach(b => b.classList.toggle("active", b.dataset.mas.split(" ").includes(v)));
  document.body.dataset.seccion = v;
  if (window.panelSeccion) panelSeccion(v);   // panel.js: título, inicio, pasos
  window.scrollTo(0, 0);
  if (v === "catalogo") renderCatalogo();
  if (v === "cotiza") renderCotizaciones();
  if (v === "pedidos") { renderPedidos(); pintarCorte(); }
  pintarAvisoRespaldo();
  if (v === "inventario") renderInventario();
  if (v === "ajustes") pintarAjustes();
  if (v === "feria") feriaAbrir();   // feria.js
  if (v === "estudio") estudioAbrir();   // estudio.js
  if (v === "caja") cajaAbrir();         // caja.js
}

/* ==========================================================
   IMÁGENES
   ========================================================== */
async function comprimirImagen(file, maxLado = 1400, calidad = 0.85) {
  const bitmap = await createImageBitmap(file).catch(async () => {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    return img;
  });
  const w0 = bitmap.width, h0 = bitmap.height;
  const escala = Math.min(1, maxLado / Math.max(w0, h0));
  const w = Math.round(w0 * escala), h = Math.round(h0 * escala);
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const cx = cv.getContext("2d");
  cx.fillStyle = "#0a1020"; cx.fillRect(0, 0, w, h);
  cx.drawImage(bitmap, 0, 0, w, h);
  let dataURL = cv.toDataURL("image/webp", calidad);
  if (!dataURL.startsWith("data:image/webp")) dataURL = cv.toDataURL("image/jpeg", calidad);
  return dataURL;
}

async function tomarFoto(file) {
  if (!file) return;
  busy("Preparando la foto…");
  try {
    form.imagen = await comprimirImagen(file);
    const kb = Math.round((form.imagen.length * 0.75) / 1024);
    $("#photo-info").textContent = `Lista · ${kb} KB`;
    pintarFoto();
  } catch (e) {
    console.error(e); toast("No se pudo leer la imagen");
  }
  unbusy();
}

function pintarFoto() {
  const img = $("#photo-preview");
  if (form.imagen) { img.src = form.imagen; img.hidden = false; $("#photo-empty").hidden = true; }
  else { img.hidden = true; img.removeAttribute("src"); $("#photo-empty").hidden = false; }
}

/* ==========================================================
   LECTURA DE LIGAS Y TEXTO
   ========================================================== */
function parseDatos(texto) {
  const t = String(texto || "").replace(/ /g, " ");
  const out = { gramos: 0, horas: 0, minutos: 0, nombre: "", imagen: "" };

  // --- Gramos: primero cerca de una palabra clave, si no el primer "N g" ---
  const conClave = t.match(/(?:filament|filamento|material|peso|weight|used|usado)[^\n]{0,40}?(\d+(?:[.,]\d+)?)\s*(?:g|gr|gramos|grams)\b/i);
  const suelto = t.match(/(\d+(?:[.,]\d+)?)\s*(?:g|gr|gramos|grams)\b/i);
  const mg = conClave || suelto;
  if (mg) out.gramos = num(String(mg[1]).replace(",", "."));

  // --- Tiempo: "2h 14m", "2 horas 14 min", "2:14" ---
  let mt = t.match(/\b(\d{1,3})\s*(?:h|hr|hrs|hora|horas|hour|hours)\b[^\dA-Za-z]{0,4}(\d{1,2})?\s*(?:m|min|mins|minuto|minutos|minute|minutes)?\b/i);
  if (mt) { out.horas = num(mt[1]); out.minutos = num(mt[2] || 0); }
  else {
    mt = t.match(/(?:time|tiempo|duraci[oó]n)[^\n]{0,30}?\b(\d{1,3}):(\d{2})\b/i) || t.match(/\b(\d{1,2}):(\d{2})\b/);
    if (mt) { out.horas = num(mt[1]); out.minutos = num(mt[2]); }
    else {
      mt = t.match(/\b(\d{1,4})\s*(?:m|min|mins|minuto|minutos|minutes?)\b/i);
      if (mt) { out.minutos = num(mt[1]) % 60; out.horas = Math.floor(num(mt[1]) / 60); }
    }
  }

  // --- Título ---
  const mn = t.match(/^\s*Title:\s*(.+)$/mi) || t.match(/^\s*#\s+(.+)$/m);
  if (mn) out.nombre = mn[1].replace(/\s*[|\-–]\s*MakerWorld.*$/i, "").trim().slice(0, 60);

  // --- Primera imagen grande ---
  const mi = [...t.matchAll(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g)].map(x => x[1])
    .find(u => /makerworld|bambulab|cdn|image/i.test(u) && !/logo|avatar|icon|favicon/i.test(u));
  if (mi) out.imagen = mi;

  return out;
}

function aplicarDatos(d, origen) {
  let cambios = [];
  if (d.gramos) { $("#f-gramos").value = d.gramos; cambios.push(`${d.gramos} g`); }
  if (d.horas || d.minutos) { $("#f-horas").value = d.horas; $("#f-min").value = d.minutos; cambios.push(`${d.horas}h ${d.minutos}m`); }
  if (d.nombre && !$("#f-nombre").value.trim()) { $("#f-nombre").value = d.nombre; cambios.push(`“${d.nombre}”`); }
  leerForm(); recalcular();
  const msg = cambios.length ? "Encontré: " + cambios.join(" · ") : "No encontré gramos ni tiempo — captúralos a mano.";
  $("#link-status").textContent = msg;
  toast(cambios.length ? "Datos cargados ✅" : "Sin datos automáticos");
  return d;
}

/* ---------- Lectura directa de MakerWorld (API oficial) ---------- */
function mwIdDe(url) {
  const m = String(url).match(/makerworld\.[a-z.]+\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?models\/(\d+)/i);
  return m ? m[1] : null;
}

/* Proxy de imágenes con CORS: weserv es gratuito y confiable; si el servicio
   de pagos está publicado, se usa ese. */
function mwImagenURL(u, w = 1000) {
  const base = pagosBase();
  if (base) return `${base}/mw/imagen?url=${encodeURIComponent(u)}`;
  return "https://images.weserv.nl/?url=" + encodeURIComponent(String(u).replace(/^https?:\/\//, "")) + `&w=${w}&output=jpg`;
}

async function leerMakerWorld(id) {
  const api = `https://makerworld.com/api/v1/design-service/design/${id}`;
  const intentos = [];
  const base = pagosBase();
  if (base) intentos.push(`${base}/mw/design/${id}`);
  intentos.push("https://r.jina.ai/" + api);
  intentos.push(api); // por si algún día abren CORS

  for (const u of intentos) {
    try {
      const r = await fetch(u, { headers: { "Accept": "application/json, text/plain" } });
      if (!r.ok) continue;
      const texto = await r.text();
      const ini = texto.indexOf("{"); const fin = texto.lastIndexOf("}");
      if (ini < 0 || fin <= ini) continue;
      const d = JSON.parse(texto.slice(ini, fin + 1));
      if (d && d.id) return d;
    } catch (e) { /* siguiente */ }
  }
  return null;
}

function limpiaTitulo(t) {
  return String(t || "")
    .replace(/\s*[-–—|]\s*(free\s*)?(3d\s*)?(print(able)?\s*)?(model|file|stl|3mf)s?\s*$/i, "")
    .replace(/\s*\|\s*MakerWorld.*$/i, "")
    .trim().slice(0, 60);
}

function hexCercano(hex) {
  // Acomoda el color del filamento al más parecido de la paleta del sitio
  const h = String(hex || "").toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(h)) return null;
  const rgb = (x) => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
  const [r, g, b] = rgb(h);
  let mejor = h, dist = 90; // si nada queda cerca, conserva el hex real
  for (const p of PALETA) {
    const [pr, pg, pb] = rgb(p.toUpperCase());
    const d = Math.sqrt((r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2);
    if (d < dist) { dist = d; mejor = p; }
  }
  return mejor;
}

let fotosMW = [];

function aplicarMakerWorld(d) {
  const inst = (d.instances || []).find(i => i.isDefault) || (d.instances || [])[0] || {};
  const cambios = [];

  // Nombre (limpio, sin coletillas en inglés)
  const nombre = limpiaTitulo(d.title);
  if (nombre && !$("#f-nombre").value.trim()) { $("#f-nombre").value = nombre; cambios.push(`“${nombre}”`); }

  // Gramos: peso del perfil o suma de filamentos
  let gramos = num(inst.weight);
  if (!gramos && Array.isArray(inst.instanceFilaments)) {
    gramos = inst.instanceFilaments.reduce((s, f) => s + num(f.usedG), 0);
  }
  if (gramos) { $("#f-gramos").value = Math.round(gramos); cambios.push(`${Math.round(gramos)} g`); }

  // Tiempo real de impresión (viene en segundos)
  const secs = num(inst.prediction);
  if (secs > 60) {
    const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
    $("#f-horas").value = h; $("#f-min").value = m;
    cambios.push(`${h} h ${m} min`);
  }

  // Material: empata el tipo de filamento con tu lista de materiales
  const tipos = [...new Set((inst.instanceFilaments || []).map(f => String(f.type || "").toUpperCase()).filter(Boolean))];
  if (tipos.length) {
    const idx = DB.ajustes.materiales.findIndex(m => tipos.some(t => m.nombre.toUpperCase().includes(t)));
    if (idx >= 0) { form.materialIdx = idx; $("#f-material").value = String(idx); cambios.push(tipos.join("+")); }
  }

  // Colores propuestos por el diseñador
  const hexes = [...new Set((inst.instanceFilaments || []).map(f => hexCercano(f.color)).filter(Boolean))];
  if (hexes.length) {
    hexes.forEach(c => { if (!form.colores.includes(c)) form.colores.push(c); });
    cambios.push(`${hexes.length} color(es)`);
  }

  // Fotos oficiales del modelo
  fotosMW = [...new Set([
    d.coverUrl,
    inst.cover,
    ...((inst.pictures || []).map(p => (typeof p === "string" ? p : p?.url))),
    ...(((d.designExtension || {}).design_pictures || []).map(p => (typeof p === "string" ? p : p?.url)))
  ].filter(u => typeof u === "string" && /^https:\/\/makerworld\.bblmw\.com\//.test(u)))].slice(0, 8);
  pintarFotosMW();
  if (fotosMW.length && !form.imagen && !form.imagenPath) usarFotoMW(0); // portada automática

  leerForm(); recalcular(); pintarSwatches(); pintarMateriales();
  const perfil = inst.title ? ` · perfil “${inst.title}”` : "";
  $("#link-status").textContent = (cambios.length ? "Leído de MakerWorld: " + cambios.join(" · ") + perfil : "La liga respondió pero sin datos de impresión.")
    + (nombre && /[a-z]/i.test(nombre) ? " · 💡 Ponle nombre en español antes de publicar." : "");
  toast(cambios.length ? "Ficha técnica cargada ✅" : "Sin datos automáticos");
}

function pintarFotosMW() {
  const cont = $("#mw-fotos");
  if (!cont) return;
  if (!fotosMW.length) { cont.hidden = true; cont.innerHTML = ""; return; }
  cont.hidden = false;
  cont.innerHTML = `<p class="hint">Fotos oficiales del diseño — toca una para usarla como foto del producto:</p>
    <div class="mw-strip">` +
    fotosMW.map((u, i) => `<img class="mw-thumb" data-i="${i}" src="${esc(mwImagenURL(u, 220))}" alt="Foto ${i + 1}" loading="lazy">`).join("") +
    `</div>`;
  cont.querySelectorAll(".mw-thumb").forEach(img => {
    img.addEventListener("click", () => usarFotoMW(Number(img.dataset.i)));
  });
}

async function usarFotoMW(i) {
  const u = fotosMW[i];
  if (!u) return;
  busy("Descargando la foto…");
  try {
    const r = await fetch(mwImagenURL(u, 1100));
    if (!r.ok) throw new Error("HTTP " + r.status);
    const blob = await r.blob();
    await tomarFoto(blob);
    toast("Foto del diseño lista ✅");
  } catch (e) {
    console.error(e);
    toast("No se pudo descargar esa foto — prueba otra o toma screenshot");
  }
  unbusy();
}

async function leerLink() {
  const url = $("#f-link").value.trim();
  if (!/^https?:\/\//i.test(url)) return toast("Pega primero una liga válida");

  // MakerWorld: lectura directa de la ficha técnica oficial
  const mwId = mwIdDe(url);
  if (mwId) {
    busy("Leyendo el perfil de impresión de MakerWorld…");
    $("#link-status").textContent = "";
    const d = await leerMakerWorld(mwId);
    unbusy();
    if (d) { aplicarMakerWorld(d); return; }
    $("#link-status").textContent = "MakerWorld no respondió esta vez. Reintenta, o usa “Pegar datos del laminador” aquí abajo.";
    toast("No se pudo leer la liga");
    return;
  }

  const proxy = (DB.ajustes.proxy || "").trim();
  const intentos = [];
  if (proxy) intentos.push(proxy.includes("{url}") ? proxy.replace("{url}", encodeURIComponent(url)) : proxy.replace(/\/?$/, "/") + url);
  intentos.push(url);

  busy("Leyendo la liga…");
  $("#link-status").textContent = "";
  for (const u of intentos) {
    try {
      const r = await fetch(u, { headers: { "Accept": "text/plain, text/html;q=0.9, */*;q=0.5" } });
      if (!r.ok) continue;
      const texto = await r.text();
      if (!texto || texto.length < 40) continue;
      const d = parseDatos(texto);
      unbusy();
      aplicarDatos(d, u);
      if (d.imagen && !form.imagen) {
        $("#link-status").textContent += " · La imagen no se descarga sola: toma el screenshot del diseño.";
      }
      return;
    } catch (e) { /* siguiente intento */ }
  }
  unbusy();
  $("#link-status").textContent = "No se pudo leer la liga (MakerWorld bloquea la lectura directa). Usa “Pegar datos del laminador” aquí abajo — es más rápido y nunca falla.";
  toast("No se pudo leer la liga");
}

/* ==========================================================
   CÁLCULO DE COSTOS
   ========================================================== */
function calcular(f = form, a = DB.ajustes) {
  const mat = a.materiales[f.materialIdx] || a.materiales[0] || { precioKg: a.precioKg };
  const precioKg = num(mat.precioKg) || num(a.precioKg);
  const piezas = Math.max(1, num(f.piezas) || 1);

  const lista = a.maquinas?.length ? a.maquinas : DEFAULTS.maquinas;
  const maq = lista[f.maquinaIdx] || lista[0];
  const ch = costoHora(maq, a);
  const tarifaHora = ch.total;

  const horasTotales = num(f.horas) + num(f.minutos) / 60;
  // La purga del AMS es filamento que se paga y se tira. Si los gramos
  // vienen del laminador ya va incluida y este campo se queda en cero.
  const purga = num(f.purga);
  const material = ((num(f.gramos) + purga) / 1000) * precioKg;
  const maquina = horasTotales * tarifaHora;
  // La luz y el desgaste se separan para que el desglose diga de dónde
  // sale cada peso, no nada más "impresora".
  const luz = horasTotales * ch.luz;
  const desgaste = horasTotales * (ch.deprecia + ch.refacciones);
  // Gramos y horas son los de LA IMPRESIÓN COMPLETA, tal como los da el
  // laminador: por eso al final se dividen entre las piezas que salieron.
  // El armado y los extras no: armar cada clicker y meterle sus dos
  // baleros cuesta lo mismo salgan 1 o 12, así que van por pieza.
  const mano = (num(f.mano) / 60) * num(a.tarifaMano);
  const extras = num(f.extras); // rodamientos, imanes, resortes… por pieza

  const directo = material + maquina + (mano + extras) * piezas;
  const merma = directo * (num(a.merma) / 100);
  const costoTotal = directo + merma;
  const costoPieza = costoTotal / piezas;

  const sugerido = costoPieza * (1 + num(a.margen) / 100);
  const precioSugerido = redondear(sugerido, a);
  const precio = f.precioManual != null && f.precioManual !== "" ? num(f.precioManual) : precioSugerido;
  const utilidad = precio - costoPieza;
  const margenReal = precio > 0 ? (utilidad / precio) * 100 : 0;
  const maquinaPieza = maquina / piezas;

  return { material, maquina, maquinaPieza, luz, desgaste, manual: ch.manual, mano, extras, purga, merma, costoTotal, costoPieza, precioSugerido, precio, utilidad, margenReal, piezas, precioKg, horasTotales, maquina_nombre: maq?.nombre || "", tarifaHora };
}

/* Redondea hacia arriba al múltiplo configurado y nunca por debajo del
   precio mínimo: hacia arriba, porque redondear hacia abajo se come la
   utilidad justo en las piezas chicas, que es donde menos sobra. */
function redondear(n, a = DB.ajustes) {
  const paso = Math.max(1, num(a.redondeo) || 1);
  return Math.max(num(a.precioMinimo), Math.ceil(n / paso) * paso);
}

/* ==========================================================
   DESCUENTO POR CANTIDAD
   ==========================================================
   La regla del negocio: ser el más barato de la región sin perder
   dinero. Eso son dos cosas a la vez, así que el descuento se aplica
   pero se RECORTA en cuanto la utilidad baje del piso. Si un 30% no
   cabe, el panel da el descuento más grande que sí cabe y lo dice,
   en vez de dejar que alguien prometa un 2x1 que cuesta dinero. */
function precioConDescuento(costoPieza, precioBase, pct, a = DB.ajustes) {
  const piso = Math.min(95, Math.max(0, num(a.pisoUtilidad))) / 100;
  // Precio más bajo que todavía deja el piso: precio − costo ≥ piso × precio.
  // Ese sí se redondea hacia arriba, porque es el que protege la utilidad.
  const precioPiso = redondear(costoPieza / (1 - piso), a);
  const pedido = precioBase * (1 - num(pct) / 100);
  // Un descuento se redondea hacia ABAJO: hacia arriba se comía el
  // descuento entero —5% sobre $65 volvía a dar $65 y el escalón no servía
  // de nada—. Nunca pasa por debajo del piso ni del precio mínimo.
  const paso = Math.max(1, num(a.redondeo) || 1);
  const bajado = Math.max(num(a.precioMinimo), Math.floor(pedido / paso) * paso);
  const recortado = bajado < precioPiso;
  const precio = Math.max(precioPiso, bajado);
  const utilidad = precio - costoPieza;
  return {
    pct: num(pct),
    pctReal: precioBase > 0 ? Math.max(0, (1 - precio / precioBase) * 100) : 0,
    precio, utilidad,
    utilidadPct: precio > 0 ? (utilidad / precio) * 100 : 0,
    recortado
  };
}

/* "3x2" se anuncia mejor que "33% de descuento". Devuelve la promoción
   equivalente sólo si el porcentaje real cae casi exacto en una de ellas;
   si no, vale más decir el porcentaje que mentir con un 3x2 que no es.
   Sólo hasta 6x5: un "12x11" no lo anuncia nadie, y ponerlo convierte
   una ayuda en ruido. */
function promoEquivalente(pct) {
  for (let n = 2; n <= 6; n++) {
    if (Math.abs(100 / n - pct) <= 1.2) return `${n}x${n - 1}`;
  }
  return "";
}

/* Reescribir innerHTML destruye el nodo que el dedo está tocando. Al
   tocar un botón, el campo que se venía escribiendo pierde el foco y
   dispara su `change`; si eso redibuja la tarjeta, el botón desaparece
   entre el mousedown y el mouseup y el toque se pierde: el usuario
   aprieta y no pasa nada. Si el HTML no cambió, no se toca el DOM —y de
   paso no se pierden foco ni listeners. */
function pintarSiCambia(el, html) {
  if (!el || el.innerHTML === html) return false;
  el.innerHTML = html;
  return true;
}

/* El margen de lista más chico con el que el descuento MÁS HONDO de la
   escalera todavía deja el piso de utilidad.

     precio × (1 − descuento) ≥ costo ÷ (1 − piso)

   Despejando, el precio de lista tiene que ser costo × 1/(1−piso) ÷
   (1−descuento). Lo que sale de aquí es ese factor hecho porcentaje.
   Se calcula en vez de dejarlo escrito, porque en cuanto se mueva el
   piso o se agregue un escalón más hondo el número anterior ya no sirve
   y nadie se iba a acordar de actualizarlo. */
function margenMinimoParaEscala(a = DB.ajustes) {
  const piso = Math.min(95, Math.max(0, num(a.pisoUtilidad))) / 100;
  const escala = Array.isArray(a.escalaDescuentos) ? a.escalaDescuentos : [];
  const pcts = escala.map(e => Math.max(0, num(e.pct)));
  const hondo = Math.min(95, pcts.length ? Math.max(...pcts) : 0) / 100;
  const factor = (1 / (1 - piso)) / (1 - hondo);
  return { pct: (factor - 1) * 100, descuentoHondo: hondo * 100, piso: piso * 100 };
}

/* La escalera completa, lista para pintar: cada escalón del pedido con su
   precio por pieza, lo que se gana y si hubo que recortarlo. */
function escaleraDescuentos(c, a = DB.ajustes) {
  const escala = Array.isArray(a.escalaDescuentos) ? a.escalaDescuentos : DEFAULTS.escalaDescuentos;
  const base = [{ desde: 1, pct: 0 }, ...escala]
    .map(e => ({ desde: Math.max(1, num(e.desde) || 1), pct: Math.max(0, num(e.pct)) }))
    .sort((x, y) => x.desde - y.desde);
  return base.map(e => ({ desde: e.desde, ...precioConDescuento(c.costoPieza, c.precio, e.pct, a) }));
}

function recalcular() {
  const c = calcular();
  $("#calc-breakdown").innerHTML = `
    <div class="bd-row"><span>Filamento (${num(form.gramos) + c.purga} g × ${money(c.precioKg)}/kg)</span><b>${money(c.material)}</b></div>
    ${c.purga > 0 ? `<div class="bd-row sub"><span>· de esos, ${c.purga} g de purga del AMS</span><b>${money(c.purga / 1000 * c.precioKg)}</b></div>` : ""}
    <div class="bd-row"><span>${esc(c.maquina_nombre)} (${c.horasTotales.toFixed(2)} h × ${centavos(c.tarifaHora)}/h)</span><b>${money(c.maquina)}</b></div>
    ${!c.manual && c.maquina > 0 ? `<div class="bd-row sub"><span>· desgaste de la máquina</span><b>${money(c.desgaste)}</b></div>
    <div class="bd-row sub"><span>· luz</span><b>${money(c.luz)}</b></div>` : ""}
    ${c.piezas > 1 && c.maquina > 0 ? `<div class="bd-row sub"><span>· repartida entre ${c.piezas} piezas</span><b>${centavos(c.maquinaPieza)} c/u</b></div>` : ""}
    ${c.mano > 0 ? `<div class="bd-row"><span>Armado (${num(form.mano)} min por pieza)${c.piezas > 1 ? ` × ${c.piezas}` : ""}</span><b>${money(c.mano * c.piezas)}</b></div>` : ""}
    ${c.extras > 0 ? `<div class="bd-row"><span>Extras (baleros, imanes…)${c.piezas > 1 ? ` × ${c.piezas}` : ""}</span><b>${money(c.extras * c.piezas)}</b></div>` : ""}
    <div class="bd-row"><span>Merma ${num(DB.ajustes.merma)}%</span><b>${money(c.merma)}</b></div>
    <div class="bd-row total"><span>Costo${c.piezas > 1 ? ` de ${c.piezas} piezas` : ""}</span><b>${money(c.costoTotal)}</b></div>
    ${c.piezas > 1 ? `<div class="bd-row"><span>Costo por pieza</span><b>${money(c.costoPieza)}</b></div>` : ""}
  `;
  $("#calc-precio").textContent = money(c.precioSugerido);
  $("#f-precio").placeholder = String(c.precioSugerido);
  if ($("#checklist")) pintarChecklist();
  $("#calc-margen").textContent = c.precio > 0
    ? `Con ${money(c.precio)} ganas ${money(c.utilidad)} por pieza (${c.margenReal.toFixed(0)}% del precio).`
    : "Captura gramos y tiempo para ver el precio.";
  pintarEscalera(c);
}

/* La escalera de descuentos, en vivo, debajo del precio. Sirve para
   contestar en la plática de WhatsApp sin sacar la calculadora: cuánto
   le dejas por 6, por 12, y hasta dónde puedes bajar sin perder. */
function pintarEscalera(c) {
  const caja = $("#calc-escalera");
  if (!caja) return;
  if (!(c.precio > 0) || !(c.costoPieza > 0)) { caja.innerHTML = ""; return; }

  const a = DB.ajustes;
  const filas = escaleraDescuentos(c, a);
  const piso = num(a.pisoUtilidad);

  caja.innerHTML = `
    <p class="esc-titulo">Si te piden más de una</p>
    <div class="esc-tabla">
      ${filas.map(f => {
        const promo = promoEquivalente(f.pctReal);
        const etiqueta = f.desde === 1 ? "1 pieza" : `${f.desde} o más`;
        return `<div class="esc-fila${f.recortado ? " esc-tope" : ""}">
          <span class="esc-n">${etiqueta}</span>
          <span class="esc-pct">${f.pctReal >= 0.5 ? `−${f.pctReal.toFixed(0)}%` : "—"}${promo ? ` <i>(${promo})</i>` : ""}</span>
          <b class="esc-precio">${money(f.precio)}</b>
          <span class="esc-gana">ganas ${money(f.utilidad)} · ${f.utilidadPct.toFixed(0)}%</span>
        </div>`;
      }).join("")}
    </div>
    ${filas.some(f => f.recortado)
      ? `<p class="hint esc-aviso">Los escalones marcados pedían más descuento del que cabe:
         se recortaron solos para no bajar del ${piso}% de utilidad que pusiste de piso.</p>`
      : `<p class="hint">Todos los escalones caben arriba de tu piso del ${piso}% de utilidad.</p>`}
    <p class="hint">${(() => {
      const tope = precioConDescuento(c.costoPieza, c.precio, 100, a);
      const promo = promoEquivalente(tope.pctReal);
      return `Lo más barato que puedes ofrecer sin romper el piso es <b>${money(tope.precio)}</b>
              (−${tope.pctReal.toFixed(0)}%${promo ? `, o sea un ${promo}` : ""}).`;
    })()}</p>`;
}

/* ==========================================================
   FORMULARIO DE PRODUCTO
   ========================================================== */
function pintarMateriales() {
  $("#f-material").innerHTML = DB.ajustes.materiales
    .map((m, i) => `<option value="${i}">${esc(m.nombre)} — ${money(m.precioKg)}/kg</option>`).join("");
  $("#f-material").value = String(Math.min(form.materialIdx, DB.ajustes.materiales.length - 1));
}

function flota() { return DB.ajustes.maquinas?.length ? DB.ajustes.maquinas : DEFAULTS.maquinas; }

/* Qué cuesta tener una máquina andando una hora, desglosado.
   Si todavía no se captura lo que costó la máquina, se respeta la tarifa
   que ya estaba puesta a mano y se marca como `manual` para que la
   pantalla lo diga en vez de fingir un cálculo. */
function costoHora(maq, a = DB.ajustes) {
  const m = maq || {};
  const precio = num(m.precio);
  const vida = Math.max(1, num(m.vidaHoras) || 6000);
  const luz = (num(m.watts) / 1000) * num(a.precioKwh);
  const refacciones = num(m.refaccionesHora);

  if (precio <= 0) {
    return { total: num(m.tarifaHora) || num(a.tarifaHora), manual: true, deprecia: 0, luz, refacciones };
  }
  const deprecia = precio / vida;
  return { total: deprecia + luz + refacciones, manual: false, deprecia, luz, refacciones };
}

function pintarMaquinas() {
  const f = flota();
  $("#f-maquina").innerHTML = f
    .map((m, i) => `<option value="${i}">${esc(m.nombre)} — ${money(costoHora(m).total)}/h</option>`).join("");
  $("#f-maquina").value = String(Math.min(form.maquinaIdx || 0, f.length - 1));
}

function pintarSwatches() {
  const extras = form.colores.filter(c => !PALETA.includes(c));
  $("#f-colores").innerHTML = [...PALETA, ...extras].map(c =>
    `<button type="button" class="sw ${form.colores.includes(c) ? "on" : ""}" data-c="${c}" style="background:${c}" aria-label="Color ${c}"></button>`
  ).join("");
  $$("#f-colores .sw").forEach(b => b.addEventListener("click", () => {
    const c = b.dataset.c;
    const i = form.colores.indexOf(c);
    if (i >= 0) form.colores.splice(i, 1); else form.colores.push(c);
    pintarSwatches();
  }));
}

function leerForm() {
  form.nombre = $("#f-nombre").value;
  form.descripcion = $("#f-desc").value;
  form.link = $("#f-link").value;
  form.gramos = num($("#f-gramos").value);
  form.piezas = num($("#f-piezas").value) || 1;
  form.horas = num($("#f-horas").value);
  form.minutos = num($("#f-min").value);
  form.mano = num($("#f-mano").value);
  form.extras = num($("#f-extras").value);
  form.purga = num($("#f-purga").value);
  form.materialIdx = num($("#f-material").value);
  form.maquinaIdx = num($("#f-maquina").value);
  form.etiquetas = $("#f-tags").value;
  form.badge = $("#f-badge").value;
  const pm = $("#f-precio").value.trim();
  form.precioManual = pm === "" ? null : num(pm);
}

function pintarForm() {
  $("#f-nombre").value = form.nombre;
  $("#f-desc").value = form.descripcion;
  $("#f-link").value = form.link;
  $("#f-gramos").value = form.gramos || "";
  $("#f-piezas").value = form.piezas || 1;
  $("#f-horas").value = form.horas || 0;
  $("#f-min").value = form.minutos || 0;
  $("#f-mano").value = form.mano || 0;
  $("#f-extras").value = form.extras || 0;
  $("#f-purga").value = form.purga || 0;
  $("#f-tags").value = form.etiquetas;
  $("#f-badge").value = form.badge;
  $("#f-precio").value = form.precioManual ?? "";
  $("#photo-info").textContent = form.imagen ? "Foto lista" : (form.imagenPath ? "Usando la foto ya publicada" : "");
  $("#link-status").textContent = "";
  pintarMateriales(); pintarSwatches(); pintarFoto(); recalcular();
  $("#view-nuevo .view-title").textContent = editandoId ? "Editar producto" : "Producto nuevo";
}

function generarDescripcion() {
  leerForm();
  const n = form.nombre.trim() || "Esta pieza";
  const mat = DB.ajustes.materiales[form.materialIdx]?.nombre || "PLA";
  const c = calcular();
  const todo = (n + " " + form.etiquetas).toLowerCase();
  const es = (...kws) => kws.some(k => todo.includes(k));

  // Gancho comercial según el tipo de producto
  let gancho;
  if (es("fidget", "clicker", "click", "antiestr", "estres", "estrés"))
    gancho = `${n}: el antiestrés que no vas a querer soltar. Cada clic relaja, entretiene y ayuda a la concentración — perfecto para la escuela, la oficina o para traer en el bolsillo.`;
  else if (es("pulsera", "bracelet", "collar"))
    gancho = `${n}: un accesorio único que se arma a tu gusto. Ideal para regalar, presumir y coleccionar.`;
  else if (es("articulad", "dino", "drag", "flexi"))
    gancho = `${n}: sale de la impresora ya armado y se mueve de verdad. Articulado pieza por pieza — para jugar, coleccionar o regalar.`;
  else if (es("maceta", "lámpara", "lampara", "florero", "deco", "organizador", "portallaves"))
    gancho = `${n}: el detalle que transforma tu espacio. Diseño moderno fabricado capa a capa con acabado profesional.`;
  else if (es("juguete", "juego", "toy"))
    gancho = `${n}: diversión impresa en 3D, resistente y segura. El regalo con el que siempre quedas bien.`;
  else
    gancho = `${n}: diseño exclusivo impreso en 3D con acabado profesional. Una pieza que no vas a encontrar en cualquier tienda.`;

  const partes = [gancho];
  const tiempoTxt = c.horasTotales >= 1
    ? `${form.horas} h ${form.minutos ? form.minutos + " min" : ""}`.trim()
    : (c.horasTotales > 0 ? `${form.minutos} min` : "");
  partes.push(`Fabricado en ${mat} premium con impresión de precisión${tiempoTxt ? ` — cada pieza toma ${tiempoTxt} de máquina y se imprime al momento de tu pedido` : ""}.`);
  if (form.colores.length > 1) partes.push(`Disponible en ${form.colores.length} colores: pídelo en tu combinación favorita.`);
  partes.push("Hecho en México 🇲🇽 por MILO'S 3D. Pídelo hoy por WhatsApp y lo imprimimos para ti.");

  $("#f-desc").value = partes.join(" ");
  leerForm();
  toast("Descripción lista — edítala a tu gusto");
}

/* ==========================================================
   FLYER PROMOCIONAL (lienzo 1080×1350, estilo de la marca)
   ========================================================== */
function cargaImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

function rrect(cx, x, y, w, h, r) {
  cx.beginPath();
  cx.moveTo(x + r, y);
  cx.arcTo(x + w, y, x + w, y + h, r);
  cx.arcTo(x + w, y + h, x, y + h, r);
  cx.arcTo(x, y + h, x, y, r);
  cx.arcTo(x, y, x + w, y, r);
  cx.closePath();
}

async function generarFlyer() {
  leerForm();
  if (!form.imagen && !form.imagenPath) { toast("Primero pon la foto del producto"); return; }
  if (!form.nombre.trim()) { toast("Ponle nombre al producto"); return; }
  busy("Armando el flyer…");
  try {
    const c = calcular();
    const W = 1080, H = 1350;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const cx = cv.getContext("2d");

    // Fondo: azul profundo con degradado y cuadrícula técnica
    const bg = cx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#060b18"); bg.addColorStop(.55, "#0a1226"); bg.addColorStop(1, "#04060e");
    cx.fillStyle = bg; cx.fillRect(0, 0, W, H);
    cx.strokeStyle = "rgba(76,201,255,0.07)"; cx.lineWidth = 1;
    for (let x = 0; x <= W; x += 54) { cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, H); cx.stroke(); }
    for (let y = 0; y <= H; y += 54) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); }
    // Resplandor central
    const glow = cx.createRadialGradient(W / 2, 560, 80, W / 2, 560, 620);
    glow.addColorStop(0, "rgba(47,123,255,0.22)"); glow.addColorStop(1, "rgba(47,123,255,0)");
    cx.fillStyle = glow; cx.fillRect(0, 0, W, H);

    // Logo arriba
    try {
      const logo = await cargaImg("../assets/logo.webp");
      const lh = 170, lw = logo.width * (lh / logo.height);
      cx.shadowColor = "rgba(76,201,255,.55)"; cx.shadowBlur = 30;
      cx.drawImage(logo, (W - lw) / 2, 34, lw, lh);
      cx.shadowBlur = 0;
    } catch (e) { /* sin logo no pasa nada */ }

    // Foto del producto en marco redondeado con glow
    const foto = await cargaImg(form.imagen || ("../" + form.imagenPath));
    const FS = 640, fx = (W - FS) / 2, fy = 250;
    cx.save();
    cx.shadowColor = "rgba(76,201,255,.45)"; cx.shadowBlur = 46;
    rrect(cx, fx, fy, FS, FS, 34); cx.fillStyle = "#0d1730"; cx.fill();
    cx.shadowBlur = 0;
    rrect(cx, fx, fy, FS, FS, 34); cx.clip();
    const esc_ = Math.max(FS / foto.width, FS / foto.height);
    cx.drawImage(foto, fx + (FS - foto.width * esc_) / 2, fy + (FS - foto.height * esc_) / 2, foto.width * esc_, foto.height * esc_);
    cx.restore();
    cx.strokeStyle = "rgba(76,201,255,.6)"; cx.lineWidth = 3;
    rrect(cx, fx, fy, FS, FS, 34); cx.stroke();

    // Etiqueta naranja (badge)
    if (form.badge) {
      cx.font = "700 34px -apple-system, 'Segoe UI', sans-serif";
      const bw = cx.measureText(form.badge).width + 56;
      cx.save();
      cx.translate(fx + FS - bw * 0.45, fy + 8); cx.rotate(0.06);
      rrect(cx, 0, 0, bw, 62, 31);
      const gb = cx.createLinearGradient(0, 0, bw, 0);
      gb.addColorStop(0, "#ffd23c"); gb.addColorStop(1, "#ff9d2f");
      cx.fillStyle = gb; cx.shadowColor = "rgba(255,170,40,.5)"; cx.shadowBlur = 22; cx.fill();
      cx.shadowBlur = 0;
      cx.fillStyle = "#221600"; cx.textAlign = "center"; cx.textBaseline = "middle";
      cx.fillText(form.badge, bw / 2, 33);
      cx.restore();
    }

    // Nombre del producto (ajusta tamaño al ancho)
    cx.textAlign = "center"; cx.textBaseline = "alphabetic";
    let fz = 72;
    cx.font = `800 ${fz}px -apple-system, 'Segoe UI', sans-serif`;
    while (cx.measureText(form.nombre.toUpperCase()).width > W - 120 && fz > 34) {
      fz -= 4; cx.font = `800 ${fz}px -apple-system, 'Segoe UI', sans-serif`;
    }
    const grad = cx.createLinearGradient(0, 950, 0, 1020);
    grad.addColorStop(0, "#ffffff"); grad.addColorStop(.5, "#bcd0f0"); grad.addColorStop(1, "#7e97c4");
    cx.fillStyle = grad;
    cx.shadowColor = "rgba(76,201,255,.5)"; cx.shadowBlur = 26;
    cx.fillText(form.nombre.toUpperCase(), W / 2, 1005);
    cx.shadowBlur = 0;

    // Burbuja de precio
    const precioTxt = money(c.precio);
    cx.font = "900 76px -apple-system, 'Segoe UI', sans-serif";
    const pw = cx.measureText(precioTxt).width + 110;
    const px = (W - pw) / 2, py = 1050;
    rrect(cx, px, py, pw, 112, 56);
    const gp = cx.createLinearGradient(px, 0, px + pw, 0);
    gp.addColorStop(0, "#4cc9ff"); gp.addColorStop(1, "#2f7bff");
    cx.fillStyle = gp; cx.shadowColor = "rgba(76,201,255,.6)"; cx.shadowBlur = 34; cx.fill();
    cx.shadowBlur = 0;
    cx.fillStyle = "#021226"; cx.textAlign = "center"; cx.textBaseline = "middle";
    cx.fillText(precioTxt, W / 2, py + 60);

    // Colores disponibles
    if (form.colores.length) {
      const n = Math.min(form.colores.length, 9), R = 17, gap = 50;
      const x0 = W / 2 - ((n - 1) * gap) / 2;
      form.colores.slice(0, 9).forEach((col, i) => {
        cx.beginPath(); cx.arc(x0 + i * gap, 1216, R, 0, Math.PI * 2);
        cx.fillStyle = col; cx.fill();
        cx.strokeStyle = "rgba(255,255,255,.55)"; cx.lineWidth = 2.5; cx.stroke();
      });
    }

    // Pie: contacto
    cx.font = "700 34px -apple-system, 'Segoe UI', sans-serif";
    cx.fillStyle = "#9fb0d0";
    cx.fillText("milos3d.com  ·  WhatsApp 442 783 1563", W / 2, 1305);

    const data = cv.toDataURL("image/jpeg", 0.92);
    $("#flyer-img").src = data;
    $("#flyer-out").hidden = false;
    $("#flyer-dl").href = data;
    $("#flyer-dl").download = `flyer-${slug(form.nombre)}.jpg`;
    form._flyer = data;
    toast("Flyer listo 🖼️");
  } catch (e) {
    console.error(e);
    toast("No se pudo armar el flyer — revisa la foto");
  }
  unbusy();
}

async function compartirFlyer() {
  if (!form._flyer) return toast("Genera primero el flyer");
  try {
    const blob = await (await fetch(form._flyer)).blob();
    const file = new File([blob], `flyer-${slug(form.nombre)}.jpg`, { type: "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: form.nombre });
    } else {
      toast("Tu navegador no comparte archivos — usa Descargar");
    }
  } catch (e) { /* usuario canceló */ }
}

function limpiarForm() {
  form = nuevoForm();
  editandoId = null;
  fotosMW = [];
  pintarForm();
  pintarFotosMW();
  const fo = $("#flyer-out"); if (fo) { fo.hidden = true; $("#flyer-img").removeAttribute("src"); }
  $("#f-paste").value = "";
  window.scrollTo(0, 0);
}

function guardarBorrador(silencioso) {
  leerForm();
  if (!form.nombre.trim()) { toast("Ponle nombre al producto"); return null; }
  const c = calcular();
  if (!form.id) form.id = idUnico(slug(form.nombre));
  const previo = DB.productos.find(p => p.id === form.id) || {};

  const registro = {
    ...JSON.parse(JSON.stringify(form)),
    precio: c.precio,
    costo: Math.round(c.costoPieza),
    estado: previo.estado || "borrador",
    visible: previo.visible !== false,
    creadoPor: previo.creadoPor || form.creadoPor || yo(),
    costosPor: previo.costosPor || form.costosPor || "",
    publicadoPor: previo.publicadoPor || form.publicadoPor || "",
    actualizado: new Date().toISOString()
  };

  // Quien deja completos los datos de costo queda registrado.
  if (!registro.costosPor && tieneCostos(registro)) registro.costosPor = yo();

  const i = DB.productos.findIndex(p => p.id === registro.id);
  if (i >= 0) DB.productos[i] = { ...DB.productos[i], ...registro };
  else DB.productos.unshift(registro);
  editandoId = registro.id;
  form.creadoPor = registro.creadoPor;
  form.costosPor = registro.costosPor;
  guardar();
  pintarChecklist();
  if (!silencioso) {
    toast("Borrador guardado 💾");
    subirBorradores();   // que lo vean los otros dos celulares
  }
  return registro;
}

/* ---------- ¿Qué le falta a la ficha? ---------- */
function tieneCostos(p) {
  return num(p.gramos) > 0 && (num(p.horas) > 0 || num(p.minutos) > 0);
}

function faltantes(p) {
  const lista = [];
  lista.push({
    ok: !!String(p.nombre || "").trim(), texto: "Nombre del producto",
    ayuda: "Cómo se va a llamar en la tienda."
  });
  lista.push({
    ok: !!(p.imagen || p.imagenPath), texto: "Foto del diseño",
    ayuda: "Toma la foto de la pieza o sube el screenshot."
  });
  lista.push({
    ok: num(p.gramos) > 0, texto: "Gramos de filamento",
    ayuda: "Del laminador o de la liga de MakerWorld."
  });
  lista.push({
    ok: num(p.horas) > 0 || num(p.minutos) > 0, texto: "Tiempo de impresión",
    ayuda: "Horas y minutos que tarda la pieza."
  });
  lista.push({
    ok: num(p.precioManual ?? p.precio) > 0, texto: "Precio",
    ayuda: "Sale solo al llenar gramos y tiempo."
  });
  return lista;
}

function pintarChecklist() {
  const p = { ...form, precio: calcular().precio };
  const lista = faltantes(p);
  const faltan = lista.filter(x => !x.ok);
  const cont = $("#checklist");

  cont.innerHTML = faltan.length
    ? lista.map(x => `
        <div class="chk ${x.ok ? "ok" : "falta"}">
          <span class="mark">${x.ok ? "✓" : "○"}</span>
          <span>${x.texto}${x.ok ? "" : `<small>${x.ayuda}</small>`}</span>
        </div>`).join("")
    : `<div class="chk-listo"><span>✓</span><span>Ficha completa — lista para publicar</span></div>`;

  const btn = $("#btn-publicar");
  btn.disabled = faltan.length > 0;
  $("#publicar-hint").textContent = faltan.length
    ? `${faltan.length === 1 ? "Falta un dato" : `Faltan ${faltan.length} datos`}. Guárdalo como borrador y quien tenga los datos de impresión lo completa.`
    : "Te muestro cómo se va a ver antes de subirlo.";
}

function idUnico(base) {
  let id = base, n = 2;
  while (DB.productos.some(p => p.id === id && p.id !== editandoId)) id = `${base}-${n++}`;
  return id;
}

function editarProducto(id) {
  const p = DB.productos.find(x => x.id === id);
  if (!p) return;
  form = { ...nuevoForm(), ...p, precioManual: p.precioManual ?? p.precio ?? null };
  editandoId = id;
  irA("nuevo");
  pintarForm();
}

/* ==========================================================
   GITHUB
   ========================================================== */
function gh() { return { ...DB.ajustes.gh, token: SECRETOS.ghToken || "" }; }
function ghOk() { const g = gh(); return !!(g.owner && g.repo && g.token); }

/* ---------- Pedirle el token al servicio, con el código de 2 pasos ---------- */
async function pedirTokenAlServicio(codigo, aparato) {
  const base = pagosBase();
  if (!base) return { ok: false, error: "Falta la dirección del servicio." };
  try {
    const r = await fetch(base + "/panel/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(codigo ? { usuario: DB.ajustes.usuario, codigo } : { usuario: DB.ajustes.usuario, aparato })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.token) return { ok: false, error: d.error || "Código incorrecto.", vencido: !!d.aparatoVencido };
    return { ok: true, token: d.token, aparato: d.aparato };
  } catch (e) {
    return { ok: false, error: "No se pudo contactar al servicio." };
  }
}

async function ghFetch(path, opts = {}) {
  const g = gh();
  const url = `https://api.github.com/repos/${g.owner}/${g.repo}/contents/${path}`;
  const r = await fetch(url, {
    ...opts,
    headers: {
      "Authorization": `Bearer ${g.token}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...(opts.headers || {})
    }
  });
  return r;
}

async function ghLeer(path) {
  const g = gh();
  const r = await ghFetch(`${path}?ref=${encodeURIComponent(g.branch || "main")}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.json().catch(() => ({}))).message || "error al leer"}`);
  return r.json();
}

async function ghEscribir(path, contenidoB64, mensaje, sha) {
  const g = gh();
  const r = await ghFetch(path, {
    method: "PUT",
    body: JSON.stringify({
      message: mensaje,
      content: contenidoB64,
      branch: g.branch || "main",
      ...(sha ? { sha } : {})
    })
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(`GitHub ${r.status}: ${j.message || "no se pudo escribir"}`);
  }
  return r.json();
}

async function probarConexion() {
  if (!ghOk()) {
    const g = gh();
    $("#s-test-msg").textContent = (g.owner && g.repo && !g.token)
      ? "Falta el token en ESTE aparato. El token no viaja de un celular a otro: cada quien pega el suyo aquí, o se prende la verificación de 2 pasos y entonces lo entrega el servicio."
      : "Faltan datos (usuario, repo o token).";
    return false;
  }
  busy("Probando conexión…");
  try {
    const j = await ghLeer("products.json");
    unbusy();
    if (!j) { $("#s-test-msg").textContent = "Conectado, pero no encontré products.json en esa rama."; return false; }
    $("#s-test-msg").textContent = "✅ Conectado. El sitio está listo para recibir publicaciones.";
    $("#sync-pill").textContent = "conectado"; $("#sync-pill").className = "pill ok";
    return true;
  } catch (e) {
    unbusy();
    $("#s-test-msg").textContent = "❌ " + e.message;
    $("#sync-pill").textContent = "sin conectar"; $("#sync-pill").className = "pill bad";
    return false;
  }
}

/* ---------- Revisión obligatoria antes de publicar ---------- */
function revisarYPublicar() {
  const p = guardarBorrador(true);
  if (!p) return;

  const faltan = faltantes(p).filter(x => !x.ok);
  if (faltan.length) {
    toast("Todavía falta: " + faltan.map(x => x.texto.toLowerCase()).join(", "));
    return;
  }
  if (!ghOk()) { toast("Conecta el sitio primero (Ajustes)"); irA("ajustes"); return; }

  const src = imgSrc(p);
  const tags = (p.etiquetas || "").split(",").map(t => t.trim()).filter(Boolean);
  const yaEsta = p.estado === "publicado";
  const c = calcular();

  mostrarHoja("Así se va a ver", `
    <p class="hint" style="margin:0 0 14px">Revisa que todo esté bien. Al confirmar, esto aparece en milos3d.com.</p>

    <div class="previa">
      <div class="previa-img">
        ${p.badge ? `<span class="previa-badge">${esc(p.badge)}</span>` : ""}
        ${src ? `<img src="${esc(src)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'vacia',textContent:'🦖'}))">` : `<div class="vacia">🦖</div>`}
      </div>
      <div class="previa-body">
        <div class="previa-nombre">${esc(p.nombre)}</div>
        <div class="previa-desc">${esc(p.descripcion) || '<i>Sin descripción</i>'}</div>
        ${tags.length ? `<div class="previa-tags">${tags.map(t => `<span class="previa-tag">${esc(t)}</span>`).join("")}</div>` : ""}
        ${p.colores?.length ? `<div class="previa-colores"><span class="muted small">Color:</span>${p.colores.map(x => `<i style="background:${esc(x)}"></i>`).join("")}</div>` : ""}
        <div class="previa-foot">
          <span class="previa-precio">${money(p.precio)} <small>c/u</small></span>
          <span class="previa-add">+ Agregar</span>
        </div>
      </div>
    </div>

    <div class="previa-nota">
      Cuesta <b>${money(c.costoPieza)}</b> hacerlo · se vende en <b>${money(p.precio)}</b> ·
      ganas <b>${money(c.utilidad)}</b> (${c.margenReal.toFixed(0)}%).<br>
      <span class="muted">${num(p.gramos)} g · ${num(p.horas)}h ${num(p.minutos)}m${c.piezas > 1 ? ` · ${c.piezas} piezas por impresión` : ""}</span>
    </div>

    <div class="previa-nota" style="margin-top:10px">
      Lo dio de alta <b>${esc(p.creadoPor || "—")}</b> ·
      datos de impresión de <b>${esc(p.costosPor || yo())}</b> ·
      lo publica <b>${esc(yo())}</b>
      ${yaEsta ? "<br><span class=\"muted\">Ya estaba publicado: se reemplaza la versión que está en el sitio.</span>" : ""}
    </div>
  `, `<button class="btn btn-ghost" onclick="cerrarHoja()">Volver a editar</button>
      <button class="btn btn-primary" id="confirmar-publicar">🚀 ${yaEsta ? "Actualizar" : "Publicar"}</button>`);

  $("#confirmar-publicar").addEventListener("click", () => { cerrarHoja(); publicar(); });
}

/* ---------- Publicar ---------- */
async function publicar() {
  const p = guardarBorrador(true);
  if (!p) return;
  if (!ghOk()) { toast("Conecta el sitio primero (Ajustes)"); irA("ajustes"); return; }
  if (!p.imagen && !p.imagenPath) { if (!confirm("No hay foto. ¿Publicar sin imagen?")) return; }

  try {
    let imagenPath = p.imagenPath;

    if (p.imagen) {
      busy("Subiendo la foto…");
      const ext = p.imagen.startsWith("data:image/webp") ? "webp" : "jpg";
      imagenPath = `images/${p.id}.${ext}`;
      const b64 = p.imagen.split(",")[1];
      const prev = await ghLeer(imagenPath);
      await ghEscribir(imagenPath, b64, `Foto de ${p.nombre}`, prev?.sha);
    }

    busy("Actualizando el catálogo…");
    const archivo = await ghLeer("products.json");
    if (!archivo) throw new Error("No encontré products.json en el repositorio.");
    const data = JSON.parse(b64dec(archivo.content));
    data.productos = data.productos || [];

    const ficha = {
      id: p.id,
      nombre: p.nombre,
      descripcion: p.descripcion || "",
      precio: Math.round(p.precio),
      imagen: imagenPath || "",
      badge: p.badge || "",
      colores: p.colores || [],
      etiquetas: (p.etiquetas || "").split(",").map(s => s.trim()).filter(Boolean),
      visible: p.visible !== false
    };

    const i = data.productos.findIndex(x => x.id === p.id);
    if (i >= 0) data.productos[i] = { ...data.productos[i], ...ficha };
    else {
      const ej = data.productos.findIndex(x => x.id === "ejemplo-producto");
      if (ej >= 0) data.productos.splice(ej, 0, ficha); else data.productos.push(ficha);
    }

    await ghEscribir("products.json", b64enc(JSON.stringify(data, null, 2)),
      `Producto: ${p.nombre}`, archivo.sha);

    const reg = DB.productos.find(x => x.id === p.id);
    reg.estado = "publicado";
    reg.imagenPath = imagenPath;
    reg.imagen = "";               // ya vive en el repo, no ocupamos la copia local
    reg.publicadoPor = yo();
    reg.publicado = new Date().toISOString();
    reg.actualizado = new Date().toISOString();
    guardar();
    subirBorradores();             // sale de la lista compartida de pendientes

    unbusy();
    mostrarHoja("🚀 ¡Publicado!", `
      <p><b>${esc(p.nombre)}</b> ya está en camino a milos3d.com.</p>
      <p class="hint">Publicado por ${esc(yo())}.</p>
      <p class="hint">GitHub tarda alrededor de un minuto en actualizar la página. Si no lo ves, recarga en unos momentos.</p>
    `, `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>
        <a class="btn btn-primary" href="https://www.milos3d.com/#catalogo" target="_blank" rel="noopener">Ver el sitio</a>`);
    limpiarForm();
    renderCatalogo();
  } catch (e) {
    unbusy();
    console.error(e);
    alert("No se pudo publicar.\n\n" + e.message);
  }
}

/* ==========================================================
   BORRADORES COMPARTIDOS
   Los tres celulares ven los mismos pendientes. Viajan por el
   repositorio, igual que el catálogo. Van los datos de la ficha
   (nombre, foto, liga, gramos, tiempo) — NO los costos ni los
   márgenes, que se quedan en los Ajustes de cada celular.
   ========================================================== */
const CAMPOS_BORRADOR = [
  "id", "nombre", "descripcion", "link", "imagenPath", "gramos", "piezas",
  "horas", "minutos", "mano", "extras", "colores", "etiquetas", "badge",
  "creadoPor", "costosPor", "actualizado"
];

function aBorrador(p) {
  const o = {};
  CAMPOS_BORRADOR.forEach(k => { if (p[k] !== undefined && p[k] !== "") o[k] = p[k]; });
  return o;
}

let subiendoBorradores = false;

async function subirFotoBorrador(p) {
  if (!p.imagen) return;                 // sin foto nueva pendiente, nada que hacer
  const ext = p.imagen.startsWith("data:image/webp") ? "webp" : "jpg";
  const ruta = `images/${p.id}.${ext}`;
  const previo = await ghLeer(ruta);
  await ghEscribir(ruta, p.imagen.split(",")[1], `Foto del borrador ${p.nombre}`, previo?.sha);
  p.imagenPath = ruta;   // ya vive en el repo: los otros celulares la pueden ver
  p.imagen = "";         // deja de estar pendiente
}

async function subirBorradores() {
  if (!ghOk() || subiendoBorradores) return;
  subiendoBorradores = true;
  try {
    for (const p of DB.productos.filter(x => x.estado !== "publicado" && x.imagen)) {
      try { await subirFotoBorrador(p); }
      catch (e) { console.warn("Foto del borrador no subió:", e.message); }
    }
    guardar();

    const archivo = await ghLeer("borradores.json");
    const remotos = archivo ? JSON.parse(b64dec(archivo.content)) : { borradores: [] };
    const porId = new Map((remotos.borradores || []).map(b => [b.id, b]));

    DB.productos.forEach(p => {
      if (p.estado === "publicado") { porId.delete(p.id); return; }   // ya no es pendiente
      const remoto = porId.get(p.id);
      if (!remoto || (p.actualizado || "") >= (remoto.actualizado || "")) porId.set(p.id, aBorrador(p));
    });

    const nuevo = { actualizado: new Date().toISOString(), borradores: [...porId.values()] };
    const antes = archivo ? b64dec(archivo.content) : "";
    const texto = JSON.stringify(nuevo, null, 2);
    if (antes.replace(/"actualizado": "[^"]*",?\n/, "") === texto.replace(/"actualizado": "[^"]*",?\n/, "")) return;

    await ghEscribir("borradores.json", b64enc(texto),
      `Borradores actualizados por ${yo()}`, archivo?.sha);
  } catch (e) {
    console.warn("No se pudieron compartir los borradores:", e.message);
  } finally {
    subiendoBorradores = false;
  }
}

async function bajarBorradores() {
  try {
    const r = await fetch("../borradores.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return 0;
    const data = await r.json();
    let nuevos = 0;
    (data.borradores || []).forEach(b => {
      const local = DB.productos.find(x => x.id === b.id);
      if (!local) {
        DB.productos.unshift({ ...nuevoForm(), ...b, estado: "borrador", visible: true, precioManual: null });
        nuevos++;
      } else if (local.estado !== "publicado" && (b.actualizado || "") > (local.actualizado || "")) {
        Object.assign(local, b);   // el otro celular lo dejó más nuevo
        nuevos++;
      }
    });
    if (nuevos) guardar();
    return nuevos;
  } catch (e) { return 0; }
}

/* ---------- Traer lo que ya está publicado ---------- */
async function sincronizarCatalogo(avisar) {
  try {
    const r = await fetch("../products.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return;
    const data = await r.json();
    let nuevos = 0;
    (data.productos || []).forEach(p => {
      if (p.id === "ejemplo-producto") return;
      if (DB.productos.some(x => x.id === p.id)) {
        const l = DB.productos.find(x => x.id === p.id);
        l.estado = "publicado";
        if (!l.imagenPath) l.imagenPath = p.imagen || "";
      } else {
        DB.productos.push({
          ...nuevoForm(),
          id: p.id, nombre: p.nombre, descripcion: p.descripcion || "",
          imagenPath: p.imagen || "", precio: p.precio || 0, costo: 0,
          badge: p.badge || "", colores: p.colores || [],
          etiquetas: (p.etiquetas || []).join(", "),
          precioManual: p.precio || null,
          visible: p.visible !== false, estado: "publicado", importado: true
        });
        nuevos++;
      }
    });
    const deOtros = await bajarBorradores();
    if (nuevos) guardar();
    if (avisar) {
      const partes = [];
      if (nuevos) partes.push(`${nuevos} del sitio`);
      if (deOtros) partes.push(`${deOtros} pendiente(s) de la familia`);
      toast(partes.length ? "Sincronizado: " + partes.join(" y ") : "Todo al día");
    } else if (deOtros) {
      renderCatalogo();
    }
  } catch (e) { /* offline: seguimos con lo local */ }
}

/* ==========================================================
   CATÁLOGO
   ========================================================== */
function imgSrc(p) {
  if (p.imagen) return p.imagen;
  if (p.imagenPath) return "../" + p.imagenPath;
  return "";
}

function renderCatalogo() {
  const lista = DB.productos.filter(p => filtroCat === "todos" || p.estado === filtroCat);
  const pendientes = DB.productos.filter(p => p.estado !== "publicado" && faltantes(p).some(x => !x.ok)).length;
  const aviso = $("#cat-aviso");
  if (aviso) {
    aviso.innerHTML = pendientes
      ? `<span>⏳ ${pendientes} producto(s) esperan datos de impresión</span>`
      : "";
  }
  const cont = $("#cat-list");
  if (!lista.length) {
    cont.innerHTML = `<div class="empty">Nada por aquí todavía.<br>Crea tu primer producto en la pestaña <b>Nuevo</b>.</div>`;
    return;
  }
  cont.innerHTML = lista.map(p => {
    const src = imgSrc(p);
    return `
    <div class="item" data-id="${esc(p.id)}">
      ${src ? `<img class="item-img" src="${esc(src)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'item-img',textContent:'🦖'}))">`
            : `<div class="item-img">🦖</div>`}
      <div class="item-body">
        <div class="item-name">${esc(p.nombre)}</div>
        <div class="item-meta">
          ${p.estado === "publicado"
            ? `<span class="badge publicado">publicado</span>`
            : faltantes(p).some(x => !x.ok)
              ? `<span class="badge borrador">falta ${faltantes(p).filter(x => !x.ok).length}</span>`
              : `<span class="badge aprobada">listo para publicar</span>`}
          ${p.visible === false ? ' <span class="badge borrador">oculto</span>' : ""}
        </div>
        <div class="item-meta">
          ${p.gramos ? `${p.gramos} g · ` : ""}${p.costo ? `costo ${money(p.costo)} · ` : ""}<span class="item-price">${money(p.precio || 0)}</span>
        </div>
        <div class="firma">${firmaDe(p)}</div>
      </div>
      <button class="icon-btn" data-menu="${esc(p.id)}">⋯</button>
    </div>`;
  }).join("");

  cont.querySelectorAll("[data-menu]").forEach(b =>
    b.addEventListener("click", () => menuProducto(b.dataset.menu)));
}

function firmaDe(p) {
  const partes = [];
  if (p.creadoPor) partes.push(`alta <b>${esc(p.creadoPor)}</b>`);
  if (p.costosPor) partes.push(`datos <b>${esc(p.costosPor)}</b>`);
  if (p.publicadoPor) partes.push(`publicó <b>${esc(p.publicadoPor)}</b>`);
  return partes.join(" · ");
}

function menuProducto(id) {
  const p = DB.productos.find(x => x.id === id);
  if (!p) return;
  mostrarHoja(p.nombre, `
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();editarProducto('${esc(id)}')">✏️ Editar</button>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();publicarExistente('${esc(id)}')">🚀 ${p.estado === "publicado" ? "Volver a publicar" : "Publicar"}</button>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();toggleVisible('${esc(id)}')">${p.visible === false ? "👁️ Mostrar en el sitio" : "🙈 Ocultar del sitio"}</button>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();cotizarDesde('${esc(id)}')">🧾 Cotizar este producto</button>
    <button class="btn btn-danger btn-block" onclick="cerrarHoja();borrarProducto('${esc(id)}')">🗑️ Borrar del panel</button>
  `, `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>`);
}

function publicarExistente(id) { editarProducto(id); setTimeout(revisarYPublicar, 250); }

async function toggleVisible(id) {
  const p = DB.productos.find(x => x.id === id);
  p.visible = p.visible === false;
  guardar(); renderCatalogo();
  if (p.estado === "publicado" && ghOk()) {
    try {
      busy("Actualizando el sitio…");
      const archivo = await ghLeer("products.json");
      const data = JSON.parse(b64dec(archivo.content));
      const i = data.productos.findIndex(x => x.id === id);
      if (i >= 0) {
        data.productos[i].visible = p.visible;
        await ghEscribir("products.json", b64enc(JSON.stringify(data, null, 2)),
          `${p.visible ? "Mostrar" : "Ocultar"} ${p.nombre}`, archivo.sha);
      }
      unbusy(); toast(p.visible ? "Visible en el sitio" : "Oculto del sitio");
    } catch (e) { unbusy(); alert("No se pudo actualizar el sitio.\n\n" + e.message); }
  } else toast("Guardado");
}

function borrarProducto(id) {
  const p = DB.productos.find(x => x.id === id);
  if (!confirm(`¿Borrar “${p.nombre}” del panel?\n\nEsto NO lo quita del sitio — para eso usa “Ocultar del sitio”.`)) return;
  DB.productos = DB.productos.filter(x => x.id !== id);
  guardar(); renderCatalogo(); toast("Borrado del panel");
}

/* ==========================================================
   INVENTARIO DE PRE-IMPRESOS
   ----------------------------------------------------------
   Los clickers y los charms no se imprimen por pedido: se
   imprimen por tandas, abecedarios completos, para ahorrar
   tiempo y filamento. Entonces armar un nombre no es imprimir:
   es surtir de lo que hay. Esto lleva la cuenta de qué letras
   y figuras quedan en cada color.

   Lo que se publica al sitio es una versión recortada: sirve
   para que la tienda no ofrezca lo que no existe, pero NO dice
   cuánto hay de verdad — las cantidades salen topadas en 9.
   ========================================================== */
const ABC = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".split("");
const FIGURAS = ["Corazón", "Moño", "Estrella", "Huella"];
/* Las piezas con las que se arma un clicker. No son letras: un clicker
   es una cadena —un inicio, los medios que quieras, y un final—, así que
   se cuentan por separado. El inicio viene en dos versiones según lleve
   o no argolla de llavero. */
const MODULOS = ["Inicio", "Inicio sin llavero", "Medio", "Final"];
const INICIOS = ["Inicio", "Inicio sin llavero"];
const TOPE_PUBLICO = 9;

/* Los colores con los que arranca: los que de verdad hay en la casa. */
function inventarioVacio() {
  return {
    colores: [
      { nombre: "Rosa pastel", hex: "#f7a8c4" }, { nombre: "Menta", hex: "#7fd8c8" },
      { nombre: "Baby blue", hex: "#a9d8ea" }, { nombre: "Morado", hex: "#8e6bc8" },
      { nombre: "Turquesa", hex: "#19b5b0" }, { nombre: "Azul rey", hex: "#1b4fd0" },
      { nombre: "Rojo", hex: "#d93025" }, { nombre: "Verde", hex: "#3fa45b" },
      { nombre: "Rosa fosfo", hex: "#ff2d87" }, { nombre: "Milky pink", hex: "#f6d2dd" },
      { nombre: "Amarillo", hex: "#f2d33c" }, { nombre: "Naranja", hex: "#ff8c42" },
      { nombre: "Blanco", hex: "#f7f7f2" }
    ],
    piezas: {},
    actualizado: null
  };
}

/* Cuántos clickers COMPLETOS se pueden armar hoy de un color.
   Manda la pieza más escasa de las dos que no se pueden saltar: el
   inicio y el final. Los medios sólo alargan la cadena. Esto es lo que
   de verdad se puede vender: tener 27 inicios y ningún final son cero
   clickers, por mucho que el total de piezas se vea bonito. */
function clickersArmables(color) {
  const inicio = INICIOS.reduce((s, k) => s + stock(color, k), 0);
  return Math.min(inicio, stock(color, "Final"));
}

const inv = () => (DB.inventario = DB.inventario || inventarioVacio());
const stock = (color, pieza) => num(inv().piezas?.[color]?.[pieza]) || 0;
const piezasDeColor = (color) => inv().piezas?.[color] || {};
const totalColor = (color) => Object.values(piezasDeColor(color)).reduce((a, b) => a + num(b), 0);

function ponerStock(color, pieza, cantidad) {
  const i = inv();
  i.piezas[color] = i.piezas[color] || {};
  const n = Math.max(0, Math.round(num(cantidad)));
  if (n === 0) delete i.piezas[color][pieza];
  else i.piezas[color][pieza] = n;
  i.actualizado = new Date().toISOString();
  guardar();
}

/* ---------- La pantalla ---------- */
function renderInventario() {
  const i = inv();
  const conStock = i.colores.filter(c => totalColor(c.nombre) > 0).length;
  const piezasTotales = i.colores.reduce((s, c) => s + totalColor(c.nombre), 0);
  $("#inv-totales").innerHTML = `
    <div class="tot"><span>Colores</span><strong>${i.colores.length}</strong></div>
    <div class="tot"><span>Con piezas</span><strong>${conStock}</strong></div>
    <div class="tot"><span>Piezas</span><strong>${piezasTotales}</strong></div>`;

  $("#inv-colores").innerHTML = i.colores.map((c, idx) => {
    const t = totalColor(c.nombre);
    return `
    <div class="mini">
      <span class="swatch" style="background:${esc(c.hex)}"></span>
      <span class="grow">${esc(c.nombre)}</span>
      <b class="${t ? "" : "dim"}">${t} pz</b>
      <button class="btn btn-mini btn-ghost" data-inv-ver="${idx}">Ver</button>
      <button class="icon-btn" data-inv-del="${idx}">✕</button>
    </div>`;
  }).join("") || `<p class="hint">Agrega un color para empezar.</p>`;

  $$("#inv-colores [data-inv-ver]").forEach(b => b.addEventListener("click", () => {
    colorAbierto = i.colores[+b.dataset.invVer].nombre;
    pintarPiezas();
  }));
  $$("#inv-colores [data-inv-del]").forEach(b => b.addEventListener("click", () => {
    const c = i.colores[+b.dataset.invDel];
    if (totalColor(c.nombre) && !confirm(`${c.nombre} tiene ${totalColor(c.nombre)} piezas. ¿Quitar el color de todos modos?`)) return;
    i.colores.splice(+b.dataset.invDel, 1);
    delete i.piezas[c.nombre];
    if (colorAbierto === c.nombre) colorAbierto = null;
    guardar(); renderInventario(); pintarPiezas();
  }));

  pintarPiezas();
  pintarFormImpresion();
  pintarBitacora();
  pintarFilamento();
  pintarTerminados();
}

function pintarPiezas() {
  const cont = $("#inv-piezas");
  if (!cont) return;
  if (!colorAbierto) {
    cont.innerHTML = `<p class="hint">Toca <b>Ver</b> en un color para contar sus letras y figuras.</p>`;
    return;
  }
  const c = inv().colores.find(x => x.nombre === colorAbierto);
  if (!c) { cont.innerHTML = ""; return; }

  const celda = (pieza, etiqueta) => {
    const n = stock(colorAbierto, pieza);
    return `<button class="pz ${n ? "" : "vacia"}" data-pz="${esc(pieza)}">
      <span class="pz-l">${esc(etiqueta || pieza)}</span><span class="pz-n">${n}</span></button>`;
  };

  cont.innerHTML = `
    <div class="inv-head">
      <span class="swatch" style="background:${esc(c.hex)}"></span>
      <b class="grow">${esc(c.nombre)}</b>
      <span class="dim">${totalColor(c.nombre)} piezas</span>
    </div>
    ${(() => {
      const armables = clickersArmables(colorAbierto);
      const inicio = INICIOS.reduce((s, k) => s + stock(colorAbierto, k), 0);
      const fin = stock(colorAbierto, "Final");
      if (!inicio && !fin) return "";
      const falta = inicio === armables ? "inicios" : "finales";
      return `<p class="hint ${armables ? "" : "inv-alerta"}">
        Con esto armas <b>${armables} clicker${armables === 1 ? "" : "s"} completo${armables === 1 ? "" : "s"}</b>
        en ${esc(colorAbierto)}${armables === 0
          ? `. No alcanza: tienes ${inicio} inicio(s) y ${fin} final(es), y hace falta uno de cada uno.`
          : `, porque te topas en los ${falta} (${Math.min(inicio, fin)}).`}</p>`;
    })()}
    <h4 class="inv-sub">Piezas de clicker</h4>
    <div class="pz-grid figs">${MODULOS.map(m => celda(m, m)).join("")}</div>
    <button class="btn btn-ghost btn-block" id="inv-tanda">➕ Entró una tanda de abecedarios</button>
    <h4 class="inv-sub">Letras</h4>
    <div class="pz-grid">${ABC.map(l => celda(l)).join("")}</div>
    <h4 class="inv-sub">Figuras</h4>
    <div class="pz-grid figs">${FIGURAS.map(f => celda(f, f)).join("")}</div>
    <p class="hint">Toca una pieza para corregir su cantidad.</p>`;

  cont.querySelectorAll("[data-pz]").forEach(b => b.addEventListener("click", () => {
    const pieza = b.dataset.pz;
    const actual = stock(colorAbierto, pieza);
    const r = prompt(`${pieza} en ${colorAbierto} — ¿cuántas hay?`, String(actual));
    if (r === null) return;
    ponerStock(colorAbierto, pieza, num(r));
    renderInventario();
  }));

  $("#inv-tanda").addEventListener("click", () => {
    const r = prompt(`¿Cuántos abecedarios completos entraron en ${colorAbierto}?`, "1");
    if (r === null) return;
    const n = Math.max(0, Math.round(num(r)));
    if (!n) return;
    ABC.forEach(l => ponerStock(colorAbierto, l, stock(colorAbierto, l) + n));
    renderInventario();
    toast(`+${n} de cada letra en ${colorAbierto}`);
  });
}

/* ==========================================================
   FILAMENTO EN CASA
   ----------------------------------------------------------
   Cuántos kilos quedan y de qué. No es lo mismo que el costo
   por kilo de Ajustes: eso es lo que vale, esto es lo que hay.
   Sirve para dos cosas: no quedarse a media impresión, y saber
   qué volver a pedir antes de que se acabe.
   ========================================================== */
const FIL_BAJO = 0.25;   // kg a partir de los cuales ya urge pedir

const hoyISO = () => new Date().toISOString().slice(0, 10);
const filKey = (f) => normNombre(`${f.marca}|${f.tipo}|${f.color}`);

function agregarFilamento(marca, tipo, color, kg) {
  if (!Array.isArray(DB.filamentos)) DB.filamentos = [];
  const nuevo = { marca: String(marca || "").trim(), tipo: String(tipo || "").trim(),
                  color: String(color || "").trim(), kg: Math.max(0, num(kg)) };
  if (!nuevo.color) return null;
  // La misma bobina capturada dos veces no son dos renglones: se
  // actualiza el kilaje, que es el dato que cambia.
  const ya = DB.filamentos.find(f => filKey(f) === filKey(nuevo));
  if (ya) { ya.kg = nuevo.kg; guardar(); return ya; }
  nuevo.id = "f" + Date.now() + Math.random().toString(36).slice(2, 6);
  DB.filamentos.push(nuevo);
  guardar();
  return nuevo;
}

/* Descuenta gramos de la bobina que mejor empate por color. Si no hay
   ninguna, no pasa nada: el registro de la impresión vale igual. */
function gastarFilamento(color, gramos) {
  const g = num(gramos);
  if (!g || !Array.isArray(DB.filamentos)) return null;
  const f = DB.filamentos.find(x => normNombre(x.color) === normNombre(color));
  if (!f) return null;
  f.kg = Math.max(0, Math.round((num(f.kg) - g / 1000) * 1000) / 1000);
  guardar();
  return f;
}

/* Pegado desde una hoja o una lista escrita a mano:
     Marca · Tipo · Color · kg
   Con 3 columnas se asume que falta la marca. */
function importarFilamentoPegado(texto) {
  const lineas = String(texto || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lineas.length) return { error: "No pegaste nada." };
  let n = 0, kgTotal = 0;
  lineas.forEach((linea, idx) => {
    const col = linea.split(/\t|·|\||;|,/).map(s => s.trim()).filter(s => s !== "");
    if (col.length < 2) return;
    if (idx === 0 && /marca|tipo|color/i.test(col[0])) return;
    const kg = num(String(col[col.length - 1]).replace(/[^\d.,-]/g, "").replace(",", "."));
    const campos = col.slice(0, -1);
    if (!campos.length || !/[a-záéíóúñ]/i.test(campos.join(""))) return;
    const [marca, tipo, color] = campos.length >= 3
      ? [campos[0], campos[1], campos.slice(2).join(" ")]
      : campos.length === 2 ? ["Bambu", campos[0], campos[1]] : ["Bambu", "PLA", campos[0]];
    if (agregarFilamento(marca, tipo, color, kg)) { n++; kgTotal += kg; }
  });
  return n ? { bobinas: n, kg: Math.round(kgTotal * 100) / 100 }
           : { error: "No reconocí ninguna línea con color y kilos." };
}

/* ==========================================================
   PRODUCTOS TERMINADOS
   ----------------------------------------------------------
   La caja de cosas ya impresas y listas para vender: el dumpling,
   el perrito, los llaveros. No son piezas de clicker ni filamento,
   son producto terminado con su precio.

   Lo que lo hace útil no es la lista: es poder vender desde ahí.
   Un toque descuenta la pieza Y anota la venta del día. Capturar
   la venta por un lado y bajar el stock por otro es como se
   termina vendiendo algo que ya no existe.
   ========================================================== */
function agregarTerminado(nombre, cantidad, precio) {
  if (!Array.isArray(DB.terminados)) DB.terminados = [];
  const n = String(nombre || "").trim();
  if (!n) return null;
  const ya = DB.terminados.find(t => normNombre(t.nombre) === normNombre(n));
  if (ya) {
    ya.cantidad = Math.max(0, Math.round(num(cantidad)));
    if (num(precio) > 0) ya.precio = num(precio);
    guardar(); return ya;
  }
  const t = { id: "t" + Date.now() + Math.random().toString(36).slice(2, 6),
              nombre: tituloColor(n), cantidad: Math.max(0, Math.round(num(cantidad))), precio: num(precio) };
  DB.terminados.push(t);
  guardar();
  return t;
}

/* Vender una pieza: baja el stock y deja la venta anotada en el corte
   del día, con su precio. Una sola acción, porque son una sola cosa. */
function venderTerminado(id, cantidad = 1) {
  const t = (DB.terminados || []).find(x => x.id === id);
  if (!t) return { error: "No encontré ese producto." };
  const q = Math.max(1, Math.round(num(cantidad)));
  if (t.cantidad < q) return { error: `Sólo quedan ${t.cantidad} de ${t.nombre}.` };
  // El precio se revisa ANTES de tocar el stock. Si se descontaba primero
  // y la venta fallaba —un producto sin precio, como los llaveros de
  // letras— la pieza desaparecía del inventario y la venta no quedaba
  // anotada por ningún lado: se perdían las dos cosas de un toque.
  if (!(num(t.precio) > 0)) {
    return { error: `${t.nombre} no tiene precio. Ponlo antes de venderlo.` };
  }
  const r = registrarVenta({
    concepto: q > 1 ? `${q}× ${t.nombre}` : t.nombre,
    monto: num(t.precio) * q, canal: "mostrador"
  });
  if (r.error) return r;          // no se vendió: el stock no se mueve
  t.cantidad -= q;
  guardar();
  return { ...r, producto: t, quedan: t.cantidad };
}

/* De la caja al sitio: abre la ficha del producto con el nombre y el
   precio ya puestos, para que sólo falte la foto y la descripción.

   Sin esto, publicar los 46 productos de la caja significa teclear 46
   nombres y 46 precios que YA están capturados aquí, y por eso no se
   publican nunca. Si ya existe una ficha con ese nombre, se abre esa en
   vez de crear una repetida. */
/* En la caja el producto se llama como se le dice en la casa. En una
   tienda pública con precio, un nombre con marca ajena es lo que hace
   que te tumben la publicación: Lego, Stabilo y Huntrix son de alguien
   más. Aquí se cambia sólo el nombre que se publica; el inventario
   sigue con el suyo, que es el que todos reconocen al buscarlo.

   Se avisa en pantalla cuando pasa, y el nombre queda editable: es una
   sugerencia, no una regla que se imponga a escondidas. */
const NOMBRES_PUBLICOS = [
  [/\blego\b/i, (n) => n.replace(/\blego\b/i, "de bloques")],
  [/\bstabilo\b/i, () => "Estuchera para plumones"],
  [/\bhuntrix\b/i, (n) => n.replace(/\bhuntrix\b/i, "de cazadora")],
  [/\btamagotchi\b/i, (n) => n.replace(/\btamagotchi\b/i, "Mascota virtual")],
  [/\bowala\b/i, (n) => n.replace(/\bowala\b/i, "").trim() + " para termo"]
];

function nombrePublico(nombre) {
  const regla = NOMBRES_PUBLICOS.find(([re]) => re.test(nombre));
  if (!regla) return { nombre, cambiado: false };
  // Quitar la marca puede dejar la frase empezando en minúscula
  // ("owala porta lipstick" → "porta lipstick para termo"), y así
  // se vería en la tienda.
  const limpio = regla[1](nombre).replace(/\s{2,}/g, " ").trim();
  const conMayuscula = limpio.charAt(0).toUpperCase() + limpio.slice(1);
  return { nombre: tituloColor(conMayuscula), cambiado: true, antes: nombre };
}

function fichaDesdeTerminado(id) {
  const t = (DB.terminados || []).find(x => x.id === id);
  if (!t) return { error: "No encontré ese producto." };

  const ya = (DB.productos || []).find(p => normNombre(p.nombre) === normNombre(t.nombre));
  if (ya) { editarProducto(ya.id); return { producto: ya, existia: true }; }

  const pub = nombrePublico(t.nombre);
  form = { ...nuevoForm(), nombre: pub.nombre, precioManual: num(t.precio) || null };
  editandoId = null;
  irA("nuevo");
  pintarForm();
  return { nuevo: t, existia: false, renombrado: pub.cambiado ? pub.antes : null, nombre: pub.nombre };
}

/* Qué tanto del catálogo ya tiene ficha con foto. Es el número que dice
   si vale la pena una sesión de fotos o ya nada más faltan dos. */
function avanceFichas() {
  const t = DB.terminados || [];
  const conFicha = t.filter(x =>
    (DB.productos || []).some(p => normNombre(p.nombre) === normNombre(x.nombre)));
  const conFoto = conFicha.filter(x => {
    const p = DB.productos.find(y => normNombre(y.nombre) === normNombre(x.nombre));
    return !!(p.imagenPath || p.imagen);
  });
  return { total: t.length, conFicha: conFicha.length, conFoto: conFoto.length,
           faltan: t.filter(x => !(DB.productos || []).some(p => normNombre(p.nombre) === normNombre(x.nombre))) };
}

/* Pegado desde la hoja, en el orden en que ya está escrita:
     cantidad · producto · precio
   Acepta también producto · cantidad · precio, decidiendo por cuál de
   las dos primeras columnas es el número. */
function importarTerminadosPegado(texto) {
  const lineas = String(texto || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lineas.length) return { error: "No pegaste nada." };
  let n = 0, piezas = 0, valor = 0, sinPrecio = [];
  lineas.forEach(linea => {
    const col = linea.split(/\t|·|\||;|,/).map(s => s.trim()).filter(s => s !== "");
    if (col.length < 2) return;
    if (/^inventario|^total|^suma/i.test(col[0])) return;
    const esNum = (x) => /^\d+([.,]\d+)?$/.test(String(x).replace(/\s/g, ""));
    let cantidad, nombre, precio;
    if (esNum(col[0])) { cantidad = num(col[0]); nombre = col[1]; precio = num(col[2]); }
    else if (esNum(col[1])) { nombre = col[0]; cantidad = num(col[1]); precio = num(col[2]); }
    else return;
    if (!nombre || !/[a-záéíóúñ]/i.test(nombre)) return;
    const t = agregarTerminado(nombre, cantidad, precio);
    if (!t) return;
    n++; piezas += t.cantidad; valor += t.cantidad * num(t.precio);
    if (!num(t.precio)) sinPrecio.push(t.nombre);
  });
  return n ? { productos: n, piezas, valor, sinPrecio }
           : { error: "No reconocí ninguna línea con cantidad y producto." };
}

/* ==========================================================
   BITÁCORA DE IMPRESIONES
   ----------------------------------------------------------
   Lo que salió de las máquinas, con fecha. El inventario dice
   cuánto HAY; esto dice cuándo se hizo y de dónde salió, que es
   lo que falta cuando alguien pregunta "¿esto cuándo se imprimió?"
   o cuando hay que reponer. Al guardar, suma solo al inventario:
   capturar dos veces lo mismo es como se descuadra todo.
   ========================================================== */
function registrarImpresion({ fecha, color, maquina, piezas, gramos, nota }) {
  const col = String(color || "").trim();
  if (!col) return { error: "Falta el color." };
  const limpias = {};
  Object.keys(piezas || {}).forEach(k => { const n = Math.round(num(piezas[k])); if (n > 0) limpias[k] = n; });
  if (!Object.keys(limpias).length) return { error: "No pusiste ninguna pieza." };

  // El color que no exista en el inventario se da de alta solo: imprimir
  // en un color nuevo no debería obligar a capturarlo antes en otra
  // pantalla, porque entonces no se captura.
  const i = inv();
  if (!i.colores.some(c => normNombre(c.nombre) === normNombre(col))) {
    i.colores.push({ nombre: tituloColor(col), hex: hexSugerido(col) });
  }
  const nombre = i.colores.find(c => normNombre(c.nombre) === normNombre(col)).nombre;
  Object.keys(limpias).forEach(k => ponerStock(nombre, k, stock(nombre, k) + limpias[k]));

  const reg = {
    id: "im" + Date.now(), fecha: fecha || hoyISO(), color: nombre,
    maquina: String(maquina || "").trim(), piezas: limpias,
    gramos: Math.max(0, num(gramos)), nota: String(nota || "").trim(), quien: yo()
  };
  if (!Array.isArray(DB.impresiones)) DB.impresiones = [];
  DB.impresiones.unshift(reg);
  const bobina = gastarFilamento(nombre, reg.gramos);
  guardar();
  return { reg, total: Object.values(limpias).reduce((a, b) => a + b, 0), bobina };
}

/* ==========================================================
   VENTAS FUERA DE LÍNEA
   ----------------------------------------------------------
   Lo que se vende en persona o por WhatsApp sin pasar por la
   tienda. Si no se anota, no existe: la tienda sólo sabe de lo
   que cobró ella, y el día que alguien pregunte cuánto se vendió
   la respuesta sale corta.
   ========================================================== */
function registrarVenta({ fecha, concepto, monto, pagado, canal, cliente }) {
  const m = num(monto);
  if (!(m > 0)) return { error: "Pon el monto." };
  const v = {
    id: "v" + Date.now(), fecha: fecha || hoyISO(),
    concepto: String(concepto || "").trim() || "Venta",
    monto: m, pagado: pagado !== false,
    canal: String(canal || "mostrador").trim(),
    cliente: String(cliente || "").trim(), quien: yo()
  };
  if (!Array.isArray(DB.ventasLocales)) DB.ventasLocales = [];
  DB.ventasLocales.unshift(v);
  guardar();
  return { venta: v };
}

/* El corte: lo de fuera de línea más los pedidos entregados ese día.
   Las ventas de la tienda viven en el servicio, no aquí, y se suman
   aparte cuando la pantalla las trae. */
function corteDelDia(fecha = hoyISO()) {
  const fuera = (DB.ventasLocales || []).filter(v => v.fecha === fecha);
  const entregados = (DB.pedidos || []).filter(p =>
    p.estado === "entregado" &&
    (p.historial || []).some(h => h.estado === "entregado" && String(h.cuando).slice(0, 10) === fecha));
  const sum = (a) => a.reduce((s, x) => s + num(x.monto ?? x.total), 0);
  return {
    fecha,
    fuera, entregados,
    totalFuera: sum(fuera), totalPedidos: sum(entregados),
    porCobrar: sum(fuera.filter(v => !v.pagado)),
    total: sum(fuera) + sum(entregados)
  };
}

/* ---------- Traer el inventario desde Excel ----------
   Capturar 13 colores × 4 piezas a mano son 52 toques y un error seguro.
   El conteo ya vive en una hoja de cálculo, así que se pega tal cual:
   se copia de Excel, se pega aquí, y se lee.

   Formato esperado, una fila por color, separado por tabuladores o por
   comas, con o sin encabezado:

     COLOR | INICIO | INICIO SIN LLAVERO | MEDIO | FINAL

   Un color que no exista se agrega. No borra lo que ya había en otras
   piezas: sólo escribe las cuatro columnas del clicker. */
function importarInventarioPegado(texto) {
  const lineas = String(texto || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lineas.length) return { error: "No pegaste nada." };

  const i = inv();
  const filas = [];
  let encabezado = false;

  lineas.forEach((linea, idx) => {
    const col = linea.split(/\t|;|,(?=\s*\d)|\s{2,}/).map(s => s.trim()).filter(s => s !== "");
    if (col.length < 2) return;
    const nombre = col[0];
    // Un color se llama con letras. La fila de totales de una hoja suele
    // traer la primera celda vacía, y al partir por tabuladores el
    // primer número se corría al lugar del nombre: entraba un color
    // llamado "128" con los totales de todas las columnas dentro.
    if (!/[a-záéíóúñ]/i.test(nombre)) return;
    if (idx === 0 && /color/i.test(nombre)) { encabezado = true; return; }
    if (/^(total|suma|gran)/i.test(nombre)) return;
    const nums = col.slice(1).map(x => num(x.replace(/[^\d.-]/g, "")));
    filas.push({ nombre, nums });
  });

  if (!filas.length) return { error: "No reconocí ninguna fila con color y cantidades." };

  let nuevos = 0, tocados = 0, piezas = 0;
  filas.forEach(f => {
    // El nombre se compara sin acentos ni mayúsculas: "ROSA PASTEL" de
    // Excel y "Rosa pastel" del panel son el mismo color.
    const existente = i.colores.find(c => normNombre(c.nombre) === normNombre(f.nombre));
    const nombre = existente ? existente.nombre : tituloColor(f.nombre);
    if (!existente) { i.colores.push({ nombre, hex: hexSugerido(nombre) }); nuevos++; }
    MODULOS.forEach((m, k) => {
      if (k < f.nums.length) { ponerStock(nombre, m, f.nums[k]); piezas += f.nums[k]; }
    });
    tocados++;
  });
  guardar();
  return { colores: tocados, nuevos, piezas, encabezado };
}

/* "ROSA PASTEL" se ve a gritos en una tabla; en la tienda se lee mejor
   "Rosa pastel". Pero sólo se toca lo que viene GRITADO: si alguien
   escribió "Marine Blue" fue a propósito, y bajarlo a "Marine blue"
   rompía la búsqueda por nombre además de verse mal. */
const tituloColor = (s) => {
  const t = String(s).trim();
  if (/[a-záéíóúñ]/.test(t)) return t;          // ya trae minúsculas: se respeta
  const bajo = t.toLowerCase();
  return bajo.charAt(0).toUpperCase() + bajo.slice(1);
};

/* Un color nuevo necesita un cuadrito de algo. Se adivina por el nombre
   y se queda editable: más vale un morado aproximado que un gris. */
function hexSugerido(nombre) {
  const n = normNombre(nombre);
  /* En español y en inglés: los filamentos de Bambu vienen rotulados
     "Marine Blue" o "Milky Pink", y si sólo se buscara en español todos
     los colores nuevos entrarían en gris. Los compuestos van antes que
     los sueltos, porque la búsqueda se queda con el primero que empata
     y "BLUE" se comería a "MARINEBLUE". */
  const tabla = [
    ["ROSAPASTEL", "#f7a8c4"], ["ROSAFOSFO", "#ff2d87"], ["MILKYPINK", "#f6d2dd"],
    ["BABYBLUE", "#a9d8ea"], ["AZULREY", "#1b4fd0"], ["MARINEBLUE", "#1b4fa8"],
    ["COBALTBLUE", "#1b4fd0"], ["SKYBLUE", "#4cc9ff"], ["ICEBLUE", "#a9d8ea"],
    ["JADEWHITE", "#f7f7f2"], ["BONEWHITE", "#e8e2d4"], ["IVORYWHITE", "#faf7f0"],
    ["HOTPINK", "#f0387f"], ["SAKURAPINK", "#f7c5d8"], ["LEMONYELLOW", "#f2d33c"],
    ["SUNFLOWERYELLOW", "#fcc200"], ["MANDARINORANGE", "#ff8c42"],
    ["PUMPKINORANGE", "#f28c28"], ["GRASSGREEN", "#4caf6e"], ["BAMBUGREEN", "#00ae42"],
    ["BRIGHTGREEN", "#aedd2b"], ["MISTLETOEGREEN", "#2e8b57"], ["DARKGREEN", "#5a6e3a"],
    ["DARKCHOCOLATE", "#4a2c20"], ["DARKBROWN", "#6b4a38"], ["COCOABROWN", "#8a6240"],
    ["LATTEBROWN", "#d4a98a"], ["DESERTTAN", "#e4d2a8"], ["MAROONRED", "#8c1c2b"],
    ["SCARLETRED", "#e04030"], ["DARKRED", "#c0392b"], ["LILACPURPLE", "#b9a6e0"],
    ["INDIGOPURPLE", "#4b2e83"], ["NARDOGRAY", "#6e7175"], ["ASHGRAY", "#a8a8a8"],
    ["DARKGRAY", "#5a5a5a"], ["LIGHTGRAY", "#cfcfcf"], ["BLUEGREY", "#6b7a99"],
    ["TURQUESA", "#19b5b0"], ["TURQUOISE", "#19b5b0"], ["TERRACOTTA", "#c35b2a"],
    ["MENTA", "#7fd8c8"], ["MORADO", "#8e6bc8"], ["LILA", "#b9a6e0"],
    ["ROJO", "#d93025"], ["VERDE", "#3fa45b"], ["AMARILLO", "#f2d33c"],
    ["NARANJA", "#ff8c42"], ["BLANCO", "#f7f7f2"], ["NEGRO", "#1b1b1b"],
    ["GRIS", "#9aa3b2"], ["AZUL", "#4a90d9"], ["ROSA", "#e91e78"], ["CAFE", "#7a5230"],
    ["MAGENTA", "#e6007e"], ["CARAMEL", "#b8793f"], ["BRONZE", "#8a7a45"],
    ["SILVER", "#c0c8d8"], ["GOLD", "#e3c06a"], ["BEIGE", "#f5e6d8"], ["PLUM", "#8e1b56"],
    ["CYAN", "#00a3e0"], ["PINK", "#f06fa0"], ["PURPLE", "#7a3fd4"], ["ORANGE", "#ff7a2f"],
    ["YELLOW", "#f2d33c"], ["GREEN", "#3fa45b"], ["BLUE", "#1b4fd0"], ["RED", "#d93025"],
    ["WHITE", "#f7f7f2"], ["BLACK", "#1b1b1b"], ["GRAY", "#9aa3b2"], ["GREY", "#9aa3b2"],
    ["BROWN", "#7a5230"]
  ];
  const exacto = tabla.find(([k]) => k === n);
  if (exacto) return exacto[1];
  const parecido = tabla.find(([k]) => n.includes(k));
  return parecido ? parecido[1] : "#9aa3b2";
}

/* ---------- Las pantallas de filamento, impresiones y ventas ---------- */
function pintarTerminados() {
  const cont = $("#ter-lista");
  if (!cont) return;
  const t = DB.terminados || [];
  const piezas = t.reduce((s, x) => s + num(x.cantidad), 0);
  const valor = t.reduce((s, x) => s + num(x.cantidad) * num(x.precio), 0);
  const agotados = t.filter(x => !num(x.cantidad)).length;
  const av = avanceFichas();
  $("#ter-totales").innerHTML = `
    <div class="tot"><span>Productos</span><strong>${t.length}</strong></div>
    <div class="tot"><span>Piezas</span><strong>${piezas}</strong></div>
    <div class="tot"><span>Valor</span><strong>${money(valor)}</strong></div>
    <div class="tot"><span>Con foto</span><strong class="${av.conFoto < av.total ? "alerta" : ""}">${av.conFoto}/${av.total}</strong></div>
    ${agotados ? `<div class="tot"><span>Agotados</span><strong class="alerta">${agotados}</strong></div>` : ""}`;

  /* El orden es el de la sesión de fotos, no el del almacén: primero lo
     que todavía no está publicado y, dentro de eso, lo más caro, porque
     una foto buena de la alcancía de $250 rinde más que una del mini
     dumpling de $10. Lo ya publicado se va al final: ahí ya no hay nada
     que hacer. Ordenado por cantidad, como estaba, había que ir cazando
     el siguiente producto en la lista. */
  const pendiente = (x) => {
    const p = (DB.productos || []).find(y => normNombre(y.nombre) === normNombre(x.nombre));
    return !(p && (p.imagenPath || p.imagen));
  };
  const orden = [...t].sort((a, b) =>
    (pendiente(b) - pendiente(a)) ||
    (num(b.precio) - num(a.precio)) ||
    a.nombre.localeCompare(b.nombre));
  const estadoFicha = (x) => {
    const p = (DB.productos || []).find(y => normNombre(y.nombre) === normNombre(x.nombre));
    if (!p) return { txt: "📷 Hacer ficha", clase: "sin-ficha" };
    if (!(p.imagenPath || p.imagen)) return { txt: "📷 Falta la foto", clase: "sin-foto" };
    return { txt: "✓ Publicado", clase: "con-foto" };
  };

  pintarSiCambia(cont, orden.length ? orden.map(x => {
    const f = estadoFicha(x);
    return `
    <div class="mini ${num(x.cantidad) ? "" : "ter-cero"}">
      <span class="grow">${esc(x.nombre)}<small>${money(x.precio)} c/u${num(x.cantidad) ? "" : " · AGOTADO"}</small></span>
      <b>${num(x.cantidad)}</b>
      <button class="btn btn-mini btn-ghost ${f.clase}" data-ter-ficha="${esc(x.id)}">${f.txt}</button>
      <button class="btn btn-mini btn-ghost" data-ter-vender="${esc(x.id)}" ${num(x.cantidad) ? "" : "disabled"}>Vendí 1</button>
      <button class="icon-btn" data-ter-del="${esc(x.id)}">✕</button>
    </div>`;
  }).join("") : `<p class="hint">Todavía no capturas producto terminado.</p>`);

  $$("#ter-lista [data-ter-ficha]").forEach(b => b.addEventListener("click", () => {
    const r = fichaDesdeTerminado(b.dataset.terFicha);
    if (r.error) return toast(r.error);
    if (r.renombrado) {
      // Se avisa, porque cambiar un nombre sin decirlo es peor que no
      // cambiarlo: el campo queda editable si prefiere el suyo.
      toast(`Para el sitio le puse "${r.nombre}": "${r.renombrado}" lleva marca ajena. Puedes cambiarlo.`);
    } else {
      toast(r.existia ? "Ya tenía ficha: ábrele la foto" : "Nombre y precio puestos. Falta la foto 📷");
    }
  }));

  $$("#ter-lista [data-ter-vender]").forEach(b => b.addEventListener("click", () => {
    const r = venderTerminado(b.dataset.terVender);
    const m = $("#ter-msg");
    if (r.error) { m.textContent = "❌ " + r.error; return; }
    m.textContent = `✅ ${r.producto.nombre} ${money(r.venta.monto)} · quedan ${r.quedan}`;
    pintarTerminados(); pintarCorte();
  }));
  $$("#ter-lista [data-ter-del]").forEach(b => b.addEventListener("click", () => {
    DB.terminados = DB.terminados.filter(x => x.id !== b.dataset.terDel);
    guardar(); pintarTerminados();
  }));
}

function pintarFilamento() {
  const cont = $("#fil-lista");
  if (!cont) return;
  const f = DB.filamentos || [];
  const kg = f.reduce((s, x) => s + num(x.kg), 0);
  const bajos = f.filter(x => num(x.kg) <= FIL_BAJO);
  $("#fil-totales").innerHTML = `
    <div class="tot"><span>Bobinas</span><strong>${f.length}</strong></div>
    <div class="tot"><span>Kilos</span><strong>${kg.toFixed(2)}</strong></div>
    <div class="tot"><span>Por acabarse</span><strong class="${bajos.length ? "alerta" : ""}">${bajos.length}</strong></div>`;

  pintarSiCambia(cont, f.length ? [...f]
    .sort((a, b) => num(a.kg) - num(b.kg))
    .map(x => `
      <div class="mini ${num(x.kg) <= FIL_BAJO ? "fil-bajo" : ""}">
        <span class="grow">${esc(x.color)}<small>${esc(x.marca)} · ${esc(x.tipo)}</small></span>
        <b>${num(x.kg).toFixed(2)} kg</b>
        <button class="icon-btn" data-fil-del="${esc(x.id)}">✕</button>
      </div>`).join("")
    : `<p class="hint">Todavía no capturas ninguna bobina.</p>`);

  $$("#fil-lista [data-fil-del]").forEach(b => b.addEventListener("click", () => {
    DB.filamentos = DB.filamentos.filter(x => x.id !== b.dataset.filDel);
    guardar(); pintarFilamento();
  }));
}

function pintarFormImpresion() {
  const cont = $("#imp-piezas");
  if (!cont) return;
  if (!$("#imp-fecha").value) $("#imp-fecha").value = hoyISO();
  $("#imp-colores").innerHTML = inv().colores.map(c => `<option value="${esc(c.nombre)}">`).join("");
  $("#imp-maquina").innerHTML = flota().map((m, i) => `<option value="${esc(m.nombre)}">${esc(m.nombre)}</option>`).join("");
  pintarSiCambia(cont, MODULOS.map(m =>
    `<label>${esc(m)}
       <input type="number" inputmode="numeric" min="0" data-imp="${esc(m)}" placeholder="0">
     </label>`).join(""));
}

function pintarBitacora() {
  const cont = $("#imp-lista");
  if (!cont) return;
  const regs = (DB.impresiones || []).slice(0, 12);
  pintarSiCambia(cont, regs.length ? regs.map(r => {
    const total = Object.values(r.piezas).reduce((a, b) => a + b, 0);
    const detalle = Object.entries(r.piezas).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(" · ");
    return `<div class="mini">
      <span class="grow">${esc(r.color)} — ${total} pz<small>${esc(r.fecha)} · ${esc(detalle)}${r.gramos ? ` · ${r.gramos} g` : ""}${r.maquina ? ` · ${esc(r.maquina)}` : ""}</small></span>
      <button class="icon-btn" data-imp-del="${esc(r.id)}">✕</button>
    </div>`;
  }).join("") : `<p class="hint">Sin tandas anotadas todavía.</p>`);

  $$("#imp-lista [data-imp-del]").forEach(b => b.addEventListener("click", () => {
    const r = (DB.impresiones || []).find(x => x.id === b.dataset.impDel);
    if (!r) return;
    if (!confirm(`¿Borrar esta tanda? Se le van a RESTAR al inventario las ${Object.values(r.piezas).reduce((a, c) => a + c, 0)} piezas de ${r.color}.`)) return;
    // Borrar la tanda sin devolver las piezas dejaría el inventario
    // inflado para siempre, que es peor que no poder borrar.
    Object.keys(r.piezas).forEach(k => ponerStock(r.color, k, Math.max(0, stock(r.color, k) - r.piezas[k])));
    DB.impresiones = DB.impresiones.filter(x => x.id !== r.id);
    guardar(); renderInventario(); pintarBitacora();
  }));
}

function pintarCorte() {
  const cont = $("#vl-lista");
  if (!cont) return;
  if (!$("#vl-fecha").value) $("#vl-fecha").value = hoyISO();
  const c = corteDelDia($("#vl-fecha").value || hoyISO());
  $("#vl-corte").innerHTML = `
    <div class="tot"><span>Fuera de línea</span><strong>${money(c.totalFuera)}</strong></div>
    <div class="tot"><span>Pedidos entregados</span><strong>${money(c.totalPedidos)}</strong></div>
    <div class="tot"><span>Del día</span><strong>${money(c.total)}</strong></div>
    ${c.porCobrar > 0 ? `<div class="tot"><span>Sin cobrar</span><strong class="alerta">${money(c.porCobrar)}</strong></div>` : ""}`;

  pintarSiCambia(cont, c.fuera.length ? c.fuera.map(v => `
    <div class="mini">
      <span class="grow">${esc(v.concepto)}<small>${esc(v.canal)}${v.cliente ? ` · ${esc(v.cliente)}` : ""}${v.pagado ? "" : " · POR COBRAR"}</small></span>
      <b>${money(v.monto)}</b>
      <button class="icon-btn" data-vl-del="${esc(v.id)}">✕</button>
    </div>`).join("") : `<p class="hint">Sin ventas anotadas ese día.</p>`);

  $$("#vl-lista [data-vl-del]").forEach(b => b.addEventListener("click", () => {
    DB.ventasLocales = DB.ventasLocales.filter(x => x.id !== b.dataset.vlDel);
    guardar(); pintarCorte();
  }));
}

/* ---------- Publicar al sitio ----------
   Sólo lo que la tienda necesita para no ofrecer lo que no hay.
   Las cantidades van topadas: con 9 alcanza para validar cualquier
   nombre, y no se enseña el tamaño real del inventario. */
function inventarioPublico() {
  const i = inv();
  const piezas = {};
  const colores = [];
  i.colores.forEach(c => {
    const suyas = piezasDeColor(c.nombre);
    const hay = {};
    Object.keys(suyas).forEach(k => {
      const n = num(suyas[k]);
      if (n > 0) hay[k] = Math.min(n, TOPE_PUBLICO);
    });
    if (Object.keys(hay).length) { colores.push({ nombre: c.nombre, hex: c.hex }); piezas[c.nombre] = hay; }
  });
  return { actualizado: new Date().toISOString(), colores, piezas };
}

async function publicarInventario() {
  if (!ghOk()) return toast("Falta el token de GitHub");
  const data = inventarioPublico();
  if (!data.colores.length &&
      !confirm("No hay piezas en ningún color. El sitio dejará de ofrecer nombres personalizados. ¿Publicar así?")) return;
  busy("Publicando el inventario…");
  try {
    const previo = await ghLeer("inventario.json");
    await ghEscribir("inventario.json", b64enc(JSON.stringify(data, null, 2)),
      `Inventario de pre-impresos (${yo()})`, previo?.sha);
    unbusy();
    toast(`Publicado: ${data.colores.length} color(es)`);
  } catch (e) {
    unbusy(); console.error(e);
    toast("No se pudo publicar el inventario");
  }
}

/* ==========================================================
   VENTAS DE LA TIENDA
   ----------------------------------------------------------
   Una venta que entra sola por milos3d.com no la captura nadie:
   el cliente paga y ya. Si no se asoma aquí, se queda invisible
   hasta que el cliente reclame. Esto la trae y la vuelve pedido
   de un toque.
   ========================================================== */
const ESTADO_PAGO = {
  approved: "pagado", pending: "pendiente", in_process: "en revisión",
  rejected: "rechazado", refunded: "devuelto", cancelled: "cancelado"
};

async function pintarVentas() {
  const caja = $("#ped-ventas");
  if (!caja) return;
  if (!tallerListo()) { caja.hidden = true; return; }
  try {
    const d = await tallerPedir(`/ventas?clave=${encodeURIComponent(tallerClave())}`);
    // Las que ya se volvieron pedido no se vuelven a ofrecer.
    const yaSon = new Set(DB.pedidos.map(p => p.ventaFolio).filter(Boolean));
    const nuevas = (d.ventas || []).filter(v => !yaSon.has(v.folio) && v.estado !== "cancelled");
    if (!nuevas.length) { caja.hidden = true; return; }

    caja.hidden = false;
    caja.innerHTML = `<h3 class="ventas-tit">🛒 Ventas de la tienda · ${nuevas.length}</h3>` +
      nuevas.slice(0, 8).map(v => `
        <div class="venta">
          <div class="venta-top">
            <b>${esc(v.cliente || "Sin nombre")}</b>
            <span class="badge ${v.estado === "approved" ? "listo" : "recibido"}">${esc(ESTADO_PAGO[v.estado] || v.estado)}</span>
          </div>
          <div class="venta-det">${(v.items || []).map(i => `${num(i.q)}× ${esc(i.n)}`).join(", ") || "—"}</div>
          <div class="venta-det">
            <b>${money(v.monto)}</b> · ${esc(v.folio)}${v.tel ? ` · ${esc(v.tel)}` : ""}
          </div>
          <button class="btn btn-ghost btn-block" data-venta="${esc(v.folio)}">➕ Convertir en pedido</button>
        </div>`).join("");

    caja.querySelectorAll("[data-venta]").forEach(b => b.addEventListener("click", () => {
      const v = nuevas.find(x => x.folio === b.dataset.venta);
      if (!v) return;
      const p = nuevoPedido({
        cliente: v.cliente || "", tel: v.tel || "",
        descripcion: (v.items || []).map(i => `${num(i.q)}× ${i.n}`).join(", "),
        total: num(v.monto), ventaFolio: v.folio
      });
      renderPedidos();
      toast(`Pedido ${p.folio} creado`);
      setTimeout(() => menuPedido(p.id), 300);
    }));
  } catch (e) {
    caja.hidden = false;
    caja.innerHTML = `<p class="hint">No pude leer las ventas: ${esc(e.message)}</p>`;
  }
}

/* ==========================================================
   TALLER — mandar a imprimir desde el panel
   ----------------------------------------------------------
   El panel no le habla a la impresora: le deja el recado al
   servicio, y el puente que corre en la casa lo recoge. Por eso
   mandar a imprimir funciona desde cualquier lado, sin estar en
   la misma red que la máquina.
   ========================================================== */
const tallerClave = () => SECRETOS.tallerClave || "";
const tallerListo = () => !!(pagosBase() && tallerClave());

async function tallerPedir(ruta, opciones = {}) {
  const base = pagosBase();
  if (!base) throw new Error("Falta la dirección del servicio.");
  const r = await fetch(base + ruta, opciones);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `El servicio respondió ${r.status}`);
  return j;
}

async function mandarAImprimir(idPedido) {
  if (!tallerListo()) return toast("Falta configurar el taller en Ajustes");
  const p = pedidoPorId(idPedido);
  const maq = flota()[p?.maquinaIdx || 0];
  if (!maq) return toast("Ese pedido no tiene máquina");

  /* Un trabajo para una máquina que ningún puente atiende se queda
     esperando para siempre. Más vale avisar antes que dejarlo colgado:
     hoy sólo la Snapmaker U1 habla el protocolo que entiende el puente. */
  try {
    const d = await tallerPedir(`/taller/trabajos?clave=${encodeURIComponent(tallerClave())}`);
    const atendidas = (d.maquinas || []).map(m => m.maquina);
    if (atendidas.length && !atendidas.includes(maq.nombre)) {
      if (!confirm(`El puente no atiende «${maq.nombre}».\n\nAtiende: ${atendidas.join(", ")}.\n\n` +
                   `Si lo mandas, el trabajo se va a quedar esperando. ¿Mandarlo de todos modos?`)) return;
    }
  } catch (e) { /* si no se puede consultar, se deja intentar igual */ }

  const archivo = prompt(
    `Archivo ya rebanado para ${maq.nombre}\n(tal como se llama en la carpeta del puente)`,
    p?.archivo || "");
  if (archivo === null) return;
  const limpio = archivo.trim();
  if (!limpio) return;

  busy("Mandando a la cola…");
  try {
    await tallerPedir("/taller/encolar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clave: tallerClave(), maquina: maq.nombre,
        archivo: limpio, pedido: p.folio, quien: yo()
      })
    });
    if (p) { p.archivo = limpio; guardar(); }
    unbusy();
    toast(`En cola para ${maq.nombre}`);
    renderPedidos();
  } catch (e) {
    unbusy();
    toast(e.message);
  }
}

/* El renglón de arriba en Pedidos: qué están haciendo las máquinas
   y qué hay en la cola. Si el taller no está configurado, ni se
   asoma: no tiene caso enseñar una sección vacía. */
async function pintarTaller() {
  const caja = $("#ped-taller");
  if (!caja) return;
  if (!tallerListo()) { caja.hidden = true; return; }
  caja.hidden = false;
  try {
    const d = await tallerPedir(`/taller/trabajos?clave=${encodeURIComponent(tallerClave())}`);
    const activos = (d.trabajos || []).filter(t => t.estado !== "terminado");
    const comoVa = {
      printing: "imprimiendo", standby: "libre", paused: "en pausa",
      complete: "terminó", error: "con error", sin_contacto: "sin contacto"
    };
    caja.innerHTML = `
      <div class="taller-maqs">${(d.maquinas || []).map(m => `
        <div class="taller-maq">
          <b>${esc(m.maquina)}</b>
          <span class="${m.estado === "sin_contacto" || m.estado === "error" ? "alerta" : ""}">
            ${esc(comoVa[m.estado] || m.estado)}${m.estado === "printing" ? ` ${num(m.avance)}%` : ""}</span>
        </div>`).join("") || `<p class="hint">El puente todavía no reporta ninguna máquina.</p>`}
      </div>
      ${activos.length ? `<div class="taller-cola">${activos.slice(0, 6).map(t => `
        <div class="taller-job"><span class="badge ${t.estado}">${esc(t.estado)}</span>
        ${esc(t.archivo)} <span class="muted small">${esc(t.maquina)}${t.pedido ? " · " + esc(t.pedido) : ""}</span>
        ${t.detalle ? `<small class="dim">${esc(t.detalle)}</small>` : ""}</div>`).join("")}</div>` : ""}`;
  } catch (e) {
    caja.innerHTML = `<p class="hint">No pude leer el taller: ${esc(e.message)}</p>`;
  }
}

/* ==========================================================
   PEDIDOS
   ----------------------------------------------------------
   Lo que pasa DESPUÉS de que el cliente dijo que sí. Un pedido
   nace vacío o desde una cotización aprobada, y camina:
     recibido → en proceso → listo → entregado
   La fecha de entrega no se adivina: sale de las horas que ya
   están comprometidas en la cola más las de este pedido. Se
   propone, y quien atiende la acepta o la cambia — el que da
   la cara es quien decide.
   ========================================================== */
const ESTADOS_PED = ["recibido", "proceso", "listo", "entregado"];
const NOMBRE_ESTADO = {
  recibido: "Recibido", proceso: "En proceso",
  listo: "Listo", entregado: "Entregado", cancelado: "Cancelado"
};

function pedidoPorId(id) { return DB.pedidos.find(x => x.id === id); }
const abierto = (p) => p.estado === "recibido" || p.estado === "proceso";

function nuevoPedido(datos = {}) {
  DB.folioPed = (DB.folioPed || 0) + 1;
  const p = {
    id: "p" + Date.now(),
    folio: "P" + String(DB.folioPed).padStart(3, "0"),
    cliente: "", tel: "", descripcion: "",
    total: 0, horas: 0, maquinaIdx: 0,
    estado: "recibido", compromiso: "", compromisoFijo: false, cotizacionId: null,
    creado: new Date().toISOString(),
    historial: [{ estado: "recibido", cuando: new Date().toISOString(), quien: yo() }],
    ...datos
  };
  DB.pedidos.unshift(p);
  guardar();
  return p;
}

/* ---------- La fecha propuesta ----------
   Suma las horas de lo que ya está en la cola (sin contar este
   pedido), le agrega las de éste, lo divide entre las horas de
   impresión que caben en un día y le suma el colchón. Devuelve
   también las piezas del cálculo, para poder enseñarlas: una
   fecha que no se puede explicar no se puede defender. */
function proponerEntrega(p) {
  const a = DB.ajustes;
  const horasDia = Math.max(1, num(a.horasDia) || 10);
  const colchon = Math.max(0, num(a.colchonDias) || 0);
  const cola = DB.pedidos
    .filter(x => x.id !== p.id && abierto(x))
    .reduce((s, x) => s + num(x.horas), 0);
  const horas = cola + num(p.horas);
  const dias = Math.ceil(horas / horasDia) + colchon;
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + Math.max(1, dias));
  return { fecha: fecha.toISOString().slice(0, 10), dias, horas, cola, horasDia, colchon };
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function fechaBonita(iso) {
  if (!iso) return "";
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(a, m - 1, d);
  return `${DIAS[f.getDay()]} ${d} de ${MESES[m - 1]}`;
}

/* Días que faltan para la fecha prometida. Negativo = ya se pasó. */
function diasPara(iso) {
  if (!iso) return null;
  const [a, m, d] = iso.split("-").map(Number);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return Math.round((new Date(a, m - 1, d) - hoy) / 86400000);
}

/* ---------- La lista ---------- */
function renderPedidos() {
  const lista = DB.pedidos.filter(p =>
    filtroPed === "todos" ? true :
    filtroPed === "abiertos" ? abierto(p) : p.estado === filtroPed);

  const abiertos = DB.pedidos.filter(abierto);
  const horasCola = abiertos.reduce((s, p) => s + num(p.horas), 0);
  const tarde = abiertos.filter(p => p.compromiso && diasPara(p.compromiso) < 0).length;
  $("#ped-totales").innerHTML = `
    <div class="tot"><span>Abiertos</span><strong>${abiertos.length}</strong></div>
    <div class="tot"><span>En cola</span><strong>${horasCola.toFixed(1)} h</strong></div>
    <div class="tot"><span>Atrasados</span><strong class="${tarde ? "alerta" : ""}">${tarde}</strong></div>`;

  pintarVentas();
  pintarTaller();

  const cont = $("#ped-list");
  if (!lista.length) {
    cont.innerHTML = `<div class="empty">Sin pedidos aquí.</div>`;
    return;
  }
  cont.innerHTML = lista.map(p => {
    const d = diasPara(p.compromiso);
    const cuando = !p.compromiso ? `<span class="muted">sin fecha</span>`
      : d < 0 ? `<span class="alerta">atrasado ${-d} día${-d === 1 ? "" : "s"}</span>`
      : d === 0 ? `<span class="alerta">entrega HOY</span>`
      : d === 1 ? `entrega mañana`
      : `entrega en ${d} días`;
    return `
    <div class="item">
      <div class="item-img">${p.estado === "entregado" ? "✅" : p.estado === "listo" ? "📦" : "🛠️"}</div>
      <div class="item-body">
        <div class="item-name">${esc(p.cliente || "Sin nombre")} <span class="muted small">${p.folio}</span></div>
        <div class="item-meta"><span class="badge ${p.estado}">${NOMBRE_ESTADO[p.estado]}</span> ${esc(p.descripcion || "—")}</div>
        <div class="item-meta">
          ${p.total ? `<span class="item-price">${money(p.total)}</span> · ` : ""}${num(p.pagado) >= num(p.total) && num(p.total) ? "pagado · " : num(p.pagado) ? `anticipo ${money(p.pagado)} · ` : ""}${cuando}
        </div>
      </div>
      <button class="icon-btn" data-ped="${p.id}">⋯</button>
    </div>`;
  }).join("");
  cont.querySelectorAll("[data-ped]").forEach(b =>
    b.addEventListener("click", () => menuPedido(b.dataset.ped)));
}

/* ---------- La ficha ---------- */
function menuPedido(id) {
  const p = pedidoPorId(id);
  if (!p) return;
  const sug = proponerEntrega(p);
  const f = flota();
  const siguiente = ESTADOS_PED[ESTADOS_PED.indexOf(p.estado) + 1];

  mostrarHoja(`${p.folio} · ${p.cliente || "Sin nombre"}`, `
    <label>Cliente<input type="text" id="pd-cliente" value="${esc(p.cliente)}"></label>
    <label>WhatsApp<input type="tel" id="pd-tel" inputmode="numeric" value="${esc(p.tel)}" placeholder="442 123 4567"></label>
    <label>Qué pidió<textarea id="pd-desc" rows="2" placeholder="Clickers nombre PAULA, rosa y lila">${esc(p.descripcion)}</textarea></label>
    <div class="grid2">
      <label>Total $<input type="number" id="pd-total" inputmode="decimal" min="0" value="${num(p.total) || ""}"></label>
      <label>Horas de impresión<input type="number" id="pd-horas" inputmode="decimal" min="0" step="0.5" value="${num(p.horas) || ""}"></label>
    </div>
    <label>Máquina
      <select id="pd-maquina">${f.map((m, i) =>
        `<option value="${i}"${i === (p.maquinaIdx || 0) ? " selected" : ""}>${esc(m.nombre)}</option>`).join("")}</select>
    </label>

    <div class="prop">
      <div class="prop-head">Entrega propuesta</div>
      <div class="prop-fecha">${fechaBonita(sug.fecha)}</div>
      <p class="hint">${sug.cola > 0 ? `${sug.cola.toFixed(1)} h ya en cola + ` : ""}${num(p.horas).toFixed(1)} h de éste
        = ${sug.horas.toFixed(1)} h ÷ ${sug.horasDia} h al día${sug.colchon ? ` + ${sug.colchon} de colchón` : ""}
        → ${sug.dias} día${sug.dias === 1 ? "" : "s"}.</p>
      <label>Fecha que prometes
        <input type="date" id="pd-compromiso" value="${p.compromisoFijo && p.compromiso ? p.compromiso : sug.fecha}">
      </label>
      <button class="btn btn-ghost btn-block" id="pd-usar-sug">📅 Usar la propuesta (${fechaBonita(sug.fecha)})</button>
    </div>

    <button class="btn btn-primary btn-block" id="pd-guardar">💾 Guardar pedido</button>
    ${siguiente ? `<button class="btn btn-ghost btn-block" id="pd-avanzar">➡️ Pasar a «${NOMBRE_ESTADO[siguiente]}»</button>` : ""}
    ${p.estado === "listo" || p.estado === "entregado"
      ? `<button class="btn btn-ghost btn-block" id="pd-avisar">💬 Avisar al cliente por WhatsApp</button>` : ""}
    ${tallerListo() ? `<button class="btn btn-ghost btn-block" id="pd-imprimir">🖨️ Mandar a imprimir</button>` : ""}
    <button class="btn btn-ghost btn-block" id="pd-cancelar">🚫 Cancelar pedido</button>
    <button class="btn btn-danger btn-block" id="pd-borrar">🗑️ Borrar</button>
    ${p.historial?.length > 1 ? `<details class="det"><summary>Historial</summary>${
      p.historial.map(h => `<p class="hint">${NOMBRE_ESTADO[h.estado] || h.estado} · ${h.cuando.slice(0, 10)} · ${esc(h.quien)}</p>`).join("")
    }</details>` : ""}
  `, `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>`);

  const leer = () => {
    p.cliente = $("#pd-cliente").value.trim();
    p.tel = $("#pd-tel").value.trim();
    p.descripcion = $("#pd-desc").value.trim();
    p.total = num($("#pd-total").value);
    p.horas = num($("#pd-horas").value);
    p.maquinaIdx = num($("#pd-maquina").value);
    p.compromiso = $("#pd-compromiso").value;
  };

  // Las horas cambian la propuesta, así que se recalcula al vuelo.
  $("#pd-horas").addEventListener("change", () => {
    leer(); guardar();
    cerrarHoja(); menuPedido(id);
  });
  // Elegir fecha a mano es comprometerse: de ahí en adelante manda la suya.
  $("#pd-compromiso").addEventListener("change", () => { p.compromisoFijo = true; });
  $("#pd-usar-sug").addEventListener("click", () => {
    $("#pd-compromiso").value = proponerEntrega(p).fecha;
    p.compromisoFijo = true;
    toast("Fecha propuesta puesta");
  });
  $("#pd-guardar").addEventListener("click", () => {
    leer();
    p.compromisoFijo = true;          // guardar es aceptar la fecha que se ve
    guardar(); cerrarHoja(); renderPedidos(); toast("Pedido guardado");
  });
  if (siguiente) $("#pd-avanzar").addEventListener("click", () => {
    leer(); avanzarPedido(id);
  });
  const imprimir = $("#pd-imprimir");
  if (imprimir) imprimir.addEventListener("click", () => { leer(); guardar(); cerrarHoja(); mandarAImprimir(id); });
  const avisar = $("#pd-avisar");
  if (avisar) avisar.addEventListener("click", () => { leer(); guardar(); cerrarHoja(); avisarPedido(id); });
  $("#pd-cancelar").addEventListener("click", () => {
    leer(); cambiarEstadoPedido(id, "cancelado"); cerrarHoja();
  });
  $("#pd-borrar").addEventListener("click", () => {
    if (!confirm(`¿Borrar el pedido ${p.folio}? No se puede deshacer.`)) return;
    DB.pedidos = DB.pedidos.filter(x => x.id !== id);
    guardar(); cerrarHoja(); renderPedidos(); toast("Pedido borrado");
  });
}

function cambiarEstadoPedido(id, estado) {
  const p = pedidoPorId(id);
  if (!p || p.estado === estado) return;
  p.estado = estado;
  (p.historial = p.historial || []).push({ estado, cuando: new Date().toISOString(), quien: yo() });
  guardar();
  renderPedidos();
  toast(NOMBRE_ESTADO[estado]);
}

function avanzarPedido(id) {
  const p = pedidoPorId(id);
  const siguiente = ESTADOS_PED[ESTADOS_PED.indexOf(p.estado) + 1];
  if (!siguiente) return;
  cambiarEstadoPedido(id, siguiente);
  cerrarHoja();
  // Al quedar listo, lo natural es avisarle al cliente en ese momento.
  if (siguiente === "listo" && p.tel) setTimeout(() => avisarPedido(id), 350);
}

/* ---------- El aviso al cliente ---------- */
function textoPedido(p) {
  const hola = `¡Hola${p.cliente ? " " + p.cliente : ""}! 🤖 `;
  if (p.estado === "listo") {
    let m = `${hola}Tu pedido ${p.folio} de MILO'S 3D **ya está listo**. 🎉\n\n`;
    if (p.descripcion) m += `▸ ${p.descripcion}\n`;
    if (num(p.total)) m += `\nTotal: ${money(p.total)}\n`;
    m += `\n¿Cuándo pasas por él o te lo enviamos?`;
    return m;
  }
  if (p.estado === "entregado") {
    return `${hola}Gracias por tu compra en MILO'S 3D. 🙌\n\n` +
      `Esperamos que disfrutes tu ${p.descripcion || "pedido"}. ` +
      `Si nos mandas una foto, la presumimos (con tu permiso 😄).`;
  }
  let m = `${hola}Recibimos tu pedido ${p.folio} en MILO'S 3D.\n\n`;
  if (p.descripcion) m += `▸ ${p.descripcion}\n`;
  if (p.compromiso) m += `\n📅 Lo tenemos listo el ${fechaBonita(p.compromiso)}.\n`;
  m += `\nTe avisamos en cuanto esté. ¡Gracias!`;
  return m;
}

function avisarPedido(id) {
  const p = pedidoPorId(id);
  if (!p) return;
  const tel = String(p.tel || "").replace(/\D/g, "");
  const destino = tel ? (tel.length === 10 ? "52" + tel : tel) : "";
  window.open(`https://wa.me/${destino}?text=${encodeURIComponent(textoPedido(p))}`, "_blank");
}

/* ---------- Nace desde una cotización aprobada ---------- */
function pedidoDesdeCotizacion(idCot) {
  const c = DB.cotizaciones.find(x => x.id === idCot);
  if (!c) return;
  if (DB.pedidos.some(p => p.cotizacionId === idCot)) {
    irA("pedidos");
    return toast("Esa cotización ya tiene pedido");
  }
  const p = nuevoPedido({
    cliente: c.cliente, tel: c.tel,
    descripcion: c.items.filter(i => i.nombre.trim())
      .map(i => `${num(i.qty)}× ${i.nombre}`).join(", "),
    total: totalesCot(c).total,
    cotizacionId: idCot
  });
  irA("pedidos");
  toast(`Pedido ${p.folio} creado`);
  setTimeout(() => menuPedido(p.id), 300);
}

/* ==========================================================
   COTIZACIONES
   ========================================================== */
function nuevaCotizacion(items = []) {
  DB.folio = (DB.folio || 1000) + 1;
  const c = {
    id: "c" + Date.now(),
    folio: DB.folio,
    cliente: "", tel: "",
    items: items.length ? items : [{ nombre: "", precio: 0, qty: 1, nota: "" }],
    envio: 0, descuento: 0, nota: "",
    estado: "borrador", pagos: [],
    creada: new Date().toISOString()
  };
  DB.cotizaciones.unshift(c);
  guardar();
  return c;
}

function cotizarDesde(id) {
  const p = DB.productos.find(x => x.id === id);
  const c = nuevaCotizacion([{ nombre: p.nombre, precio: p.precio || 0, qty: 1, nota: "", imagen: p.imagenPath || "" }]);
  irA("cotiza");
  editarCotizacion(c.id);
}

function totalesCot(c) {
  const sub = c.items.reduce((s, i) => s + num(i.precio) * num(i.qty), 0);
  const total = sub + num(c.envio) - num(c.descuento);
  const pagado = (c.pagos || []).reduce((s, p) => s + num(p.monto), 0);
  return { sub, total, pagado, saldo: total - pagado };
}

function renderCotizaciones() {
  const lista = DB.cotizaciones.filter(c => filtroCot === "todas" || c.estado === filtroCot);

  const abiertas = DB.cotizaciones.filter(c => c.estado === "enviada" || c.estado === "aprobada");
  const porCobrar = abiertas.reduce((s, c) => s + totalesCot(c).saldo, 0);
  const cobrado = DB.cotizaciones.reduce((s, c) => s + totalesCot(c).pagado, 0);
  $("#cot-totales").innerHTML = `
    <div class="tot"><span>Por cobrar</span><strong>${money(porCobrar)}</strong></div>
    <div class="tot"><span>Cobrado</span><strong>${money(cobrado)}</strong></div>
    <div class="tot"><span>Abiertas</span><strong>${abiertas.length}</strong></div>`;

  const cont = $("#cot-list");
  if (!lista.length) { cont.innerHTML = `<div class="empty">Sin cotizaciones aquí.</div>`; return; }
  cont.innerHTML = lista.map(c => {
    const t = totalesCot(c);
    return `
    <div class="item">
      <div class="item-img">🧾</div>
      <div class="item-body">
        <div class="item-name">${esc(c.cliente || "Sin nombre")} <span class="muted small">#${c.folio}</span></div>
        <div class="item-meta"><span class="badge ${c.estado}">${c.estado}</span> ${c.items.length} concepto(s)</div>
        <div class="item-meta">
          <span class="item-price">${money(t.total)}</span>
          ${t.saldo > 0 && t.pagado > 0 ? ` · saldo ${money(t.saldo)}` : ""}
        </div>
      </div>
      <button class="icon-btn" data-cot="${c.id}">⋯</button>
    </div>`;
  }).join("");
  cont.querySelectorAll("[data-cot]").forEach(b =>
    b.addEventListener("click", () => menuCotizacion(b.dataset.cot)));
}

function menuCotizacion(id) {
  const c = DB.cotizaciones.find(x => x.id === id);
  const t = totalesCot(c);
  mostrarHoja(`#${c.folio} · ${c.cliente || "Sin nombre"}`, `
    <div class="pay-row"><span>Total</span><b>${money(t.total)}</b></div>
    <div class="pay-row"><span>Pagado</span><b>${money(t.pagado)}</b></div>
    <div class="pay-row"><span>Saldo</span><b>${money(t.saldo)}</b></div>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();editarCotizacion('${id}')">✏️ Editar</button>
    <button class="btn btn-primary btn-block" onclick="cerrarHoja();enviarCotizacion('${id}')">📤 Enviar por WhatsApp</button>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();copiarLink('${id}')">🔗 Copiar liga de la cotización</button>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();cambiarEstado('${id}','aprobada')">✅ Marcar aprobada</button>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();pedidoDesdeCotizacion('${id}')">🛠️ Convertir en pedido</button>
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();registrarPago('${id}')">💰 Registrar cobro</button>
    ${pagosBase() ? `<button class="btn btn-ghost btn-block" onclick="cerrarHoja();revisarPago('${id}')">🔄 ¿Ya pagó con tarjeta?</button>` : ""}
    <button class="btn btn-ghost btn-block" onclick="cerrarHoja();cambiarEstado('${id}','cancelada')">🚫 Cancelar</button>
    <button class="btn btn-danger btn-block" onclick="cerrarHoja();borrarCotizacion('${id}')">🗑️ Borrar</button>
  `, `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>`);
}

function editarCotizacion(id) {
  const c = DB.cotizaciones.find(x => x.id === id);
  const lineas = () => c.items.map((it, i) => `
    <div class="qline">
      <div class="qline-head">
        <b>Concepto ${i + 1}</b>
        ${c.items.length > 1 ? `<button class="btn btn-mini btn-danger" data-del="${i}">Quitar</button>` : ""}
      </div>
      <label>Qué es<input type="text" data-f="nombre" data-i="${i}" value="${esc(it.nombre)}" placeholder="Ej: Dragón articulado"></label>
      <div class="grid2">
        <label>Precio c/u<input type="number" inputmode="decimal" data-f="precio" data-i="${i}" value="${it.precio || ""}"></label>
        <label>Cantidad<input type="number" inputmode="numeric" min="1" data-f="qty" data-i="${i}" value="${it.qty || 1}"></label>
      </div>
      <label>Detalle<input type="text" data-f="nota" data-i="${i}" value="${esc(it.nota || "")}" placeholder="Colores, tamaño, nombre…"></label>
    </div>`).join("");

  const cuerpo = () => `
    <div class="grid2">
      <label>Cliente<input type="text" id="q-cliente" value="${esc(c.cliente)}" placeholder="Nombre"></label>
      <label>WhatsApp<input type="tel" id="q-tel" inputmode="tel" value="${esc(c.tel)}" placeholder="4427831563"></label>
    </div>
    <div id="q-lineas">${lineas()}</div>
    <button class="btn btn-ghost btn-block" id="q-add">+ Agregar concepto</button>
    <div class="grid2" style="margin-top:14px">
      <label>Envío<input type="number" inputmode="decimal" id="q-envio" value="${c.envio || ""}"></label>
      <label>Descuento<input type="number" inputmode="decimal" id="q-desc" value="${c.descuento || ""}"></label>
    </div>
    <label>Notas para el cliente<textarea id="q-nota" rows="2" placeholder="Tiempo de entrega, condiciones…">${esc(c.nota)}</textarea></label>
    ${pagosBase() ? `<p class="hint">💳 Esta cotización llevará botón de pago con tarjeta.</p>`
      : `<label>Link de pago de Mercado Pago <span class="muted small">(opcional)</span>
           <input type="url" id="q-link" value="${esc(c.linkPago || "")}" placeholder="Genéralo en la app de Mercado Pago">
         </label>`}
    <div class="pay-row"><span>Total</span><b id="q-total">${money(totalesCot(c).total)}</b></div>`;

  mostrarHoja(`Cotización #${c.folio}`, cuerpo(),
    `<button class="btn btn-ghost" onclick="cerrarHoja()">Cerrar</button>
     <button class="btn btn-primary" id="q-save">Guardar</button>`);

  const leer = () => {
    c.cliente = $("#q-cliente").value; c.tel = $("#q-tel").value;
    c.envio = num($("#q-envio").value); c.descuento = num($("#q-desc").value);
    c.nota = $("#q-nota").value;
    if ($("#q-link")) c.linkPago = $("#q-link").value.trim();
    $$("#q-lineas [data-f]").forEach(el => {
      const it = c.items[+el.dataset.i];
      if (!it) return;
      it[el.dataset.f] = el.dataset.f === "nombre" || el.dataset.f === "nota" ? el.value : num(el.value);
    });
    $("#q-total").textContent = money(totalesCot(c).total);
  };

  const enlazar = () => {
    $("#sheet-body").querySelectorAll("input, textarea").forEach(el => el.addEventListener("input", leer));
    $$("#q-lineas [data-del]").forEach(b => b.addEventListener("click", () => {
      leer(); c.items.splice(+b.dataset.del, 1);
      $("#q-lineas").innerHTML = lineas(); enlazar(); leer();
    }));
    $("#q-add").addEventListener("click", () => {
      leer(); c.items.push({ nombre: "", precio: 0, qty: 1, nota: "" });
      $("#q-lineas").innerHTML = lineas(); enlazar();
    });
  };
  enlazar();

  $("#q-save").addEventListener("click", () => {
    leer(); guardar(); cerrarHoja(); renderCotizaciones(); toast("Cotización guardada");
  });
}

function linkCotizacion(c) {
  const t = totalesCot(c);
  const payload = {
    f: c.folio, c: c.cliente,
    i: c.items.map(x => ({ n: x.nombre, p: num(x.precio), q: num(x.qty), d: x.nota || "", im: x.imagen || "" })),
    e: num(c.envio), x: num(c.descuento), t: c.nota,
    w: DB.ajustes.whatsapp, lp: c.linkPago || DB.ajustes.linkPago, dp: DB.ajustes.datosPago,
    pg: pagosBase(),
    a: num(DB.ajustes.anticipo), tot: t.total
  };
  return `${location.origin}/cotizacion.html#q=${b64url(JSON.stringify(payload))}`;
}

function textoCotizacion(c) {
  const t = totalesCot(c);
  let m = `¡Hola${c.cliente ? " " + c.cliente : ""}! 🤖 Aquí va tu cotización de MILO'S 3D (#${c.folio}):\n\n`;
  c.items.forEach(i => {
    m += `▸ ${num(i.qty)}× ${i.nombre} — ${money(num(i.precio) * num(i.qty))}\n`;
    if (i.nota) m += `   ${i.nota}\n`;
  });
  if (num(c.envio)) m += `\n🚚 Envío: ${money(c.envio)}`;
  if (num(c.descuento)) m += `\n🎉 Descuento: −${money(c.descuento)}`;
  m += `\n\n*Total: ${money(t.total)}*\n`;
  if (c.nota) m += `\n${c.nota}\n`;
  m += `\nVer la cotización completa:\n${linkCotizacion(c)}\n\nResponde "APRUEBO" y la mandamos a imprimir. 🚀`;
  return m;
}

function enviarCotizacion(id) {
  const c = DB.cotizaciones.find(x => x.id === id);
  if (!c.items.some(i => i.nombre.trim())) return toast("Agrega al menos un concepto");
  if (c.estado === "borrador") { c.estado = "enviada"; c.enviada = new Date().toISOString(); guardar(); renderCotizaciones(); }
  const tel = String(c.tel || "").replace(/\D/g, "");
  const destino = tel ? (tel.length === 10 ? "52" + tel : tel) : "";
  window.open(`https://wa.me/${destino}?text=${encodeURIComponent(textoCotizacion(c))}`, "_blank");
}

async function copiarLink(id) {
  const c = DB.cotizaciones.find(x => x.id === id);
  const url = linkCotizacion(c);
  try { await navigator.clipboard.writeText(url); toast("Liga copiada 🔗"); }
  catch { prompt("Copia esta liga:", url); }
}

function cambiarEstado(id, estado) {
  const c = DB.cotizaciones.find(x => x.id === id);
  c.estado = estado; c[estado] = new Date().toISOString();
  guardar(); renderCotizaciones(); toast("Estado: " + estado);
}

function registrarPago(id) {
  const c = DB.cotizaciones.find(x => x.id === id);
  const t = totalesCot(c);
  const anticipo = Math.round(t.total * num(DB.ajustes.anticipo) / 100);
  mostrarHoja(`Registrar cobro · #${c.folio}`, `
    <div class="pay-row"><span>Total</span><b>${money(t.total)}</b></div>
    <div class="pay-row"><span>Ya pagado</span><b>${money(t.pagado)}</b></div>
    <div class="pay-row"><span>Saldo</span><b>${money(t.saldo)}</b></div>
    <label>Monto<input type="number" inputmode="decimal" id="p-monto" value="${Math.max(0, t.saldo)}"></label>
    <div class="row">
      <button class="btn btn-mini btn-ghost grow" id="p-ant">Anticipo ${DB.ajustes.anticipo}% (${money(anticipo)})</button>
      <button class="btn btn-mini btn-ghost grow" id="p-tot">Saldo completo</button>
    </div>
    <label style="margin-top:12px">Método
      <select id="p-metodo">
        <option>Efectivo</option><option>Transferencia / SPEI</option>
        <option>Mercado Pago</option><option>PayPal</option>
        <option>Tarjeta</option><option>Otro</option>
      </select>
    </label>
    <label>Referencia (opcional)<input type="text" id="p-ref" placeholder="Folio, últimos 4 dígitos…"></label>
    ${(c.pagos || []).length ? `<h4 class="card-title" style="margin-top:16px">Cobros anteriores</h4>` +
      c.pagos.map(p => `<div class="pay-row"><span>${new Date(p.fecha).toLocaleDateString("es-MX")} · ${esc(p.metodo)}</span><b>${money(p.monto)}</b></div>`).join("") : ""}
  `, `<button class="btn btn-ghost" onclick="cerrarHoja()">Cancelar</button>
      <button class="btn btn-primary" id="p-save">Registrar</button>`);

  $("#p-ant").addEventListener("click", () => $("#p-monto").value = anticipo);
  $("#p-tot").addEventListener("click", () => $("#p-monto").value = Math.max(0, t.saldo));
  $("#p-save").addEventListener("click", () => {
    const monto = num($("#p-monto").value);
    if (monto <= 0) return toast("Pon un monto");
    c.pagos = c.pagos || [];
    c.pagos.push({ monto, metodo: $("#p-metodo").value, ref: $("#p-ref").value, fecha: new Date().toISOString() });
    const nt = totalesCot(c);
    c.estado = nt.saldo <= 0 ? "pagada" : (c.estado === "borrador" || c.estado === "enviada" ? "aprobada" : c.estado);
    guardar(); cerrarHoja(); renderCotizaciones();
    toast(nt.saldo <= 0 ? "¡Pagada por completo! 🎉" : `Cobrado. Saldo: ${money(nt.saldo)}`);
  });
}

/* ---------- Mercado Pago ---------- */
const PAGOS_POR_OMISION = "https://milos3d-pagos.emilio-hdz-glz.workers.dev";
function pagosBase() { return ((DB.ajustes.pagosURL || "").trim() || PAGOS_POR_OMISION).replace(/\/+$/, ""); }

async function probarPagos() {
  const base = pagosBase();
  const msg = $("#s-pagos-msg");
  if (!base) { msg.textContent = "Pega primero la dirección del servicio."; return; }
  busy("Probando el servicio de pagos…");
  try {
    const r = await fetch(base + "/salud");
    const d = await r.json();
    unbusy();
    if (!d.ok) throw new Error("respuesta inesperada");
    msg.textContent = d.mercadopago
      ? `✅ Conectado.${d.historial ? " Con historial de cobros." : " Sin historial: el botón “¿ya pagó?” no estará disponible."}${d.webhookFirmado ? "" : " Falta la clave del webhook."}`
      : "⚠️ El servicio responde, pero todavía no tiene las credenciales de Mercado Pago.";
  } catch (e) {
    unbusy();
    msg.textContent = "❌ No respondió. Revisa la dirección o si ya se publicó el servicio.";
  }
}

async function revisarPago(id) {
  const c = DB.cotizaciones.find(x => x.id === id);
  const base = pagosBase();
  if (!base) return toast("Falta conectar el servicio de pagos");
  busy("Consultando a Mercado Pago…");
  try {
    const r = await fetch(`${base}/estado?folio=${encodeURIComponent(c.folio)}`);
    const d = await r.json();
    unbusy();

    if (d.estado === "approved") {
      const yaEsta = (c.pagos || []).some(p => p.ref === d.pagoId);
      if (yaEsta) return toast("Ese cobro ya estaba registrado");
      c.pagos = c.pagos || [];
      c.pagos.push({
        monto: num(d.monto), metodo: "Mercado Pago",
        ref: d.pagoId || "", fecha: d.fecha || new Date().toISOString()
      });
      c.estado = totalesCot(c).saldo <= 0 ? "pagada" : "aprobada";
      guardar(); renderCotizaciones();
      toast(`✅ Pagó ${money(d.monto)} con tarjeta`);
      return;
    }

    const textos = {
      pendiente: "Todavía no paga. La liga de pago ya está creada.",
      pending: "El pago está en proceso (puede ser OXXO o transferencia).",
      in_process: "Mercado Pago está revisando el pago.",
      rejected: "El pago fue rechazado. El cliente puede intentar otra vez.",
      refunded: "El pago fue devuelto.",
      sin_registro: "Nadie ha abierto la liga de pago de esta cotización.",
      desconocido: "El servicio no guarda historial — actívalo para usar esto."
    };
    toast(textos[d.estado] || `Estado: ${d.estado || "desconocido"}`);
  } catch (e) {
    unbusy();
    toast("No se pudo consultar el servicio");
  }
}

function borrarCotizacion(id) {
  const c = DB.cotizaciones.find(x => x.id === id);
  if (!confirm(`¿Borrar la cotización #${c.folio}?`)) return;
  DB.cotizaciones = DB.cotizaciones.filter(x => x.id !== id);
  guardar(); renderCotizaciones(); toast("Borrada");
}

/* ==========================================================
   AJUSTES
   ========================================================== */
const AJ_CAMPOS = [
  ["s-precioKg", "precioKg", "num"], ["s-tarifaHora", "tarifaHora", "num"],
  ["s-tarifaMano", "tarifaMano", "num"], ["s-merma", "merma", "num"],
  ["s-margen", "margen", "num"], ["s-redondeo", "redondeo", "num"],
  ["s-precioKwh", "precioKwh", "num"],
  ["s-horasDia", "horasDia", "num"], ["s-colchonDias", "colchonDias", "num"],
  ["s-anticipo", "anticipo", "num"], ["s-linkPago", "linkPago", "str"],
  ["s-datosPago", "datosPago", "str"], ["s-proxy", "proxy", "str"],
  ["s-pagosURL", "pagosURL", "str"],
  ["s-pisoUtilidad", "pisoUtilidad", "num"], ["s-precioMinimo", "precioMinimo", "num"]
];

function pintarAjustes() {
  AJ_CAMPOS.forEach(([id, k]) => { const el = $("#" + id); if (el) el.value = DB.ajustes[k] ?? ""; });
  $("#s-owner").value = gh().owner || "";
  $("#s-repo").value = gh().repo || "";
  $("#s-branch").value = gh().branch || "main";
  $("#s-token").value = SECRETOS.ghToken || "";
  $("#s-taller-clave").value = SECRETOS.tallerClave || "";
  $("#s-usuario").value = nombreAdmin(DB.ajustes.usuario);
  $("#s-autolock").value = String(DB.ajustes.autolock ?? 5);
  pintarMaterialesAjustes();
  pintarFlotaAjustes();
  pintarEscalaAjustes();
  pintarEstadoSeguridad();
}

/* Los escalones de descuento, editables. Cada renglón enseña de una vez
   lo que pediste y lo que de verdad va a salir, porque son cosas
   distintas en cuanto el piso de utilidad recorta. */
function pintarEscalaAjustes() {
  const cont = $("#s-escala");
  if (!cont) return;
  if (!Array.isArray(DB.ajustes.escalaDescuentos)) {
    DB.ajustes.escalaDescuentos = DEFAULTS.escalaDescuentos.map(e => ({ ...e }));
  }
  const esc0 = DB.ajustes.escalaDescuentos;
  const htmlEsc = esc0.map((e, i) => `
    <div class="mini esc-edit">
      <label class="esc-campo">Desde
        <input type="number" inputmode="numeric" min="2" data-esc="desde" data-i="${i}" value="${num(e.desde) || 2}">
      </label>
      <label class="esc-campo">Descuento %
        <input type="number" inputmode="numeric" min="0" max="95" data-esc="pct" data-i="${i}" value="${num(e.pct) || 0}">
      </label>
      <button class="icon-btn" data-esc-del="${i}">✕</button>
    </div>`).join("") || `<p class="hint">Sin escalones: todos los pedidos pagan precio de lista.</p>`;

  // Igual que el aviso: si no cambió, no se vuelve a dibujar. Reescribirlo
  // mientras alguien teclea un escalón le quitaba el campo de las manos.
  if (pintarSiCambia(cont, htmlEsc)) {
    $$("#s-escala [data-esc]").forEach(el => el.addEventListener("change", () => {
      DB.ajustes.escalaDescuentos[+el.dataset.i][el.dataset.esc] = num(el.value);
      guardar(); pintarEscalaAjustes(); recalcular();
    }));
    $$("#s-escala [data-esc-del]").forEach(b => b.addEventListener("click", () => {
      DB.ajustes.escalaDescuentos.splice(+b.dataset.escDel, 1);
      guardar(); pintarEscalaAjustes(); recalcular();
    }));
  }

  pintarAvisoMargen();
}

/* El aviso que cierra el círculo: si el descuento más hondo no cabe con
   el margen de lista que hay, lo dice y ofrece subirlo de un toque. Sin
   esto, poner un 3x2 en la escalera sólo lograba que se recortara solo a
   un 23% y nadie entendía por qué. */
function pintarAvisoMargen() {
  const caja = $("#s-escala-aviso");
  if (!caja) return;
  const m = margenMinimoParaEscala();
  const actual = num(DB.ajustes.margen);
  const minimo = Math.ceil(m.pct);

  if (m.descuentoHondo < 0.5) {
    pintarSiCambia(caja, `<p class="hint">Sin escalones de descuento: el precio de lista manda.</p>`);
    return;
  }
  const promo = promoEquivalente(m.descuentoHondo);
  const comoSeLlama = promo ? `un ${promo}` : `un ${m.descuentoHondo.toFixed(0)}% de descuento`;

  const html = actual + 0.5 >= m.pct
    ? `<p class="hint">✓ Tu margen de lista (${actual}%) alcanza para ofrecer ${comoSeLlama}
         sin bajar del ${m.piso.toFixed(0)}% de utilidad.</p>`
    : `<p class="hint esc-aviso">Para que ${comoSeLlama} quepa sin bajar del ${m.piso.toFixed(0)}%
         de utilidad, el margen de lista tiene que ser de <b>${minimo}%</b>, y hoy está en
         ${actual}%. Así como está, ese escalón se va a recortar solo.</p>
       <button class="btn btn-ghost btn-block" id="s-margen-fix">Subir el margen a ${minimo}%</button>`;

  // Si no cambió, el botón de antes sigue vivo y con su listener puesto.
  if (!pintarSiCambia(caja, html)) return;

  $("#s-margen-fix")?.addEventListener("click", () => {
    DB.ajustes.margen = minimo;
    guardar();
    $("#s-margen").value = String(minimo);
    pintarEscalaAjustes(); recalcular();
    toast(`Margen de lista en ${minimo}%: el ${promo || "descuento"} ya cabe`);
  });
}

function pintarEstadoSeguridad() {
  const bio = !!DB.seguridad?.porPasskey;
  const dos = !!(DB.ajustes.dosPasos && pagosBase());
  const tok = !!SECRETOS.ghToken;

  const fila = (on, titulo, nota) =>
    `<div class="fila"><span class="m ${on ? "on" : "off"}">${on ? "✓" : "○"}</span>
       <span class="${on ? "" : "off"}">${titulo}<small>${nota}</small></span></div>`;

  const e = $("#s-estado-seg");
  if (e) e.innerHTML =
    fila(true, "Lista cerrada de administradores",
      `Sólo ${ADMINS.join(", ")}. No se puede dar de alta a nadie más desde el panel: hay que editar el código y volver a publicar el servicio.`) +
    fila(true, "Contraseña", "Cifra el token que publica en el sitio. Sin ella, es ilegible.") +
    fila(bio, bio ? "Face ID / huella activo" : "Face ID / huella apagado",
      bio ? "La llave sale del sensor de este celular."
          : "Sólo se activa si tu navegador lo permite de verdad.") +
    fila(tok, tok ? "Token guardado y cifrado" : "Falta el token en este aparato",
      tok ? "Vive en la bóveda de este celular y no sale de aquí."
          : "El token no se comparte entre aparatos: cada uno guarda el suyo. Pégalo abajo, o prende la verificación de 2 pasos para que lo entregue el servicio.");

  const d = $("#s-estado-2fa");
  if (d) d.innerHTML = dos
    ? fila(true, "Verificación de 2 pasos activa", "El token lo entrega el servicio sólo con tu código.")
    : fila(false, "Verificación de 2 pasos apagada",
        pagosBase() ? "El servicio está conectado pero aún no tiene los códigos."
                    : "Necesita el servicio de pagos publicado.");
}

async function revisar2FA() {
  const base = pagosBase();
  const d = $("#s-estado-2fa");
  if (!base) { toast("Publica primero el servicio de pagos"); return; }
  busy("Revisando…");
  try {
    const r = await fetch(base + "/salud");
    const j = await r.json();
    unbusy();
    DB.ajustes.dosPasos = !!(j.panel && j.usuarios2FA?.length);
    guardar();
    pintarEstadoSeguridad();
    if (!j.panel) {
      d.innerHTML = `<div class="fila"><span class="m off">○</span><span>El servicio no tiene el token de GitHub.<small>Falta <code>npx wrangler secret put GH_TOKEN</code></small></span></div>`;
    } else if (!j.usuarios2FA?.length) {
      d.innerHTML = `<div class="fila"><span class="m off">○</span><span>Falta el código de cada quien.<small>Falta <code>npx wrangler secret put TOTP_TUNOMBRE</code></small></span></div>`;
    } else {
      const mio = j.usuarios2FA.some(u => u.toLowerCase() === String(DB.ajustes.usuario).toLowerCase());
      d.innerHTML = `<div class="fila"><span class="m on">✓</span><span>Activo para: ${j.usuarios2FA.map(esc).join(", ")}.<small>${mio ? "Tú incluido: la próxima vez te va a pedir el código." : `Falta el tuyo (${esc(DB.ajustes.usuario)}).`}</small></span></div>`;
    }
    // Códigos puestos en Cloudflare que el servicio NO acepta por no estar
    // en la lista. Si aparece uno que nadie puso, hay que ir a revisar.
    if (j.ignorados?.length) {
      d.innerHTML += `<div class="fila"><span class="m off">⚠</span><span>Códigos ignorados: ${j.ignorados.map(esc).join(", ")}.<small>Están puestos en el servicio pero no están en la lista de administradores, así que no reciben el token. Si tú no los pusiste, bórralos en Cloudflare.</small></span></div>`;
    }
  } catch (e) {
    unbusy();
    d.innerHTML = `<div class="fila"><span class="m off">○</span><span>El servicio no respondió.<small>Revisa la dirección en Cobros con tarjeta.</small></span></div>`;
  }
}

function pintarFlotaAjustes() {
  const cont = $("#s-maquinas");
  if (!cont) return;
  cont.innerHTML = flota().map((m, i) => {
    const c = costoHora(m);
    return `
    <div class="maq">
      <div class="maq-top">
        <b class="grow">${esc(m.nombre)}</b>
        <span class="maq-ph ${c.manual ? "pendiente" : ""}">${money(c.total)}/h</span>
        <button class="icon-btn" data-maq-del="${i}">✕</button>
      </div>
      <div class="maq-campos">
        <label>Lo que costó
          <input type="number" inputmode="decimal" min="0" data-maq="precio" data-i="${i}"
                 value="${num(m.precio) || ""}" placeholder="0">
        </label>
        <label>Horas de vida
          <input type="number" inputmode="numeric" min="1" data-maq="vidaHoras" data-i="${i}"
                 value="${num(m.vidaHoras) || 6000}">
        </label>
        <label>Watts
          <input type="number" inputmode="numeric" min="0" data-maq="watts" data-i="${i}"
                 value="${num(m.watts) || 0}">
        </label>
        <label>Refacciones $/h
          <input type="number" inputmode="decimal" min="0" step="0.5" data-maq="refaccionesHora" data-i="${i}"
                 value="${num(m.refaccionesHora) || 0}">
        </label>
      </div>
      <p class="hint maq-cuenta">${c.manual
        ? `Tarifa puesta a mano: <b>${centavos(c.total)}/h</b>. Pon lo que te costó la máquina y la calculo sola.`
        : `${centavos(c.deprecia)} de desgaste + ${centavos(c.luz)} de luz + ${centavos(c.refacciones)} de refacciones = <b>${centavos(c.total)}/h</b>`}</p>
    </div>`;
  }).join("") || `<p class="hint">Agrega al menos una máquina.</p>`;

  $$("#s-maquinas [data-maq]").forEach(el => el.addEventListener("change", () => {
    const i = +el.dataset.i;
    DB.ajustes.maquinas[i][el.dataset.maq] = num(el.value);
    guardar(); pintarFlotaAjustes(); pintarMaquinas(); recalcular();
  }));
  $$("#s-maquinas [data-maq-del]").forEach(b => b.addEventListener("click", () => {
    if (flota().length <= 1) return toast("Tiene que quedar al menos una máquina");
    DB.ajustes.maquinas.splice(+b.dataset.maqDel, 1);
    if (form.maquinaIdx >= DB.ajustes.maquinas.length) form.maquinaIdx = 0;
    guardar(); pintarFlotaAjustes(); pintarMaquinas(); recalcular();
  }));
}

function pintarMaterialesAjustes() {
  $("#s-materiales").innerHTML = DB.ajustes.materiales.map((m, i) => `
    <div class="mini">
      <span class="grow">${esc(m.nombre)}</span>
      <b>${money(m.precioKg)}/kg</b>
      <button class="icon-btn" data-mat="${i}">✕</button>
    </div>`).join("") || `<p class="hint">Agrega al menos un material.</p>`;
  $$("#s-materiales [data-mat]").forEach(b => b.addEventListener("click", () => {
    DB.ajustes.materiales.splice(+b.dataset.mat, 1);
    guardar(); pintarMaterialesAjustes(); pintarMateriales(); recalcular();
  }));
}

function leerAjustes() {
  AJ_CAMPOS.forEach(([id, k, tipo]) => {
    const el = $("#" + id); if (!el) return;
    DB.ajustes[k] = tipo === "num" ? num(el.value) : el.value.trim();
  });
  DB.ajustes.gh = {
    owner: $("#s-owner").value.trim(), repo: $("#s-repo").value.trim(),
    branch: $("#s-branch").value.trim() || "main"
  };
  const tok = $("#s-token").value.trim();
  if (tok && tok !== SECRETOS.ghToken) {
    SECRETOS.ghToken = tok;
    guardarSecretos();          // se guarda CIFRADO con tu contraseña
  }
  const tc = $("#s-taller-clave").value.trim();
  if (tc && tc !== SECRETOS.tallerClave) {
    SECRETOS.tallerClave = tc;  // también cifrada: abre la cola de impresión
    guardarSecretos();
  }
  DB.ajustes.autolock = Number($("#s-autolock").value);
  guardar();
  reiniciarAutolock();
  recalcular();
}

/* ---------- Cuánto se perdería si este celular se pierde ----------
   El inventario, las ventas de mostrador, la bitácora y el filamento
   viven SÓLO aquí: no se publican a ningún lado. Los productos del
   catálogo al menos están en el repo, pero esos cuatro no.

   Y no hace falta perder el celular: Safari en iPhone borra el
   guardado de un sitio que no se abre en 7 días. Por eso el panel
   avisa en vez de esperar a que alguien se acuerde de respaldar. */
const DIAS_RESPALDO = 3;

function riesgoRespaldo() {
  const soloAqui =
    (DB.terminados || []).length +
    (DB.ventasLocales || []).length +
    (DB.impresiones || []).length +
    (DB.filamentos || []).length;
  const ultimo = DB.ultimoRespaldo ? new Date(DB.ultimoRespaldo) : null;
  const dias = ultimo ? Math.floor((Date.now() - ultimo.getTime()) / 86400000) : null;
  const ventas = (DB.ventasLocales || []).reduce((s, v) => s + num(v.monto), 0);
  return { soloAqui, dias, ventas, nunca: !ultimo, urgente: soloAqui > 0 && (!ultimo || dias >= DIAS_RESPALDO) };
}

function pintarAvisoRespaldo() {
  const r = riesgoRespaldo();
  $$(".aviso-respaldo").forEach(caja => {
    if (!r.urgente) { pintarSiCambia(caja, ""); caja.hidden = true; return; }
    caja.hidden = false;
    const cuando = r.nunca ? "nunca has respaldado este celular"
                           : `tu último respaldo es de hace ${r.dias} día${r.dias === 1 ? "" : "s"}`;
    pintarSiCambia(caja, `
      <p><b>⚠️ Respalda antes de seguir.</b> ${cuando}, y tienes
        ${r.soloAqui} registro${r.soloAqui === 1 ? "" : "s"}
        ${r.ventas > 0 ? `y ${money(r.ventas)} en ventas ` : ""}que no existen
        en ningún otro lado: si se borra el navegador, se van.</p>
      <button class="btn btn-ghost btn-block" data-respaldar>💾 Descargar respaldo ahora</button>`);
    caja.querySelector("[data-respaldar]")?.addEventListener("click", exportarRespaldo);
  });
}

function exportarRespaldo() {
  DB.ultimoRespaldo = new Date().toISOString();
  guardar();
  const copia = JSON.parse(JSON.stringify(DB));
  if (copia.ajustes.gh) delete copia.ajustes.gh.token;
  if (copia.seguridad) copia.seguridad.porPasskey = null;   // la huella es de este celular
  const blob = new Blob([JSON.stringify(copia, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `milos3d-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("Respaldo descargado (el token va cifrado)");
  pintarAvisoRespaldo();
}

async function importarRespaldo(file) {
  if (!file) return;
  if (!confirm("Esto reemplaza los productos y cotizaciones de este celular. ¿Continuar?")) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.seguridad && d.boveda && !confirm("Ese respaldo trae su propia bóveda. Vas a entrar con la contraseña de ese otro celular. ¿Seguir?")) return;
    DB = { ...DB, ...d };
    DB.ajustes = { ...DEFAULTS, ...(d.ajustes || {}) };
    DB.ajustes.gh = { ...DEFAULTS.gh, ...(d.ajustes?.gh || {}) };
    DB.ajustes.usuario = nombreAdmin(DB.ajustes.usuario);
    guardar();
    toast("Respaldo restaurado — vuelve a entrar");
    setTimeout(() => location.reload(), 1200);
  } catch (e) { alert("El archivo no se pudo leer."); }
}

/* ==========================================================
   HOJA MODAL
   ========================================================== */
function mostrarHoja(titulo, cuerpo, pie) {
  $("#sheet-title").textContent = titulo;
  $("#sheet-body").innerHTML = cuerpo;
  $("#sheet-foot").innerHTML = pie || "";
  $("#sheet").hidden = false; $("#sheet-overlay").hidden = false;
}
function cerrarHoja() { $("#sheet").hidden = true; $("#sheet-overlay").hidden = true; }

/* ==========================================================
   ARRANQUE
   ========================================================== */
function arrancar() {
  $("#quien").textContent = DB.ajustes.usuario ? "· " + DB.ajustes.usuario : "";
  pintarForm();
  sincronizarCatalogo(false);
  if (ghOk()) { $("#sync-pill").textContent = "conectado"; $("#sync-pill").className = "pill ok"; }
  else { $("#sync-pill").textContent = "conecta el sitio"; $("#sync-pill").className = "pill bad"; }

  // Navegación
  $$(".tab[data-view]").forEach(b => b.addEventListener("click", () => irA(b.dataset.view)));
  if (window.panelArrancar) panelArrancar();   // panel.js: Crear, Más, pasos, Inicio
  $("#btn-lock").addEventListener("click", () => location.reload());

  // Foto
  $("#in-camera").addEventListener("change", e => tomarFoto(e.target.files[0]));
  $("#in-file").addEventListener("change", e => tomarFoto(e.target.files[0]));

  // Liga y pegado
  $("#btn-leer").addEventListener("click", leerLink);
  $("#btn-parse").addEventListener("click", () => {
    const txt = $("#f-paste").value;
    if (!txt.trim()) return toast("Pega el texto primero");
    aplicarDatos(parseDatos(txt), "pegado");
  });

  // Cálculo en vivo
  ["f-gramos", "f-piezas", "f-horas", "f-min", "f-mano", "f-extras", "f-purga", "f-material", "f-precio"].forEach(id =>
    $("#" + id).addEventListener("input", () => { leerForm(); recalcular(); }));
  $("#f-material").addEventListener("change", () => { leerForm(); recalcular(); });
  $("#f-maquina").addEventListener("change", () => { leerForm(); recalcular(); });

  // Guardar / publicar
  $("#btn-desc").addEventListener("click", generarDescripcion);
  $("#btn-flyer").addEventListener("click", generarFlyer);
  $("#flyer-share").addEventListener("click", compartirFlyer);
  $("#btn-guardar").addEventListener("click", () => { guardarBorrador(); renderCatalogo(); });
  $("#btn-publicar").addEventListener("click", revisarYPublicar);
  $("#btn-limpiar").addEventListener("click", () => { if (confirm("¿Limpiar el formulario?")) limpiarForm(); });

  // Catálogo
  $$("#cat-filtro .seg-btn").forEach(b => b.addEventListener("click", () => {
    filtroCat = b.dataset.f;
    $$("#cat-filtro .seg-btn").forEach(x => x.classList.toggle("active", x === b));
    renderCatalogo();
  }));

  // Cotizaciones
  $("#btn-nueva-cot").addEventListener("click", () => { const c = nuevaCotizacion(); renderCotizaciones(); editarCotizacion(c.id); });
  $("#btn-inventario").addEventListener("click", () => irA("inventario"));
  $("#inv-volver").addEventListener("click", () => irA("catalogo"));
  $("#inv-publicar").addEventListener("click", publicarInventario);

  /* ---- Producto terminado ---- */
  $("#ter-add")?.addEventListener("click", () => {
    const r = agregarTerminado($("#ter-nombre").value, $("#ter-cant").value, $("#ter-precio").value);
    if (!r) return toast("Pon al menos el nombre");
    $("#ter-nombre").value = ""; $("#ter-cant").value = ""; $("#ter-precio").value = "";
    pintarTerminados(); toast(`${r.nombre}: ${r.cantidad} pz`);
  });
  $("#ter-pegar-go")?.addEventListener("click", () => {
    const r = importarTerminadosPegado($("#ter-pegar").value);
    const m = $("#ter-pegar-msg");
    if (r.error) { m.textContent = "❌ " + r.error; return; }
    m.textContent = `✅ ${r.productos} producto(s), ${r.piezas} piezas, ${money(r.valor)}` +
      (r.sinPrecio.length ? ` · sin precio: ${r.sinPrecio.join(", ")}` : "");
    $("#ter-pegar").value = "";
    pintarTerminados();
  });

  /* ---- Filamento ---- */
  $("#fil-add")?.addEventListener("click", () => {
    const r = agregarFilamento($("#fil-marca").value, $("#fil-tipo").value, $("#fil-color").value, $("#fil-kg").value);
    if (!r) return toast("Pon al menos el color");
    $("#fil-color").value = ""; $("#fil-kg").value = "";
    pintarFilamento(); toast(`${r.color}: ${num(r.kg).toFixed(2)} kg`);
  });
  $("#fil-pegar-go")?.addEventListener("click", () => {
    const r = importarFilamentoPegado($("#fil-pegar").value);
    const m = $("#fil-pegar-msg");
    if (r.error) { m.textContent = "❌ " + r.error; return; }
    m.textContent = `✅ ${r.bobinas} bobina(s), ${r.kg} kg`;
    $("#fil-pegar").value = "";
    pintarFilamento();
  });

  /* ---- Bitácora de impresiones ---- */
  $("#imp-guardar")?.addEventListener("click", () => {
    const piezas = {};
    $$("#imp-piezas [data-imp]").forEach(el => { piezas[el.dataset.imp] = num(el.value); });
    const r = registrarImpresion({
      fecha: $("#imp-fecha").value, color: $("#imp-color").value,
      maquina: $("#imp-maquina").value, piezas,
      gramos: $("#imp-gramos").value, nota: $("#imp-nota").value
    });
    const m = $("#imp-msg");
    if (r.error) { m.textContent = "❌ " + r.error; return; }
    m.textContent = `✅ ${r.total} piezas sumadas a ${r.reg.color}` +
      (r.bobina ? ` · quedan ${num(r.bobina.kg).toFixed(2)} kg de ${r.bobina.color}` : "");
    $$("#imp-piezas [data-imp]").forEach(el => { el.value = ""; });
    $("#imp-gramos").value = ""; $("#imp-nota").value = "";
    renderInventario(); pintarBitacora(); pintarFilamento();
  });

  /* ---- Ventas fuera de línea ---- */
  $("#vl-fecha")?.addEventListener("change", pintarCorte);
  $("#vl-guardar")?.addEventListener("click", () => {
    const r = registrarVenta({
      fecha: $("#vl-fecha").value, concepto: $("#vl-concepto").value,
      monto: $("#vl-monto").value, pagado: $("#vl-pagado").checked,
      canal: $("#vl-canal").value, cliente: $("#vl-cliente").value
    });
    const m = $("#vl-msg");
    if (r.error) { m.textContent = "❌ " + r.error; return; }
    m.textContent = `✅ ${money(r.venta.monto)} anotados`;
    $("#vl-concepto").value = ""; $("#vl-monto").value = ""; $("#vl-cliente").value = "";
    pintarCorte();
  });
  $("#inv-pegar-go")?.addEventListener("click", () => {
    const r = importarInventarioPegado($("#inv-pegar").value);
    const msg = $("#inv-pegar-msg");
    if (r.error) { msg.textContent = "❌ " + r.error; return; }
    msg.textContent = `✅ ${r.colores} color(es), ${r.piezas} piezas` +
      (r.nuevos ? ` · ${r.nuevos} color(es) nuevo(s), revísales el tono` : "");
    $("#inv-pegar").value = "";
    renderInventario();
  });
  $("#inv-color-add").addEventListener("click", () => {
    const nom = $("#inv-color-nombre").value.trim();
    const hex = $("#inv-color-hex").value;
    if (!nom) return toast("Ponle nombre al color");
    if (inv().colores.some(c => c.nombre.toLowerCase() === nom.toLowerCase())) return toast("Ese color ya está");
    inv().colores.push({ nombre: nom.slice(0, 24), hex });
    $("#inv-color-nombre").value = "";
    guardar(); renderInventario();
  });

  $("#btn-nuevo-ped").addEventListener("click", () => {
    if (window.pedidoRapido) return pedidoRapido();   // pedido-rapido.js: escoger producto y precio
    const p = nuevoPedido();
    renderPedidos();
    menuPedido(p.id);
  });
  $$("#ped-filtro .seg-btn").forEach(b => b.addEventListener("click", () => {
    filtroPed = b.dataset.f;
    $$("#ped-filtro .seg-btn").forEach(x => x.classList.toggle("active", x === b));
    renderPedidos();
  }));

  $$("#cot-filtro .seg-btn").forEach(b => b.addEventListener("click", () => {
    filtroCot = b.dataset.f;
    $$("#cot-filtro .seg-btn").forEach(x => x.classList.toggle("active", x === b));
    renderCotizaciones();
  }));

  // Ajustes
  $$("#view-ajustes input, #view-ajustes textarea").forEach(el => {
    if (el.type === "file") return;
    el.addEventListener("change", leerAjustes);
  });
  // El precio del kWh mueve el costo de TODAS las máquinas: hay que
  // volver a dibujar la flota para que se vea al momento.
  $("#s-precioKwh")?.addEventListener("change", () => {
    pintarFlotaAjustes(); pintarMaquinas(); recalcular();
  });
  $("#s-maq-add").addEventListener("click", () => {
    const nom = $("#s-maq-nombre").value.trim(), t = num($("#s-maq-tarifa").value);
    if (!nom || !t) return toast("Pon nombre y costo por hora");
    if (!Array.isArray(DB.ajustes.maquinas)) DB.ajustes.maquinas = [];
    DB.ajustes.maquinas.push({
      nombre: nom.slice(0, 24), precio: 0, vidaHoras: 6000,
      watts: 120, refaccionesHora: 1.5, tarifaHora: t
    });
    $("#s-maq-nombre").value = ""; $("#s-maq-tarifa").value = "";
    guardar(); pintarFlotaAjustes(); pintarMaquinas();
  });
  // El aviso depende del margen y del piso, así que se repinta en cuanto
  // se mueve cualquiera de los dos: si no, decía "no cabe" después de que
  // ya cabía, y al revés.
  ["s-margen", "s-pisoUtilidad", "s-precioMinimo", "s-redondeo"].forEach(id =>
    $("#" + id)?.addEventListener("change", () => {
      DB.ajustes[AJ_CAMPOS.find(c => c[0] === id)[1]] = num($("#" + id).value);
      guardar(); pintarEscalaAjustes(); recalcular();
    }));

  $("#s-escala-add").addEventListener("click", () => {
    if (!Array.isArray(DB.ajustes.escalaDescuentos)) DB.ajustes.escalaDescuentos = [];
    const ultimo = DB.ajustes.escalaDescuentos[DB.ajustes.escalaDescuentos.length - 1];
    DB.ajustes.escalaDescuentos.push({
      desde: Math.max(2, num(ultimo?.desde) * 2 || 3),
      pct: Math.min(95, num(ultimo?.pct) + 5 || 5)
    });
    guardar(); pintarEscalaAjustes(); recalcular();
  });
  $("#s-mat-add").addEventListener("click", () => {
    const n = $("#s-mat-nombre").value.trim(), p = num($("#s-mat-precio").value);
    if (!n || !p) return toast("Pon nombre y precio por kilo");
    DB.ajustes.materiales.push({ nombre: n, precioKg: p });
    $("#s-mat-nombre").value = ""; $("#s-mat-precio").value = "";
    guardar(); pintarMaterialesAjustes(); pintarMateriales();
  });
  $("#s-taller-test").addEventListener("click", async () => {
    leerAjustes();
    const msg = $("#s-taller-msg");
    if (!pagosBase()) { msg.textContent = "Primero pon la dirección del servicio, arriba."; return; }
    if (!tallerClave()) { msg.textContent = "Falta la clave del taller."; return; }
    msg.textContent = "Probando…";
    try {
      const d = await tallerPedir(`/taller/trabajos?clave=${encodeURIComponent(tallerClave())}`);
      const m = d.maquinas || [];
      msg.textContent = m.length
        ? `✅ Conectado. Ya puedes ver las ventas de la tienda, y el puente reporta: ${m.map(x => x.maquina).join(", ")}.`
        : "✅ Clave correcta. Ya puedes ver las ventas de la tienda. El puente todavía no reporta ninguna máquina (eso es aparte).";
    } catch (e) { msg.textContent = "❌ " + e.message; }
  });
  $("#s-test").addEventListener("click", async () => { leerAjustes(); await probarConexion(); });
  $("#s-pagos-test").addEventListener("click", async () => { leerAjustes(); await probarPagos(); });
  $("#s-bio").addEventListener("click", () => activarBiometrico());
  $("#s-bloquear").addEventListener("click", bloquear);
  $("#s-2fa-probar").addEventListener("click", revisar2FA);
  $("#s-clave").addEventListener("click", async () => {
    const actual = prompt("Tu contraseña de ahora:");
    if (!actual) return;
    const dek = await SEG.bytesDeDek(DB.seguridad, actual);
    if (!dek) return toast("Contraseña incorrecta");
    const nueva = prompt("Tu contraseña nueva (mínimo 8 caracteres):");
    if (!nueva) return;
    if (!SEG.fuerza(nueva).ok) return toast("Muy débil: usa 8+ caracteres con letras y números");
    if (prompt("Repítela:") !== nueva) return toast("No coinciden");
    busy("Cambiando…");
    DB.seguridad = await SEG.cambiarContrasena(DB.seguridad, dek, nueva);
    guardar(); unbusy();
    toast("Contraseña cambiada 🔑");
  });
  $("#btn-sync").addEventListener("click", async () => {
    busy("Sincronizando con la familia…");
    await sincronizarCatalogo(true);
    await subirBorradores();
    unbusy(); renderCatalogo();
  });
  $("#s-usuario").addEventListener("change", () => {
    const n = nombreAdmin($("#s-usuario").value);
    if (!n) { $("#s-usuario").value = nombreAdmin(DB.ajustes.usuario); return toast("Sólo " + ADMINS.join(", ")); }
    DB.ajustes.usuario = n; guardar();
    $("#quien").textContent = "· " + n;
    toast("Nombre actualizado");
  });
  $("#s-export").addEventListener("click", exportarRespaldo);
  $("#s-import").addEventListener("change", e => importarRespaldo(e.target.files[0]));

  // Hoja modal
  $("#sheet-close").addEventListener("click", cerrarHoja);
  $("#sheet-overlay").addEventListener("click", cerrarHoja);
}

cargar();
initLock();
