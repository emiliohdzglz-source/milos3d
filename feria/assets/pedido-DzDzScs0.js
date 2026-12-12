import{B as e,i as t,n,o as r}from"./kiosco-3ozjoFBO.js";var i=e(r(),1),a=`524427831563`;function o(){let e=new Date,t=(Number(localStorage.getItem(`feria-folio`)||`0`)+1)%1e3;return localStorage.setItem(`feria-folio`,String(t)),`${String(e.getDate()).padStart(2,`0`)}-${String(t).padStart(3,`0`)}`}function s(e){let t=(0,i.default)(0,`M`);return t.addData(e,`Byte`),t.make(),t.createSvgTag({cellSize:4,margin:2,scalable:!0})}function c(e){let r=o(),i=t(r),c=JSON.parse(localStorage.getItem(`feria-pedidos`)||`[]`);c.push({folio:r,id:i,fecha:new Date().toISOString(),...e}),localStorage.setItem(`feria-pedidos`,JSON.stringify(c.slice(-300)));let l=`Hola MILO'S 3D, mi pedido de la feria (folio ${r}): ${e.titulo}\n${e.lineas.join(`
`)}\nPrecio: ${e.precio} MXN\n${e.estado}`,u=document.createElement(`div`);u.className=`p-capa`,u.innerHTML=`<div class="p-caja" role="dialog" aria-modal="true" aria-label="Tu pedido">
    <div class="p-arriba">
      <div><small>Tu folio</small><b class="p-folio">${r}</b></div>
      <strong class="p-precio">${e.precio}<em>MXN</em></strong>
    </div>
    <p class="p-titulo">${e.titulo}</p>
    <p class="p-estado ${e.bajoPedido?`pedido`:`listo`}">${e.estado}</p>
    <ol class="p-lineas">${e.lineas.map(e=>`<li>${e}</li>`).join(``)}</ol>
    <div class="p-pasos">
      <div class="p-paso"><i>1</i><span><b>Toca «Voy a pagar».</b> Tu pedido queda apartado en esta pantalla mientras pagas con tarjeta en la terminal o en efectivo.</span></div>
      <div class="p-paso p-qr"><div class="p-codigo">${s(`https://wa.me/${a}?text=${encodeURIComponent(l)}`)}</div>
        <span><b>¿Lo quieres en tu celular?</b> Escanea el código con la cámara y mándanos el pedido por WhatsApp.</span></div>
    </div>
    <button class="p-pagar">Voy a pagar</button>
    <button class="p-listo">Ahora no</button>
  </div>`,document.body.appendChild(u);let d=()=>{u.remove(),removeEventListener(`keydown`,f)},f=e=>{e.key===`Escape`&&d()};return addEventListener(`keydown`,f),u.addEventListener(`click`,e=>{(e.target===u||e.target.closest(`.p-listo`))&&d()}),u.querySelector(`.p-pagar`).addEventListener(`click`,()=>{d(),n({folio:r,id:i,precio:e.precio,titulo:e.titulo,lineas:e.lineas,bajoPedido:e.bajoPedido,items:e.items??[],pantalla:e.pantalla??location.pathname.split(`/`).filter(Boolean).pop()??`feria`})}),u.querySelector(`.p-pagar`).focus(),r}export{c as t};