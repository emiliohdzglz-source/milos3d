/* ==========================================================
   «Mándala desde tu celular» — la pantalla de la feria muestra un QR;
   el cliente lo escanea, escoge la foto de su galería/WhatsApp y le
   llega a la pantalla en segundos. Vive en D1 (tabla celu), 15 min.
     POST /celu/nueva           (pantalla, X-Feria-Clave) → { codigo }
     GET  /celu/<codigo>        página para el celular del cliente
     POST /celu/<codigo>        el celular sube la foto (JPEG ya reducido)
     GET  /celu/<codigo>/foto   (pantalla) 204 = aún no; 200 = la foto (y se borra)
   ========================================================== */
const VIDA_MS = 15 * 60_000;
const MAX_BYTES = 1_900_000;   // D1 guarda hasta ~2 MB por valor; el celular reduce la foto antes
const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
const codigoOk = c => /^[a-z2-9]{10}$/.test(c);

let tablaLista = false;
async function tabla(env) {
  if (tablaLista) return;
  await env.CAJA.prepare(`CREATE TABLE IF NOT EXISTS celu (codigo TEXT PRIMARY KEY, creado INTEGER NOT NULL, tipo TEXT, foto BLOB)`).run();
  tablaLista = true;
}
const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

export async function celu(request, url, env, { feria }) {
  if (!env.CAJA) return j({ error: "Falta la base de datos" }, 500);
  await tabla(env);
  const partes = url.pathname.split("/").filter(Boolean);   // ["celu", codigo, "foto"?]
  const m = request.method;

  if (partes[1] === "nueva" && m === "POST") {
    if (!feria) return j({ error: "Falta la llave de la feria" }, 401);
    const codigo = [...crypto.getRandomValues(new Uint8Array(10))].map(x => ABC[x % ABC.length]).join("");
    const ahora = Date.now();
    await env.CAJA.batch([
      env.CAJA.prepare("DELETE FROM celu WHERE creado < ?").bind(ahora - VIDA_MS),
      env.CAJA.prepare("INSERT INTO celu (codigo, creado) VALUES (?, ?)").bind(codigo, ahora),
    ]);
    return j({ codigo, url: `${url.origin}/celu/${codigo}`, vence: ahora + VIDA_MS });
  }

  const codigo = partes[1] || "";
  if (!codigoOk(codigo)) return j({ error: "Código inválido" }, 400);
  const fila = await env.CAJA.prepare("SELECT creado, tipo, length(foto) AS n FROM celu WHERE codigo = ?").bind(codigo).first();
  const vivo = fila && Date.now() - fila.creado < VIDA_MS;

  if (partes[2] === "foto" && m === "GET") {
    if (!feria) return j({ error: "Falta la llave de la feria" }, 401);
    if (!vivo) return j({ error: "Venció" }, 410);
    if (!fila.n) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    const f = await env.CAJA.prepare("SELECT foto, tipo FROM celu WHERE codigo = ?").bind(codigo).first();
    await env.CAJA.prepare("DELETE FROM celu WHERE codigo = ?").bind(codigo).run();
    return new Response(new Uint8Array(f.foto), { headers: { "Content-Type": f.tipo || "image/jpeg", "Cache-Control": "no-store" } });
  }

  if (!partes[2] && m === "POST") {
    if (!vivo) return j({ error: "Este código ya venció. Escanea el de la pantalla otra vez." }, 410);
    const tipo = (request.headers.get("Content-Type") || "").split(";")[0];
    if (!/^image\/(jpeg|png|webp)$/.test(tipo)) return j({ error: "Manda una foto (JPG o PNG)." }, 415);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return j({ error: "La foto llegó vacía." }, 400);
    if (buf.byteLength > MAX_BYTES) return j({ error: "La foto es muy pesada." }, 413);
    await env.CAJA.prepare("UPDATE celu SET foto = ?, tipo = ? WHERE codigo = ?").bind(buf, tipo, codigo).run();
    return j({ ok: true });
  }

  if (!partes[2] && m === "GET") return pagina(codigo, vivo);
  return j({ error: "Ruta no encontrada" }, 404);
}

function pagina(codigo, vivo) {
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex">
<title>Manda tu foto · MILO'S 3D</title><meta name="theme-color" content="#0b0d12">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100dvh;font-family:system-ui,-apple-system,sans-serif;background:radial-gradient(120% 80% at 50% 0,#1d2340,#0b0d12);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px 22px;text-align:center;gap:18px}
img.logo{width:120px;height:auto}h1{font-size:28px;margin:0;line-height:1.15}p{margin:0;color:rgba(255,255,255,.75);font-size:17px;line-height:1.4;max-width:340px}
label.boton,button{display:flex;align-items:center;justify-content:center;gap:10px;width:min(340px,100%);height:64px;border-radius:999px;border:0;background:#ffd66b;color:#0b0d12;font:700 20px system-ui,sans-serif;cursor:pointer}
label.sec{background:rgba(255,255,255,.12);color:#fff;height:56px;font-size:17px}
#vista{max-width:min(320px,90vw);max-height:40dvh;border-radius:20px;display:none;box-shadow:0 20px 50px rgba(0,0,0,.5)}
.estado{font-weight:700;font-size:20px}.ok{color:#8ef0b0}.mal{color:#ffb4b4}
.barra{width:min(320px,90vw);height:10px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden;display:none}.barra i{display:block;height:100%;width:0;background:#ffd66b;transition:width .2s}
</style></head><body>
<img class="logo" src="/img/logo.webp" alt="MILO'S 3D">
${vivo ? `<h1>Manda tu foto a la pantalla</h1>
<p id="txt">Escoge la foto de tu logo o dibujo. Aparece en la pantalla del stand en segundos.</p>
<img id="vista" alt="">
<div class="barra" id="barra"><i></i></div>
<div class="estado" id="estado"></div>
<label class="boton" id="b1"><input type="file" accept="image/*" hidden id="f">📷 Escoger foto</label>
<label class="boton sec" id="b2"><input type="file" accept="image/*" capture="environment" hidden id="f2">Tomar foto ahora</label>
<script>
const $=s=>document.querySelector(s);
async function reducir(file){
  const url=URL.createObjectURL(file);
  const img=await new Promise((ok,mal)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>mal(new Error('No pude abrir esa foto'));i.src=url;});
  let lado=1600,q=.86,blob;
  for(let k=0;k<5;k++){
    const e=Math.min(1,lado/Math.max(img.naturalWidth,img.naturalHeight));
    const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*e);c.height=Math.round(img.naturalHeight*e);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
    blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',q));
    if(blob&&blob.size<1800000)break;lado*=.75;q-=.08;
  }
  URL.revokeObjectURL(url);return blob;
}
async function mandar(file){
  if(!file)return;
  const est=$('#estado');est.className='estado';est.textContent='Preparando…';
  $('#barra').style.display='block';$('#barra i').style.width='15%';
  try{
    const blob=await reducir(file);
    $('#vista').src=URL.createObjectURL(blob);$('#vista').style.display='block';
    est.textContent='Mandando a la pantalla…';$('#barra i').style.width='55%';
    const r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:blob});
    const d=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(d.error||'No se pudo mandar');
    $('#barra i').style.width='100%';
    est.className='estado ok';est.textContent='✓ ¡Listo! Mira la pantalla del stand';
    $('#txt').textContent='Ya puedes guardar tu celular. Si quieres otra foto, escanea el código de la pantalla de nuevo.';
    $('#b1').style.display=$('#b2').style.display='none';
  }catch(e){est.className='estado mal';est.textContent=e.message;$('#barra').style.display='none';}
}
$('#f').onchange=e=>mandar(e.target.files[0]);$('#f2').onchange=e=>mandar(e.target.files[0]);
</script>` : `<h1>Este código ya venció</h1><p>Escanea otra vez el código que aparece en la pantalla del stand.</p>`}
</body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
