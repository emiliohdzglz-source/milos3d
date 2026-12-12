/* ==========================================================
   MILO'S 3D — Estudio IA y laminador (lo usa el panel /admin)
   ----------------------------------------------------------
   Las llaves de los servicios viven SOLO aquí, como secretos del Worker
   (npx wrangler secret put …). El navegador nunca las ve.

     OPENAI_API_KEY   — ChatGPT imágenes (fotos de estudio, escenas)
     HIGGSFIELD_KEY_ID + HIGGSFIELD_KEY_SECRET — Higgsfield, cada pedazo aparte
                        (o HIGGSFIELD_KEY ya junto, en la forma  KEY_ID:KEY_SECRET)
     TRIPO_API_KEY    — Tripo 3D (foto o texto → modelo → STL/3MF)

   Quién puede usarlo: solo el panel ya desbloqueado con el código de 2 pasos
   (manda el mismo token de GitHub que el servicio le entregó: cabecera
   X-Panel-Token). Nadie de fuera puede gastar créditos.

   Tope por día y por servicio (IA_TOPE_DIA, 150 por omisión) por si un
   botón se queda pegado o alguien roba un celular: no es para limitar el
   trabajo normal.

   Laminador: el panel sube un STL/3MF/OBJ (o un modelo de Tripo); queda en
   una cola; la Mac de la casa (taller/laminador.js) lo recoge, lo lamina con
   Snapmaker Orca y devuelve gramos y tiempo. Toda la conexión sale de la casa
   hacia acá: no se abre ningún puerto del router. La Mac se identifica con
   la misma TALLER_CLAVE del puente de impresión.

   Cuidado con el KV gratis (1,000 escrituras y 1,000 listados al día): la
   cola es UNA llave (lam:cola) que la Mac solo lee; nada aquí usa list().
   ========================================================== */

const OPENAI = "https://api.openai.com/v1";
const HIGGS = "https://api.higgsfield.ai";
const TRIPO = "https://openapi.tripo3d.ai/v3";
const MAX_ARCHIVO = 24 * 1024 * 1024;       // el KV acepta hasta 25 MB por valor
const LAM_TTL = 60 * 60 * 24 * 7;
const EXT_OK = /\.(stl|3mf|obj)$/i;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

function igual(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const panelOk = (request, env) => !!env.GH_TOKEN && igual(request.headers.get("X-Panel-Token"), env.GH_TOKEN);
/* Las pantallas de la feria (llave del kiosco = FERIA_CLAVE) solo pueden laminar y usar Tripo con foto;
   ChatGPT y Higgsfield siguen siendo solo del panel. Tienen su propio tope diario (IA_TOPE_FERIA). */
const feriaOk = (request, env) => !!env.FERIA_CLAVE && igual(request.headers.get("X-Feria-Clave"), env.FERIA_CLAVE);
const RUTAS_FERIA = new Set(["salud", "tripo", "tripo/estado", "tripo/convertir", "tripo/bajar", "laminar", "laminar/tripo", "laminar/estado"]);
const casaOk = (env, clave) => !!env.TALLER_CLAVE && igual(clave, env.TALLER_CLAVE);
const hoy = () => new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);   // día de México
const nuevoId = () => `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;

async function leer(env, k) {
  const v = await env.PAGOS.get(k);
  if (!v) return null;
  try { return JSON.parse(v); } catch { return null; }
}
const poner = (env, k, v, ttl = LAM_TTL) => env.PAGOS.put(k, JSON.stringify(v), { expirationTtl: ttl });

/* ---------- Tope diario ---------- */
async function gastar(env, servicio) {
  const tope = servicio.startsWith("feria-") ? (Number(env.IA_TOPE_FERIA) || 80) : (Number(env.IA_TOPE_DIA) || 150);
  const k = `ia:uso:${hoy()}:${servicio}`;
  const n = Number(await env.PAGOS.get(k)) || 0;
  if (n >= tope) throw new Error(servicio.startsWith("feria-")
    ? `Por hoy ya se hicieron ${n} modelos en la feria (tope ${tope}). Mañana se reinicia; pídele al equipo.`
    : `Ya se usaron ${n} de ${tope} del día en ${servicio}. Mañana se reinicia (o sube IA_TOPE_DIA).`);
  await env.PAGOS.put(k, String(n + 1), { expirationTtl: 60 * 60 * 48 });
}

async function usoHoy(env) {
  const r = {};
  for (const s of ["openai", "higgsfield", "tripo"]) r[s] = Number(await env.PAGOS.get(`ia:uso:${hoy()}:${s}`)) || 0;
  r.tope = Number(env.IA_TOPE_DIA) || 150;
  return r;
}

/* data:image/png;base64,xxxx → { tipo, bytes } */
function deDataUrl(u) {
  const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(String(u || ""));
  if (!m) throw new Error("La imagen no llegó bien (se esperaba una foto).");
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { tipo: m[1], bytes };
}

async function leerRespuesta(r, quien) {
  const txt = await r.text();
  let d = {};
  try { d = JSON.parse(txt); } catch { /* no era JSON */ }
  if (!r.ok) {
    const msg = d.error?.message || d.message || d.detail || d.error || txt.slice(0, 300);
    throw new Error(`${quien} respondió ${r.status}: ${typeof msg === "string" ? msg : JSON.stringify(msg).slice(0, 300)}`);
  }
  return d;
}

/* ==========================================================
   ChatGPT (OpenAI Images)
   ========================================================== */
async function openaiImagen(request, env) {
  if (!env.OPENAI_API_KEY) return json({ error: "Falta la llave de ChatGPT en el servicio (OPENAI_API_KEY)." }, 503);
  const b = await request.json().catch(() => ({}));
  const prompt = String(b.prompt || "").trim().slice(0, 4000);
  if (!prompt) return json({ error: "Escribe qué quieres." }, 400);
  const imagenes = (Array.isArray(b.imagenes) ? b.imagenes : []).slice(0, 8)
    .filter(u => /^data:image\//.test(u) && u.length < 20e6);
  const tamano = ["auto", "1024x1024", "1536x1024", "1024x1536"].includes(b.tamano) ? b.tamano : "1024x1024";
  const calidad = ["low", "medium", "high", "auto"].includes(b.calidad) ? b.calidad : "high";
  const fondo = b.fondo === "transparent" ? "transparent" : "opaque";
  await gastar(env, "openai");

  const cuerpo = {
    model: env.OPENAI_MODELO || "gpt-image-2.6-sunburst",
    prompt, size: tamano, quality: calidad, n: 1,
    background: fondo, output_format: fondo === "transparent" ? "png" : "webp"
  };
  let ruta = "/images/generations";
  if (imagenes.length) {
    ruta = "/images/edits";
    cuerpo.images = imagenes.map(image_url => ({ image_url }));
    // "low" = cambia lo que se pide (fondo, luz) sin reinventar la pieza
    cuerpo.complexity = b.libre ? "high" : "low";
  }
  const r = await fetch(OPENAI + ruta, {
    method: "POST",
    headers: { "Authorization": `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo)
  });
  const d = await leerRespuesta(r, "ChatGPT");
  const img = d.data?.[0]?.b64_json;
  if (!img) return json({ error: "ChatGPT no devolvió imagen." }, 502);
  return json({ imagen: `data:image/${d.output_format || cuerpo.output_format};base64,${img}`, uso: d.usage || null });
}

/* ==========================================================
   Higgsfield
   ========================================================== */
function higgsLlave(env) {
  const id = (env.HIGGSFIELD_KEY_ID || "").trim(), sec = (env.HIGGSFIELD_KEY_SECRET || "").trim();
  if (id && sec) return `${id}:${sec}`;
  return (env.HIGGSFIELD_KEY || "").trim();
}

function higgsCab(env, extra = {}) {
  return { "Authorization": `Key ${higgsLlave(env)}`, "Content-Type": "application/json", ...extra };
}

async function higgsSubir(env, dataUrl) {
  const { tipo, bytes } = deDataUrl(dataUrl);
  const r = await fetch(HIGGS + "/files/generate-upload-url", {
    method: "POST", headers: higgsCab(env), body: JSON.stringify({ content_type: tipo })
  });
  const d = await leerRespuesta(r, "Higgsfield (subir foto)");
  const put = await fetch(d.upload_url, { method: "PUT", headers: d.upload_headers || { "Content-Type": tipo }, body: bytes });
  if (!put.ok) throw new Error(`Higgsfield no aceptó la foto (${put.status}).`);
  return d.public_url;
}

async function higgsCrear(request, env) {
  if (!higgsLlave(env)) return json({ error: "Falta la llave de Higgsfield en el servicio (HIGGSFIELD_KEY_ID y HIGGSFIELD_KEY_SECRET)." }, 503);
  const b = await request.json().catch(() => ({}));
  const modelo = String(b.modelo || "").replace(/^\/+/, "");
  // solo rutas de modelo; nada de /requests, /files ni cuentas
  if (!/^[a-z0-9][a-z0-9._-]*(\/[a-z0-9._-]+){1,5}$/i.test(modelo) || /^(requests|files|v1\/account)/i.test(modelo))
    return json({ error: "Modelo de Higgsfield no válido." }, 400);
  const cuerpo = (b.cuerpo && typeof b.cuerpo === "object") ? { ...b.cuerpo } : {};
  await gastar(env, "higgsfield");
  const fotos = (Array.isArray(b.imagenes) ? b.imagenes : []).slice(0, 6);
  if (fotos.length) {
    const urls = [];
    for (const f of fotos) urls.push(await higgsSubir(env, f));
    if (b.campoImagenes === "image_urls") cuerpo.image_urls = urls;
    else cuerpo[b.campoImagenes || "image_url"] = urls[0];
  }
  const r = await fetch(`${HIGGS}/${modelo}`, {
    method: "POST", headers: higgsCab(env, { "Idempotency-Key": crypto.randomUUID() }), body: JSON.stringify(cuerpo)
  });
  const d = await leerRespuesta(r, "Higgsfield");
  return json({ id: d.request_id, estado: d.status });
}

async function higgsEstado(url, env) {
  if (!higgsLlave(env)) return json({ error: "Falta la llave de Higgsfield (HIGGSFIELD_KEY_ID y HIGGSFIELD_KEY_SECRET)." }, 503);
  const id = url.searchParams.get("id") || "";
  if (!/^[\w-]{6,80}$/.test(id)) return json({ error: "id inválido" }, 400);
  const r = await fetch(`${HIGGS}/requests/${id}/status`, { headers: higgsCab(env) });
  const d = await leerRespuesta(r, "Higgsfield");
  return json({
    estado: d.status,
    imagenes: (d.images || []).map(i => i.url).filter(Boolean),
    video: d.video?.url || null,
    caduca: d.expires_at || null
  });
}

/* ==========================================================
   Tripo 3D (v3)
   ========================================================== */
const tripoCab = (env, extra = {}) => ({ "Authorization": `Bearer ${env.TRIPO_API_KEY}`, ...extra });

async function tripoDatos(r, quien) {
  const d = await leerRespuesta(r, quien);
  if (d.code !== undefined && d.code !== 0) throw new Error(`${quien}: ${d.message || "código " + d.code}`);
  return d.data || d;
}

async function tripoCrear(request, env, feria = false) {
  if (!env.TRIPO_API_KEY) return json({ error: "Falta la llave de Tripo en el servicio (TRIPO_API_KEY)." }, 503);
  const b = await request.json().catch(() => ({}));
  // la feria: solo una foto → modelo, con el modelo de omisión (nada de texto libre ni de escoger modelo)
  if (feria) { b.imagenes = (Array.isArray(b.imagenes) ? b.imagenes : []).slice(0, 1); b.prompt = ""; b.modelo = ""; b.detalle = false; }
  if (feria && !b.imagenes.length) return json({ error: "Toma o sube una foto." }, 400);
  const modelo = String(b.modelo || env.TRIPO_MODELO || "v3.1-20260211");
  const extra = {
    model: modelo,
    texture: !!b.textura,
    pbr: !!b.textura,
    ...(b.detalle ? { geometry_quality: "detailed" } : {})
  };
  await gastar(env, feria ? "feria-tripo" : "tripo");
  let ruta, cuerpo;
  const fotos = (Array.isArray(b.imagenes) ? b.imagenes : []).slice(0, 4);
  if (fotos.length) {
    const tokens = [];
    for (const f of fotos) {
      const { tipo, bytes } = deDataUrl(f);
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: tipo }), "foto." + (tipo.split("/")[1] || "jpg").replace("jpeg", "jpg"));
      const d = await tripoDatos(await fetch(TRIPO + "/files", { method: "POST", headers: tripoCab(env), body: form }), "Tripo (subir foto)");
      tokens.push(d.file_token);
    }
    if (tokens.length === 1) { ruta = "/generation/image-to-model"; cuerpo = { input: tokens[0], ...extra }; }
    else {
      const lados = ["front", "left", "back", "right"];
      ruta = "/generation/multiview-to-model";
      cuerpo = { inputs: tokens.map((t, i) => ({ [lados[i]]: t })), ...extra };
    }
  } else {
    const prompt = String(b.prompt || "").trim().slice(0, 1000);
    if (!prompt) return json({ error: "Pon una foto o describe la pieza." }, 400);
    ruta = "/generation/text-to-model"; cuerpo = { prompt, ...extra };
  }
  const d = await tripoDatos(await fetch(TRIPO + ruta, {
    method: "POST", headers: tripoCab(env, { "Content-Type": "application/json" }), body: JSON.stringify(cuerpo)
  }), "Tripo");
  return json({ id: d.task_id });
}

async function tripoTarea(env, id) {
  if (!/^[\w-]{6,80}$/.test(id)) throw new Error("id inválido");
  return tripoDatos(await fetch(`${TRIPO}/tasks/${id}`, { headers: tripoCab(env) }), "Tripo");
}

async function tripoEstado(url, env) {
  if (!env.TRIPO_API_KEY) return json({ error: "Falta TRIPO_API_KEY." }, 503);
  const t = await tripoTarea(env, url.searchParams.get("id") || "");
  const o = t.output || {};
  return json({
    estado: t.status, progreso: t.progress ?? null,
    vista: o.rendered_image_url || o.rendered_image || null,
    listo: t.status === "success", modelo: !!o.model_url,
    costo: t.cost_amount ?? null, creditos: t.credits_consumed ?? null
  });
}

/* Pasa el modelo a STL o 3MF para imprimir: plano por abajo y parado en el centro. */
async function tripoConvertir(request, env) {
  if (!env.TRIPO_API_KEY) return json({ error: "Falta TRIPO_API_KEY." }, 503);
  const b = await request.json().catch(() => ({}));
  const formato = b.formato === "3MF" ? "3MF" : "STL";
  const d = await tripoDatos(await fetch(TRIPO + "/models/convert", {
    method: "POST", headers: tripoCab(env, { "Content-Type": "application/json" }),
    body: JSON.stringify({ input: String(b.id || ""), format: formato, flatten_bottom: true, pivot_to_center_bottom: true, scale_factor: 1,
      // sin tope, el STL de Tripo pasa de 24 MB y no cabe en la cola del laminador; 150 mil caras sobran para imprimir
      face_limit: Math.min(500000, Math.max(5000, Math.round(Number(b.caras) || 150000))) })
  }), "Tripo (convertir)");
  return json({ id: d.task_id, formato });
}

/* El navegador baja el archivo por aquí (las ligas de Tripo vencen pronto). */
async function tripoBajar(url, env) {
  if (!env.TRIPO_API_KEY) return json({ error: "Falta TRIPO_API_KEY." }, 503);
  const t = await tripoTarea(env, url.searchParams.get("id") || "");
  const u = t.output?.model_url;
  if (!u) return json({ error: "Ese modelo todavía no está listo." }, 409);
  const r = await fetch(u);
  if (!r.ok) return json({ error: `No pude bajar el modelo (${r.status}).` }, 502);
  const nombre = (String(url.searchParams.get("nombre") || "modelo").replace(/[^\w.-]+/g, "-").slice(0, 60)) + extDe(u);
  return new Response(r.body, {
    headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${nombre}"` }
  });
}

function extDe(u) {
  const m = /\.(stl|3mf|glb|obj|fbx|usdz|gltf)(\?|$)/i.exec(String(u));
  return m ? "." + m[1].toLowerCase() : ".glb";
}

/* ==========================================================
   Laminador (cola para la Mac de la casa)
   ========================================================== */
function opcionesLam(o = {}) {
  const num = (v, a, z) => { const n = Number(v); return Number.isFinite(n) ? Math.min(z, Math.max(a, n)) : null; };
  return {
    material: ["PLA", "PLA Silk", "PLA Matte", "PETG", "TPU"].includes(o.material) ? o.material : "PLA",
    calidad: ["fina", "normal", "rapida"].includes(o.calidad) ? o.calidad : "normal",
    relleno: num(o.relleno, 0, 100) ?? 15,
    soportes: !!o.soportes,
    piezas: Math.round(num(o.piezas, 1, 500) ?? 1),
    tamano: num(o.tamano, 0, 400) || null      // mm del lado más largo; vacío = como viene
  };
}

async function encolar(env, nombre, bytes, opciones, origen) {
  if (bytes.byteLength > MAX_ARCHIVO) throw new Error("El archivo pesa más de 24 MB.");
  if (bytes.byteLength < 84) throw new Error("El archivo está vacío.");
  const id = nuevoId();
  const t = { id, nombre, origen, opciones: opcionesLam(opciones), estado: "pendiente", creado: new Date().toISOString(), tamanoArchivo: bytes.byteLength };
  await env.PAGOS.put(`lam:arch:${id}`, bytes, { expirationTtl: 60 * 60 * 24 });
  await poner(env, `lam:trab:${id}`, t);
  const cola = (await leer(env, "lam:cola")) || [];
  cola.push(id);
  await poner(env, "lam:cola", cola.slice(-30));
  const lista = (await leer(env, "lam:lista")) || [];
  await poner(env, "lam:lista", [id, ...lista].slice(0, 30));
  return t;
}

async function lamSubir(request, url, env, feria = false) {
  const nombre = String(url.searchParams.get("nombre") || "").slice(0, 120);
  if (!EXT_OK.test(nombre)) return json({ error: "Sube un archivo .stl, .3mf u .obj" }, 400);
  const bytes = await request.arrayBuffer();
  const o = Object.fromEntries(url.searchParams);
  if (feria) await gastar(env, "feria-laminar");
  const t = await encolar(env, nombre, bytes, o, feria ? "feria" : "panel");
  return json({ id: t.id });
}

async function lamDeTripo(request, env, feria = false) {
  if (!env.TRIPO_API_KEY) return json({ error: "Falta TRIPO_API_KEY." }, 503);
  const b = await request.json().catch(() => ({}));
  if (feria) await gastar(env, "feria-laminar");
  const tarea = await tripoTarea(env, String(b.id || ""));
  const u = tarea.output?.model_url;
  if (!u) return json({ error: "Ese modelo de Tripo todavía no está listo." }, 409);
  const ext = extDe(u);
  if (!/\.(stl|3mf|obj)$/.test(ext)) return json({ error: "Primero conviértelo a STL o 3MF." }, 409);
  const r = await fetch(u);
  if (!r.ok) return json({ error: `No pude bajar el modelo de Tripo (${r.status}).` }, 502);
  const nombre = String(b.nombre || "modelo-tripo").replace(/[^\w .-]+/g, "").slice(0, 80) + ext;
  // Tripo entrega en metros/normalizado: sin tamaño, la pieza saldría diminuta.
  const op = { ...b.opciones, tamano: b.opciones?.tamano || 60 };
  const t = await encolar(env, nombre, await r.arrayBuffer(), op, feria ? "feria-tripo" : "tripo");
  return json({ id: t.id });
}

async function lamEstado(url, env) {
  const t = await leer(env, `lam:trab:${url.searchParams.get("id") || ""}`);
  if (!t) return json({ error: "Ese trabajo ya no existe." }, 404);
  return json(t);
}

async function lamLista(env) {
  const ids = (await leer(env, "lam:lista")) || [];
  const trabajos = (await Promise.all(ids.slice(0, 15).map(id => leer(env, `lam:trab:${id}`)))).filter(Boolean);
  const visto = await env.PAGOS.get("lam:visto");
  return json({ trabajos, casa: visto ? JSON.parse(visto) : null });
}

/* ---- lo que llama la Mac de la casa ---- */
async function casaPendientes(url, env) {
  if (!casaOk(env, url.searchParams.get("clave"))) return json({ error: "Clave del taller incorrecta." }, 403);
  // Latido: la Mac lo manda cada ~5 min, no en cada vuelta (cuida las escrituras del KV)
  if (url.searchParams.get("latido")) {
    await env.PAGOS.put("lam:visto", JSON.stringify({ visto: new Date().toISOString(), equipo: String(url.searchParams.get("equipo") || "").slice(0, 60), version: String(url.searchParams.get("version") || "").slice(0, 20) }), { expirationTtl: 60 * 60 * 24 * 3 });
  }
  const cola = (await leer(env, "lam:cola")) || [];
  return json({ cola });
}

async function casaArchivo(url, env) {
  if (!casaOk(env, url.searchParams.get("clave"))) return json({ error: "Clave del taller incorrecta." }, 403);
  const id = url.searchParams.get("id") || "";
  const t = await leer(env, `lam:trab:${id}`);
  const a = await env.PAGOS.get(`lam:arch:${id}`, { type: "arrayBuffer" });
  if (!t || !a) return json({ error: "No existe." }, 404);
  return new Response(a, { headers: { "Content-Type": "application/octet-stream", "X-Trabajo": encodeURIComponent(JSON.stringify(t)) } });
}

async function casaReportar(request, env) {
  const b = await request.json().catch(() => ({}));
  if (!casaOk(env, b.clave)) return json({ error: "Clave del taller incorrecta." }, 403);
  const t = await leer(env, `lam:trab:${b.id}`);
  if (!t) return json({ error: "Ese trabajo ya no existe." }, 404);
  if (["laminando", "listo", "error"].includes(b.estado)) t.estado = b.estado;
  if (b.detalle != null) t.detalle = String(b.detalle).slice(0, 400);
  if (b.resultado && typeof b.resultado === "object") {
    const r = b.resultado;
    const n = (v) => Math.max(0, Number(v) || 0);
    t.resultado = {
      gramos: n(r.gramos), segundos: n(r.segundos), metros: n(r.metros), capas: n(r.capas),
      objetos: (Array.isArray(r.objetos) ? r.objetos : []).slice(0, 60).map(o => ({
        nombre: String(o.nombre || "").slice(0, 80), gramos: n(o.gramos), segundos: n(o.segundos),
        medidas: Array.isArray(o.medidas) ? o.medidas.slice(0, 3).map(n) : null, error: o.error ? String(o.error).slice(0, 200) : undefined
      })),
      perfil: String(r.perfil || "").slice(0, 160)
    };
  }
  t.actualizado = new Date().toISOString();
  await poner(env, `lam:trab:${t.id}`, t);
  if (t.estado !== "laminando") {
    const cola = (await leer(env, "lam:cola")) || [];
    if (cola.includes(t.id)) await poner(env, "lam:cola", cola.filter(x => x !== t.id));
    await env.PAGOS.delete(`lam:arch:${t.id}`);
  }
  return json({ ok: true });
}

/* ==========================================================
   Router
   ========================================================== */
export async function ia(request, url, env) {
  if (!env.PAGOS) return json({ error: "El servicio no tiene dónde guardar." }, 503);
  const ruta = url.pathname.slice(4), m = request.method;   // quita "/ia/"
  const panel = panelOk(request, env);
  const feria = !panel && RUTAS_FERIA.has(ruta) && feriaOk(request, env);
  if (!panel && !feria) {
    if (request.headers.get("X-Feria-Clave") !== null) {
      if (!env.FERIA_CLAVE) return json({ error: "El servicio aún no tiene la llave de la feria (FERIA_CLAVE): pídesela a Emilio." }, 401);
      if (feriaOk(request, env)) return json({ error: "Eso solo se puede desde el panel de administración." }, 403);
      return json({ error: "La llave de la feria de esta pantalla no es correcta." }, 401);
    }
    return json({ error: "Abre el panel con tu código de 2 pasos para usar el estudio." }, 401);
  }
  try {
    if (ruta === "salud" && m === "GET") {
      const visto = await env.PAGOS.get("lam:visto");
      if (feria) {
        const n = async (k) => Number(await env.PAGOS.get(`ia:uso:${hoy()}:${k}`)) || 0;
        return json({ tripo: !!env.TRIPO_API_KEY, casa: visto ? JSON.parse(visto) : null,
          uso: { tripo: await n("feria-tripo"), laminar: await n("feria-laminar"), tope: Number(env.IA_TOPE_FERIA) || 80 } });
      }
      return json({
        openai: !!env.OPENAI_API_KEY, higgsfield: !!higgsLlave(env), tripo: !!env.TRIPO_API_KEY,
        casa: visto ? JSON.parse(visto) : null, uso: await usoHoy(env)
      });
    }
    if (ruta === "imagen" && m === "POST") return await openaiImagen(request, env);
    if (ruta === "higgsfield" && m === "POST") return await higgsCrear(request, env);
    if (ruta === "higgsfield/estado" && m === "GET") return await higgsEstado(url, env);
    if (ruta === "tripo" && m === "POST") return await tripoCrear(request, env, feria);
    if (ruta === "tripo/estado" && m === "GET") return await tripoEstado(url, env);
    if (ruta === "tripo/convertir" && m === "POST") return await tripoConvertir(request, env);
    if (ruta === "tripo/bajar" && m === "GET") return await tripoBajar(url, env);
    if (ruta === "laminar" && m === "POST") return await lamSubir(request, url, env, feria);
    if (ruta === "laminar/tripo" && m === "POST") return await lamDeTripo(request, env, feria);
    if (ruta === "laminar/estado" && m === "GET") return await lamEstado(url, env);
    if (ruta === "laminar/lista" && m === "GET") return await lamLista(env);
  } catch (e) {
    return json({ error: e.message || String(e) }, 502);
  }
  return json({ error: "no encontrado" }, 404);
}

export async function casaLaminador(request, url, env) {
  if (!env.PAGOS) return json({ error: "El servicio no tiene cola." }, 503);
  const ruta = url.pathname.slice("/taller/laminar/".length), m = request.method;
  if (ruta === "pendientes" && m === "GET") return casaPendientes(url, env);
  if (ruta === "archivo" && m === "GET") return casaArchivo(url, env);
  if (ruta === "reportar" && m === "POST") return casaReportar(request, env);
  return json({ error: "no encontrado" }, 404);
}
