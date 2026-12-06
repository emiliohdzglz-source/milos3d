# 🤖 MILO'S 3D — Guía de la tienda

## 📱 El panel: milos3d.com/admin/

Ahí se dan de alta productos, se calculan precios y se hacen cotizaciones.
Funciona desde el celular y **no necesita computadora**.

### Instalarlo en el celular (una sola vez)

1. Abre **milos3d.com/admin/** en Safari (iPhone) o Chrome (Android).
2. Toca **Compartir** → **Agregar a pantalla de inicio**.
3. Queda como una app con el logo de Milo's.
4. La primera vez que entras, **eliges tu nombre de la lista** y creas tu contraseña.

## 👥 Quién puede ser administrador

El panel es de **tres personas y nada más: Ale, Emilio papá y Milo.** No hay pantalla
de "dar de alta un usuario nuevo" y no la va a haber por accidente:

- Al entrar la primera vez no se escribe un nombre: se **elige de una lista** de
  esos tres. Cualquier otro nombre no existe para el panel.
- El servicio (el Worker de pagos) tiene la misma lista **en su código**. Sólo a
  esos tres les entrega el token de GitHub, que es lo único que puede publicar en
  milos3d.com. A cualquier otro nombre le contesta *"no está en la lista"* sin
  siquiera revisar su código.
- Poner un código de 2 pasos nuevo en Cloudflare **no alcanza**: si el nombre no
  está en la lista, el servicio lo ignora y lo reporta como *código ignorado* en
  **Ajustes → Verificación de 2 pasos → Revisar**. Si ahí aparece un nombre que
  nadie puso, es una alerta.

**Para agregar o quitar a alguien** hay que editar el código (`ADMINS` en
`pagos/worker.js` y en `admin/admin.js`), subirlo a GitHub y volver a publicar el
servicio. Es a propósito: no se puede hacer desde el celular ni desde el panel, y
el cambio queda firmado en el historial del repositorio.

### El token es de cada aparato, no de la cuenta

Esto sorprende y conviene tenerlo claro: **el token no viaja.** Vive cifrado
dentro del aparato donde se pegó. Si lo conectaste en tu iPhone, la MacBook de
Ale no lo tiene — ella verá *"conecta el sitio"* y el panel le pedirá el token
otra vez. No está fallando: así está hecho.

Hay dos formas de resolverlo, y son distintas:

1. **Pegar el token en cada aparato.** Simple, pero hay una copia del token en
   cada uno, y GitHub sólo te enseña el token **una vez**: si ya cerraste esa
   pantalla, no se recupera — hay que generar uno nuevo y borrar el viejo.
2. **Prender la verificación de 2 pasos** (`pagos/README.md`). El token deja de
   estar en los celulares: vive en el servicio y cada quien lo recibe con su
   código de 6 dígitos, desde cualquier aparato, sin volver a pegar nada. Es la
   buena si van a ser tres personas.

> **Ojo con Safari:** si abres el panel como página normal y no lo usas en una
> semana, Safari borra solo lo que el sitio guardó — incluida la bóveda, y con
> ella el token. Para que no pase, agrégalo a la pantalla de inicio (iPhone) o
> al Dock (Mac) y ábrelo desde ahí.

> Lo único que esto no puede impedir es que alguien **con el token de GitHub en la
> mano** lo pegue a mano en otro celular. Ese token es la llave maestra: no se
> comparte, y si se pierde un celular se borra en github.com → *Settings →
> Developer settings → Personal access tokens*.

## 🔐 Cómo se entra al panel

### Tu contraseña (obligatoria)

La primera vez, cada quien crea su contraseña en su celular. **No es una pantalla
de adorno:** con esa contraseña se cifra el token de GitHub, que es lo único que
puede publicar en el sitio. Si alguien agarra el celular y no la sabe, el token
es un montón de letras ilegibles — no hay forma de brincarla editando la página.

> La contraseña **no se guarda en ningún lado**. Ni en el celular, ni en el sitio,
> ni yo la puedo ver. Si se te olvida, no se recupera: hay que empezar de nuevo en
> ese celular. Tus productos y el sitio no se pierden, viven en milos3d.com.

Pide mínimo 8 caracteres y te muestra qué tan fuerte va. Rechaza las obvias
(*milos*, *123456*, *password*).

### Face ID o huella (recomendado)

Después de crear tu contraseña te pregunta si quieres entrar con Face ID o huella.
También lo prendes en **Ajustes → Seguridad**.

**Sólo se activa si tu navegador lo permite de verdad** — o sea, si puede sacar
una llave del propio sensor. Safari en iPhone (iOS 18 o más nuevo) y Chrome
actualizado en Android sí pueden. Si el tuyo no puede, el panel te lo dice y **no**
lo activa: una huella que no protege nada es peor que no tenerla, porque te hace
sentir seguro sin serlo.

Tu contraseña siempre sigue funcionando como respaldo.

### Verificación de 2 pasos (opcional, la más fuerte)

Un código de 6 dígitos de tu app autenticadora, además de la contraseña.

**Esto necesita el servicio de pagos publicado**, y no es un capricho: un código
que revise el propio navegador se brinca en dos minutos editando la página. Para
que sea un segundo factor de verdad tiene que validarlo un servidor. Con esto
prendido, **el token ni siquiera vive en los celulares**: lo guarda el servicio y
sólo lo suelta cuando escribes el código correcto.

Los pasos están en **pagos/README.md**. Después, en el panel:
**Ajustes → Verificación de 2 pasos → Revisar si está activo**.

### Bloqueo automático

El panel se bloquea solo a los 5 minutos sin usarlo (ajustable en Ajustes, o
**🔒 Bloquear ahora** cuando le prestas el celular a alguien).

### Son tres: Ale, Emilio papá y Milo

Cada quien elige su nombre de la lista en su propio celular — son esos tres y no
hay forma de agregar otro desde el panel. El panel guarda **quién hizo qué** y lo
muestra en el catálogo:

> *alta **Ale** · datos **Emilio papá** · publicó **Emilio papá***

Así siempre se sabe quién dio de alta el producto, quién llenó los datos de
impresión y quién lo subió al sitio. Para cambiar tu nombre:
**Ajustes → Seguridad → Mi nombre en este celular** (sólo se puede elegir uno de
los tres).

> Cada quien tiene **su propia contraseña en su propio celular**. No hay una
> cuenta compartida: si le cambias la contraseña a tu celular, el de Ale sigue
> igual.

### Conectar el panel con el sitio (una sola vez)

Para que el botón **Publicar** funcione, hay que darle un permiso de GitHub:

1. github.com → foto de perfil → **Settings**
2. Hasta abajo: **Developer settings** → **Personal access tokens** → **Fine-grained tokens**
3. **Generate new token**. Nombre: `Milos 3D panel`. Expiración: 1 año.
4. Repository access → **Only select repositories** → elige **milos3d**
5. Permissions → Repository permissions → **Contents: Read and write**
6. Copia el token y pégalo en **Ajustes → Publicación en el sitio → Token de acceso**
7. Toca **Probar conexión**. Debe decir ✅.

El token se guarda **solo en ese celular**, nunca se sube a ningún lado.
Si se pierde el celular, entra a GitHub y borra el token; se corta el acceso al instante.

---

## 🤝 Cómo trabajan los tres juntos

El flujo normal es este:

1. **Quien sea** (esposa, hijo o Emilio) da de alta el producto desde su celular:
   foto + liga + nombre. Toca **💾 Guardar borrador**.
2. Ese borrador **le aparece a los tres** en el Catálogo, con la etiqueta naranja
   de lo que le falta (*"FALTA 2"*).
3. **Emilio** lo abre desde su celular, llena gramos y tiempo, y el precio sale solo.
   La etiqueta cambia a verde: **LISTO PARA PUBLICAR**.
4. Cualquiera puede publicarlo — pero **antes se ve una pantalla de revisión**
   con la ficha tal cual va a aparecer en la tienda. Nada sale al sitio sin
   pasar por ahí.

> **El botón de publicar está bloqueado** hasta que la ficha tenga nombre, foto,
> gramos, tiempo y precio. Mientras falte algo, el panel dice exactamente qué es.

### ¿Cómo se ven los borradores en los tres celulares?

Viajan por el mismo repositorio donde vive el sitio, igual que el catálogo.
Toca **🔄 Sincronizar** en el Catálogo (o simplemente entra a esa pestaña).

Viaja lo de la ficha: nombre, foto, liga, gramos y tiempo.
**No viajan tus costos ni tus márgenes** — el precio del filamento, la tarifa
por hora y el margen se quedan en los Ajustes de cada celular.

> ⚠️ El repositorio del sitio es **público**, así que el archivo de pendientes
> (`borradores.json`) también lo es: quien adivine la dirección vería los nombres
> y fotos de productos que aún no salen. Los gramos y el tiempo suelen estar
> publicados en MakerWorld de todos modos. Tus costos y márgenes **nunca** salen
> de tu celular. Si prefieres que ni los nombres se vean, dímelo y lo movemos a
> un lugar privado.

## ➕ Subir un producto nuevo (3 minutos)

1. **Foto** — toma la foto de la pieza o sube el screenshot del diseño.
2. **Liga** — pega el link de MakerWorld y toca *Leer datos de la liga*.
   El panel lee la **ficha técnica oficial del perfil de impresión**: gramos
   reales, tiempo real, material, los colores propuestos por el diseñador
   **y sus fotos oficiales** (la portada se descarga sola; toca otra miniatura
   si prefieres esa). Si MakerWorld no responde, abre
   **“Pegar datos del laminador”**, pega el texto de Bambu Studio / Handy
   y toca *Sacar gramos y tiempo*. Eso **nunca falla**.
3. **Datos de impresión** — revisa gramos, tiempo, material y cuántas piezas
   salen por impresión.
4. **Costo y precio** — el precio sale solo. Si quieres cobrar otra cosa,
   escríbelo en *Precio final* y abajo te dice cuánto ganas.
5. **Ficha** — ponle nombre **en español**, toca *Generar descripción* (sale
   100% en español y con gancho de venta — edítala a tu gusto), elige colores.
   Con **🖼️ Generar flyer promocional** el panel arma solo una imagen
   1080×1350 con tu logo, la foto, el precio y los colores — lista para
   Facebook, Instagram o estados de WhatsApp (Descargar o Compartir).
6. **👀 Revisar y publicar** — te muestra la ficha tal como se verá en la tienda,
   con lo que cuesta, en cuánto se vende y cuánto ganas. Si algo no te gusta,
   **Volver a editar**. Si está bien, **🚀 Publicar**: la foto y la ficha se suben
   a milos3d.com y tardan **como 1 minuto** en verse.

## 📦 Catálogo

Lista todo: los pendientes de los tres y lo que ya está publicado. Cada uno trae
su etiqueta —**FALTA 3**, **LISTO PARA PUBLICAR** o **PUBLICADO**— y la firma de
quién hizo qué. En el botón **⋯** de cada uno:

- **Editar** — cambiar precio, foto, descripción y volver a publicar
- **Ocultar del sitio** — se agotó o lo pausaste (no lo borra)
- **Cotizar este producto** — crea una cotización con ese producto ya adentro
- **Borrar del panel** — solo lo quita del panel, no del sitio

## 🧾 Cotizar, aprobar y cobrar

1. **+ Nueva cotización** → nombre del cliente, su WhatsApp y los conceptos
   (cada uno con precio, cantidad y detalle). Puedes agregar envío y descuento.
2. **Enviar por WhatsApp** — se abre el chat del cliente con la cotización escrita
   y una **liga** a una página bonita con el detalle y los datos de pago.
3. El cliente toca **Aprobar por WhatsApp** y te llega el mensaje.
   Tú marcas **✅ Aprobada**.
4. **💰 Registrar cobro** — anota anticipo o pago completo, con método y referencia.
   Cuando el saldo llega a cero, la cotización se marca **PAGADA** sola.

Arriba ves siempre **Por cobrar**, **Cobrado** y cuántas están abiertas.

## 💳 Cobrar con tarjeta (Mercado Pago)

Cuando está conectado, la cotización del cliente trae dos botones:
**Pagar anticipo** y **Pagar todo**. El cliente paga con tarjeta, débito,
OXXO o saldo de Mercado Pago sin salir del celular, y regresa a una página
de "¡Pago recibido!".

Luego, en el menú **⋯** de esa cotización, **🔄 ¿Ya pagó con tarjeta?**
consulta a Mercado Pago y registra el cobro solo.

**Mientras no esté conectado no se rompe nada:** la cotización simplemente
muestra los datos de transferencia, igual que hoy.

### Conectarlo (una vez, ~10 min, se necesita una compu)

1. **Cuenta de Mercado Pago** — la de siempre, la que ya usas para vender.
2. Entra a **mercadopago.com.mx/developers** → *Tus integraciones* →
   **Crear aplicación**. Nombre: `Milo's 3D`. Producto: **Checkout Pro**.
3. En esa aplicación → **Credenciales de producción**. Ahí está el
   **Access Token**. Cópialo pero **no lo mandes por WhatsApp ni por correo,
   ni lo pegues en el panel** — es como la llave de tu caja registradora.
4. Abre la carpeta **`pagos/`** de este proyecto y sigue su `README.md`.
   Son cuatro comandos. En uno de ellos la terminal te pide el Access Token:
   lo pegas ahí y queda guardado en Cloudflare, invisible para todos.
5. Al final te da una dirección que termina en **`.workers.dev`**.
   Esa sí es pública: pégala en el panel → **Ajustes → Cobros con tarjeta**
   y toca **Probar servicio**. Debe decir ✅.
6. De vuelta en Mercado Pago → tu aplicación → **Webhooks**: pon
   `https://TU-DIRECCION.workers.dev/webhook`, evento **Pagos**.
   Copia la *clave secreta* que te muestra y guárdala con el cuarto comando
   del README.

> **Si alguna vez crees que el token se filtró:** entra a Mercado Pago →
> tu aplicación → Credenciales de producción → genera unas nuevas.
> Las viejas mueren en ese instante.

### Probar sin cobrar de verdad

En el paso 3 usa las **credenciales de prueba** en lugar de las de producción
y paga con las tarjetas de prueba de Mercado Pago. Cuando todo funcione,
cambia el token por el de producción.

## ⚙️ Ajustes — los números que mueven todo

| Campo | Qué es | Sugerido |
|---|---|---|
| Filamento $/kg | Lo que te cuesta el rollo | 450–650 |
| Impresora $/hora | Luz, boquilla y desgaste | 15–30 |
| Mano de obra $/hora | Tu tiempo de armado y limpieza | 120–200 |
| Merma % | Impresiones que fallan | 10 |
| Margen % | Ganancia sobre el costo | 100–150 |
| Redondear a | Precios "bonitos" | 5 o 10 |
| Anticipo % | Lo que pides para arrancar | 50 |

En **Cobros con tarjeta** va la dirección del servicio de pagos.
En **Otros cobros** van el link manual de Mercado Pago (por si no conectas
el servicio: lo generas desde la app de Mercado Pago para ese monto) y los
**datos de transferencia** que verá el cliente.

También ahí van los **materiales**, cada uno con su precio por kilo.

---

## 📦 Inventario de pre-impresos

Los clickers y los charms no se imprimen por pedido: se imprimen por tandas,
abecedarios completos, para ahorrar tiempo y filamento. Entonces armar un
nombre no es imprimir — es **surtir de lo que hay**. Esta pantalla lleva esa
cuenta, y hace que el sitio no ofrezca lo que no existe.

Se entra desde **Catálogo → 📦 Inventario de pre-impresos**.

### Capturar una tanda

Toca **Ver** en el color, y luego **➕ Entró una tanda de abecedarios**: dices
cuántos abecedarios completos salieron y les suma una a cada letra. Para
corregir una pieza suelta, tócala y escribe el número correcto.

Los colores vienen con los nueve que ya ofrecía la pulsera. Puedes **agregar**
los tuyos (nombre y tono) o quitar los que ya no manejes.

### Publicar al sitio

**📤 Publicar inventario al sitio.** A partir de ahí, en milos3d.com:

- El configurador **sólo ofrece los colores que tienen piezas**.
- Las letras que no hay en ningún color **no aparecen**.
- Si alguien quiere *PAULA* en lila y sólo queda una A, al poner la segunda le
  dice: *«Ya no quedan «A» en Lila. Sí hay en: Rosa mexicano»*. No lo deja
  atorado: le propone dónde sí.
- El pedido que llega por WhatsApp ya trae **el color de cada letra**.

> **Lo que se publica no es tu inventario.** Las cantidades salen topadas en 9,
> que alcanza de sobra para validar cualquier nombre. Si tienes 400 piezas de
> la A, el sitio dice 9. Nadie se entera de cuánto tienes.

### Mientras no publiques

El sitio se comporta **igual que siempre**: ofrece el abecedario completo y
todos los colores de la ficha, sin bloquear nada. El filtro sólo empieza a
funcionar cuando publicas por primera vez — así que puedes capturar con calma
y publicar cuando el conteo ya refleje la realidad.

> Lo que todavía **no** hace: descontar solo cuando vendes. Después de surtir
> un pedido hay que bajar la cuenta a mano, tocando las piezas que usaste.

## 💳 Cómo paga un cliente

Hay **dos caminos**, y conviene tenerlos claros:

**1. Compra directa en la tienda.** El cliente arma su carrito en milos3d.com,
pone su nombre y su WhatsApp, y paga con tarjeta ahí mismo. No tiene que
escribirle a nadie ni esperar respuesta. Al terminar cae en una página que le
confirma y le da su número de pedido.

**2. Cotización.** Para lo que no está en el catálogo: el cliente escribe por
WhatsApp, Ale arma la cotización en el panel y le manda la liga. Ahí también
puede pagar con tarjeta.

> El botón de tarjeta en la tienda aparece **sólo si `products.json` trae la
> dirección del servicio de cobro** en `config.pagos`. Sin ella, la tienda
> funciona como antes: todo por WhatsApp.

### Las ventas de la tienda no se pierden

Una compra directa no la captura nadie: el cliente paga y ya. Por eso el panel
las va a buscar. En **Pedidos**, arriba, aparece **🛒 Ventas de la tienda** con
lo que entró, quién fue, su WhatsApp y si el pago ya se acreditó. Un toque en
**Convertir en pedido** y entra al flujo normal.

Para que esa sección aparezca hay que poner la **clave del servicio** en
Ajustes (es `TALLER_CLAVE` en Cloudflare). Lleva nombres y teléfonos de
clientes, por eso va protegida.

## 🛠️ Pedidos

La pestaña **Pedidos** es la pantalla del día a día: lo que pasa *después* de
que el cliente dijo que sí.

### Levantar un pedido

**+ Nuevo pedido**, y llenas lo que sepas: cliente, WhatsApp, qué pidió, total
y **horas de impresión**. Las horas son importantes: de ahí sale la fecha.

Si el pedido viene de una cotización ya aprobada, no lo captures de nuevo:
en la cotización, **⋯ → 🛠️ Convertir en pedido**. Se lleva solo el cliente, el
teléfono, los conceptos y el total. Una cotización no puede generar dos pedidos.

### La fecha de entrega

El panel **propone** una fecha y te enseña de dónde sale:

> *6 h ya en cola + 5 h de éste = 11 h ÷ 10 h al día + 1 de colchón → 3 días.*

No es adivinanza ni es magia: es la cola real de lo que ya prometiste. Puedes
**aceptarla** (botón *Usar la propuesta*) o **escribir otra** — tú das la cara,
tú decides. Lo que prometes se queda fijo: aunque después entren más pedidos y
la propuesta cambie, **tu promesa no se mueve sola**.

Los dos números del cálculo se ajustan en **Ajustes → Horas de impresión al día**
y **Días de colchón**. Diez horas al día es realista: hay que montar, despegar
y dormir.

### Cómo camina

**Recibido → En proceso → Listo → Entregado.** Un botón por paso. Cada cambio
queda firmado con quién y cuándo, en el historial de la ficha.

Al marcarlo **Listo** se abre WhatsApp solo, con el mensaje ya escrito para ese
cliente. Sólo le das enviar.

### El tablero de arriba

- **Abiertos** — los que no has entregado.
- **En cola** — las horas de impresión comprometidas. Es tu carga real.
- **Atrasados** — en rojo. Si ahí hay un número, hay alguien esperando de más.

> La lista también avisa por renglón: *entrega HOY*, *entrega mañana*,
> *atrasado 2 días*.

## 🖨️ Mandar a imprimir desde el panel

En la ficha de un pedido aparece **🖨️ Mandar a imprimir** cuando el taller
está configurado. Escribes el nombre del archivo ya rebanado y se va a la
cola; arriba, en Pedidos, se ve qué está haciendo cada máquina.

El panel **no le habla a la impresora**: le deja el recado al servicio, y un
programita que corre en casa (el *puente*) lo recoge y se lo manda. Por eso
funciona desde cualquier lado, aunque no estés en la casa.

Hoy atiende **la Snapmaker U1**. Las Bambu usan otro protocolo que exige
ponerlas en Modo Desarrollador y perder Bambu Handy fuera de casa; esa
decisión está pendiente.

Cómo se instala y se arranca: **`taller/README.md`**.

> El puente está escrito contra la documentación de Moonraker y probado contra
> un simulador, pero **nunca se ha conectado a una U1 de verdad**. La primera
> vez, prueba con una pieza chica y quédate mirando.

## 🎄 Feria

La pestaña **🎄 Feria** del panel maneja lo que se ve en **milos3d.com/feria**
(el stand de KRISTALL): precios, cuántas piezas hay, fotos y el inventario de
clickers. Todo se hace desde el celular; no hace falta la compu.

> **Nada sale solo.** Lo que cambies se guarda en *tu* celular (si se cierra la
> app a la mitad no se pierde) y la feria no lo ve hasta que tocas
> **🚀 Publicar en la feria**. Arriba siempre dice cuántos cambios llevas sin publicar.

### Cambiar un precio o lo que hay

Busca el producto (o filtra **Falta foto**, **Ocultos**, **Sin publicar**) y
escribe en su tarjeta:

- **Precio $** — lo que cuesta. Vacío = sin precio.
- **Hay** — cuántas piezas tienes. Si no las has contado, deja palomeado
  **No sé / pregunta**: en la feria sale *"pregunta en el stand"*.
- **🙈 Ocultar en la feria** — se agotó o ya no lo vas a vender. No se borra;
  **👁️ Mostrar** lo regresa.
- **Más datos** — nombre que ve el cliente, categoría, notas (lo chiquito abajo
  del nombre) y *bajo pedido*.

**➕ Agregar producto** da de alta uno nuevo (nombre, precio y categoría); la foto
se la pones después.

### Ponerle foto

En la tarjeta, **📷 Foto**: te deja tomarla con la cámara o escogerla de tu
galería. El panel la endereza, la recorta cuadrada al centro y la deja ligera.
Te la enseña antes: **Usar esta foto** o **Otra**. Se sube al publicar.

> Tip: el producto al centro, con fondo liso y buena luz. Lo que quede en las
> orillas se recorta.

Los que no tienen foto traen la etiqueta roja **FALTA FOTO**.

### Subir el Excel de precios

**📗 Subir Excel de precios** y escoges *Lista de precios Milos.xlsx* (de
Archivos, iCloud, WhatsApp o la compu). Antes de cambiar nada te enseña:

- **Cambian** — cada precio viejo → nuevo.
- **Nuevos** — productos que están en el Excel y no en la feria. Entran en
  *Otro* y sin foto: después les pones foto y categoría.
- **Ya no están en el Excel** — no se borran; si ya no los vendes, toca
  **Ocultar** en cada uno.

Tocas **Usar estos precios** y luego **Publicar**.

> El Excel **sólo manda el precio** (columna B) y, si algún día le pones una
> columna C con cuántos hay, también eso. **No toca** nombres, fotos, categorías
> ni notas que hayas arreglado en el panel. El panel empareja cada renglón por
> cómo se llama en el Excel (sin importar mayúsculas ni acentos): si le cambias
> el nombre en el Excel, saldría como producto nuevo. Para evitarlo, en
> **Más datos → Cómo se llama en el Excel** pon el nombre nuevo.

### Subir el Excel de clickers

**🔘 Subir Excel de clickers** con *inventario clickers.xlsx*. Lee la fecha del
conteo, las bases de cada color (Inicio, Inicio sin llavero, Medio, Final) y las
letras de niñas y niños, y te enseña qué cambió.

- **Color nuevo** — te pregunta de qué tono es (toca el círculo y escoge).
  Los colores que ya existían conservan su tono.
- **Letra repetida** — sale un aviso, por ejemplo *"En niñas la E aparece dos
  veces (18 y 8): corrígelo en el Excel"*. Mientras, se queda el primer número.

Tocas **Usar este inventario** y luego **Publicar**. El tono de cualquier color
también se cambia abajo, en la tarjeta **🔘 Clickers**.

### Publicar

**🚀 Publicar en la feria** enseña la lista de todo lo que cambia (precio viejo →
nuevo, fotos, ocultos, clickers). Si está bien, **🚀 Publicar**. Al terminar dice
**"Listo, en 1–2 minutos se ve en la feria"**: es lo que tarda GitHub en
actualizar el sitio. La pantalla del stand hay que recargarla.

- Si Ale y Emilio editan al mismo tiempo, **no se pisan**: al publicar, el panel
  trae lo último y encima pone sólo lo que tú moviste.
- Si se va el internet a la mitad, tus cambios siguen en el celular; vuelve a
  tocar **Publicar**.
- **🔄 Traer lo último** baja lo que está publicado. **Descartar mis cambios**
  tira lo que no has publicado.
- Publicar desde aquí **sólo escribe** en la carpeta `feria-datos/` (los dos
  archivos y las fotos). La tienda normal no se toca.

## ✨ Estudio (cotizar con el laminador, fotos, videos y 3D)

Pestaña **✨ Estudio** del panel. Funciona con el panel abierto con tu código de 2 pasos.

**🧮 Cotizar una pieza.** Subes el STL, 3MF u OBJ (de MakerWorld, de Tripo o tuyo), eliges material,
relleno, calidad y cuántas piezas, y en segundos ves **gramos, tiempo y el precio con tu regla**
($1 por gramo + $5 por hora). Lo lamina la **Mac de la casa** con Snapmaker Orca y el perfil de la
Snapmaker U1. Los 3MF se laminan pieza por pieza y te enseña el desglose; las piezas repetidas se
cuentan una vez y se multiplican. **Hacer cotización con esto** pasa gramos y tiempo a ➕ Nuevo.
Si la Mac está apagada, lo que mandes espera en la cola (un día) y se lamina al prenderla.

**📸 Foto de estudio (ChatGPT).** Foto del celular → foto de catálogo (fondo blanco, gris, navideña o
sin fondo). La pieza no se cambia: solo fondo y luz. 💾 Guardar la manda a Fotos/Archivos.

**🎬 Video (Higgsfield).** Una foto → video de 5–6 s de la pieza girando, o una imagen. Higgsfield
borra sus videos a los 7 días: guárdalo.

**🧊 De foto a 3D (Tripo).** Una foto (o 4: frente, izquierda, atrás, derecha) o una descripción →
modelo 3D → ⬇️ STL / 3MF, o 🧮 Cotizar con el tamaño que digas. Revisa la vista antes de imprimir.

**Lo que se pone una sola vez (Emilio, en la terminal de la Mac):**

```
cd ~/MILOS3D/pagos
npx wrangler secret put OPENAI_API_KEY     # platform.openai.com → API keys
npx wrangler secret put HIGGSFIELD_KEY_ID      # open.higgsfield.ai → API keys → el ID de la llave
npx wrangler secret put HIGGSFIELD_KEY_SECRET  # el secreto (solo se ve una vez al crearla)
npx wrangler secret put TRIPO_API_KEY      # developers.tripo3d.ai → API keys
zsh ~/MILOS3D/taller/instalar-laminador.sh # pide la clave del taller y deja el laminador encendido
```

Cada servicio cobra de su propio saldo (OpenAI, Higgsfield y Tripo son de prepago). Para que un
botón trabado o un celular robado no vacíe los saldos, el servicio corta en **150 usos al día** por
servicio (el Estudio enseña cuántos van).

## 🧯 Qué protege esto y qué no

Para que no te sorprenda nada:

| Situación | ¿Estás protegido? |
|---|---|
| Alguien agarra el celular desbloqueado | Sí, si ya se bloqueó solo (5 min) |
| Alguien roba el celular y sabe la contraseña | No. Cambia el token en GitHub |
| Alguien roba el celular y **no** sabe la contraseña | Sí. El token es ilegible |
| Alguien entra a milos3d.com/admin/ desde su compu | Sí. No tiene tu bóveda: vería un panel vacío y no puede publicar |
| Alguien quiere darse de alta como administrador | No puede. La lista (Ale, Emilio papá, Milo) vive en el código del servicio |
| Alguien mete un código de 2 pasos nuevo en Cloudflare | Sí. El servicio lo ignora y te lo reporta como "código ignorado" |
| Alguien te adivina la contraseña a fuerza bruta | Muy difícil: cada intento tarda ~0.1 s por diseño |
| Alguien te saca la contraseña por engaño | Sólo con verificación de 2 pasos prendida |

**Si pierdes un celular:** entra a github.com → Settings → Developer settings →
Personal access tokens → **borra el token**. En ese instante ese celular deja de
poder publicar, aunque alguien adivine la contraseña. Luego generas uno nuevo.

## 🛒 El sitio público

El catálogo vive en `products.json` (el panel lo escribe solo).
Si alguna vez quieres editarlo a mano, cada producto se ve así:

```json
{
  "id": "robot-guardian",
  "nombre": "Robot Guardián",
  "descripcion": "Figura articulada de robot con luz LED.",
  "precio": 250,
  "imagen": "images/robot-guardian.jpg",
  "badge": "¡Nuevo!",
  "colores": ["#c0c8d8", "#4cc9ff"],
  "etiquetas": ["Articulado", "Edición limitada"],
  "visible": true
}
```

En la sección `config` del mismo archivo están el **WhatsApp** y el **Instagram**.

Los pedidos del carrito siguen llegando a **WhatsApp 442 783 1563** con todo escrito.
La promo **3×2 del Amigo Dino** se calcula sola.

## 💻 Ver la página en la compu

```bash
python3 -m http.server 4173 --directory /Users/zenith107/MILOS3D
```

Luego abre http://localhost:4173 (y el panel en http://localhost:4173/admin/)
