/* ==========================================================
   MILO'S 3D — Leer un Excel (.xlsx) en el celular, sin librerías
   ----------------------------------------------------------
   Un .xlsx es un .zip con archivos XML adentro. Aquí se abre el
   zip a mano (directorio central + DecompressionStream), se leen
   las celdas de la hoja activa y se convierten igual que los
   scripts de Python de la feria:
     feria-fuente/scripts/catalogo.py
     feria-fuente/scripts/inventario_clickers.py
   Si cambias una regla allá, cámbiala aquí también.
   Este archivo no toca la pantalla: también corre en node para
   probarlo contra los Excel reales.
   ========================================================== */
const FeriaXLSX = (() => {

  /* ---------- ZIP ---------- */
  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

  async function inflar(datos) {
    const ds = new DecompressionStream("deflate-raw");
    const flujo = new Blob([datos]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(flujo).arrayBuffer());
  }

  /* Devuelve { "xl/workbook.xml": Uint8Array, ... } */
  async function abrirZip(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    // Fin del directorio central: se busca de atrás para adelante (puede traer comentario).
    let fin = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
      if (u32(b, i) === 0x06054b50) { fin = i; break; }
    }
    if (fin < 0) throw new Error("NO_ZIP");
    const total = u16(b, fin + 10);
    let p = u32(b, fin + 16);
    const dec = new TextDecoder();
    const archivos = {};
    for (let n = 0; n < total; n++) {
      if (u32(b, p) !== 0x02014b50) throw new Error("ZIP_ROTO");
      const metodo = u16(b, p + 10);
      const comprimido = u32(b, p + 20);
      const largoNombre = u16(b, p + 28), largoExtra = u16(b, p + 30), largoComent = u16(b, p + 32);
      const local = u32(b, p + 42);
      const nombre = dec.decode(b.subarray(p + 46, p + 46 + largoNombre));
      p += 46 + largoNombre + largoExtra + largoComent;
      if (u32(b, local) !== 0x04034b50) throw new Error("ZIP_ROTO");
      const ini = local + 30 + u16(b, local + 26) + u16(b, local + 28);
      const datos = b.subarray(ini, ini + comprimido);
      archivos[nombre] = { metodo, datos };
    }
    // Se descomprime sólo lo que se pide.
    return {
      nombres: Object.keys(archivos),
      async texto(nombre) {
        const a = archivos[nombre] || archivos[nombre.replace(/^\//, "")];
        if (!a) return null;
        let crudo;
        if (a.metodo === 0) crudo = a.datos;
        else if (a.metodo === 8) crudo = await inflar(a.datos);
        else throw new Error("ZIP_METODO");
        return new TextDecoder("utf-8").decode(crudo);
      }
    };
  }

  /* ---------- XML mínimo ---------- */
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  function desXml(s) {
    return String(s)
      .replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => {
        if (e[0] === "#") return String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
        return ENT[e] ?? m;
      })
      // Excel escapa caracteres raros como _x000D_ (openpyxl los regresa a su letra)
      .replace(/_x([0-9a-fA-F]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  }
  function attrs(tag) {
    const o = {};
    tag.replace(/([\w:]+)\s*=\s*("([^"]*)"|'([^']*)')/g, (m, k, v, a, b) => { o[k] = desXml(a ?? b); return m; });
    return o;
  }
  // Texto de todos los <t> dentro de un pedazo (texto enriquecido = varios <r><t>), sin los de fonética.
  function textoT(xml) {
    const limpio = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
    let s = "";
    limpio.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g, (m, t) => { s += t ? desXml(t) : ""; return m; });
    return s;
  }

  /* ---------- Estilos: ¿esta celda es fecha? ---------- */
  const FECHAS_FIJAS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
    45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
  function estilosDeFecha(xml) {
    if (!xml) return [];
    const propios = {};
    (xml.match(/<numFmt\b[^>]*>/g) || []).forEach(t => {
      const a = attrs(t); propios[+a.numFmtId] = a.formatCode || "";
    });
    const xfs = (xml.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/) || [""])[0];
    return (xfs.match(/<xf\b[^>]*>/g) || []).map(t => {
      const id = +(attrs(t).numFmtId || 0);
      if (FECHAS_FIJAS.has(id)) return true;
      const f = propios[id];
      if (!f) return false;
      const sin = f.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
      return /[dmyhs]/i.test(sin) && !/^general$/i.test(sin);
    });
  }
  function serialAFecha(n, de1904) {
    const base = de1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
    return new Date(base + Math.round(n * 86400000));
  }

  /* ---------- Hoja → filas ---------- */
  const colDe = (ref) => {
    const m = /^([A-Z]+)/.exec(ref || ""); if (!m) return -1;
    let n = 0; for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };
  const filaDe = (ref) => { const m = /(\d+)$/.exec(ref || ""); return m ? +m[1] - 1 : -1; };

  function rutaRel(base, destino) {
    if (destino.startsWith("/")) return destino.slice(1);
    const partes = base.split("/"); partes.pop();
    destino.split("/").forEach(s => { if (s === "..") partes.pop(); else if (s !== ".") partes.push(s); });
    return partes.join("/");
  }

  /* Lee la hoja activa (la que abre Excel; si no dice, la primera) y devuelve
     filas como openpyxl con values_only: desde la fila 1, todas del mismo largo.
     Números → number, texto → string, verdadero/falso → boolean, fechas → Date. */
  /* nombre (opcional): número = esa hoja por orden (0 = la primera); texto = la hoja cuyo nombre contiene ese
     texto (sin importar mayúsculas), y si no hay, null. Sin nombre: la hoja activa. */
  async function leerHoja(bytes, nombre) {
    let zip;
    try { zip = await abrirZip(bytes); } catch (e) { throw new Error("NO_XLSX"); }
    const wb = await zip.texto("xl/workbook.xml");
    if (!wb) throw new Error("NO_XLSX");
    const de1904 = /<workbookPr\b[^>]*date1904\s*=\s*"(1|true)"/.test(wb);
    const hojas = (wb.match(/<sheet\b[^>]*>/g) || []).map(attrs);
    if (!hojas.length) throw new Error("NO_XLSX");
    const vista = /<workbookView\b[^>]*>/.exec(wb);
    const activa = vista ? +(attrs(vista[0]).activeTab || 0) : 0;
    let hoja = hojas[activa] || hojas[0];
    if (typeof nombre === "number") hoja = hojas[nombre] || hojas[0];
    else if (nombre) { hoja = hojas.find(h => String(h.name || "").toUpperCase().includes(String(nombre).toUpperCase())); if (!hoja) return null; }
    const rid = hoja["r:id"] || Object.entries(hoja).find(([k]) => /:id$/.test(k))?.[1];

    const rels = await zip.texto("xl/_rels/workbook.xml.rels") || "";
    const rel = (rels.match(/<Relationship\b[^>]*>/g) || []).map(attrs).find(r => r.Id === rid);
    let ruta = rel ? rutaRel("xl/workbook.xml", rel.Target) : "xl/worksheets/sheet1.xml";
    let xml = await zip.texto(ruta);
    if (!xml) xml = await zip.texto("xl/worksheets/sheet1.xml");
    if (!xml) throw new Error("NO_XLSX");

    const ssXml = await zip.texto("xl/sharedStrings.xml");
    const compartidos = ssXml ? (ssXml.match(/<si\b[\s\S]*?<\/si>|<si\s*\/>/g) || []).map(textoT) : [];
    const esFecha = estilosDeFecha(await zip.texto("xl/styles.xml"));

    const celdas = []; let maxF = -1, maxC = -1;
    const datos = (xml.match(/<sheetData\b[\s\S]*?<\/sheetData>/) || [""])[0];
    let filaAuto = -1;
    (datos.match(/<row\b[^>]*\/>|<row\b[^>]*>[\s\S]*?<\/row>/g) || []).forEach(rowXml => {
      const ra = attrs(/<row\b[^>]*>/.exec(rowXml)[0]);
      const f = ra.r ? +ra.r - 1 : filaAuto + 1;
      filaAuto = f;
      let colAuto = -1;
      (rowXml.match(/<c\b[^>]*\/>|<c\b[^>]*>[\s\S]*?<\/c>/g) || []).forEach(cXml => {
        const ca = attrs(/<c\b[^>]*>/.exec(cXml)[0]);
        const c = ca.r ? colDe(ca.r) : colAuto + 1;
        const fr = ca.r ? filaDe(ca.r) : f;
        colAuto = c;
        if (c > maxC) maxC = c;
        if (fr > maxF) maxF = fr;
        const vm = /<v>([\s\S]*?)<\/v>/.exec(cXml);
        const v = vm ? desXml(vm[1]) : null;
        const t = ca.t || "n";
        let val = null;
        if (t === "s") val = v == null ? null : (compartidos[+v] ?? null);
        else if (t === "inlineStr") { const is = /<is>([\s\S]*?)<\/is>/.exec(cXml); val = is ? textoT(is[1]) : null; }
        else if (t === "str" || t === "e") val = v;
        else if (t === "b") val = v == null ? null : v === "1" || v === "true";
        else if (t === "d") val = v ? new Date(v) : null;
        else if (v != null && v !== "") {
          const n = Number(v);
          val = isNaN(n) ? v : (esFecha[+(ca.s || 0)] ? serialAFecha(n, de1904) : n);
        }
        celdas.push([fr, c, val]);
      });
    });
    const filas = Array.from({ length: maxF + 1 }, () => new Array(maxC + 1).fill(null));
    celdas.forEach(([f, c, v]) => { filas[f][c] = v; });
    return filas;
  }

  /* ==========================================================
     REGLAS DE LA FERIA (iguales a los scripts de Python)
     ========================================================== */
  const esNumero = (v) => typeof v === "number" || typeof v === "boolean";  // en Python bool es int
  const entero = (v) => Math.trunc(Number(v));

  // catalogo.py: clave()
  function clave(t) {
    return String(t ?? "").toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  const OMITIR = new Set(["llavero personalizado"]);  // es el diseñador, ya sale como tarjeta grande

  /* Lista de precios → renglones { hoja, nombreHoja, precio, hay, hayEnHoja }.
     Columna A nombre, B precio, C existencia (opcional). Desde la fila 2. */
  function leerPrecios(filas) {
    const renglones = [], avisos = [];
    filas.slice(1).forEach(f => {
      const nombreHoja = f[0];
      const precio = f.length > 1 ? f[1] : null;
      const hay = f.length > 2 ? f[2] : null;
      if (nombreHoja == null || nombreHoja === false || nombreHoja === 0 || !String(nombreHoja).trim()) return;
      const k = clave(nombreHoja);
      if (OMITIR.has(k)) return;
      const r = {
        hoja: k, nombreHoja: String(nombreHoja).trim(),
        precio: esNumero(precio) ? entero(precio) : null,
        hay: esNumero(hay) ? entero(hay) : null,
        hayEnHoja: esNumero(hay)
      };
      if (r.precio == null) avisos.push(`Sin precio en el Excel: ${r.nombreHoja} (se deja el precio que ya tenía)`);
      renglones.push(r);
    });
    return { renglones, avisos };
  }

  /* Aplica los precios al catálogo del panel. NO toca nombre, foto, categoría
     ni notas: sólo precio, y la existencia si la columna C trae número. */
  function aplicarPrecios(catalogo, renglones) {
    const productos = catalogo.productos.map(p => ({ ...p }));
    const porHoja = new Map(productos.map(p => [p.hoja, p]));
    const ids = new Set(productos.map(p => p.id));
    const cambios = [], nuevos = [], vistos = new Set();
    renglones.forEach(r => {
      vistos.add(r.hoja);
      const p = porHoja.get(r.hoja);
      if (p) {
        const antes = { precio: p.precio ?? null, hay: p.hay ?? null };
        if (r.precio != null) p.precio = r.precio;   // renglón sin precio: se queda el que había (igual que el vigilante del Excel)
        if (r.hayEnHoja) p.hay = r.hay;
        if (antes.precio !== p.precio || antes.hay !== (p.hay ?? null))
          cambios.push({ id: p.id, nombre: p.nombre, antes, despues: { precio: p.precio, hay: p.hay ?? null } });
      } else {
        let id = r.hoja.replace(/ /g, "-") || "producto", n = 2;
        while (ids.has(id)) id = `${r.hoja.replace(/ /g, "-")}-${n++}`;
        ids.add(id);
        const nuevo = { id, hoja: r.hoja, nombre: r.nombreHoja, categoria: "Otro", hay: r.hay,
          precio: r.precio, bajoPedido: false };
        productos.push(nuevo); porHoja.set(r.hoja, nuevo); nuevos.push(nuevo);
      }
    });
    const faltan = productos.filter(p => p.hoja && !vistos.has(p.hoja) && !p.oculto && !nuevos.includes(p));
    return { catalogo: { ...catalogo, productos }, cambios, nuevos, faltan };
  }

  /* inventario_clickers.py
     La hoja trae varias tablas, una debajo de otra:
       1. COLOR | INICIO | INICIO SIN LLAVERO | MEDIO | FINAL | 1 PIECE  (+ LETRAS NIÑAS / NIÑOS a la derecha)
       2. LETRAS LLAVEROS | Blanco/Morado | …   ("Blanco/Morado" = orilla blanca, cara morada; fila vacía = sin contar)
       3. CHARMS | HAY                           (vacío = sin contar) */
  const TIPOS = { "INICIO": "Inicio", "INICIO SIN LLAVERO": "Inicio sin llavero", "MEDIO": "Medio", "FINAL": "Final", "1 PIECE": "Una pieza" };
  const HEX_LETRA = { "blanco": "#f4f2ec", "morado": "#8a63cf", "amarillo": "#f6e04a", "turquesa": "#45c6cf", "azul": "#6ec3ee",
    "rosa": "#f04d6a", "azul cielo": "#9fd6f3", "rosa pastel": "#f8c6d2", "rojo": "#e0353f", "verde": "#3fae5f",
    "naranja": "#ff8c42", "negro": "#25262c", "lila": "#b79cf5", "menta": "#7fd8c8", "rosa fosfo": "#ff2d87",
    "beige": "#e8dcc0" };
  /* "BLANCO CON NEGRO" / "Beige/Verde" -> [fondo, cara] */
  const comboDe = (t) => { const p = String(t).trim().split(/\s*\/\s*|\s+con\s+/i).filter(x => x.trim()).map(nombreColor); return [p[0], p[1] || p[0]]; };
  /* Hoja «LETRAS CLICKERS»: LETRA | BLANCO CON NEGRO | BEIGE/VERDE | … | TOTAL (igual que inventario_clickers.py) */
  function leerLetrasClicker(filas, viejo, avisos) {
    if (!filas || !filas.length) return null;
    const vh = ((viejo || {}).letrasClicker || {}).colores || {};
    let combos = []; const col = {};
    (filas[0] || []).forEach((v, j) => {
      const t = j > 0 && txt(v); if (!t || t.toUpperCase() === "TOTAL") return;
      const [fondo, cara] = comboDe(t);
      combos.push({ nombre: `${fondo}/${cara}`, fondo, cara }); col[j] = `${fondo}/${cara}`;
    });
    const filasAbc = filas.slice(1).filter(f => txt(f[0]) && txt(f[0]).length <= 2);
    Object.entries(col).forEach(([j, n]) => {
      if (filasAbc.every(f => enteroN(f[+j]) == null)) {
        avisos.push(`Letras de clicker ${n}: columna vacía, no se ofrecen`); delete col[j]; combos = combos.filter(c => c.nombre !== n);
      }
    });
    const abc = {};
    for (const f of filas.slice(1)) {
      const L = txt(f[0]); if (!L) continue;
      if (L.length > 2) break;
      const vals = {}; let alguna = false;
      Object.entries(col).forEach(([j, n]) => { const v = enteroN(f[+j]); if (v != null) alguna = true; vals[n] = v || 0; });
      abc[L.toUpperCase()] = alguna ? vals : null;
    }
    const tonos = {};
    combos.forEach(c => [c.fondo, c.cara].forEach(n => {
      let h = vh[n] || HEX_LETRA[n.toLowerCase()];
      if (!h) { avisos.push(`Color de letra de clicker sin tono: ${n}`); h = "#cccccc"; }
      tonos[n] = h;
    }));
    return { colores: tonos, combos, letras: abc };
  }
  const nombreColor = (t) => { const s = String(t).trim().split(/\s+/).join(" ").toLowerCase(); return s.slice(0, 1).toUpperCase() + s.slice(1); };
  const claveId = (t) => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const txt = (v) => (typeof v === "string" && v.trim()) ? v.trim() : null;
  const enteroN = (v) => (v == null || v === "" || typeof v === "boolean" || !isFinite(Number(v))) ? null : Math.trunc(Number(v));
  const iso = (d) => d.toISOString().slice(0, 10);
  const JUEGO = { ninas: "niñas", ninos: "niños" };

  /* viejo = el inventario-clickers.json que ya está publicado (de ahí salen los hex
     y los símbolos). Los colores nuevos salen en `nuevos` con hex null: el panel le
     pregunta el tono a quien subió el Excel. */
  function leerClickers(filas, viejo, filasLetrasClicker) {
    viejo = viejo || { colores: [] };
    const hexDe = {};
    (viejo.colores || []).forEach(c => { hexDe[String(c.nombre).toLowerCase()] = c.hex; });
    const filaCon = (p) => { const i = filas.findIndex(f => txt(f[0]) && txt(f[0]).toUpperCase().includes(p)); return i < 0 ? null : i; };
    const iLlav = filaCon("LETRAS LLAVERO"), iCharm = filaCon("CHARM");
    const finClickers = Math.min(...[iLlav, iCharm, filas.length].filter(x => x != null));
    const fechaCelda = (filas[0] || []).find(v => v instanceof Date);
    const enc = (filas[1] || []).map(v => (v != null && v !== false && v !== 0 && v !== "") ? String(v).trim().toUpperCase() : "");
    const colTipo = {};
    enc.forEach((h, i) => { if (TIPOS[h]) colTipo[TIPOS[h]] = i; });

    const colores = [], bases = {}, nuevos = [], repetidas = [], avisos = [];
    for (const f of filas.slice(2, finClickers)) {
      const c = txt(f[0]); if (!c) break;
      const n = nombreColor(c);
      let h = hexDe[n.toLowerCase()];
      if (!h) { nuevos.push(n); h = null; }
      colores.push({ nombre: n, hex: h });
      const b = {};
      Object.entries(colTipo).forEach(([t, i]) => { b[t] = entero(f[i] || 0) || 0; });
      bases[n] = b;
    }
    const letras = { ninas: {}, ninos: {} }, cols = {};
    filas.slice(0, finClickers).forEach(f => f.forEach((v, j) => {
      if (typeof v === "string" && v.toUpperCase().includes("LETRAS NI")) cols[v.toUpperCase().trim().split(/\s+/).pop().endsWith("AS") ? "ninas" : "ninos"] = j;
    }));
    filas.slice(0, finClickers).forEach(f => Object.entries(cols).forEach(([juego, j]) => {
      if (j + 1 >= f.length) return;
      let L = txt(f[j]); const k = entero(f[j + 1] || 0) || 0;
      if (!L || L.toUpperCase().includes("LETRAS")) return;
      L = L.toUpperCase();
      if (L in letras[juego]) {
        repetidas.push({ juego, letra: L, primera: letras[juego][L], otra: k });
        avisos.push(`En ${JUEGO[juego]} la ${L} aparece dos veces (${letras[juego][L]} y ${k}): corrígelo en el Excel`);
      } else letras[juego][L] = k;
    }));
    if (!Object.keys(colTipo).length) avisos.push("No encontré las columnas INICIO / MEDIO / FINAL en la fila 2");
    if (!colores.length) avisos.push("No encontré colores en la columna A");
    const inventario = {
      fecha: fechaCelda ? iso(fechaCelda) : viejo.fecha, colores, bases, letras,
      ...("simbolos" in viejo ? { simbolos: viejo.simbolos } : {})
    };
    if (iLlav != null) {
      const vh = (viejo.letrasLlavero || {}).colores || {};
      const combos = [], colCombo = {};
      (filas[iLlav] || []).forEach((v, j) => {
        const t = j > 0 && txt(v); if (!t) return;
        const p = t.split("/").map(nombreColor), fondo = p[0], cara = p[1] || p[0];
        combos.push({ nombre: `${fondo}/${cara}`, fondo, cara }); colCombo[j] = `${fondo}/${cara}`;
      });
      const tonos = {};
      combos.forEach(c => [c.fondo, c.cara].forEach(n => {
        let h = vh[n] || HEX_LETRA[n.toLowerCase()];
        if (!h) { avisos.push(`Color de letra nuevo sin tono: ${n}`); h = "#cccccc"; }
        tonos[n] = h;
      }));
      const abc = {};
      for (const f of filas.slice(iLlav + 1, iCharm != null && iCharm > iLlav ? iCharm : filas.length)) {
        const L = txt(f[0]); if (!L) continue;
        if (L.length > 2) break;
        const vals = {}; let alguna = false;
        Object.entries(colCombo).forEach(([j, n]) => { const v = enteroN(f[+j]); if (v != null) alguna = true; vals[n] = v || 0; });
        abc[L.toUpperCase()] = alguna ? vals : null;
      }
      const sin = Object.keys(abc).filter(L => abc[L] == null);
      if (sin.length) avisos.push("Letras de llavero sin contar: " + sin.join(" "));
      inventario.letrasLlavero = { colores: tonos, combos, letras: abc };
    }
    if (iCharm != null) {
      const charms = {};
      filas.slice(iCharm + 1).forEach(f => { const n = txt(f[0]); if (n) charms[claveId(n)] = enteroN(f[1]); });
      inventario.charms = charms;
    }
    const lc = leerLetrasClicker(filasLetrasClicker, viejo, avisos);
    if (lc) inventario.letrasClicker = lc;
    return { inventario, nuevos, repetidas, avisos };
  }

  return { abrirZip, leerHoja, clave, leerPrecios, aplicarPrecios, leerClickers };
})();

if (typeof module === "object" && module.exports) module.exports = FeriaXLSX;
