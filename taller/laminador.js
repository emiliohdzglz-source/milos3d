#!/usr/bin/env node
/**
 * MILO'S 3D — El laminador de la casa
 * ---------------------------------------------------------------
 * Corre en la Mac que tiene instalado Snapmaker Orca. Cada pocos
 * segundos pregunta al servicio si alguien del panel subió una pieza
 * para cotizar; la baja, la lamina con el perfil de la Snapmaker U1
 * y regresa gramos y tiempo. El panel pone el precio con la regla
 * de la casa.
 *
 * Igual que el puente de impresión: todo el tráfico es de SALIDA,
 * no se abre ningún puerto. Si la Mac se apaga, los trabajos esperan
 * en la cola (un día) y se laminan cuando vuelve.
 *
 * Archivos que entiende:
 *   · STL (binario o texto) y OBJ  → se laminan tal cual.
 *   · 3MF (de Bambu, MakerWorld, Orca…) → se saca cada pieza a un STL
 *     limpio y se lamina por separado, porque los ajustes de otra
 *     impresora que trae el 3MF hacen fallar al laminador. El panel
 *     ve el desglose por pieza.
 *
 * Configuración (la escribe instalar-laminador.sh):
 *   ~/Library/Application Support/MILOS3D/laminador.json
 *   { "clave": "<la clave del taller>", "servicio": "https://…" }
 *   o las variables MILOS_TALLER_CLAVE / MILOS_SERVICIO.
 *
 *   node laminador.js            corre para siempre
 *   node laminador.js --prueba archivo.stl [material] [calidad]
 *                                lamina un archivo local y enseña el resultado
 */

import { readFile, writeFile, mkdir, rm, readdir } from "node:fs/promises";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, basename, extname } from "node:path";
import { homedir, tmpdir, hostname } from "node:os";
import { execFile } from "node:child_process";
import { inflateRawSync } from "node:zlib";

const VERSION = "1.0";
const APOYO = join(homedir(), "Library", "Application Support", "MILOS3D");
const conf = (() => { try { return JSON.parse(readFileSync(join(APOYO, "laminador.json"), "utf8")); } catch { return {}; } })();
const cfg = {
  servicio: (process.env.MILOS_SERVICIO || conf.servicio || "https://milos3d-pagos.emilio-hdz-glz.workers.dev").replace(/\/+$/, ""),
  clave: process.env.MILOS_TALLER_CLAVE || conf.clave || "",
  orca: process.env.MILOS_ORCA || conf.orca || "/Applications/Snapmaker Orca.app/Contents/MacOS/Snapmaker_Orca",
  perfiles: join(homedir(), "Library", "Application Support", "Snapmaker_Orca", "system"),
  cadaSegundos: Number(process.env.MILOS_INTERVALO || conf.intervalo || 5),
  maxPiezas: 40
};

/* Lo que el panel puede pedir → perfiles de la U1 (boquilla 0.4) */
const MAQUINA = "Snapmaker U1 (0.4 nozzle)";
const CALIDADES = {
  fina: "0.12mm Standard @Snapmaker U1 (0.4 nozzle)",
  normal: "0.20mm Standard @Snapmaker U1 (0.4 nozzle)",
  rapida: "0.28mm Standard @Snapmaker U1 (0.4 nozzle)"
};
const MATERIALES = {
  "PLA": "Snapmaker PLA Basic @U1 0.4 nozzle",
  "PLA Silk": "Snapmaker PLA Silk @U1 0.4 nozzle",
  "PLA Matte": "Snapmaker PLA Matte @U1 0.4 nozzle",
  "PETG": "Snapmaker PETG HF @U1 0.4 nozzle",
  "TPU": "Snapmaker TPU 95A HF @U1 0.4 nozzle"
};

const hora = () => new Date().toLocaleTimeString("es-MX", { hour12: false });
const log = (...a) => console.log(`[${hora()}]`, ...a);
const err = (...a) => console.error(`[${hora()}] ⚠️ `, ...a);

/* ================= Perfiles: Orca guarda herencias; el modo
   de línea de comandos necesita cada perfil completo ============= */
let indice = null;
function indexar() {
  indice = new Map();
  const recorrer = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) recorrer(p);
      else if (e.name.endsWith(".json")) {
        try {
          const j = JSON.parse(readFileSync(p, "utf8").replace(/^﻿/, ""));
          if (j && j.name && !indice.has(j.name)) indice.set(j.name, p);
        } catch { /* no es perfil */ }
      }
    }
  };
  recorrer(cfg.perfiles);
}
function perfil(nombre) {
  if (!indice) indexar();
  const p = indice.get(nombre);
  if (!p) throw new Error(`no encuentro el perfil «${nombre}» de Snapmaker Orca`);
  const d = JSON.parse(readFileSync(p, "utf8").replace(/^﻿/, ""));
  const base = d.inherits ? perfil(d.inherits) : {};
  const r = { ...base, ...d };
  delete r.inherits;
  r.from = "system";     // así el modo de comandos lo acepta como compatible con la U1
  return r;
}

/* ================= Mallas ================= */
// Triángulos como Float32Array de 9 números por triángulo.
function leerSTL(buf) {
  const cuantos = buf.length >= 84 ? buf.readUInt32LE(80) : 0;
  if (buf.length === 84 + cuantos * 50 && cuantos > 0) {
    const t = new Float32Array(cuantos * 9);
    for (let i = 0; i < cuantos; i++) for (let k = 0; k < 9; k++) t[i * 9 + k] = buf.readFloatLE(84 + i * 50 + 12 + k * 4);
    return t;
  }
  const txt = buf.toString("latin1");
  const v = [...txt.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap(m => [+m[1], +m[2], +m[3]]);
  if (!v.length) throw new Error("el STL no trae triángulos");
  return Float32Array.from(v);
}

function escribirSTL(tri) {
  const n = tri.length / 9;
  const b = Buffer.alloc(84 + n * 50);
  b.write("MILOS 3D laminador", 0);
  b.writeUInt32LE(n, 80);
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50;
    for (let k = 0; k < 9; k++) b.writeFloatLE(tri[i * 9 + k], o + 12 + k * 4);
  }
  return b;
}

function medidas(tri) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) {
    if (tri[i + k] < mn[k]) mn[k] = tri[i + k];
    if (tri[i + k] > mx[k]) mx[k] = tri[i + k];
  }
  return mx.map((v, k) => v - mn[k]);
}

/* Huella de una malla sin importar dónde esté en la cama */
function huella(tri) {
  const mn = [Infinity, Infinity, Infinity];
  for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) if (tri[i + k] < mn[k]) mn[k] = tri[i + k];
  let h = 2166136261;
  const paso = Math.max(1, Math.floor(tri.length / 3000));
  for (let i = 0; i < tri.length; i += paso) {
    h ^= Math.round((tri[i] - mn[i % 3]) * 100);
    h = Math.imul(h, 16777619);
  }
  return `${tri.length}:${medidas(tri).map(v => v.toFixed(2)).join("x")}:${h >>> 0}`;
}

function escalar(tri, factor) {
  const r = new Float32Array(tri.length);
  for (let i = 0; i < tri.length; i++) r[i] = tri[i] * factor;
  return r;
}

/* ---- ZIP mínimo (un 3MF es un zip) ---- */
function abrirZip(buf) {
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error("el 3MF no es un zip válido");
  let total = buf.readUInt16LE(fin + 10), p = buf.readUInt32LE(fin + 16);
  const archivos = new Map();
  while (total--) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(p + 10), comp = buf.readUInt32LE(p + 20);
    const ln = buf.readUInt16LE(p + 28), le = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nombre = buf.toString("utf8", p + 46, p + 46 + ln);
    archivos.set(nombre.replace(/^\//, ""), { metodo, comp, local });
    p += 46 + ln + le + lc;
  }
  return (nombre) => {
    const a = archivos.get(nombre.replace(/^\//, ""));
    if (!a) return null;
    const ini = a.local + 30 + buf.readUInt16LE(a.local + 26) + buf.readUInt16LE(a.local + 28);
    const datos = buf.subarray(ini, ini + a.comp);
    return a.metodo === 0 ? datos : inflateRawSync(datos);
  };
}

/* ---- 3MF → piezas ----
   Cada <item> del <build> es una pieza; sus <component> pueden vivir
   en otros archivos (3D/Objects/*.model, así guarda Bambu).
   Matriz 3MF: "m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32" (fila). */
const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const leerMatriz = (s) => { const n = String(s || "").trim().split(/\s+/).map(Number); return n.length === 12 && n.every(Number.isFinite) ? n : IDENT; };
const multiplicar = (a, b) => [ // a luego b
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  a[9] * b[0] + a[10] * b[3] + a[11] * b[6] + b[9], a[9] * b[1] + a[10] * b[4] + a[11] * b[7] + b[10], a[9] * b[2] + a[10] * b[5] + a[11] * b[8] + b[11]
];
const attr = (tag, n) => { const m = new RegExp(`\\b${n}="([^"]*)"`).exec(tag); return m ? m[1] : null; };

function leer3MF(buf) {
  const zip = abrirZip(buf);
  const modelos = new Map();   // ruta → Map(id → {nombre, vert, tri, comps})
  const cargar = (ruta) => {
    ruta = ruta.replace(/^\//, "");
    if (modelos.has(ruta)) return modelos.get(ruta);
    const d = zip(ruta);
    if (!d) throw new Error(`falta ${ruta} dentro del 3MF`);
    const xml = d.toString("utf8");
    const objs = new Map();
    for (const m of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
      const id = attr(m[1], "id"), cuerpo = m[2];
      const o = { nombre: attr(m[1], "name") || "", vert: null, tri: null, comps: [] };
      const mesh = /<mesh>([\s\S]*?)<\/mesh>/.exec(cuerpo);
      if (mesh) {
        const vs = [...mesh[1].matchAll(/<vertex\b[^>]*?x="([^"]+)"[^>]*?y="([^"]+)"[^>]*?z="([^"]+)"/g)];
        o.vert = new Float64Array(vs.length * 3);
        vs.forEach((v, i) => { o.vert[i * 3] = +v[1]; o.vert[i * 3 + 1] = +v[2]; o.vert[i * 3 + 2] = +v[3]; });
        const ts = [...mesh[1].matchAll(/<triangle\b[^>]*?v1="(\d+)"[^>]*?v2="(\d+)"[^>]*?v3="(\d+)"/g)];
        o.tri = new Uint32Array(ts.length * 3);
        ts.forEach((t, i) => { o.tri[i * 3] = +t[1]; o.tri[i * 3 + 1] = +t[2]; o.tri[i * 3 + 2] = +t[3]; });
      }
      for (const c of cuerpo.matchAll(/<component\b([^>]*)\/?>/g)) {
        o.comps.push({ id: attr(c[1], "objectid"), ruta: attr(c[1], "p:path") || null, m: leerMatriz(attr(c[1], "transform")) });
      }
      objs.set(id, o);
    }
    const r = { objs, xml };
    modelos.set(ruta, r);
    return r;
  };

  const raiz = "3D/3dmodel.model";
  const principal = cargar(raiz);
  // nombres que pone Bambu/Orca en Metadata/model_settings.config
  const nombres = new Map();
  const ajustes = zip("Metadata/model_settings.config");
  if (ajustes) for (const m of ajustes.toString("utf8").matchAll(/<object id="(\d+)">\s*<metadata key="name" value="([^"]*)"/g)) nombres.set(m[1], m[2]);

  const juntar = (ruta, id, mat, salida, prof = 0) => {
    if (prof > 8) return;
    const o = cargar(ruta).objs.get(id);
    if (!o) return;
    if (o.vert && o.tri) {
      for (let i = 0; i < o.tri.length; i++) {
        const j = o.tri[i] * 3, x = o.vert[j], y = o.vert[j + 1], z = o.vert[j + 2];
        salida.push(x * mat[0] + y * mat[3] + z * mat[6] + mat[9], x * mat[1] + y * mat[4] + z * mat[7] + mat[10], x * mat[2] + y * mat[5] + z * mat[8] + mat[11]);
      }
    }
    for (const c of o.comps) juntar(c.ruta || ruta, c.id, multiplicar(c.m, mat), salida, prof + 1);
  };

  const build = /<build\b[^>]*>([\s\S]*?)<\/build>/.exec(principal.xml);
  const items = build ? [...build[1].matchAll(/<item\b([^>]*)\/?>/g)] : [];
  const piezas = [];
  for (const it of items) {
    if (attr(it[1], "printable") === "0") continue;
    const id = attr(it[1], "objectid");
    const salida = [];
    juntar(raiz, id, leerMatriz(attr(it[1], "transform")), salida);
    if (!salida.length) continue;
    const o = principal.objs.get(id);
    piezas.push({ nombre: nombres.get(id) || o?.nombre || `pieza ${piezas.length + 1}`, tri: Float32Array.from(salida) });
  }
  if (!piezas.length) throw new Error("el 3MF no trae piezas para imprimir");
  return piezas;
}

/* ================= Snapmaker Orca ================= */
function correr(bin, args, ms) {
  return new Promise((res) => {
    execFile(bin, args, { timeout: ms, maxBuffer: 32 * 1024 * 1024 }, (e, so, se) =>
      res({ codigo: e ? (e.code ?? 1) : 0, salida: String(so) + String(se), muerto: !!e?.killed }));
  });
}

const segundosDe = (t) => {
  let s = 0;
  for (const [, n, u] of String(t).matchAll(/(\d+)\s*([dhms])/g)) s += +n * { d: 86400, h: 3600, m: 60, s: 1 }[u];
  return s;
};

function leerGcode(txt) {
  const g = (re) => { const m = re.exec(txt); return m ? m[1] : null; };
  return {
    gramos: Number(g(/^; total filament used \[g\] = ([\d.]+)/m) || g(/^; filament used \[g\] = ([\d.]+)/m) || 0),
    segundos: segundosDe(g(/^; estimated printing time \(normal mode\) = (.+)$/m) || ""),
    metros: Number(g(/^; filament used \[mm\] = ([\d.]+)/m) || 0) / 1000,
    capas: Number(g(/^; total layers count = (\d+)/m) || 0)
  };
}

async function laminarMalla(dir, nombre, ruta, op) {
  const salida = join(dir, "sal-" + Math.random().toString(36).slice(2, 8));
  await mkdir(salida, { recursive: true });
  const proc = perfil(CALIDADES[op.calidad] || CALIDADES.normal);
  proc.sparse_infill_density = `${op.relleno ?? 15}%`;
  proc.enable_support = op.soportes ? "1" : "0";
  if (op.soportes) proc.support_type = "tree(auto)";
  const fil = perfil(MATERIALES[op.material] || MATERIALES.PLA);
  proc.compatible_printers = [MAQUINA]; fil.compatible_printers = [MAQUINA];
  await writeFile(join(dir, "maquina.json"), JSON.stringify(perfil(MAQUINA)));
  await writeFile(join(dir, "proceso.json"), JSON.stringify(proc));
  await writeFile(join(dir, "filamento.json"), JSON.stringify(fil));
  const r = await correr(cfg.orca, [
    "--allow-newer-file", "--slice", "0", "--arrange", "1", "--orient", "0",
    "--load-settings", `${join(dir, "maquina.json")};${join(dir, "proceso.json")}`,
    "--load-filaments", join(dir, "filamento.json"),
    "--outputdir", salida, ruta
  ], 6 * 60 * 1000);
  const gcodes = (await readdir(salida)).filter(f => f.endsWith(".gcode"));
  if (!gcodes.length) {
    const motivo = r.muerto ? "tardó demasiado" :
      (/(\[error\][^\n]*)/.exec(r.salida)?.[1] || "").replace(/^\[error\]\s*/, "").slice(0, 160) || `el laminador terminó con código ${r.codigo}`;
    throw new Error(/out of|outside|exceed|bed/i.test(motivo) ? "no cabe en la cama de la U1 (270×270×270 mm)" : motivo);
  }
  const res = { gramos: 0, segundos: 0, metros: 0, capas: 0 };
  for (const f of gcodes) {
    const d = leerGcode(await readFile(join(salida, f), "utf8"));
    res.gramos += d.gramos; res.segundos += d.segundos; res.metros += d.metros; res.capas = Math.max(res.capas, d.capas);
  }
  return res;
}

/* Un archivo completo → resultado con desglose por pieza */
async function laminarArchivo(nombre, buf, op = {}) {
  const dir = join(tmpdir(), "milos-laminador-" + Date.now().toString(36));
  await mkdir(dir, { recursive: true });
  try {
    const ext = extname(nombre).toLowerCase();
    let piezas;
    if (ext === ".3mf") piezas = leer3MF(buf);
    else if (ext === ".stl") piezas = [{ nombre: basename(nombre, ext), tri: leerSTL(buf) }];
    else if (ext === ".obj") piezas = [{ nombre: basename(nombre, ext), obj: buf }];
    else throw new Error("formato no soportado");
    if (piezas.length > 300) throw new Error(`el archivo trae ${piezas.length} piezas; el máximo es 300. Sepáralo.`);

    // Tamaño pedido (lado más largo, mm): se escala TODO el archivo con el mismo factor,
    // usando la pieza más grande como referencia, para no deformar juegos de piezas.
    if (op.tamano && !piezas.some(p => p.obj)) {
      const mayor = Math.max(...piezas.map(p => Math.max(...medidas(p.tri))));
      if (mayor > 0) { const f = op.tamano / mayor; piezas = piezas.map(p => ({ ...p, tri: escalar(p.tri, f) })); }
    }

    // Piezas idénticas (mismo archivo repetido en la cama) se laminan una vez y se multiplican.
    const grupos = new Map();
    for (const p of piezas) {
      const k = p.obj ? Math.random() : huella(p.tri);
      const g = grupos.get(k);
      if (g) g.cantidad++; else grupos.set(k, { ...p, cantidad: 1 });
    }
    if (grupos.size > cfg.maxPiezas) throw new Error(`el archivo trae ${grupos.size} piezas distintas; el máximo es ${cfg.maxPiezas}. Sepáralo.`);
    const objetos = [];
    let i = 0;
    for (const p of grupos.values()) {
      i++;
      const ruta = join(dir, `pieza-${i}${p.obj ? ".obj" : ".stl"}`);
      await writeFile(ruta, p.obj || escribirSTL(p.tri));
      const med = p.tri ? medidas(p.tri).map(v => Math.round(v * 10) / 10) : null;
      try {
        const r = await laminarMalla(dir, p.nombre, ruta, op);
        const c = p.cantidad;
        objetos.push({ nombre: p.nombre + (c > 1 ? ` ×${c}` : ""), gramos: r.gramos * c, segundos: r.segundos * c, metros: r.metros * c, capas: r.capas, medidas: med });
        log(`   · ${p.nombre}${c > 1 ? ` ×${c}` : ""}: ${r.gramos.toFixed(1)} g, ${Math.round(r.segundos / 60)} min c/u`);
      } catch (e) {
        objetos.push({ nombre: p.nombre + (p.cantidad > 1 ? ` ×${p.cantidad}` : ""), gramos: 0, segundos: 0, medidas: med, error: e.message });
        err(`   · ${p.nombre}: ${e.message}`);
      }
    }
    const buenos = objetos.filter(o => !o.error);
    if (!buenos.length) throw new Error(objetos[0]?.error || "no se pudo laminar ninguna pieza");
    const piezasPor = Math.max(1, Number(op.piezas) || 1);
    const suma = (k) => buenos.reduce((s, o) => s + (o[k] || 0), 0) * piezasPor;
    return {
      gramos: Math.round(suma("gramos") * 100) / 100,
      segundos: Math.round(suma("segundos")),
      metros: Math.round(suma("metros") * 100) / 100,
      capas: Math.max(...buenos.map(o => o.capas || 0)),
      objetos,
      perfil: `${MAQUINA} · ${op.material || "PLA"} · ${op.calidad || "normal"} · relleno ${op.relleno ?? 15}%${op.soportes ? " · soportes" : ""}${piezasPor > 1 ? ` · ×${piezasPor}` : ""}`
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/* ================= El servicio ================= */
async function pedir(ruta, opciones = {}, espera = 60000) {
  const r = await fetch(cfg.servicio + ruta, { ...opciones, signal: AbortSignal.timeout(espera) });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.error || `el servicio respondió ${r.status}`);
  }
  return r;
}
const q = (o) => new URLSearchParams({ clave: cfg.clave, ...o }).toString();
const reportar = (cuerpo) => pedir("/taller/laminar/reportar", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clave: cfg.clave, ...cuerpo })
});

let ultimoLatido = 0;
const vistos = new Set();    // un trabajo que tronó feo no se reintenta en bucle
const intentos = new Map();  // id → veces que falló la bajada

async function ronda() {
  const latido = Date.now() - ultimoLatido > 5 * 60 * 1000;
  const { cola } = await (await pedir("/taller/laminar/pendientes?" + q(latido ? { latido: 1, equipo: hostname(), version: VERSION } : {}))).json();
  if (latido) ultimoLatido = Date.now();
  const id = (cola || []).find(x => !vistos.has(x));
  if (!id) return;
  // Bajar el archivo puede fallar por un corte de internet: se reintenta (hasta 4 veces) en vez de
  // dejar el trabajo «pendiente» para siempre (la pantalla de la feria se quedaba esperando sin precio).
  let r, t, buf;
  try {
    r = await pedir("/taller/laminar/archivo?" + q({ id }), {}, 180000);
    t = JSON.parse(decodeURIComponent(r.headers.get("X-Trabajo") || "%7B%7D"));
    buf = Buffer.from(await r.arrayBuffer());
  } catch (e) {
    const n = (intentos.get(id) || 0) + 1;
    intentos.set(id, n);
    if (n >= 4) { vistos.add(id); await reportar({ id, estado: "error", detalle: "No se pudo bajar el archivo: " + e.message }).catch(() => {}); }
    throw e;
  }
  vistos.add(id);
  log(`laminando «${t.nombre}» (${(buf.length / 1024).toFixed(0)} KB)`);
  await reportar({ id, estado: "laminando" });
  try {
    const res = await laminarArchivo(t.nombre || "pieza.stl", buf, t.opciones || {});
    await reportar({ id, estado: "listo", resultado: res });
    log(`✅ ${res.gramos} g · ${Math.round(res.segundos / 60)} min`);
  } catch (e) {
    await reportar({ id, estado: "error", detalle: e.message });
    err(e.message);
  }
}

async function main() {
  if (process.argv[2] === "--prueba") {
    const ruta = process.argv[3];
    const res = await laminarArchivo(basename(ruta), await readFile(ruta), { material: process.argv[4] || "PLA", calidad: process.argv[5] || "normal" });
    console.log(JSON.stringify(res, null, 1));
    return;
  }
  if (!cfg.clave) { console.error("Falta la clave del taller. Corre taller/instalar-laminador.sh"); process.exit(1); }
  if (!existsSync(cfg.orca)) { console.error(`No encuentro Snapmaker Orca en ${cfg.orca}`); process.exit(1); }
  log(`MILO'S 3D — laminador ${VERSION} · ${cfg.servicio} · cada ${cfg.cadaSegundos} s`);
  for (;;) {
    try { await ronda(); } catch (e) { err(e.message); }
    await new Promise(r => setTimeout(r, cfg.cadaSegundos * 1000));
  }
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();

export { laminarArchivo, leer3MF, leerSTL, leerGcode, segundosDe };
