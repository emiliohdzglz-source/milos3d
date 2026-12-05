import{P as e,n as t,r as n}from"./kiosco-n2HeDSkm.js";var r=e(n(),1),i=`524427831563`;function a(){let e=new Date,t=(Number(localStorage.getItem(`feria-folio`)||`0`)+1)%1e3;return localStorage.setItem(`feria-folio`,String(t)),`${String(e.getDate()).padStart(2,`0`)}-${String(t).padStart(3,`0`)}`}function o(e){let t=(0,r.default)(0,`M`);return t.addData(e,`Byte`),t.make(),t.createSvgTag({cellSize:4,margin:2,scalable:!0})}function s(e){let n=a(),r=JSON.parse(localStorage.getItem(`feria-pedidos`)||`[]`);r.push({folio:n,fecha:new Date().toISOString(),...e}),localStorage.setItem(`feria-pedidos`,JSON.stringify(r.slice(-300)));let s=`Hola MILO'S 3D, mi pedido de la feria (folio ${n}): ${e.titulo}\n${e.lineas.join(`
`)}\nPrecio: ${e.precio} MXN\n${e.estado}`,c=document.createElement(`div`);c.className=`p-capa`,c.innerHTML=`<div class="p-caja" role="dialog" aria-modal="true" aria-label="Tu pedido">
    <div class="p-arriba">
      <div><small>Tu folio</small><b class="p-folio">${n}</b></div>
      <strong class="p-precio">${e.precio}<em>MXN</em></strong>
    </div>
    <p class="p-titulo">${e.titulo}</p>
    <p class="p-estado ${e.bajoPedido?`pedido`:`listo`}">${e.estado}</p>
    <ol class="p-lineas">${e.lineas.map(e=>`<li>${e}</li>`).join(``)}</ol>
    <div class="p-pasos">
      <div class="p-paso"><i>1</i><span><b>Toca «Voy a pagar».</b> Tu pedido queda apartado en esta pantalla mientras pagas con tarjeta en la terminal o en efectivo.</span></div>
      <div class="p-paso p-qr"><div class="p-codigo">${o(`https://wa.me/${i}?text=${encodeURIComponent(s)}`)}</div>
        <span><b>¿Lo quieres en tu celular?</b> Escanea el código con la cámara y mándanos el pedido por WhatsApp.</span></div>
    </div>
    <button class="p-pagar">Voy a pagar</button>
    <button class="p-listo">Ahora no</button>
  </div>`,document.body.appendChild(c);let l=()=>{c.remove(),removeEventListener(`keydown`,u)},u=e=>{e.key===`Escape`&&l()};return addEventListener(`keydown`,u),c.addEventListener(`click`,e=>{(e.target===c||e.target.closest(`.p-listo`))&&l()}),c.querySelector(`.p-pagar`).addEventListener(`click`,()=>{l(),t({folio:n,precio:e.precio,titulo:e.titulo,lineas:e.lineas,bajoPedido:e.bajoPedido})}),c.querySelector(`.p-pagar`).focus(),n}export{s as t};