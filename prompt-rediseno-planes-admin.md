# Tarea: rediseño de «Planes y precios» del panel de admin (`/admin/planes`)

## Objetivo

El editor del catálogo funciona (calcula el CUP al escribir, valida precios, pide confirmación), pero es un formulario de datos, no una herramienta para decidir precios, y **varios fallos que se ven en la app nacen aquí**:

1. **Lo que incluye cada pieza se escribe dos veces:** un **texto libre** por módulo y por pack («QR listo para imprimir…», «Todo el Menú Pro…») **y** sus casillas de funciones, sin nada que obligue a que coincidan (Menú Pro: 3 líneas de texto frente a 5 funciones marcadas). De esos textos libres salen las líneas técnicas, el «Requiere el módulo…» con check y los flyers «(próximamente)» que aparecen en las propuestas a los negocios.
2. **«Próximamente» se sigue vendiendo:** la ayuda dice «una función marcada como próximamente se sigue vendiendo, con la etiqueta puesta», contra la regla del proyecto (lo que no está en producción no se vende). Hoy Publicidad Max incluye eventos.
3. **Los packs dicen «con descuento», pero nadie lo calcula:** el pack no depende de los módulos sueltos, así que no se sabe si ahorra (el pack «Base + asistente» cuesta lo mismo que sus módulos sueltos).
4. **No se ve el impacto** de un cambio de precio (negocios afectados, ingreso).
5. **La tasa de respaldo (780 CUP/USD) está un 33 % por debajo de la viva (≈ 1 165)**, y aquí el CUP se redondea a la decena mientras el resto de la app redondea a pesos enteros.
6. **Faltan datos que el resto del rediseño necesita:** el **beneficio** de cada función no se puede editar; no hay **dependencias** (Pedidos programados y Cliente frecuente necesitan Reservas y pedidos) ni **alternativas** (Facebook / Facebook ×3; Telegram con botones / con IA); los **packs por categoría** viven en el código (`servicios-categorias.ts`); el límite de Gratis («15 productos») es texto, no un número.
7. **Las ofertas chocan y están escondidas:** la prueba de 30 días de Pro es una casilla al final y el **2×1** no aparece.
8. **Un acordeón largo con un solo «Guardar» al final**, sin lista de cambios, sin historial, sin deshacer y sin vista previa.

Quiero convertirlo en una herramienta para decidir y mantener precios, y que **el catálogo sea la única fuente** de lo que ven el landing, la página de servicios, las propuestas y el panel del negocio.

## Reglas de trabajo

- Código y UI en español. Reutiliza componentes y tokens del panel de admin (y del rediseño del admin si ya está aplicado: armazón, componentes base, registro de actividad, modo oscuro). **Sin dependencias nuevas** salvo que me preguntes.
- **Solo administradores:** cada lectura y escritura comprueba el rol en el servidor.
- **No rompas nada que lea el catálogo:** `funcionesDe`, `bloqueoDe` y el resto de `src/lib/plans.ts`, los candados del Business Panel, el alta (`?plan=`, `?modulos=`), los cobros con QvaPay, las propuestas y las suscripciones existentes. Los cobros ya registrados nunca cambian.
- **Migración segura:** el catálogo guardado en producción puede diferir del `CATALOGO` del código. Lee el guardado, migra con un script reversible y sin perder datos, y deja el `CATALOGO` del código solo como valor por defecto.
- **Registro de actividad:** cada guardado deja una entrada con quién, cuándo y la lista de cambios.
- **Ningún elemento muerto**, ni datos de ejemplo, ni valores arbitrarios nuevos de color o tamaño; claro y oscuro; objetivos táctiles de 44 px; funciona en móvil.
- **No conduzcas el navegador** (las reglas del proyecto lo prohíben). Verificación con `npm run typecheck`, `npm test` y la lista de prueba manual. `lint` y `build` no sirven como criterio.
- **Preguntas:** trabaja de corrido; solo te detienes en lo marcado **PREGUNTA** o si algo bloquea.
- **Un commit por fase. Dos sesiones:** sesión 1 = fases 0 a 3 (datos y reglas); sesión 2 = fases 4 a 7 (interfaz, consumidores y verificación).

## Fase 0 — Reconocimiento (solo lectura)

Anota en el informe, con rutas y líneas:
1. Dónde se guarda el catálogo en producción, su esquema, y cómo se combina con `CATALOGO` de `plans.ts`.
2. **Todos los consumidores** del catálogo: landing y su sección de planes, página de servicios (`servicios-categorias.ts`, `content/servicios`), propuestas/facturas del pack, Business Panel (candados, «Tu plan»), alta/onboarding, cobros (QvaPay), asistente o bot si lo leen. Para cada uno: qué campos usa (en especial `texto`, `lema`, `funciones`, `usd`).
3. Cómo se obtiene la tasa viva (CambioCUP/QvaPay), su fecha, cuándo entra el respaldo y cómo se redondea en cada sitio.
4. Dónde se aplica hoy el **2×1** y la **prueba de 30 días** de Pro (código, configuración, `/admin/planes`).
5. Si existen tablas de suscripciones y pagos de las que sacar negocios por pieza e ingreso.
6. Cómo se definen hoy los **packs por categoría** y quién los lee.

## Fase 1 — Modelo de datos

1. **Funciones:** cada una con `id` estable, **nombre** (lo que lee el dueño), **beneficio** (una línea de resultado), **estado** (`disponible` / `proximamente`) y, opcionalmente, un **límite numérico** cuando aplique. Mantén los textos y beneficios actuales como punto de partida.
2. **Módulos (servicios sueltos):** nombre, lema, precio USD/mes, funciones, **`requiere`** (otros módulos necesarios) y **`alternativaA`** (módulos excluyentes). Carga las relaciones conocidas: Pedidos programados y Cliente frecuente requieren Reservas y pedidos; Facebook y Facebook ×3 son alternativos; Agente de Telegram (botones) y Agente de Telegram (IA) son alternativos. Revisa en el código si hay más y dímelo.
3. **Planes (Gratis, Esencial, Publicidad Max, Pro):** nombre, lema, precio, funciones (las que añaden sobre Gratis) y orden. **Gratis** con su límite de productos como **número** (`limiteProductos: 15`), que el código use en lugar del texto.
4. **Packs por categoría:** pásalos de `servicios-categorias.ts` a datos editables (categoría, nombre, lema, módulos incluidos, precio del pack). El código lee de ahí; deja el archivo como valor por defecto o elimínalo si ya no hace falta.
5. **Se elimina el texto libre** (`texto`) de módulos y planes: la lista de lo que incluye cada pieza **se genera** a partir de sus funciones (nombre y beneficio). Migra los consumidores en la Fase 6. Si algún consumidor necesita una frase extra, usa el **lema**.
6. **Ofertas:** **2×1 en el primer pago** y **prueba gratuita de Pro para negocios nuevos** (con sus días), cada una con activo/inactivo, fecha de inicio, fecha de fin opcional y a qué se aplica (planes, módulos, packs).
7. **Tasa:** respaldo en CUP por USD con su fecha de actualización; **una sola utilidad de redondeo** para todo el sitio. **PREGUNTA:** ¿redondeo a pesos enteros (como el resto de la app) o a la decena (como este editor)? Hasta que respondas, a pesos enteros.
8. **Versiones:** cada guardado crea una versión del catálogo (fecha, admin, lista de cambios, catálogo completo) para poder ver el historial y restaurar.

## Fase 2 — Reglas y cálculos (servidor, con pruebas)

1. **Precio por separado de un plan o pack:** la combinación más barata de módulos que cubre sus funciones de pago (respetando `requiere` y `alternativaA`). Si alguna función no está en ningún módulo, indícalo («no se puede contratar suelta»).
2. **Ahorro** de cada plan y pack: en USD y en %, y si es más caro o igual que por separado.
3. **Alertas del catálogo** (se calculan siempre y se muestran en el Resumen y junto a la pieza):
   - una pieza de pago incluye una función en `proximamente`;
   - un pack o plan cuesta igual o más que por separado;
   - un módulo incluido en un pack requiere otro que no está;
   - dos alternativas en la misma pieza;
   - la tasa de respaldo se separa más de un 10 % de la viva;
   - el 2×1 y la prueba gratuita están activos a la vez (**PREGUNTA:** ¿pueden convivir? Tu documento de estado lo deja por decidir. Hasta que respondas, solo avisa);
   - una función sin beneficio escrito.
4. **«Próximamente» y venta:** **PREGUNTA:** ¿se bloquea guardar una pieza de pago con funciones en `proximamente`, o se permite y se muestran aparte como «llega sin coste extra» sin contar para el precio? Hasta que respondas, permite guardar con aviso y haz que **todos los consumidores** las muestren aparte y nunca como incluidas.
5. **Impacto de un cambio** (antes de guardar): por cada pieza con precio cambiado, negocios que la tienen y diferencia mensual cuando renueven («Esencial 3,5 → 4 USD: 68 negocios, +34 USD/mes al renovar»). Con los datos reales de suscripciones; si no existen, no muestres la cifra y dímelo.

## Fase 3 — Migración

- Script reversible que transforma el catálogo guardado al modelo nuevo: conserva precios, nombres, lemas y funciones; mueve los packs por categoría; convierte el límite de Gratis en número; guarda el `texto` antiguo en el historial (versión inicial) antes de eliminarlo.
- Informe «antes → ahora» de cada pieza y de las alertas que salen nada más migrar (por ejemplo Publicidad Max con eventos, «Base + asistente» sin ahorro, la tasa de respaldo).

## Fase 4 — Interfaz

Dentro del armazón del panel de admin, con **pestañas** en lugar del acordeón (en móvil, selector o pestañas con scroll sin barra visible):

1. **Resumen:**
   - por pieza (planes y módulos): negocios que la tienen e ingreso mensual, en USD y CUP;
   - tasa viva (fuente y fecha) frente a respaldo;
   - **alertas** de la Fase 2.3, cada una con su enlace a la pieza para corregirla.
2. **Planes:** una tarjeta por plan con nombre, lema, precio (con el CUP calculado al escribir), funciones (casillas agrupadas y con buscador), **«Por separado costaría X USD · ahorro Y %»** (o aviso), sus alertas y una **vista previa** de cómo lo ve el dueño (la tarjeta del landing o de servicios). Gratis con el campo **límite de productos**.
3. **Servicios sueltos:** los módulos con nombre, lema, precio, funciones, **Requiere** y **Alternativa a** (selectores múltiples), negocios que lo tienen y vista previa.
4. **Packs por categoría:** las categorías con su pack, módulos incluidos, precio del pack, precio suelto y ahorro calculados, alertas y vista previa.
5. **Funciones:** tabla (tarjetas en móvil) con nombre, **beneficio**, estado (`Disponible` / `Próximamente`) y **en qué piezas está**; filtro por estado y búsqueda. Si pasas una función a Próximamente, avisa de qué piezas de pago la incluyen.
6. **Ofertas:** 2×1 y prueba gratuita con sus fechas, a qué se aplican, y el aviso si chocan.
7. **Tasa y CUP:** tasa viva con fuente y fecha, respaldo editable con «Usar la tasa de hoy como respaldo», el aviso de desviación y el redondeo.
8. **Historial:** versiones con fecha, admin y lista de cambios; ver una versión y **«Restaurar esta versión»** (con confirmación, crea una versión nueva y queda en el registro).

**Guardado:**
- Barra fija abajo con **«N cambios sin guardar»**, **«Descartar»** y **«Revisar y guardar»**. Guardia al salir con cambios sin guardar.
- **«Revisar y guardar»** abre un diálogo con la **lista de cambios** (por pieza: precio antes → después, funciones añadidas/quitadas, textos), el **impacto** (Fase 2.5) y las **alertas** que quedan, y el aviso: «Se aplica a los negocios nuevos y a las renovaciones; los cobros ya registrados no cambian». Confirmar guarda en el servidor (validado allí), crea la versión y registra la actividad.
- Validación en el servidor: precios positivos (y con la precisión permitida), nombres no vacíos, funciones existentes, dependencias coherentes.

## Fase 5 — Diseño

- Estilo del panel de admin: tarjetas, chapitas de estado (ok, aviso, error), botón primario verde con texto oscuro, iconos `lucide-react`.
- Precio siempre «**3,5 USD**/mes» con «≈ CUP» debajo, con la utilidad única.
- Las alertas en ámbar o rojo según gravedad, siempre con su acción.
- Móvil: pestañas desplazables, tarjetas apiladas, barra de guardado por encima de la navegación inferior.

## Fase 6 — Consumidores

Cambia todos los consumidores de la Fase 0.2 para que lean el modelo nuevo:
- la lista de lo que incluye cada pieza sale de sus funciones (nombre y, donde haya espacio, beneficio);
- las funciones en `proximamente` nunca aparecen como incluidas: van aparte («Próximamente, sin coste extra») o no aparecen;
- las dependencias se muestran como nota, nunca como ventaja;
- los precios en CUP con la utilidad única y la tasa con fecha;
- el 2×1 y la prueba gratuita salen de la sección de ofertas (activo y fechas);
- los packs por categoría salen de los datos nuevos.
Si los rediseños de servicios, landing o propuestas ya están aplicados, conéctalos; si no, deja el cambio hecho en sus consumidores actuales.

## Fase 7 — Verificación

1. **Nada se rompe:** candados del Business Panel, alta con `?plan=`/`?modulos=`, cobros, propuestas existentes y suscripciones funcionan igual; los cobros registrados no cambian.
2. **Una sola fuente:** ningún consumidor lee el texto libre antiguo; todo sale de funciones.
3. **Cálculos:** precio por separado, ahorro, impacto y alertas correctos.
4. **Historial y restaurar** funcionan y dejan registro.
5. Sin elementos muertos, datos de ejemplo ni valores arbitrarios nuevos; claro y oscuro; móvil.
6. `npm run typecheck` y `npm test` sin errores, con pruebas de: migración (ida y vuelta), precio por separado con dependencias y alternativas, ahorro, cada alerta, impacto, redondeo del CUP, validación del servidor, restaurar versión y permisos de admin.
7. **Lista de prueba manual para mí:** abrir el Resumen y ver las alertas iniciales; cambiar el precio de Esencial y ver el impacto en «Revisar y guardar»; quitar eventos de Publicidad Max; marcar una función como Próximamente y ver qué piezas avisan; editar el beneficio de una función y verlo en la página de servicios; añadir un módulo a un pack sin su dependencia y ver el aviso; activar a la vez 2×1 y prueba y ver el aviso; actualizar la tasa de respaldo con la de hoy; restaurar la versión anterior; revisar todo en móvil y en oscuro.

## Informe de cada sesión

- Qué cambiaste y dónde, migraciones y scripts.
- Consumidores actualizados.
- Tabla «antes → ahora» del catálogo y alertas encontradas al migrar.
- Datos que faltan (suscripciones para el impacto, beneficios sin escribir).
- Respuestas pendientes a las **PREGUNTAS**: redondeo del CUP, convivencia del 2×1 y la prueba, cómo tratar «Próximamente» en piezas de pago.
