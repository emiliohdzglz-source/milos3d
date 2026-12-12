import{H as e,f as t,i as n,n as r,o as i,p as a}from"./kiosco-CGi9ZYf5.js";var o=e(i(),1),s=`524427831563`;function c(){let e=new Date,t=(Number(localStorage.getItem(`feria-folio`)||`0`)+1)%1e3;return localStorage.setItem(`feria-folio`,String(t)),`${String(e.getDate()).padStart(2,`0`)}-${String(t).padStart(3,`0`)}`}function l(e){let t=(0,o.default)(0,`M`);return t.addData(e,`Byte`),t.make(),t.createSvgTag({cellSize:4,margin:2,scalable:!0})}function u(e){if(a())return t(e);let i=c(),o=n(i),u=JSON.parse(localStorage.getItem(`feria-pedidos`)||`[]`);u.push({folio:i,id:o,fecha:new Date().toISOString(),...e}),localStorage.setItem(`feria-pedidos`,JSON.stringify(u.slice(-300)));let d=`Hola MILO'S 3D, mi pedido de la feria (folio ${i}): ${e.titulo}\n${e.lineas.join(`
`)}\nPrecio: ${e.precio} MXN\n${e.estado}`,f=document.createElement(`div`);f.className=`p-capa`,f.innerHTML=`<div class="p-caja" role="dialog" aria-modal="true" aria-label="Tu pedido">
    <div class="p-arriba">
      <div><small>Tu folio</small><b class="p-folio">${i}</b></div>
      <strong class="p-precio">${e.precio}<em>MXN</em></strong>
    </div>
    <p class="p-titulo">${e.titulo}</p>
    <p class="p-estado ${e.bajoPedido?`pedido`:`listo`}">${e.estado}</p>
    <ol class="p-lineas">${e.lineas.map(e=>`<li>${e}</li>`).join(``)}</ol>
    <div class="p-pasos">
      <div class="p-paso"><i>1</i><span><b>Toca «Voy a pagar».</b> Tu pedido queda apartado en esta pantalla mientras pagas con tarjeta en la terminal o en efectivo.</span></div>
      <div class="p-paso p-qr"><div class="p-codigo">${l(`https://wa.me/${s}?text=${encodeURIComponent(d)}`)}</div>
        <span><b>¿Lo quieres en tu celular?</b> Escanea el código con la cámara y mándanos el pedido por WhatsApp.</span></div>
    </div>
    <button class="p-pagar">Voy a pagar</button>
    <button class="p-listo">Ahora no</button>
  </div>`,document.body.appendChild(f);let p=()=>{f.remove(),removeEventListener(`keydown`,m)},m=e=>{e.key===`Escape`&&p()};return addEventListener(`keydown`,m),f.addEventListener(`click`,e=>{(e.target===f||e.target.closest(`.p-listo`))&&p()}),f.querySelector(`.p-pagar`).addEventListener(`click`,()=>{p(),r({folio:i,id:o,precio:e.precio,titulo:e.titulo,lineas:e.lineas,bajoPedido:e.bajoPedido,items:e.items??[],pantalla:e.pantalla??location.pathname.split(`/`).filter(Boolean).pop()??`feria`})}),f.querySelector(`.p-pagar`).focus(),i}export{u as t};