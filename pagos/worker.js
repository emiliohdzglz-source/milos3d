/**
 * MILO'S 3D — Servicio de pagos (Cloudflare Worker)
 * ---------------------------------------------------
 * Única pieza con servidor del proyecto. Existe solo porque el Access Token
 * de Mercado Pago NO puede vivir en el navegador: quien abra el sitio lo vería.
 *
 * Secretos (se ponen con `wrangler secret put`, nunca en este archivo):
 *   MP_ACCESS_TOKEN    — Access token de producción de Mercado Pago
 *   MP_WEBHOOK_SECRET  — Clave secreta del webhook (opcional pero recomendada)
 *   GH_TOKEN           — Token de GitHub que publica en el sitio (2 pasos)
 *   TOTP_<NOMBRE>      — Semilla base32 de cada persona (TOTP_ALE, TOTP_EMILIOPAPA…)
 *   TALLER_CLAVE       — Clave compartida entre el panel y el puente de casa
 *   FERIA_CLAVE        — Llave de las pantallas de la feria (solo ellas mandan cobros a la terminal)
 *   OPENAI_API_KEY, HIGGSFIELD_KEY_ID + HIGGSFIELD_KEY_SECRET, TRIPO_API_KEY — estudio IA del panel (ver ia.js)
 *
 * Variables (en wrangler.toml):
 *   ORIGENES           — dominios permitidos, separados por coma
 *   SITIO              — URL pública del sitio, para las páginas de regreso
 *
 * KV (opcional):
 *   PAGOS              — guarda el estado de cada cobro por folio
 *
 * Rutas:
 *   GET  /salud                 ¿está vivo y configurado?
 *   POST /preferencia           crea el cobro y devuelve la liga de pago
 *   GET  /estado?folio=1001     ¿ya pagó?
 *   POST /webhook               avisos de Mercado Pago
 *   POST /panel/token           entrega el token de GitHub contra un código TOTP
 *   POST /taller/encolar        el panel manda un trabajo a una impresora
 *   GET  /taller/pendientes     el puente de casa recoge lo que hay que imprimir
 *   POST /taller/reportar       el puente dice cómo le fue y cómo va la máquina
 *   GET  /taller/trabajos       el panel consulta la cola y el estado de las máquinas
 *   GET  /ventas                lo que se vendió solo desde la tienda
 *   /feria/…                    cobros de la feria (terminal Point y QR), con la llave FERIA_CLAVE
 *   /caja/…                     libreta de ventas, inventario vendido y egresos de la feria — ver caja.js
 *   /ia/…                       estudio IA (ChatGPT, Higgsfield, Tripo) y cotizador con laminador — ver ia.js
 *   /taller/laminar/…           la Mac de la casa recoge y lamina (taller/laminador.js)
 *
 * Sólo las personas de la constante ADMINS (más abajo) pueden recibir el token.
 * Esa lista se cambia editando este archivo y volviendo a publicar el Worker.
 */

import { ia, casaLaminador } from "./ia.js";
import { celu } from "./celu.js";
import { registros } from "./registros.js";
import { caja, pagadoPorMercadoPago, limpiarVentaTienda, ventaTiendaPagada, existenciasPublicas } from "./caja.js";

const MP = "https://api.mercadopago.com";
const MAX_TOTAL = 200000;   // tope de seguridad, en pesos
const MAX_ITEMS = 30;

/* ---------- CORS ---------- */
function origenesPermitidos(env) {
  return (env.ORIGENES || "https://milos3d.com,https://www.milos3d.com")
    .split(",").map(s => s.trim()).filter(Boolean);
}

function cors(request, env) {
  const origen = request.headers.get("Origin") || "";
  const permitidos = origenesPermitidos(env);
  const ok = permitidos.includes(origen) ||
             (origen.startsWith("http://localhost:") && permitidos.includes("*localhost"));
  return {
    "Access-Control-Allow-Origin": ok ? origen : permitidos[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Feria-Clave, X-Panel-Token",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

const json = (data, status, headers) =>
  new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...(headers || {}) }
  });

/* ---------- Validación de la cotización que llega ---------- */
function limpiarCobro(body) {
  const errores = [];
  const folio = String(body?.folio || "").replace(/[^\w-]/g, "").slice(0, 40);
  if (!folio) errores.push("falta el folio");

  const crudos = Array.isArray(body?.items) ? body.items : [];
  if (!crudos.length) errores.push("no hay conceptos");
  if (crudos.length > MAX_ITEMS) errores.push("demasiados conceptos");

  const items = crudos.slice(0, MAX_ITEMS).map(x => ({
    title: String(x?.n ?? x?.title ?? "Producto").slice(0, 120) || "Producto",
    quantity: Math.min(999, Math.max(1, Math.round(Number(x?.q ?? x?.quantity) || 1))),
    unit_price: Math.round((Number(x?.p ?? x?.unit_price) || 0) * 100) / 100,
    currency_id: "MXN"
  })).filter(x => x.unit_price >= 0);

  const envio = Math.max(0, Math.round((Number(body?.envio) || 0) * 100) / 100);
  const descuento = Math.max(0, Math.round((Number(body?.descuento) || 0) * 100) / 100);
  if (envio > 0) items.push({ title: "Envío", quantity: 1, unit_price: envio, currency_id: "MXN" });

  let total = items.reduce((s, i) => s + i.unit_price * i.quantity, 0) - descuento;
  total = Math.round(total * 100) / 100;

  // El anticipo, si viene, sustituye al desglose por un solo concepto.
  const anticipo = Math.round((Number(body?.anticipo) || 0) * 100) / 100;
  let finales = items;
  if (anticipo > 0 && anticipo < total) {
    finales = [{
      title: `Anticipo cotización #${folio}`.slice(0, 120),
      quantity: 1, unit_price: anticipo, currency_id: "MXN"
    }];
    total = anticipo;
  } else if (descuento > 0) {
    // Mercado Pago no acepta conceptos negativos: se prorratea el descuento
    // y el último concepto absorbe los centavos del redondeo.
    const bruto = items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const factor = bruto > 0 ? total / bruto : 1;
    finales = items.map(i => ({
      ...i, unit_price: Math.round(i.unit_price * factor * 100) / 100
    }));
    const ultimo = finales[finales.length - 1];
    if (ultimo) {
      const suma = finales.reduce((s, i) => s + i.unit_price * i.quantity, 0);
      const ajuste = Math.round((total - suma) * 100) / 100;
      const corregido = Math.round((ultimo.unit_price + ajuste / ultimo.quantity) * 100) / 100;
      if (corregido > 0) ultimo.unit_price = corregido;
    }
  }

  if (total <= 0) errores.push("el total debe ser mayor a cero");
  if (total > MAX_TOTAL) errores.push("el total excede el límite permitido");

  return {
    errores, folio, total,
    items: finales,
    cliente: String(body?.cliente || "").slice(0, 80),
    tel: String(body?.tel || "").replace(/[^\d+]/g, "").slice(0, 20),
    canal: body?.canal === "tienda" ? "tienda" : "cotizacion",
    email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body?.email || "") ? body.email : ""
  };
}

/* ---------- Crear la preferencia de pago ---------- */
async function crearPreferencia(request, env) {
  if (!env.MP_ACCESS_TOKEN) {
    return json({ error: "Mercado Pago todavía no está configurado en el servidor." }, 503);
  }
  let body;
  try { body = await request.json(); }
  catch { return json({ error: "Solicitud inválida." }, 400); }

  const c = limpiarCobro(body);
  if (c.errores.length) return json({ error: c.errores.join(", ") }, 400);

  const sitio = (env.SITIO || "https://www.milos3d.com").replace(/\/+$/, "");
  const referencia = `milos3d-${c.folio}-${Date.now()}`;

  const preferencia = {
    items: c.items,
    external_reference: referencia,
    statement_descriptor: "MILOS3D",
    binary_mode: false,
    back_urls: {
      success: `${sitio}/gracias.html?pago=exito&folio=${encodeURIComponent(c.folio)}`,
      pending: `${sitio}/gracias.html?pago=pendiente&folio=${encodeURIComponent(c.folio)}`,
      failure: `${sitio}/gracias.html?pago=error&folio=${encodeURIComponent(c.folio)}`
    },
    auto_return: "approved",
    notification_url: `${new URL(request.url).origin}/webhook`,
    metadata: { folio: c.folio, cliente: c.cliente },
    ...(c.cliente || c.email
      ? { payer: { ...(c.cliente ? { name: c.cliente } : {}), ...(c.email ? { email: c.email } : {}) } }
      : {})
  };

  const r = await fetch(`${MP}/checkout/preferences`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.MP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": referencia
    },
    body: JSON.stringify(preferencia)
  });

  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.init_point) {
    console.error("MP preferencia", r.status, JSON.stringify(data).slice(0, 500));
    return json({ error: "Mercado Pago rechazó el cobro. Intenta de nuevo o paga por transferencia." }, 502);
  }

  await guardar(env, c.folio, {
    estado: "pendiente", monto: c.total, referencia,
    preferencia: data.id, creado: new Date().toISOString(),
    canal: c.canal, cliente: c.cliente, tel: c.tel, email: c.email,
    items: c.items.map(i => ({ n: i.title, q: i.quantity, p: i.unit_price })),
    ...(body.venta ? { venta: limpiarVentaTienda(body.venta) } : {})
  });

  return json({ url: data.init_point, referencia, total: c.total });
}

/* ---------- KV ---------- */
async function guardar(env, folio, datos) {
  if (!env.PAGOS) return;
  try {
    const previo = JSON.parse((await env.PAGOS.get(`folio:${folio}`)) || "{}");
    await env.PAGOS.put(`folio:${folio}`, JSON.stringify({ ...previo, ...datos }),
      { expirationTtl: 60 * 60 * 24 * 180 });
  } catch (e) { console.error("KV", e); }
}

async function consultarEstado(url, env) {
  const folio = String(url.searchParams.get("folio") || "").replace(/[^\w-]/g, "").slice(0, 40);
  if (!folio) return json({ error: "falta el folio" }, 400);
  if (!env.PAGOS) return json({ estado: "desconocido", nota: "El servicio no guarda historial." });
  const raw = await env.PAGOS.get(`folio:${folio}`);
  return json(raw ? JSON.parse(raw) : { estado: "sin_registro" });
}

/* ---------- Webhook ---------- */
async function firmaValida(request, env, dataId) {
  if (!env.MP_WEBHOOK_SECRET) return true;          // sin secreto configurado, no se valida
  const firma = request.headers.get("x-signature") || "";
  const requestId = request.headers.get("x-request-id") || "";
  const partes = Object.fromEntries(
    firma.split(",").map(p => p.split("=").map(s => s.trim())).filter(p => p.length === 2)
  );
  if (!partes.ts || !partes.v1) return false;

  const manifiesto = `id:${dataId};request-id:${requestId};ts:${partes.ts};`;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.MP_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifiesto));
  const esperado = [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");

  // Comparación de tiempo constante
  if (esperado.length !== partes.v1.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ partes.v1.charCodeAt(i);
  return dif === 0;
}

async function webhook(request, env) {
  let body = {};
  try { body = await request.json(); } catch { /* MP a veces manda vacío */ }

  const url = new URL(request.url);
  const tipo = body?.type || body?.topic || url.searchParams.get("type") || url.searchParams.get("topic");
  const pagoId = body?.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id");

  if (tipo === "order" && pagoId) {                    // cobros de la terminal de la feria
    if (!await firmaValida(request, env, String(pagoId).toLowerCase())) return new Response("firma inválida", { status: 401 });
    if (env.MP_ACCESS_TOKEN) {
      const ro = await fetch(`${MP}/v1/orders/${encodeURIComponent(pagoId)}`, { headers: { "Authorization": `Bearer ${env.MP_ACCESS_TOKEN}` } });
      const o = ro.ok ? await ro.json() : null;
      if (o?.external_reference?.startsWith("feria-")) await guardarFeria(env, o.external_reference, { estado: estadoOrden(o), actualizado: new Date().toISOString() });
    }
    return new Response("ok", { status: 200 });
  }
  if (tipo !== "payment" || !pagoId) return new Response("ok", { status: 200 });
  if (!await firmaValida(request, env, pagoId)) {
    console.warn("Webhook con firma inválida");
    return new Response("firma inválida", { status: 401 });
  }
  if (!env.MP_ACCESS_TOKEN) return new Response("ok", { status: 200 });

  const r = await fetch(`${MP}/v1/payments/${encodeURIComponent(pagoId)}`, {
    headers: { "Authorization": `Bearer ${env.MP_ACCESS_TOKEN}` }
  });
  if (!r.ok) return new Response("ok", { status: 200 });
  const p = await r.json();

  if (String(p?.external_reference || "").startsWith("feria-")) {   // QR de la feria
    await guardarFeria(env, p.external_reference, { estado: p.status === "approved" ? "pagado" : p.status, operacion: String(p.id), actualizado: new Date().toISOString() });
    return new Response("ok", { status: 200 });
  }
  const folio = p?.metadata?.folio || String(p?.external_reference || "").split("-")[1];
  if (folio) {
    await guardar(env, folio, {
      estado: p.status,                      // approved | pending | rejected | refunded…
      detalle: p.status_detail,
      monto: p.transaction_amount,
      metodo: p.payment_method_id,
      pagoId: String(p.id),
      fecha: p.date_approved || p.date_created,
      actualizado: new Date().toISOString()
    });
    // pedido de la tienda en línea: entra a la Caja de la feria (y resta inventario) al aprobarse
    if (p.status === "approved" && env.PAGOS) {
      try { await ventaTiendaPagada(env, folio, JSON.parse((await env.PAGOS.get(`folio:${folio}`)) || "{}"), p); }
      catch (e) { console.error("tienda→caja", e); }
    }
  }
  return new Response("ok", { status: 200 });
}

/* ==========================================================
   VERIFICACIÓN DE 2 PASOS (TOTP)
   Esto es un segundo factor de verdad porque lo valida el
   servidor: el token de GitHub nunca sale de aquí sin un
   código válido del autenticador. Un sitio estático no puede
   hacer esto por su cuenta.
   ========================================================== */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32ADbytes(s) {
  const limpio = String(s).toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, valor = 0;
  const out = [];
  for (const c of limpio) {
    const i = B32.indexOf(c);
    if (i < 0) continue;
    valor = (valor << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((valor >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return new Uint8Array(out);
}

async function codigoTotp(llave, contador) {
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  dv.setUint32(0, Math.floor(contador / 2 ** 32));
  dv.setUint32(4, contador >>> 0);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", llave, buf));
  const off = sig[sig.length - 1] & 0x0f;
  const n = ((sig[off] & 0x7f) << 24) | (sig[off + 1] << 16) | (sig[off + 2] << 8) | sig[off + 3];
  return String(n % 1000000).padStart(6, "0");
}

function igualesEnTiempoFijo(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function totpValido(semilla, codigo, ventana = 1) {
  const bytes = base32ADbytes(semilla);
  if (bytes.length < 10) return false;                 // semilla demasiado corta
  const llave = await crypto.subtle.importKey(
    "raw", bytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const paso = Math.floor(Date.now() / 30000);
  for (let d = -ventana; d <= ventana; d++) {          // tolera relojes desfasados
    if (igualesEnTiempoFijo(await codigoTotp(llave, paso + d), codigo)) return true;
  }
  return false;
}

/* ==========================================================
   LISTA CERRADA DE ADMINISTRADORES
   ----------------------------------------------------------
   Éstas son las únicas personas que pueden recibir el token de
   GitHub, o sea, las únicas que pueden publicar en el sitio.

   La lista vive AQUÍ, en el código, a propósito: no en los
   secretos de Cloudflare, no en el KV, no en el navegador. Para
   dar de alta a alguien más hay que editar este archivo, subirlo
   a GitHub y volver a publicar el Worker — queda firmado en el
   historial y no se puede hacer desde el panel ni desde el
   celular. Aunque alguien entrara a la cuenta de Cloudflare y
   pusiera un TOTP_ nuevo, el servicio lo ignora.
   ========================================================== */
const ADMINS = ["Ale", "Emilio papá", "Milo"];

/* El nombre se compara sin acentos, sin espacios y sin mayúsculas, así que
   "Emilio papá" y "emilio papa" son la misma persona. Ese mismo texto es el
   que da el nombre del secreto: "Emilio papá" → TOTP_EMILIOPAPA. */
const normalizarNombre = (u) => String(u || "").toUpperCase()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]/g, "");

const CLAVES_ADMIN = ADMINS.map(normalizarNombre);

const claveUsuario = (u) => "TOTP_" + normalizarNombre(u);
const esAdmin = (u) => CLAVES_ADMIN.includes(normalizarNombre(u));
const bonito = (clave) => ADMINS[CLAVES_ADMIN.indexOf(clave)] ||
  (clave.charAt(0) + clave.slice(1).toLowerCase());

/* Qué códigos hay puestos y cuáles se están ignorando por no estar
   en la lista. Los ignorados se reportan para que se noten: si un
   día aparece uno que nadie puso, es una alerta, no un detalle. */
function estado2FA(env) {
  const puestos = Object.keys(env)
    .filter(k => /^TOTP_[A-Z0-9]+$/.test(k) && env[k])
    .map(k => k.slice(5));
  return {
    administradores: ADMINS,
    usuarios2FA: puestos.filter(n => CLAVES_ADMIN.includes(n)).map(bonito),
    ignorados: puestos.filter(n => !CLAVES_ADMIN.includes(n)).map(bonito)
  };
}

/* ---------- Freno a los intentos por fuerza bruta ---------- */
async function intentosOk(env, quien) {
  if (!env.PAGOS) return true;                         // sin KV no hay contador
  const k = `intentos:${quien}`;
  const n = Number(await env.PAGOS.get(k)) || 0;
  return n < 8;
}
async function sumarIntento(env, quien, exito) {
  if (!env.PAGOS) return;
  const k = `intentos:${quien}`;
  if (exito) { await env.PAGOS.delete(k); return; }
  const n = (Number(await env.PAGOS.get(k)) || 0) + 1;
  await env.PAGOS.put(k, String(n), { expirationTtl: 900 });   // se olvida a los 15 min
}

/* ---------- Aparato recordado ----------
   Después de un código correcto, el servicio le da al aparato una
   "constancia" firmada que dura 30 días (se renueva cada vez que se usa).
   El panel la guarda cifrada en su bóveda, que solo abre Face ID / Touch ID
   o la contraseña. Así la huella + ese aparato bastan, sin teclear el código
   cada vez. La firma sale de la semilla TOTP de esa persona: si se cambia
   su TOTP_, todos sus aparatos recordados dejan de servir al instante. */
const APARATO_DIAS = 30;
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function firmaAparato(semilla, datos) {
  const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(semilla + "|aparato"),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", llave, new TextEncoder().encode(datos)));
}
async function emitirAparato(semilla, quien) {
  const vence = Date.now() + APARATO_DIAS * 864e5;
  const datos = `${quien}.${vence}.${crypto.randomUUID()}`;
  return { aparato: `${datos}.${await firmaAparato(semilla, datos)}`, vence };
}
async function aparatoValido(semilla, quien, aparato) {
  const i = aparato.lastIndexOf(".");
  if (i < 0) return false;
  const datos = aparato.slice(0, i), firma = aparato.slice(i + 1);
  const [q, vence] = datos.split(".");
  if (q !== quien || !(Number(vence) > Date.now())) return false;
  return igualesEnTiempoFijo(await firmaAparato(semilla, datos), firma);
}

async function tokenDelPanel(request, env) {
  let body = {};
  try { body = await request.json(); } catch { /* vacío */ }

  const usuario = String(body.usuario || "").slice(0, 40);
  const codigo = String(body.codigo || "").replace(/\D/g, "");
  const aparato = String(body.aparato || "").slice(0, 300);
  const quien = claveUsuario(usuario);

  if (!env.GH_TOKEN) return json({ error: "El servicio todavía no tiene el token de GitHub." }, 503);
  if (!usuario || (codigo.length !== 6 && !aparato)) return json({ error: "Faltan datos." }, 400);

  // Primero la lista cerrada: quien no está, no pasa, tenga o no
  // un código configurado. Ésta es la puerta que no se puede abrir
  // desde el panel ni agregando secretos en Cloudflare.
  if (!esAdmin(usuario)) {
    return json({ error: "Esta persona no está en la lista de administradores del panel." }, 403);
  }

  const semilla = env[quien];
  if (!semilla) return json({ error: "Este usuario no tiene verificación de 2 pasos configurada." }, 403);

  if (!await intentosOk(env, quien)) {
    return json({ error: "Demasiados intentos. Espera 15 minutos." }, 429);
  }

  if (codigo.length === 6) {
    const ok = await totpValido(semilla, codigo);
    await sumarIntento(env, quien, ok);
    if (!ok) return json({ error: "Código incorrecto o vencido." }, 401);
  } else if (!await aparatoValido(semilla, quien, aparato)) {
    return json({ error: "Este aparato ya no está recordado. Pon tu código.", aparatoVencido: true }, 401);
  }

  const nuevo = await emitirAparato(semilla, quien);
  return json({ token: env.GH_TOKEN, expira: 0, aparato: nuevo.aparato, aparatoVence: nuevo.vence });
}

/* ---------- Lo que se vendió solo ----------
   Una venta de la tienda llega sin que nadie la capture: el cliente
   paga y ya. Esto es para que el panel la vea y la convierta en
   pedido. Pide la misma clave que el taller, porque lleva nombres y
   teléfonos de clientes. */
async function ventas(url, env) {
  if (!env.PAGOS) return json({ error: "El servicio no guarda historial." }, 503);
  if (!claveOk(env, url.searchParams.get("clave"))) return json({ error: "Clave incorrecta." }, 403);
  const lista = await env.PAGOS.list({ prefix: "folio:" });
  const todas = (await Promise.all(
    lista.keys.map(k => env.PAGOS.get(k.name).then(v => {
      try { return { folio: k.name.slice(6), ...JSON.parse(v) }; } catch { return null; }
    }))
  )).filter(Boolean);
  return json({
    ventas: todas
      .filter(v => v.canal === "tienda")
      .sort((a, b) => String(b.creado || "").localeCompare(String(a.creado || "")))
      .slice(0, 40)
  });
}

/* ==========================================================
   TALLER — la cola de impresión
   ----------------------------------------------------------
   El panel vive en milos3d.com (HTTPS) y la impresora vive en
   la red de la casa. Un navegador no puede hablarle a una
   dirección local desde una página segura, y abrir un puerto
   del router sería peor. Así que nadie entra a la casa: un
   programita (el puente) corre ahí, pregunta hacia afuera cada
   pocos segundos si hay algo que imprimir, y reporta. Todo es
   tráfico de salida; el router se queda cerrado.

   Los trabajos viven en el KV con caducidad: esto es un buzón,
   no un historial.
   ========================================================== */
const TRAB_TTL = 60 * 60 * 24 * 7;     // una semana y se olvidan
const TRAB_MAX = 40;                   // cuántos devuelve el panel

const claveOk = (env, dada) => {
  const buena = env.TALLER_CLAVE || "";
  if (!buena || !dada) return false;
  return igualesEnTiempoFijo(String(dada), buena);
};

const idTrabajo = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function leerTrabajos(env) {
  if (!env.PAGOS) return [];
  const lista = await env.PAGOS.list({ prefix: "taller:trab:" });
  const trabajos = await Promise.all(
    lista.keys.map(k => env.PAGOS.get(k.name).then(v => { try { return JSON.parse(v); } catch { return null; } }))
  );
  return trabajos.filter(Boolean).sort((a, b) => (b.creado || "").localeCompare(a.creado || ""));
}

const guardarTrabajo = (env, t) =>
  env.PAGOS.put(`taller:trab:${t.id}`, JSON.stringify(t), { expirationTtl: TRAB_TTL });

/* ---------- El panel encola ---------- */
async function tallerEncolar(request, env) {
  if (!env.PAGOS) return json({ error: "El servicio no tiene dónde guardar la cola." }, 503);
  let b = {};
  try { b = await request.json(); } catch { /* vacío */ }
  if (!claveOk(env, b.clave)) return json({ error: "Clave del taller incorrecta." }, 403);

  const archivo = String(b.archivo || "").trim().slice(0, 200);
  const maquina = String(b.maquina || "").trim().slice(0, 40);
  if (!archivo || !maquina) return json({ error: "Faltan la máquina y el archivo." }, 400);
  // El puente va a buscar este nombre dentro de SU carpeta. Que no se
  // pueda pedir nada de fuera: sin rutas, sin subir de directorio.
  if (/[\\/]|\.\./.test(archivo)) return json({ error: "El archivo no puede llevar carpetas." }, 400);

  const t = {
    id: idTrabajo(),
    maquina, archivo,
    pedido: String(b.pedido || "").slice(0, 40),
    quien: String(b.quien || "").slice(0, 40),
    estado: "pendiente",
    creado: new Date().toISOString(),
    detalle: ""
  };
  await guardarTrabajo(env, t);
  return json({ ok: true, id: t.id });
}

/* ---------- El puente recoge ---------- */
async function tallerPendientes(url, env) {
  if (!env.PAGOS) return json({ error: "El servicio no tiene cola." }, 503);
  if (!claveOk(env, url.searchParams.get("clave"))) return json({ error: "Clave del taller incorrecta." }, 403);
  const maquina = url.searchParams.get("maquina");
  const todos = await leerTrabajos(env);
  const mios = todos.filter(t => t.estado === "pendiente" && (!maquina || t.maquina === maquina));
  return json({ trabajos: mios.reverse() });   // los más viejos primero: es una cola
}

/* ---------- El puente reporta ---------- */
async function tallerReportar(request, env) {
  if (!env.PAGOS) return json({ error: "El servicio no tiene cola." }, 503);
  let b = {};
  try { b = await request.json(); } catch { /* vacío */ }
  if (!claveOk(env, b.clave)) return json({ error: "Clave del taller incorrecta." }, 403);

  // Estado de la máquina, aunque no haya trabajo de por medio.
  if (b.impresora && b.maquina) {
    await env.PAGOS.put(`taller:maq:${b.maquina}`,
      JSON.stringify({ ...b.impresora, maquina: b.maquina, visto: new Date().toISOString() }),
      { expirationTtl: 60 * 60 * 24 });
  }

  if (b.id) {
    const raw = await env.PAGOS.get(`taller:trab:${b.id}`);
    if (!raw) return json({ error: "Ese trabajo ya no existe." }, 404);
    const t = JSON.parse(raw);
    const validos = ["pendiente", "enviando", "imprimiendo", "terminado", "error"];
    if (b.estado && validos.includes(b.estado)) t.estado = b.estado;
    if (b.detalle != null) t.detalle = String(b.detalle).slice(0, 300);
    t.actualizado = new Date().toISOString();
    await guardarTrabajo(env, t);
  }
  return json({ ok: true });
}

/* ---------- El panel consulta ---------- */
async function tallerTrabajos(url, env) {
  if (!env.PAGOS) return json({ error: "El servicio no tiene cola." }, 503);
  if (!claveOk(env, url.searchParams.get("clave"))) return json({ error: "Clave del taller incorrecta." }, 403);
  const trabajos = (await leerTrabajos(env)).slice(0, TRAB_MAX);
  const lista = await env.PAGOS.list({ prefix: "taller:maq:" });
  const maquinas = (await Promise.all(
    lista.keys.map(k => env.PAGOS.get(k.name).then(v => { try { return JSON.parse(v); } catch { return null; } }))
  )).filter(Boolean);
  return json({ trabajos, maquinas });
}

/* ==========================================================
   FERIA (milos3d.com/feria): cobrar sin filas
   - La pantalla del kiosco manda el monto DIRECTO a la terminal Point (Orders API, modo PDV):
     el cliente solo acerca su tarjeta y la pantalla se libera sola al aprobarse.
   - O el cliente paga con su celular escaneando un QR (liga de Checkout Pro).
   - Solo las pantallas con la llave del kiosco (secreto FERIA_CLAVE, se teclea una vez en
     el menú del equipo) pueden mandar cobros: nadie de fuera puede poner montos en la terminal.
   Terminal por omisión: variable MP_TERMINAL (wrangler.toml) o la que elija cada pantalla.
   ========================================================== */
const MAX_FERIA = 20000;

function feriaOk(request, env) {
  const k = request.headers.get("X-Feria-Clave") || "";
  return !!env.FERIA_CLAVE && igualesEnTiempoFijo(k, env.FERIA_CLAVE);
}
/* el panel ya abierto con 2 pasos (manda el token de GitHub que recibió) */
const panelAbierto = (request, env) => !!env.GH_TOKEN && igualesEnTiempoFijo(request.headers.get("X-Panel-Token") || "", env.GH_TOKEN);
const mpH = (env, extra) => ({ "Authorization": `Bearer ${env.MP_ACCESS_TOKEN}`, "Content-Type": "application/json", ...(extra || {}) });
const folioFeria = f => String(f || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 20);
const refFeria = folio => `feria-${folio}-${crypto.randomUUID().slice(0, 8)}`;

async function guardarFeria(env, ref, datos) {
  if (!env.PAGOS) return;
  try {
    const previo = JSON.parse((await env.PAGOS.get(`feria:${ref}`)) || "{}");
    const junto = { ...previo, ...datos };
    await env.PAGOS.put(`feria:${ref}`, JSON.stringify(junto), { expirationTtl: 60 * 60 * 24 * 120 });
    await pagadoPorMercadoPago(env, ref, junto);   // la caja (caja.js) la da por pagada sola
  } catch (e) { console.error("KV feria", e); }
}

function leerCobroFeria(b) {
  const folio = folioFeria(b?.folio);
  const total = Math.round((Number(b?.total) || 0) * 100) / 100;
  const titulo = String(b?.titulo || "Pedido feria").slice(0, 100);
  const errores = [];
  if (!folio) errores.push("falta el folio");
  if (!(total > 0) || total > MAX_FERIA) errores.push("monto inválido");
  return { folio, total, titulo, errores };
}

async function feriaTerminal(request, env) {
  const b = await request.json().catch(() => ({}));
  const c = leerCobroFeria(b);
  if (c.errores.length) return json({ error: c.errores.join(", ") }, 400);
  /* Solo la terminal de la feria (MP_TERMINAL, …8871). La …8714 es de Rocarosa y nunca se usa desde aquí. */
  const terminal = String(env.MP_TERMINAL || "").trim();
  if (!/^[A-Za-z0-9_]{6,80}$/.test(terminal)) return json({ error: "No hay terminal de la feria configurada." }, 400);
  const ref = refFeria(c.folio);
  const r = await fetch(`${MP}/v1/orders`, {
    method: "POST",
    headers: mpH(env, { "X-Idempotency-Key": crypto.randomUUID() }),
    body: JSON.stringify({
      type: "point", external_reference: ref, expiration_time: "PT10M",
      description: `MILO'S 3D feria ${c.folio}`.slice(0, 150),
      transactions: { payments: [{ amount: c.total.toFixed(2) }] },
      config: { point: { terminal_id: terminal, print_on_terminal: "seller_ticket" } }
    })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.id) {
    console.error("MP order", r.status, JSON.stringify(d).slice(0, 400));
    const ocupada = /already|queued|busy|pending/i.test(JSON.stringify(d));
    return json({ error: ocupada ? "La terminal tiene otro cobro pendiente. Cancélalo en la terminal e intenta de nuevo." : "La terminal no recibió el cobro. Revisa que esté encendida, con internet y en modo PDV." }, 502);
  }
  await guardarFeria(env, ref, { tipo: "terminal", folio: c.folio, total: c.total, titulo: c.titulo, orden: d.id, terminal, estado: "esperando", creado: new Date().toISOString() });
  return json({ orden: d.id, ref });
}

function estadoOrden(o) {
  const s = o?.status, det = o?.status_detail;
  if (s === "processed" && (det === "accredited" || !det)) return "pagado";
  if (s === "canceled") return "cancelado";
  if (s === "expired") return "expirado";
  if (s === "failed" || s === "refunded") return "fallido";
  if (s === "action_required") return "revisar";
  return "esperando";                       // created | at_terminal
}

async function feriaTerminalEstado(url, env) {
  const orden = String(url.searchParams.get("orden") || "");
  if (!/^ORD[A-Za-z0-9]{6,60}$/.test(orden)) return json({ error: "orden inválida" }, 400);
  const r = await fetch(`${MP}/v1/orders/${orden}`, { headers: mpH(env) });
  const o = await r.json().catch(() => ({}));
  if (!r.ok) return json({ estado: "esperando", nota: "sin respuesta de Mercado Pago" });
  const estado = estadoOrden(o);
  const pago = o?.transactions?.payments?.[0] || {};
  const salida = { estado, enTerminal: o.status === "at_terminal", metodo: pago?.payment_method?.type || null, operacion: String(pago?.reference_id || pago?.reference?.id || pago?.id || "") };
  if (estado !== "esperando" && o.external_reference) await guardarFeria(env, o.external_reference, { estado, ...salida, actualizado: new Date().toISOString() });
  return json(salida);
}

async function feriaTerminalCancelar(request, env) {
  const b = await request.json().catch(() => ({}));
  const orden = String(b?.orden || "");
  if (!/^ORD[A-Za-z0-9]{6,60}$/.test(orden)) return json({ error: "orden inválida" }, 400);
  const r = await fetch(`${MP}/v1/orders/${orden}/cancel`, {
    method: "POST", headers: mpH(env, { "X-Idempotency-Key": crypto.randomUUID(), "x-allow-cancelable-status": "at_terminal" })
  });
  return json({ ok: r.ok || r.status === 202, status: r.status });
}

async function feriaQr(request, env) {
  const b = await request.json().catch(() => ({}));
  const c = leerCobroFeria(b);
  if (c.errores.length) return json({ error: c.errores.join(", ") }, 400);
  const sitio = (env.SITIO || "https://www.milos3d.com").replace(/\/+$/, "");
  const ref = refFeria(c.folio);
  const r = await fetch(`${MP}/checkout/preferences`, {
    method: "POST", headers: mpH(env, { "X-Idempotency-Key": ref }),
    body: JSON.stringify({
      items: [{ title: `MILO'S 3D feria · ${c.titulo}`.slice(0, 120), quantity: 1, unit_price: c.total, currency_id: "MXN" }],
      external_reference: ref, statement_descriptor: "MILOS3D", binary_mode: true,
      back_urls: { success: `${sitio}/gracias.html?pago=exito&folio=${c.folio}`, pending: `${sitio}/gracias.html?pago=pendiente&folio=${c.folio}`, failure: `${sitio}/gracias.html?pago=error&folio=${c.folio}` },
      auto_return: "approved",
      notification_url: `${new URL(request.url).origin}/webhook`,
      metadata: { feria: ref },
      expires: true, expiration_date_to: new Date(Date.now() + 20 * 60000).toISOString()
    })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.init_point) { console.error("MP pref feria", r.status, JSON.stringify(d).slice(0, 300)); return json({ error: "No se pudo crear el cobro con QR." }, 502); }
  await guardarFeria(env, ref, { tipo: "qr", folio: c.folio, total: c.total, titulo: c.titulo, estado: "esperando", creado: new Date().toISOString() });
  return json({ url: d.init_point, ref });
}

async function feriaQrEstado(url, env) {
  const ref = String(url.searchParams.get("ref") || "");
  if (!/^feria-[A-Za-z0-9-]{3,40}$/.test(ref)) return json({ error: "ref inválida" }, 400);
  const r = await fetch(`${MP}/v1/payments/search?external_reference=${encodeURIComponent(ref)}&sort=date_created&criteria=desc`, { headers: mpH(env) });
  const d = await r.json().catch(() => ({}));
  const pagos = d?.results || [];
  const ok = pagos.find(p => p.status === "approved");
  const salida = ok ? { estado: "pagado", metodo: ok.payment_type_id, operacion: String(ok.id) }
    : pagos.some(p => p.status === "rejected") ? { estado: "rechazado" } : { estado: "esperando" };
  if (ok) await guardarFeria(env, ref, { ...salida, actualizado: new Date().toISOString() });
  return json(salida);
}

async function feriaTerminales(env) {
  const r = await fetch(`${MP}/terminals/v1/list?limit=50&offset=0`, { headers: mpH(env) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "Mercado Pago no dio la lista de terminales (¿ya está ligada a una sucursal y caja?)." }, 502);
  return json({ terminales: (d?.data?.terminals || []).map(t => ({ id: t.id, modo: t.operating_mode, caja: t.external_pos_id || t.pos_id })), omision: env.MP_TERMINAL || null });
}

async function feriaTerminalModo(request, env) {
  const b = await request.json().catch(() => ({}));
  const id = String(env.MP_TERMINAL || ""), modo = b?.modo === "STANDALONE" ? "STANDALONE" : "PDV";
  if (b?.terminal && b.terminal !== id) return json({ error: "Solo se puede cambiar la terminal de la feria." }, 403);
  if (!/^[A-Za-z0-9_]{6,80}$/.test(id)) return json({ error: "No hay terminal de la feria configurada." }, 400);
  const r = await fetch(`${MP}/terminals/v1/setup`, { method: "PATCH", headers: mpH(env), body: JSON.stringify({ terminals: [{ id, operating_mode: modo }] }) });
  const d = await r.json().catch(() => ({}));
  return json({ ok: r.ok, modo, detalle: r.ok ? "Reinicia la terminal para que tome el cambio." : JSON.stringify(d).slice(0, 200) }, r.ok ? 200 : 502);
}

async function feriaPagos(url, env) {
  if (!env.PAGOS) return json({ pagos: [] });
  const dia = String(url.searchParams.get("dia") || new Date().toISOString().slice(0, 10));
  const lista = await env.PAGOS.list({ prefix: "feria:" });
  const todos = (await Promise.all(lista.keys.map(k => env.PAGOS.get(k.name).then(v => { try { return { ref: k.name.slice(6), ...JSON.parse(v) }; } catch { return null; } }))))
    .filter(x => x && String(x.creado || "").slice(0, 10) === dia);
  return json({ pagos: todos.sort((a, b) => String(b.creado).localeCompare(String(a.creado))) });
}

async function feria(request, url, env) {
  if (!env.MP_ACCESS_TOKEN) return json({ error: "Mercado Pago no está configurado." }, 503);
  if (!feriaOk(request, env) && !panelAbierto(request, env)) return json({ error: "Esta pantalla no tiene la llave del kiosco." }, 401);
  const ruta = url.pathname.slice(7), m = request.method;
  if (ruta === "terminal" && m === "POST") return feriaTerminal(request, env);
  if (ruta === "terminal/estado" && m === "GET") return feriaTerminalEstado(url, env);
  if (ruta === "terminal/cancelar" && m === "POST") return feriaTerminalCancelar(request, env);
  if (ruta === "terminal/modo" && m === "POST") return feriaTerminalModo(request, env);
  if (ruta === "terminales" && m === "GET") return feriaTerminales(env);
  if (ruta === "qr" && m === "POST") return feriaQr(request, env);
  if (ruta === "qr/estado" && m === "GET") return feriaQrEstado(url, env);
  if (ruta === "pagos" && m === "GET") return feriaPagos(url, env);
  if (ruta === "probar" && m === "GET") return json({ ok: true });
  return json({ error: "no encontrado" }, 404);
}

/* ---------- Espejo del sitio (segunda dirección de la feria) ---------- */
function esArchivoDelSitio(p) {
  if (p === "/feria" || p === "/feria-datos" || p === "/admin") return true;
  // la app de la feria y el panel (la Caja) con lo que cargan; archivos sueltos de la raíz (products.json, logo…)
  const carpetas = ["/feria/", "/feria-datos/", "/admin/", "/icons/", "/img/", "/assets/", "/images/"];
  if (!(carpetas.some(c => p.startsWith(c)) || /^\/[\w.-]+\.(json|html|png|webp|jpg|svg|ico|webmanifest)$/i.test(p))) return false;
  return p.endsWith("/") || /\.[a-z0-9]{2,12}$/i.test(p);
}
async function espejo(url) {
  const r = await fetch("https://milos3d.com" + url.pathname + url.search, { redirect: "manual", cf: { cacheTtl: 30 } });
  const h = new Headers(r.headers);
  const loc = h.get("location");
  if (loc) h.set("location", loc.replace(/^https?:\/\/(www\.)?milos3d\.com/, url.origin));
  h.delete("content-security-policy");
  return new Response(r.body, { status: r.status, headers: h });
}

/* ---------- Router ---------- */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cabeceras = cors(request, env);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cabeceras });

    try {
      if (url.pathname === "/webhook" && request.method === "POST") return await webhook(request, env);

      if (url.pathname === "/salud") {
        return json({
          ok: true, servicio: "MILO'S 3D pagos",
          mercadopago: !!env.MP_ACCESS_TOKEN,
          webhookFirmado: !!env.MP_WEBHOOK_SECRET,
          historial: !!env.PAGOS,
          panel: !!env.GH_TOKEN,
          taller: !!(env.TALLER_CLAVE && env.PAGOS),
          feria: !!env.FERIA_CLAVE, terminal: env.MP_TERMINAL || null, caja: !!env.CAJA,
          ...estado2FA(env)
        }, 200, cabeceras);
      }

      if (url.pathname.startsWith("/celu/")) {
        const r = await celu(request, url, env, { feria: feriaOk(request, env) });
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname === "/registros") {
        const r = await registros(request, url, env, { panel: panelAbierto(request, env) });
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname.startsWith("/caja/")) {
        const r = await caja(request, url, env, { feria: feriaOk(request, env), panel: panelAbierto(request, env) });
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      // Segunda dirección de la app de la feria (por si una red no deja pasar milos3d.com):
      // la misma app servida desde aquí. Las rutas de cobro /feria/<ruta> no terminan en "/" ni llevan extensión.
      if (request.method === "GET" && esArchivoDelSitio(url.pathname)) return await espejo(url);

      if (url.pathname.startsWith("/feria/")) {
        const r = await feria(request, url, env);
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname === "/ventas" && request.method === "GET") {
        const r = await ventas(url, env);
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname.startsWith("/ia/") || url.pathname.startsWith("/taller/laminar/")) {
        const r = url.pathname.startsWith("/ia/") ? await ia(request, url, env) : await casaLaminador(request, url, env);
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname.startsWith("/taller/")) {
        const ruta = url.pathname.slice(8);
        let r = null;
        if (ruta === "encolar" && request.method === "POST") r = await tallerEncolar(request, env);
        else if (ruta === "pendientes" && request.method === "GET") r = await tallerPendientes(url, env);
        else if (ruta === "reportar" && request.method === "POST") r = await tallerReportar(request, env);
        else if (ruta === "trabajos" && request.method === "GET") r = await tallerTrabajos(url, env);
        if (r) return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname === "/panel/token" && request.method === "POST") {
        const r = await tokenDelPanel(request, env);
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname === "/tienda/existencias" && request.method === "GET") {
        const r = await existenciasPublicas(url, env);
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname === "/preferencia" && request.method === "POST") {
        const r = await crearPreferencia(request, env);
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      if (url.pathname === "/estado" && request.method === "GET") {
        const r = await consultarEstado(url, env);
        return new Response(r.body, { status: r.status, headers: { ...Object.fromEntries(r.headers), ...cabeceras } });
      }

      /* Lee la ficha técnica de un modelo de MakerWorld (el navegador no puede
         hacerlo directo por CORS). Sólo lectura, sin credenciales. */
      if (url.pathname.startsWith("/mw/design/") && request.method === "GET") {
        const id = url.pathname.split("/").pop();
        if (!/^\d{1,12}$/.test(id)) return json({ error: "id inválido" }, 400, cabeceras);
        const r = await fetch(`https://makerworld.com/api/v1/design-service/design/${id}`, {
          headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" }
        });
        if (!r.ok) return json({ error: "MakerWorld respondió " + r.status }, 502, cabeceras);
        return new Response(r.body, {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600", ...cabeceras }
        });
      }

      /* Proxy de imágenes, restringido al CDN de MakerWorld. */
      if (url.pathname === "/mw/imagen" && request.method === "GET") {
        const u = url.searchParams.get("url") || "";
        if (!/^https:\/\/makerworld\.bblmw\.com\//.test(u)) return json({ error: "sólo imágenes de MakerWorld" }, 400, cabeceras);
        const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (!r.ok) return json({ error: "imagen no disponible" }, 502, cabeceras);
        return new Response(r.body, {
          status: 200,
          headers: {
            "Content-Type": r.headers.get("Content-Type") || "image/jpeg",
            "Cache-Control": "public, max-age=86400",
            ...cabeceras
          }
        });
      }

      return json({ error: "no encontrado" }, 404, cabeceras);
    } catch (e) {
      console.error(e);
      return json({ error: "error interno" }, 500, cabeceras);
    }
  }
};
