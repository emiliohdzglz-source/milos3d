import{A as e,c as t,l as n,p as r,s as i,t as a,v as o}from"./kiosco-D43fZI20.js";/* empty css                 */import{c as s}from"./estudio-Bkm1z5kd.js";import{c,s as l}from"./datos-Cm6pYKoq.js";import{t as u}from"./pedido-C9NfOSp7.js";a({volverSolo:!0}),r();var d=`/feria/`,f=s(),p=e=>e.startsWith(`/`)?e:`/feria-datos/videos/`+encodeURIComponent(e),m=e=>document.querySelector(e),h=[`Todo`,`Navidad`,`Llaveros`,`Clickers`,`Escuela`,`Casa`,`Juegos`,`Otro`],g={Navidad:`Navidad`,Llaveros:`Llaveros`,Clickers:`Clickers`,Escuela:`Escuela`,Casa:`Casa`,Juegos:`Juegos`,Otro:`Otros`,Todo:`Todo`};async function _(){let e=await i(`catalogo.json`,n);return{...e,productos:e.productos.filter(e=>!e.oculto)}}var v=e=>e==null?null:`$`+e.toLocaleString(`es-MX`),y=(e=``)=>e.replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e]),b={Llaveros:`<circle cx="24" cy="14" r="7" fill="none" stroke="currentColor" stroke-width="3"/><path d="M24 21v6" stroke="currentColor" stroke-width="3"/><rect x="14" y="27" width="20" height="14" rx="5" fill="currentColor"/>`,"Llavero NFC":`<rect x="12" y="10" width="24" height="30" rx="6" fill="none" stroke="currentColor" stroke-width="3"/><path d="M20 20c3 3 3 7 0 10M25 17c5 5 5 11 0 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`,Juegos:`<circle cx="24" cy="18" r="8" fill="currentColor"/><rect x="14" y="27" width="20" height="13" rx="5" fill="currentColor"/><circle cx="16" cy="11" r="4" fill="currentColor"/><circle cx="32" cy="11" r="4" fill="currentColor"/>`,Escuela:`<path d="M24 8l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill="currentColor"/>`,Navidad:`<circle cx="24" cy="27" r="13" fill="currentColor"/><rect x="20" y="8" width="8" height="6" rx="2" fill="currentColor"/>`,"Bola clicker":`<circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" stroke-width="3"/><rect x="18" y="18" width="12" height="12" rx="3" fill="currentColor"/>`,Clickers:`<rect x="6" y="18" width="11" height="13" rx="3" fill="currentColor"/><rect x="18.5" y="18" width="11" height="13" rx="3" fill="currentColor"/><rect x="31" y="18" width="11" height="13" rx="3" fill="currentColor"/>`,Otro:`<rect x="10" y="14" width="28" height="22" rx="5" fill="currentColor"/><path d="M24 14v22M10 22h28" stroke="#0000" />`},x=e=>`<svg viewBox="0 0 48 48" aria-hidden="true">${b[e]??b.Otro}</svg>`,S=`Todo`,C=!1,w={fecha:null,productos:[]},T=e=>e.hay==null||e.hay>0;function E(e){return e.hay==null?`<span class="c-estado neutro">En el stand · pregunta si hay</span>`:e.hay>0?`<span class="c-estado hay">Hay ${e.hay} · te lo llevas hoy</span>`:`<span class="c-estado pedido">Bajo pedido · ~${e.horas??24} h</span>`}function D(){let e=new Set(w.productos.map(e=>e.categoria));m(`#filtros`).innerHTML=h.filter(t=>t===`Todo`||e.has(t)).map(e=>`<button class="c-filtro ${e===S?`activo`:``}" data-filtro="${e}">${g[e]??e}</button>`).join(``)+`<button class="c-filtro c-solo ${C?`activo`:``}" data-solo="1" aria-pressed="${C}"><i></i>Solo lo que hay</button>`}function O(){let e=w.productos.filter(e=>S===`Todo`||e.categoria===S).filter(e=>!C||T(e)).sort((e,t)=>Number(T(t))-Number(T(e)));w.productos.length?e.length?m(`#rejilla`).innerHTML=e.map(e=>`
    <article class="c-tarjeta vidrio ${T(e)?`hay`:`pedido`}" data-id="${y(e.id)}" tabindex="0">
      <div class="c-foto">${e.video&&!f?`<video src="${y(p(e.video))}" ${e.foto?`poster="${y(t(e.foto))}"`:``} autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video>`:e.foto?`<img src="${y(t(e.foto))}" alt="" loading="lazy">`:x(e.categoria)}</div>
      <div class="c-info">
        <small>${y(g[e.categoria]??e.categoria)}</small>
        <b>${y(e.nombre)}</b>
        ${e.variante?`<span class="c-var">${y(e.variante)}</span>`:``}
        ${e.notas?`<span class="c-var">${y(e.notas)}</span>`:``}
        ${E(e)}
        <div class="c-pie"><strong>${v(e.precio)??`<em>Pregunta el precio</em>`}</strong>
          ${e.enlace?`<a class="c-quiero" href="${d}${y(e.enlace)}">Diséñalo</a>`:`<button class="c-quiero" data-quiero="${y(e.id)}">Lo quiero</button>`}</div>
      </div>
    </article>`).join(``):m(`#rejilla`).innerHTML=`<div class="c-vacio vidrio"><b>Nada con ese filtro por ahora</b><span>Prueba con «Todo».</span></div>`:m(`#rejilla`).innerHTML=`<div class="c-vacio vidrio"><b>Estamos acomodando el catálogo del stand</b>
      <span>Mientras, arma tu clicker con nombre o pregúntanos por lo que ves en las mesas.</span></div>`}function k(e){m(`#destacados`).innerHTML=`
    <a class="c-grande vidrio clicker" href="${d}armar/">
      <span class="c-chispa">Nuevo</span>
      <b>Arma tu clicker con nombre</b>
      <span>Elige colores, letras y símbolos y gíralo en 3D. Precio al momento.</span>
      <span class="c-estado hay">${e} bases listas hoy</span>
      <i class="c-ir">Armar →</i>
    </a>
    <a class="c-grande vidrio llavero" href="${d}disenar/?producto=llavero">
      <span class="c-chispa">Nuevo</span>
      <b>Llavero de cordón con tu nombre</b>
      <span>Escoge letras, charms y el color del cordón, y míralo armado en 3D.</span>
      <i class="c-ir">Diseñar →</i>
    </a>
    <a class="c-grande vidrio sueter" href="${d}disenar/?producto=sueter">
      <span class="c-chispa">Navidad</span>
      <b>Suéter navideño con nombre</b>
      <span>El adorno para el árbol con el nombre que quieras.</span>
      <i class="c-ir">Diseñar →</i>
    </a>
    <a class="c-grande vidrio logo3d" href="${d}logo/">
      <span class="c-chispa">Nuevo</span>
      <b>Tu logo en 3D</b>
      <span>Tómale foto a tu logo o dibujo y míralo convertido en llavero o figura.</span>
      <i class="c-ir">Probar →</i>
    </a>`}var A=null;addEventListener(`pointermove`,t=>{let n=t.target.closest(`.c-tarjeta, .c-grande`);if(n!==A&&(A?.style.removeProperty(`--rx`),A?.style.removeProperty(`--ry`),n&&t.pointerType===`mouse`&&e(.25),A=n),!n)return;let r=n.getBoundingClientRect();n.style.setProperty(`--ry`,(((t.clientX-r.left)/r.width-.5)*10).toFixed(2)+`deg`),n.style.setProperty(`--rx`,(((t.clientY-r.top)/r.height-.5)*-10).toFixed(2)+`deg`),n.style.setProperty(`--mx`,((t.clientX-r.left)/r.width*100).toFixed(1)+`%`),n.style.setProperty(`--my`,((t.clientY-r.top)/r.height*100).toFixed(1)+`%`)},{passive:!0}),addEventListener(`click`,t=>{let n=t.target.closest(`button, [data-pronto], .c-tarjeta`);if(!n)return;let r=n.dataset;if(r.filtro)S=r.filtro,e(.5),D(),O();else if(r.solo)C=!C,e(.5),D(),O();else if(r.quiero){let e=w.productos.find(e=>e.id===r.quiero);o(),u({titulo:e.nombre+(e.variante?` · ${e.variante}`:``),lineas:[`1. ${e.nombre}${e.variante?` — `+e.variante:``}`],precio:v(e.precio)??`Precio en caja`,estado:e.hay==null?`Pregunta en el stand si hay hoy`:e.hay>0?`Hay en el stand · te lo llevas hoy`:`Bajo pedido · ~${e.horas??24} h`,bajoPedido:e.hay!=null&&e.hay<=0})}else r.pronto?(e(.6),n.classList.remove(`brinca`),n.offsetWidth,n.classList.add(`brinca`)):n.classList.contains(`c-tarjeta`)&&(e(.4),n.classList.remove(`brinca`),n.offsetWidth,n.classList.add(`brinca`))}),(async()=>{let[e,t]=await Promise.all([_(),c()]);w=e;let n=Object.values(t.bases).reduce((e,t)=>e+l.reduce((e,n)=>e+(t[n]??0),0),0),r=e.fecha??t.fecha;m(`#c-fecha`).textContent=r?`Existencias del ${new Date(r+`T12:00`).toLocaleDateString(`es-MX`,{day:`numeric`,month:`long`})}`:``,k(n),D(),O()})(),`serviceWorker`in navigator&&addEventListener(`load`,()=>navigator.serviceWorker.register(d+`sw.js`,{scope:d}).catch(()=>{}));