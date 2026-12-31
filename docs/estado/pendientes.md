# Pendientes

Lista de tareas abiertas que se van marcando conforme se resuelven. Se actualiza
en cada sesión de trabajo: lo que se cierra se tacha o se quita, lo nuevo que
aparece se agrega. No sustituye a [`docs/estado/progreso.md`](progreso.md) (estado por
módulo) — esto es solo la cola de pendientes concretos.

## Resumen de lo abierto (13 dic 2026)

Lo que queda abierto, verificado en el código el 13 dic 2026. El detalle de cada punto está más abajo
(historial) o en su plan. Los temas grandes tienen plan propio en
[`plan-pendientes-grandes.md`](plan-pendientes-grandes.md).

**Comprobado el 22 dic 2026 (abierto)**

- [x] **El docente solo da clases de 360** (27 dic 2026, sin migración; prueba: regla A9 de `probar-aula-reglas-bd.ts`): las materias de la carrera ya no le salen ni las toca
  (clases, tareas, exámenes, asistencia, notas, calendario, avisos, reportes y Elly); las lleva quien tiene `academico.escribir`. El profesor de una materia es solo un nombre.
- [ ] Materias de la carrera guardadas por esa vía, sin tocar: decidir qué se hace (ver `por-entregar.md`).
- [x] **Mapa y evidencia en las visitas de Habitudes** (27 dic 2026, sin migración ni cambio de permisos; pruebas: `probar-habitudes-alcance-bd.ts` y `probar-habitudes-horario-bd.ts`):
  mapa del liceo y del profesor al registrar una visita, al marcar una clase, en la galería y en «Profesores hoy»; la visita también guarda distancia y «en el liceo» (`visita-propia.ts`);
  Administración abre Evidencias y el reporte de Habitudes (antes no entraba a ninguna), que ahora trae la evidencia por profesor. Los borradores ya no salen en la galería como «Completada».
- [ ] Habitudes, mapa: falta verlo con sesión en un teléfono real (permiso de ubicación, fotos con la cámara) y revisar que los 7 liceos estén bien puestos en el mapa: de ese punto depende «en el liceo».
- [x] **Cuatro reglas que se contradecían** (27 dic 2026, sin migración; prueba: `scripts/probar-coherencia-fundacion-bd.ts`):
  (1) las clases de 360 son de la Fundación: el mínimo de 2 por cuatrimestre, el recordatorio y «quién eligió» cuentan solo 360 y por tanda (`src/server/global360/minimo.ts`), con la lista de becados a los que les faltan en Global Effect 360 › Prematrícula y en Elly (`becados_sin_clases_360`);
  (2) al activar a alguien de la Academia se conserva su fecha de entrada en el historial (`entrada-academia.ts`): sus faltas a la reunión no desaparecen y esos meses no piden servicio;
  (3) el liceo y el profesor se eligen de la lista en el expediente (`origen.ts`); lo escrito a mano que no coincide se enseña y no se borra solo (aviso en Expedientes con las fichas por confirmar);
  (4) quien sale de la Fundación (inactivo, graduado, suspendido o retirado) pierde la beca por cualquier camino: se cierra su patrocinio con fecha, se liberan sus clases abiertas de 360 y de la carrera (quedan retiradas, con su asistencia y entregas), deja las listas y «Por calificar» del docente y se avisa solo a Administración (`salida.ts`, `entrega-viva.ts`). Volver a activo no recupera nada de eso. Las salidas anteriores al cambio no se tocaron;
  (5) la nota final la pone el docente y es independiente del acumulado de tareas: ya se guardaban aparte, ahora se llama «Acumulado» en pantalla y el campo admite dos decimales.
- [ ] Coherencia: falta recorrer con sesión la prematrícula de 360, el formulario del expediente, «Cambiar situación» y las notas finales del docente; se probó el código contra la base, no el navegador.
- [x] **Decisiones del 27 dic 2026, parte sin base de datos:** dos pasos obligatorios para los dueños; montos de patrocinio solo para contable y dueños (también en Elly y en las solicitudes de beca); la carta tardía cumple; sin envío automático de cartas; Habitudes edita hasta la Academia; Administración ve Precalificación, Reclutamiento, Liceos y Profesores hoy sin tocar nada; guagua con copia de 3 s y tope 600; topes públicos de 60 con Turnstile; dirección real a Supabase con `SUPABASE_IP_REAL`.
- [ ] Decisiones del 27 dic 2026, falta probar con sesión: la activación de los dos pasos de un dueño y las pantallas de Habitudes entrando como Administración.
- [x] **Nota de 360 cerrada, funciones por persona y permisos de cartas (28 dic 2026)** (migración `0251`; prueba: `probar-nota-y-funciones-bd.ts`): cambiar una nota final cerrada pide motivo y avisa al docente; la asistencia de 360 sale en el seguimiento;
  Permisos › Por persona tiene «Otras funciones» (clases de 360, profesor de Habitudes, cartas) y las cartas usan `cartas.*`.
- [x] Consultas de dinero por estudiante en Elly (`dinero_por_estudiante` en `src/server/ia/herramientas/contabilidad.ts`, permiso `expedientes.costos.leer` solo para contable y owner: gasto por mes, transporte por estudiante y entrada/salida vs aportes). Siguen pendientes las pantallas dedicadas en `/reportes` si se desean tablas separadas.
- [x] Que Elly responda «¿cómo va mi estudiante?» a Habitudes con la misma regla que la ficha (`academicoDelReclutado` → `academico_estudiante_habitudes` en `src/server/ia/herramientas/comunidad.ts`).
- [x] **Portada pulida (28 dic 2026):** comida y transporte como enlaces sobre una línea en vez de tres tarjetas, secciones claras en hojas redondeadas (`HOJA`), pie ordenado en tres listas y entradas más breves. La sección de descargas no se tocó.
- [x] **Reportar o sugerir (28 dic 2026):** botón en la barra superior (en el teléfono, en el menú de la cuenta), «Escribir al equipo» en Ayuda y la herramienta `reportar_portal` de Elly. Llega por correo y a la campana; las direcciones se ponen en Configuración › Parámetros › Soporte del portal y no van en el repositorio. Prueba: `probar-soporte-bd.ts`.
- [ ] Soporte: faltan las direcciones del segundo y el tercer contacto; hasta verificar el dominio, Resend solo entrega al principal. Verlo con sesión iniciada en teléfono y computadora.
- [ ] Reportes agrupados y avisos de choque al editar un expediente: falta verlos con sesión.
- [ ] ¿Una academia por grupo? Hoy se pueden abrir varias; decide el usuario.
- [ ] Funciones por persona y cartas: falta verlo con sesión (dar la función, entrar con esa cuenta y revisar su menú y su Inicio).
- [x] **Situación y patrocinio (28 dic 2026)** (migración `0250`): un solo camino para cambiar la situación desde la ficha, el tablero, el lote, las solicitudes, Habitudes y Elly; volver a una etapa anterior o salir pide motivo y queda en el historial. El patrocinio del suspendido lo decide el dueño en Patrocinadores › Por decidir, junto con los que quedaron abiertos de antes; retirado, graduado e inactivo se cierran solos. Cada caso se ajusta en Configuración › Parámetros. Prueba: `scripts/probar-situacion-y-patrocinio-bd.ts`.
- [x] **Decisiones del 27 dic 2026, parte que cambia la base** (migración `0249`): cuarto período del año solo en universidades por trimestres (`rondasDelRegimen`); índice del liceo al entrar a la Academia, fijado una sola vez (`estudiante.promedio_ingreso`) y aparte del final; la carta sale directa al patrocinador o a la Fundación con él en copia; las fotos de la carta se guardan en privado, sin los datos ocultos del teléfono, y salen solo las marcadas. Una carta de más de 2500 letras ya no se envía cortada. Prueba: `scripts/probar-cartas-fotos-y-liceo-bd.ts`.
- [ ] Cartas: falta probar con una carta real con fotos y recorrer la pantalla con sesión. Sin saldo de IA no hay traducción, y sin traducción no aparece «Aprobar y enviar». Las fotos HEIC de iPhone pueden no abrirse (se avisa en la carta). «Volver a revisar» trae las fotos solo si no se guardó ninguna: si falló una de varias, esa no se vuelve a pedir.
- [ ] El estudiante que ya estaba en la Academia sale «sin registrar» en el índice de entrada: no se rellenó nada atrás y no hay pantalla para escribirlo a mano.
- [x] **Auditoría por tipo de usuario, de Elly y de seguridad** (26 dic 2026): seis repasos del código (gestión, contabilidad, aula, campo, Elly y seguridad) y sus arreglos. Pruebas nuevas: `scripts/probar-{aula-reglas,reuniones-reglas,controles-contables,cuenta-suspendida,cuentas-acciones,transporte-reglas,habitudes-alcance,accesos-abiertos,elly-roles,elly-relevo}-bd.ts`, `probar-elly-limites.ts` y `probar-entradas-externas.ts`.
- [ ] Auditoría: falta recorrer las pantallas cambiadas con una sesión de cada rol; se probó el código, no el navegador. En particular la cámara y el video de una reunión real, el cambio de clave con dos equipos abiertos y pagar una nómina en efectivo.
- [x] Auditoría: las tres migraciones aplicadas (26 dic 2026): `0240` sesiones de video de cada invitado, `0241` controles contables y `0242` enlace de cuentas solo por Google. El arqueo n.º 6 no se tocó: lo decide Roy.
- [x] **Reunión mensual configurable** (27 dic 2026, migración `0243`): desde enero de 2027 es el último domingo salvo que administración la mueva, la cancele o la pase a principios del mes siguiente (Calendario › «Configurar reunión», o por Elly). Lleva flyer y sale en la portada pública en cuanto se configura (sin configurar, desde 31 días antes). Obligatoria para becados activos y de la Academia; opcional para el personal. Cada estudiante tiene un pase QR por reunión que escanea el equipo en `/calendario/reunion-mensual` (`reuniones.pasar_lista`); la excusa cuenta desde que se envía. Sustituye al QR que rotaba. Pruebas: `scripts/probar-reunion-mensual-bd.ts` y `scripts/probar-reunion-acciones-bd.ts`.
- [x] **Lista de la reunión mensual** (27 dic 2026): se descarga en PDF, Word, Excel y CSV desde la propia lista y desde Operaciones › Servicios mensuales (`lista-reunion`). La de una reunión pasada usa la situación de ese día, así quien se gradúa después no desaparece. La ficha del estudiante (Seguimiento) y su expediente completo muestran sus reuniones con fecha, hora de llegada y quién lo registró.
- [ ] Reunión mensual: falta probar el escaneo con un teléfono real, poner hora, lugar y flyer de enero, y repartir a los estudiantes en grupos (el campo existe; la lista la tiene la Fundación).
- [x] **Expedientes en papel** (27 dic 2026, migración `0244`): Expedientes › «En papel» (`/estudiantes/expedientes/papel`, permiso `expedientes.escribir`). Se suben varios seguidos (cada PDF es un expediente; las fotos elegidas juntas, las páginas de uno), la IA los lee de dos en dos mientras la cola está abierta y una persona revisa cada uno con el papel al lado, completa por dictado y confirma. Con la misma cédula no se crea otro: se completa el que ya está. Los originales quedan en la ficha y se borran con ella. Avance por grupo, aviso en Inicio (`papel_por_revisar`) y Elly (`avance_expedientes_papel`). Prueba: `scripts/probar-expedientes-papel-bd.ts`.
- [ ] Expedientes en papel: **la lectura real no se ha probado** (27 dic 2026): Cloudflare contesta 402 por falta de saldo y no hay otro proveedor con clave en local; el partido de PDF, la unión de páginas y las dudas sí se probaron con respuestas simuladas. Con saldo, medir con fichas inventadas la calidad y el costo de Claude (estimado, sin medir: unos 3 centavos de dólar por cinco páginas). Hasta que `IA_PROVEEDOR` sea `anthropic` la pantalla avisa de no subir expedientes reales. Falta recorrerla con sesión y poner cuántos son en cada grupo.
- [ ] Un expediente que viene del papel puede entrar como «activo» sin universidad, carrera, plan ni matrícula (los trae quien ya está en la Fundación); el alta normal los sigue exigiendo. Hay que completarlos después.
- [x] **Registro de estudiantes por grupo** (27 dic 2026, migración `0245`): Expedientes › «Registro por grupo» (`/estudiantes/expedientes/registro`). Se abre el registro de un grupo y sale un enlace y un QR; el estudiante entra con Google y pone nombre completo y cédula o pasaporte en `/registro/<llave>`, y queda sin acceso. Al aprobar (hacen falta `expedientes.escribir` y `usuarios.administrar`) se elige su expediente, se crea uno incompleto o se aprueba sin expediente por ahora: solo la misma cédula se propone sola; una cédula distinta hay que confirmarla. El avance por grupo suma cuentas y registros por aprobar, Inicio avisa (`registro_por_aprobar`) y Elly los cuenta. Prueba: `scripts/probar-registro-grupo-bd.ts`.
- [x] La cuenta del portal vale también para la Academia de Liderazgo (27 dic 2026, `ESTADOS_CON_CUENTA`): el grupo 10 está ahí. Quien no aprueba la Academia la pierde. Almuerzo y servicio mensual siguen siendo solo de becados activos: el portal se los cierra a la Academia y a quien aún no tiene expediente, en la pantalla y en el servidor.
- [ ] Registro por grupo: falta el recorrido completo con una cuenta de Google real (entrar, enviar, aprobar y volver a entrar). No sale correo al aprobar mientras no haya dominio: hay que avisar a la persona.
- [x] **Voz y transcripción de Elly más rápidas** (27 dic 2026): sin el dictado del navegador se grababan tramos de 20 s y la conversación no notaba el silencio; ahora se transcribe frase a frase (2–3 s tras la pausa) y se manda al callar. La voz suena mientras llega y en español va a 1.12. Entrevista: terminar pasa siempre por la revisión y espera la última frase; las respuestas que fallan se vuelven a pedir; mencionar un tema al responder ya no corta la respuesta. Prueba: `scripts/probar-voz-frases.ts`. Falta: probar con micrófono real y sesión de profesor; transcripción palabra por palabra (Nova-3, tiene costo, ver `por-entregar.md`); interrumpir a Elly hablando (hoy, con el botón).
- [x] **Seguimiento de los profesores de Habitudes** (27 dic 2026, sin migración): Habitudes › «Profesores» (`/habitudes/profesores` y su detalle), para `habitudes.supervisar` o `expedientes.leer` (`puedeSeguirProfesores`): liceos, precalificación (solo cuántos), estudiantes que trajo con su situación y nivel, últimas visitas y horario. Expedientes filtra por profesor (o «Sin profesor») y por liceo, también al exportar; el nivel no es filtro porque la exportación no lo lleva. Elly: `ver_profesores_habitudes`, sin niveles. Los niveles se leen V1/V2/V3; en la base siguen guardados como B1/B2/B3 (`nombreNivel`). Prueba: `scripts/probar-profesores-habitudes-bd.ts`.
- [x] **Precalificación y nivel V1/V2/V3 en Habitudes** (27 dic 2026, migración `0246`): Visitas › «Precalificación» (`/habitudes/visitas/precalificacion`, `expedientes.postular`). El profesor anota a los estudiantes de sus liceos y sube sus récords; Elly los lee, él corrige, y el promedio se compara con el mínimo (`becas.promedio_liceo_minimo`; por debajo avisa, no impide). Aprobado: se abre la entrevista con su nombre, su liceo y sus notas, que pasan al expediente. No aprobado: se borran sus datos y sus archivos. Una entrevista nueva ya no empieza sin precalificación aprobada; las fichas anteriores siguen igual. Al aprobar la entrevista una persona elige el nivel y escribe por qué; no sale en listas, impresos, exportaciones ni en el portal del estudiante. Inicio avisa (`precalificacion_pendiente`) y Elly la consulta (`ver_precalificacion`). Confirmado el 27 dic 2026: aprueba el mismo profesor y el promedio es el del récord del expediente; el nivel 1 es el más crítico y muestra sus ejemplos al elegir. Falta el criterio del 2 y el 3. Prueba: `scripts/probar-precalificacion-bd.ts`.
- [x] **Filtros de Expedientes** (27 dic 2026): los estados vuelven a pastillas con color y conteo, siempre todos (sustituye al desplegable del 20 dic); universidad, profesor y liceo, desplegables iguales en la fila del buscador (`enUnaFila` de `FilterBar`).
- [x] **Peso de las preguntas de la entrevista** (27 dic 2026, sin migración): obligatoria, importante u opcional (`pesoDe` en `src/lib/guia-entrevista.ts`). Al revisar salen primero las obligatorias; si falta alguna al terminar, avisa cuáles y deja seguir. Lo que ya está en la ficha no se reclama. Obligatorias, solo las 7 básicas (decidido el 27 dic 2026).
- [ ] Precalificación: la lectura real de un récord no se ha probado (Cloudflare sin saldo, 402); falta recorrerla con la sesión de un profesor. El alta por Solicitudes (`alta_expediente`) sigue creando postulados sin precalificar, con la aprobación de Administración. Y Administración, al cambiar la situación a mano, puede pasar a un entrevistado sin nivel: su ficha sale «Sin nivel» para ponérselo. Un récord subido en tanda solo se junta con el nombre anotado si coinciden todas las palabras.
- [x] **Portal más ligero para muchos usuarios** (27 dic 2026): los textos de Contabilidad, Habitudes, aula y reuniones viajan solo a sus pantallas (`mensajesExtra` y `TextosDePantalla`). En una página de prueba sin datos: 271 → 88 KB (76 → 26 KB comprimida) y 18 → 12 ms; en Contabilidad, 259 → 223 KB. Entrar, salir y apuntarse a la comida ya no vacían la caché de todo el portal, y las tareas del estudiante se buscan por sus clases.
- [x] Índice de nombres de estudiantes (27 dic 2026, migración `0247` aplicada): comparar homónimos crece con el cuadrado de la lista. En una base local con 5,000 inventados, 200 filas pasan de 3.1 s a 3 ms, y las 5,000 salen en 54 ms (sin índice serían unos 77 s, por extrapolación).
- [ ] Topes por IP, entrada masiva y planes Pro: propuesta en `por-entregar.md` (27 dic 2026); nada cambiado.
- [ ] Cartas por Resend: poner `CORREO_AUTHSERV_ID` en Vercel, copiado de una carta recibida de verdad. Sin él, toda carta que entra espera a una persona.
- [x] Reporte de transporte (26 dic 2026): quien salió de la Fundación cuenta en los viajes de cuando seguía y no en los de después, por la fecha de su cambio de situación (`sqlSeguiaViajando`). En Costos los inactivos y graduados se quedan: es dinero ya gastado. Prueba: `scripts/probar-inicio-aprobaciones-bd.ts`.
- [x] Expedientes, vista Lista (26 dic 2026): ver, exportar y editar van en un menú «⋯» siempre a la vista; antes solo salían al pasar el ratón y se cortaban en el borde.
- [x] Configuración › Servicios y pagos (`/configuracion/servicios`, permiso `servicios.leer`, 0215): servicios externos con logo, función, costo, estado de la clave y qué pasa si falta. Solo owner y developer.
- [x] Servicios y pagos: cada servicio guarda su plan contratado, quién lo paga y cuándo se renueva (24 dic 2026, migración `0234`, tabla `servicio_plan`). Lo editan owner y developer con el lápiz; la próxima renovación se calcula sola. Prueba: `scripts/probar-plan-servicio-bd.ts`.
- [x] Inicio avisa de la renovación de un servicio (24 dic 2026, `renovacion_servicio`): 7 días antes si es mensual y 30 si es anual, a owner y developer; al pasar el día se va solo.
- [x] Servicios y pagos: lista de lo mínimo para salir en vivo (24 dic 2026): US$51 fijos al mes, con ElevenLabs en Starter en vez de Creator. Detalle en `servicios-externos.md`.
- [x] **IA y gastos** (24 dic 2026, `/configuracion/ia`): Servicios y pagos y la consola de IA son un solo apartado con Gastos, Consumo, Reporte, Servicios, Ajustes de Elly y Conocimiento. `/configuracion/servicios` redirige. Mide Claude, voz, Supabase, Resend y minutos en salas; topes y pagos en `parametro_institucional` (`gasto.*`); aviso `gasto_servicio` en Inicio al 80 % y al 100 %. Código en `src/lib/gastos-servicios.ts` y `src/server/servicios/gastos.ts`. Prueba: `scripts/probar-gastos-servicios-bd.ts`.
- [x] **Un proveedor, una fila** (24 dic 2026): Servicios y Gastos muestran Cloudflare una sola vez, con Claude, voz y video dentro (`PARTES_CLOUDFLARE`). ElevenLabs y Jitsi salen de la lista; ElevenLabs sigue solo de respaldo en el código.
- [x] Pase de Cloudflare puesto en Vercel y portal publicado con él (24 dic 2026).
- [x] **Contabilidad solo para el contable y los dueños** (26 dic 2026, migración `0236`): ni administración ni una excepción personal la abren; el developer ve en `/contabilidad` el mapa del módulo y cinco comprobaciones de sí o no, sin datos, tampoco con «Ver como». El contable no entra sin la verificación en dos pasos. De paso: nueve acciones de cajas, fondos y centros de costo solo pedían sesión y ahora piden permiso; el registro general ya no trae la bitácora contable. Pruebas: `probar-roles.ts` y `probar-acceso-contable-bd.ts`.
- [ ] Contabilidad: falta que el contable active la app de autenticación en su próximo ingreso (nadie ha activado un método todavía) y decidir si también se obliga a los dueños.
- [x] **Equipo contable** (26 dic 2026): owner y developer crean contables; el contable crea en `/contabilidad/equipo` a otros con accesos elegidos uno a uno, les cambia los accesos y los suspende. Administración ya no puede crear, reiniciar ni editar la cuenta de un contable ni de un dueño (antes sí, y con la clave temporal entraba a los libros). Prueba: `scripts/probar-equipo-contable-bd.ts`. Falta verlo con la sesión del contable.
- [x] **Dos estudiantes con el mismo nombre** (26 dic 2026): el comedor identifica por expediente y no por nombre (antes una podía ver o quitar el plato de la otra); la página pública no adivina cuál es; y en las listas donde se elige a alguien, quienes comparten nombre llevan su matrícula o la carrera y el final de la cédula (`src/server/estudiantes/homonimos.ts`). Al leer un expediente en papel, otra cédula ya no se toma por duplicado. Notas y cartas ya se detenían ante un nombre repetido.
- [x] Comedor: un plato por persona y no por nombre (26 dic 2026, migración `0237` aplicada). Prueba: `scripts/probar-homonimos-bd.ts`.
- [ ] Código del estudiante dentro de la Fundación: será algo como `GE-00000` (26 dic 2026), formato por confirmar. El campo no se crea hasta entonces.
- [ ] **Elly como centro del sistema** (26 dic 2026): plan y avance en `plan-elly-ai.md`. Hechos el 1, el 4 y el 5; el 2 y el 3 también: la minuta guardada deja sus tareas listas para aprobar en el acta y en Inicio (`src/lib/minuta-tareas.ts`, `src/server/reuniones/tareas-minuta.ts`; prueba `scripts/probar-minuta-tareas-bd.ts`). Falta ver con sesión el acta y un borrador de Elly con saldo de IA. Las cartas que piden dinero, traen datos personales o fallan la comprobación del remitente se siguen decidiendo en su pantalla. Ver con sesión la sección «Elly te dejó esto listo» y el primer reporte (lunes 28 dic 2026), y probar `calificar_entrega` con el modelo real. El turno nunca propone solicitudes con dinero o de beca: se deciden en su pantalla. La agenda de cada clase del estudiante (`agenda-clase.ts`) enseña sesiones, reuniones del docente y la clase en vivo; falta verla con una cuenta de estudiante. Una reunión no guarda de qué materia es: si un docente le da dos materias al mismo estudiante, su reunión sale en las dos.
- [ ] **App de Windows y Mac** (26 dic 2026, en construcción; `.exe` y `.dmg`; sustituye a «en pausa»): carpeta `desktop/`, ver su `README.md`. Hecho: el portal dentro de la app, base local cifrada por persona, registro sin internet de ingreso y egreso de caja, gasto de caja chica y factura en borrador, y subida automática sin duplicar. La migración `0238` está aplicada y `/api/escritorio/*` publicado (prueba: `scripts/probar-escritorio-bd.ts`). Falta: probarla en la PC de la Fundación con la cuenta del contable, y que Roy confirme qué registros entran sin internet. Aprobado (26 dic 2026) y en construcción: solicitudes de pago, donaciones, combustible, proveedor nuevo, foto del recibo, asientos en borrador y consulta del catálogo sin internet; piden ampliar los tipos de `sync_operacion` con una migración. Después: comedor, retirar un equipo desde el portal y firma del instalador (certificado de Windows y cuenta de Apple, de pago). La portada ofrece la descarga con su guía y cada cambio en `desktop/` se publica y llega solo a las apps instaladas; desde la 0.1.8 se descarga e instala dentro de la app, con su ventana, también en Mac (la 0.1.7 de Mac se reemplaza a mano una última vez). La app no enseña la portada: abre en su propio acceso o en Inicio. Avisos del portal como notificaciones del sistema, menú completo, varias ventanas, buscar en la página y selector para compartir pantalla. En Mac la clave la guarda la herramienta del sistema y no Chromium, para que macOS no pida la contraseña en cada versión, y la sesión se guarda cifrada aparte. La pestaña «Registrar» pasó a «Contabilidad sin internet», con botón a la contabilidad completa. Falta ver con una persona delante: los avisos en un Windows real y compartir pantalla en una reunión. Google entra por el navegador y vuelve a la app; falta verlo con una cuenta real. De paso se arregló `/auth/callback`, que daba 404 en el portal publicado y dejaba sin efecto «Continuar con Google» también en el navegador.
- [ ] **Más contabilidad sin internet** (26 dic 2026): la app registra también solicitudes de pago, donaciones, combustible, proveedores y asientos sin procesar, admite foto del recibo y deja consultar catálogo y proveedores. El portal y la app comparten el núcleo (`registro.ts` de cada módulo). Pruebas: `scripts/probar-escritorio-registros-bd.ts` y `desktop` (`npm test`, `npm run test:ventana`). Migración `0239` aplicada. Falta: que Roy confirme qué registros entran sin internet y usarlo con una cuenta contable de verdad.
- [x] **Portada pulida** (26 dic 2026): pie negro (`BANDA.negra`); en el teléfono el botón «Entrar» ya no se corta, y la hora del comedor se lee completa en tableta. Falta mirarla en un teléfono real y cargar la dirección y el horario de la Fundación.
- [x] **Avisos completos** (26 dic 2026): lo que otra persona hace y le toca a alguien llega a su campana, y de ahí al teléfono y a la app de Windows y Mac. Se añadieron: excusas y evidencias por revisar, fechas del mes, comedor hecho por administración, cartas y patrocinio, calificaciones de la universidad, cambios de fecha de tareas y de horario de clase, apertura de la prematrícula, equipo prestado y su devolución, cambio de función o permisos, horario y liceo de Habitudes, órdenes de compra y arqueos. En la app, además, un registro sin internet que el portal devolvió. Todo pasa por `src/server/compartidos/avisar.ts` (textos en `avisosPortal`); prueba: `scripts/probar-avisos-completos-bd.ts`. Lo contable solo avisa a contables y dueños.
- [x] **Recorrido guiado por persona** (27 dic 2026): aviso en la esquina la primera vez, cuando queda a medias y cuando hay un permiso o una función nueva; enmarca en amarillo cada módulo y dice qué puede hacer ahí. Sale de los permisos (regla 19). «Ahora no» espera a mañana y a la tercera deja de insistir; se repite desde Ayuda. Sin migración: usa `usuario.metadata`. Quien da clases de 360 sin ser docente ya ve sus módulos en el menú.
- [ ] Ver el recorrido con una cuenta real dentro del portal: probado con el armazón real y datos inventados, no con una sesión.
- [ ] **Manual de usuario por rol** (26 dic 2026): plan en [`plan-manual.md`](plan-manual.md). Hechas la parte común y la de contabilidad (`/ayuda`, PDF, Word y Elly); el usuario las revisa antes de seguir con las partes 3 a 8. Sin ver todavía con una cuenta real dentro del portal.
- [x] **Comedor:** la administración agrega o quita becados de la lista de hoy (26 dic 2026); después del cierre entran en espera. También por Elly (`cambiar_lista_comedor`). Quien se quita y vuelve tras el cierre ya no pierde su plato. Prueba: `scripts/probar-comida-administracion-bd.ts`.
- [x] Período por fechas (26 dic 2026): el calendario del docente de 360, su recordatorio de clase, el tramo del Gantt y la lista de períodos para abrir prematrícula dependían del `estado` que se cambia a mano; al empezar un cuatrimestre sin tocarlo, el docente se quedaba sin clases. Ahora mandan las fechas. Prueba: `scripts/probar-periodo-por-fechas-bd.ts`.
- [ ] Situación del expediente (26 dic 2026): `cambiarSituacionExpediente` deja saltar de cualquier estado a cualquier otro (p. ej. graduado → reclutado) y solo pide motivo para cuatro. Falta decidir los pasos permitidos.
- [ ] Contabilidad (Roy): la retención de honorarios y la de alquileres están en 15 % desde el 3 dic 2026, cambiadas en Parámetros legales; el código interno sigue terminando en `_10`. Confirmar que 15 % es la tasa correcta.
- [ ] Cuando la voz de Cloudflare suene en el portal publicado: quitar del código ElevenLabs (voz, Scribe y pase en vivo) y sus claves de Vercel, y dar de baja la cuenta. Cuando Claude responda con saldo: quitar las claves de Groq, Gemini y OpenAI de Vercel.
- [ ] IA y gastos: Vercel no da su consumo sin otra clave; la transcripción no se anota y `ai_uso_voz` no guarda el proveedor (pide migración); lo pagado cada mes por los planes fijos no tiene histórico. Falta verla con sesión de owner, administración y contabilidad.
- [x] Puerta `elly` de Cloudflare creada con tope de US$5 cada 30 días y pase probado en local (24 dic 2026): las 18 voces y Whisper responden. Claude contesta 402 hasta cargar saldo.
- [x] Voz de Elly, transcripción y reloj de tareas por Cloudflare, en código (24 dic 2026): `VOZ_PROVEEDOR`, `src/server/ia/cloudflare.ts` y `cloudflare/automatizaciones`. Prueba: `scripts/probar-cloudflare-servicios-bd.ts`. Los correos se quedan en Resend.
- [ ] Cloudflare (aplazado el 24 dic 2026 hasta tener fondos; el mínimo de recarga es US$10 más 5 %): cargar saldo, probar Claude y poner `IA_PROVEEDOR=anthropic` y `ANTHROPIC_MODEL=claude-haiku-5-5` en Vercel. Con la voz elegida y el pase en Vercel, dar de baja ElevenLabs.
- [x] **La voz de Elly se oye y se elige en el portal** (24 dic 2026): IA y gastos › Ajustes de Elly, una para español y otra para inglés, con muestras en `public/voces` que no gastan. Ya no hace falta `VOZ_PROVEEDOR`. Elegidas el 24 dic 2026: Estrella (español) y Luna (inglés). Suenan en el portal publicado cuando el pase esté en Vercel.
- [x] `scripts/probar-parametros.ts`: el texto esperado del índice general estaba viejo; el reglamento de Elly ya decía lo correcto.
- [ ] Publicar el reloj de Cloudflare y quitar `crons` de `vercel.json` el mismo día (`docs/referencia/cloudflare.md`).
- [ ] Preguntar a Vercel si la Fundación puede usar el plan gratis.
- [ ] Servicios y pagos: anotar los planes reales (la tabla empieza vacía) y guardar uno desde la pantalla con sesión.
- [x] Subdominio decidido: `portal.globaleffect.org`, ya agregado en Resend (sin verificar).
- [ ] Averiguar quién maneja el dominio `globaleffect.org` (DNS en IONOS): faltan los 4 registros de Resend y el de Vercel.
- [ ] Tesis: Gabriela pasa a su copia los tres cambios del proveedor de IA (tabla, RNF-08, Figura 1) y se exporta otra vez el PDF.
- [x] Hojas para entregar: `npm run html` genera en Descargas la de servicios (mismos datos que la pantalla) y la de pendientes (desde su .txt).
- [ ] Correos: la `RESEND_API_KEY` local ya es válida (falta ponerla en Vercel); el subdominio está en Resend sin registros DNS; 53 correos fallidos en `correo_cola` (24 dic 2026).
- [ ] «Continuar con Google» ya está encendido en Supabase (comprobado el 24 dic 2026): falta entrar con una cuenta real. El registro de Supabase (`disable_signup: false`) tiene que seguir abierto: de él depende el registro por grupo (0245). Una identidad sin fila en `usuario` no abre nada del portal. Se puede cerrar solo el alta por correo.
- [ ] `portal.globaleffect.org` no tiene DNS y las etiquetas QR del inventario lo usan.
- [x] `scripts/probar-academico-360.mjs` no arranca: importa `detectarUniversidadConvenio`, que `reglas-academicas.ts` ya no exporta. Corregido el 22 dic 2026: el tope vive en la ficha de cada universidad.
- [x] Expedientes (vista Lista) muestra claves sin traducir (`records.exportarEstados.*`, `records.filters.*`), aunque existen en `messages/`. Corregido el 22 dic 2026 (faltaba enviar `records` al navegador); también el botón «Imprimir» de `/academico/periodos/[periodo]`.
- [x] `npm audit`: 0 avisos (22 dic 2026): `sharp` 0.35, `zod` 4.6 y `overrides` de `exceljs` (`unzipper`, `uuid`).

**Para el lanzamiento (decidido el 23 dic 2026: nada en vivo ni dominio hasta que el portal esté completo; se prueba en el preview de Vercel)**

- [ ] Dominio: registros DNS de Resend y del portal, `RESEND_FROM` definitivo y reintentar los correos fallidos.

**Cerrado el 23 dic 2026**
- [x] **Idioma cruzado** (23 dic 2026): elegir español dejaba el portal en inglés. Las precargas de enlaces reescribían `NEXT_LOCALE` (ahora solo la escribe una página abierta, `proxy.ts`), la cookie moría al cerrar el navegador (ahora dura un año) y el idioma de la cuenta iba aparte (ahora el menú lo guarda, Mi perfil cambia la pantalla y al entrar manda el de la cuenta). Los avisos ya guardados en la base siguen en el idioma en que se escribieron.
- [x] **Sala de reuniones rediseñada** (23 dic 2026): fondo oscuro propio, pantalla completa con controles flotantes que se esconden solos y botón para salir. La llamada vive en el armazón (`components/reuniones/llamada/`): al cambiar de pantalla sigue en una ventana flotante que se mueve, y con Chrome o Edge se saca fuera del navegador, encima de todo.
- [ ] Sala: probar con dos personas reales, compartir pantalla y grabar con la ventana flotante (se probó en navegador con cámara simulada y el canal imitado, sin sesión del portal).
- [x] **Alojamiento decidido: Vercel** (23 dic 2026). Cloudflare queda preparado (`npm run cloudflare`, `docs/referencia/cloudflare.md`) y se revisa solo si vinext sale de beta, una prueba con sesión pasa completa o Vercel se encarece.
- [x] La imagen al compartir el enlace (`/opengraph-image`) daba 404 porque el idioma la desviaba (23 dic 2026).
- [x] **Reunirse ahora** (23 dic 2026): botón junto a «Agendar Reunión» que pide un título opcional, abre al momento una sala del portal en curso y entra; el enlace se comparte desde la sala. Las salas que nadie terminó se cierran en el cron diario.
- [x] **Correo a cada convocado** (`src/server/reuniones/avisos.ts`): quién convoca, fecha, hora, lugar, agenda y botón a la sala, en el idioma de cada quien; también al cancelar y al iniciar. El estudiante sin cuenta, que antes no recibía nada, lo recibe con enlace de invitado. Prueba: `scripts/probar-reuniones-avisos-bd.ts`.
- [ ] Los correos solo llegan al dueño de la cuenta de Resend mientras no haya dominio: `RESEND_FROM` local es `onboarding@resend.dev` (remitente de prueba). Con el dominio verificado, cambiarlo a `noreply@portal.globaleffect.org` aquí y en Vercel, y reintentar los fallidos.
- [ ] Reunirse ahora: ver el botón y entrar a la sala en el navegador (probado solo contra la base; la sesión de Playwright caducó).

- [x] Reglamento de cada universidad (0232): UCATECI (dic. 2025), UTESA (Res. 03/2026) y UNPHU (VCAC-200-REG-005) leídos del PDF oficial y cargados con artículos y enlace; la UASD sigue con la Res. 2003-084. UTESA: la D reprueba, la retirada no cuenta y el índice va a una décima. UNPHU: nueva regla de repetidas `mejor_aprobada` (`intentosDelIndice`, y en SQL `indice_estudiante`). Mínimo 2.00 en las tres. Ningún índice actual cambió.
- [ ] UCATECI Medicina pide 2.80 y el sistema solo guarda un mínimo por universidad (2.00). Hoy no hay becados en Medicina; si entra uno, hace falta un mínimo por carrera.
- [ ] UASD: su plan operativo de 2026 menciona un reglamento de rendimiento nuevo; revisar si sale.
- [x] Barrido de las 88 pantallas del menú con seis cuentas, a 1280 y 390 px (23 dic 2026): Estados financieros no abría (dos consultas por cuenta en serie; mayor de 19 s a 0,4 s con las mismas cifras), Inventario y Expedientes se salían, menús internos de Reportes y Configuración no mostraban lo abierto, el calendario enseñaba códigos crudos, planilla de servicios en tarjetas en el teléfono, vacío en Calificaciones, contraste y nombres de listas.
- [x] Joven no calificado: sin informe PDF (decisión del usuario, 23 dic 2026).
- [x] El estudiante con patrocinador ve en Servicio mensual su carta del mes: a qué buzón va (el configurado), hasta qué día y su estado. Sin recepción conectada no se le da la dirección.
- [x] Servicio mensual: se entrega hasta fin de mes si no se pone otra fecha (usuario, 23 dic 2026).
- [x] Barrido con sesión real (24 dic 2026): 137 pantallas en tema oscuro a 1280 y 390 px, en claro a 1280 px, y los formularios que se abren desde un botón, a 390 px. Los roles habitudes y dir_habitudes, sin defectos. Corregidos los textos ilegibles en oscuro, los botones de Inventario y Fondos que quedaban fuera de la pantalla en el teléfono, dos tablas que se cortaban y las etiquetas que no estaban unidas a su campo.
- [x] Fichas y formularios largos (24 dic 2026): 58 fichas (con id, edición y arqueo) a 390 px en oscuro y a 1280 px en claro, y los formularios por pasos hasta la revisión final, sin guardar. Corregidos: en el teléfono el arqueo dejaba fuera los campos para contar billetes; la fecha de nacimiento admitía un día futuro (expediente, reclutamiento y nómina, también en el servidor); insignias verdes ilegibles en oscuro; enlaces de «volver» con poco contraste.
- [x] Portal del estudiante con su cuenta (24 dic 2026): 27 pantallas, incluidas su clase, su examen y la revisión del intento, a 390 y 1280 px; y el detalle mensual del presupuesto. Corregidos el hueco de Calificaciones y el enlace de volver que se cortaba en el teléfono.
- [x] Developer con su cuenta (24 dic 2026): 46 pantallas, técnicas incluidas, a 390 y 1280 px. Corregidos un error que se salía de su tarjeta en Herramientas técnicas, etiquetas pegadas a su campo y parejas de fechas que no cabían en el teléfono.
- [ ] Falta barrer: la revisión de una carga de calificaciones, que hoy no tiene ninguna.
- [ ] Elly con Claude **por Cloudflare**, sin clave de Anthropic (24 dic 2026): el código ya lo admite. La URL y el pase ya están en `.env.local` y en Vercel; faltan el saldo y hacer una pregunta real. Después, en Vercel, pasar `IA_PROVEEDOR` de `groq,openai` a `anthropic` y `ANTHROPIC_MODEL` de `claude-sonnet-5` a `claude-haiku-5-5`.
- [x] Vuelven al menú contable impuestos, retenciones, activos fijos, órdenes de compra, terceros y donaciones. Emitir o anular retenciones, crear terceros, la debida diligencia y registrar donaciones o promesas solo pedían sesión: ahora piden `contabilidad.registrar` o `aprobar` (probado con estudiante y docente). Guardar en las seis y aprobar: `scripts/probar-pantallas-contables-bd.ts`. Corregidas las cuotas de una promesa (sumaban céntimos de menos y el día 31 saltaba de mes).
- [x] Retenciones: botón para anular una constancia con su motivo (23 dic 2026, solo con `contabilidad.aprobar`); anular dos veces avisa en vez de decir que se hizo, y la factura admite una constancia nueva.
- [ ] Activos fijos y donaciones en especie: la depreciación mensual y la donación en especie avisan que falta la cuenta y no guardan nada, hasta que el catálogo la tenga (ver «Catálogo contable»).
- [x] Menú de la cuenta: foto, filas más altas, idioma con dos botones y el icono a su tamaño. En el teléfono, la fila de pestañas de un módulo se coloca en la abierta.
- [x] Índice de cada universidad configurable (0231): a letras, retiradas, redondeo y mínimos se suman decimales, repetidas (última o todas) y notas de corte de 0 a 100. El mínimo es el de la universidad y, si no tiene, el general, en todas las pantallas. UNPHU cuenta todas las repetidas. La ficha rechazaba el índice máximo 100, así que la UASD no se podía editar: corregido. Prueba: `scripts/probar-indice-universidad-bd.ts`.
- [x] La portada pública ya no la edita Contabilidad (0231).
- [x] Donde se califica de 0 a 100 (UASD), el expediente, los listados y Elly guardan la nota; antes solo aceptaban letras. Probado contra la base, no en pantalla: las carreras de la UASD no tienen pénsum cargado.

**Cerrado el 22 dic 2026**

- [x] Nombre de la UCATECI (0214): el catálogo decía «Universidad Católica Tecnológica del Cibao»; ahora «Universidad Católica del Cibao», también en la semilla de portales y en las entregas de `docs/tesis`.
- [x] `docs/` reorganizada: diagramas de la tesis en `docs/diagramas/` (editables e imágenes), material de la materia en `docs/tesis/fuentes/`, estándares de pantalla en `docs/referencia/`, y prototipo, sprints y plan original en `docs/historico/`. La lista de lo movido y lo borrado está en `docs/historico/README.md`.

**Cerrado el 21 dic 2026**

- [x] Solicitudes por quién pide (0210): el estudiante solo pide Transporte (pasaje) y Materiales; el personal pide Evento, Actividad (nombre, fecha y presupuesto opcional; solo aprobación, no pasan a cuentas por pagar), Materiales de oficina, Otro y Compra con cotización desde el mismo selector. El servidor rechaza el tipo que no le toca al rol (`tipo_no_permitido`); una vieja conserva su tipo al editarla.
- [x] **Cuatro decisiones aplicadas** (23 dic 2026): el servicio mensual no cuenta horas (parámetro retirado; Elly lo explica); el promedio del liceo se corta; las cartas siguen con aprobación; el combustible lo registra contabilidad en `/contabilidad/combustible` (0227, odómetro opcional) y salió del menú del chofer, junto con gastos y solicitudes.
- [x] **Dinero del combustible** (23 dic 2026, 0228): cada carga elige caja chica, caja general o banco; descuenta, crea su asiento (`PAS_GASTO_COMBUSTIBLE`; en caja chica lo crea la reposición) y al anular lo devuelve. Prueba: `scripts/probar-combustible-bd.ts`.
- [x] **Anuncios de la portada** (23 dic 2026, 0229): en Configuración › Anuncios se suben imágenes, videos (hasta 20 MB) o afiches que pasan en diapositivas sobre el fondo, y se cambia el fondo (video o foto) o se vuelve al original. Archivos en el bucket público `portada`.
- [ ] Combustible: el catálogo no tiene cuenta propia, va a «Transporte de Estudiantes» (5.2.4.2.4). Se cambia en Configuración contable.
- [ ] Las dos cajas chicas están en cero y sin billetes: hoy no pueden pagar combustible.
- [x] **Chofer con un solo botón** (23 dic 2026): el viaje sale puesto por la hora, se activa una hora antes y de noche espera a que todos marquen «Terminé».
- [ ] Chofer: probar iniciar y terminar en el teléfono con un viaje real. La lógica está probada en la base (`scripts/probar-viaje-chofer-bd.ts`); en el navegador solo se vio la pantalla, porque iniciar avisa a estudiantes.
- [x] **Quien registra no aprueba** (23 dic 2026): `debeAprobarOtro` en órdenes de compra, fondo de pasaje, nómina, conteo de inventario y asientos manuales. Rechazar una orden de compra no comprobaba permiso y el fondo de pasaje pedía solo registrar: corregido. Cuentas bancarias se cambian con `contabilidad.configurar`, no por rol.
- [x] **Asistente del contable** (23 dic 2026): botón en Configuración › Permisos › Por persona. Prueba: `scripts/probar-asistente-contable-bd.ts`.
- [x] Bitácora contable: las acciones con nombre propio (órdenes de compra, terceros, donaciones…) chocaban con `bitacora_accion_check` y no se guardaban; `fijarAccion` las traduce.
- [x] **Formularios al centro y por pasos** (23 dic 2026): `SidePanelForm` es una ventana al centro; con más de 6 campos se reparte solo en pasos y termina en una revisión (`ui/pasos-formulario.tsx`). `FormularioGuiado` recupera el paso a paso sin interruptor. Deja sin efecto la migración pendiente al panel lateral.
- [x] Combustible y odómetro del chofer (0211), solo registro; ver abajo.
- [x] Entrevista: Elly escucha la respuesta entera de cada pregunta (lo dicho desde la pregunta hasta la siguiente); la pregunta en curso muestra «Escuchando la respuesta…» y su respuesta se va completando; al hacerse la siguiente o al pausar se pide una última vez. Sin probar con voz real.
- [x] Reuniones (0212): al agendar se elige plataforma (sala del portal, Meet, Zoom, Teams, Webex, Whereby, Jitsi u otra), recordatorio (10/15/30/60 min o 1 día, push y campana, también a estudiantes), repetir (semanal, quincenal, mensual; cancelar esta y las siguientes) y agenda (visible al redactar el acta).
- [x] Sala nativa (0213): videollamada WebRTC en `/calendario/reuniones/sala/[id]`, hasta 6 personas, señal por canal privado de Realtime que la base solo abre a organizador y convocados (`puede_entrar_sala`, probado en SQL).
- [x] Sala nativa rehecha (22 dic 2026, 0219 y 0220): vista previa con cámara y micrófono, quién habla, mano, reacciones, chat, pantalla compartida destacada, silenciar a los demás, calidad según cuántos son y reconexión sin sacar a nadie. Corregido: un error pasajero al entrar expulsaba con «No tienes acceso».
- [x] Asistencia de la sala: entrada, latido y salida los anota el servidor; marca «asistió» desde 5 minutos (o un tercio de la reunión); lo corregido a mano manda; al terminar una virtual, quien no llegó queda ausente (en híbridas no). Acta en `/calendario/reuniones/acta/[id]` (PDF, Word, Excel, CSV) y Reportes › Reuniones.
- [x] Notas de Elly: cada navegador transcribe su micrófono (se sabe quién habló), cada persona puede excluirse, y Elly propone la minuta; no se publica hasta que quien dirige la guarda.
- [x] Grabación (video o solo audio) en el navegador de quien dirige, por partes al bucket privado `grabaciones`; tope de 2 h por grabación y 600 MB en total (Supabase gratis trae 1 GB para todo el portal).
- [ ] Notas de Elly: probar con voz real (se probó con reconocimiento y respuesta de IA simulados) y en teléfono, donde el reconocimiento puede chocar con el micrófono de la llamada.
- [ ] Grabación: comprobar que sigue bien con la pestaña detrás (al compartir pantalla) en un equipo real.
- [x] Grabaciones: duran 30 días y las borra el cron diario (`purgarGrabacionesViejas`); el acta dice qué día. La reunión mensual es presencial y no pasa por la sala.
- [x] Sala para 50 personas con el servidor de video de Cloudflare (`sfu-cliente.ts`, `/api/reuniones/[id]/sfu`); sin `SFU_APP_ID` sigue la malla de 6. Probado el 22 dic 2026 contra el servicio real, todo desde una sola Mac: 16 personas con una sola cámara encendida (todas reciben la voz de todas a los 6 a 9 s) y 3 con cámara (pantalla, recarga, cámara apagada 37 s y grabación). 50 es el tope puesto, no una cifra probada.
- [ ] Sala con muchas cámaras: con 7 y 10 encendidas en la misma Mac hubo videos y voces que no llegaron (la red perdía paquetes y el equipo iba cargado; no está demostrado que sea solo eso). Repetir con equipos separados.
- [x] Clase en línea en la sala (0221): «Dar la clase en línea» desde la clase, estudiantes convocados con cámara y micrófono apagados, y la lista pasa a la asistencia de la clase sin pisar lo marcado a mano. Una clase olvidada abierta la cierra el cron.
- [x] Permisos (0222): grupo «Reuniones y clases en línea» con ver todas, grabar, notas, reporte y clase en línea; además «Editar los datos y parámetros» y «Registro de actividad», que iban fijos al rol. `landing.administrar` ya basta para guardar anuncios (antes la acción pedía además ser admin u owner).
- [x] Transcripción de Elly: se exporta desde el acta (PDF, Word, Excel, CSV) y se borra a los 30 días con el borrador no guardado; la minuta guardada se queda. Sin permiso de padres: todo estudiante activo es mayor de edad (dicho por el usuario, 22 dic 2026).
- [x] Estudiantes en el teléfono (22 dic 2026): una fila de acciones en vez de tres («Exportar por estado» dentro de Exportar, «Subir calificaciones» en ⋯), filtros en dos columnas iguales, orden y vista en una línea, contacto de «En riesgo» en una fila y ficha con la foto junto al nombre. La rejilla de filtros vale para todas las listas (`FilterBar`). Administración tiene Expedientes en la barra inferior en vez de Materiales. Corregida la fecha del tablero, que salía distinta en servidor y navegador.
- [x] Reuniones: módulo propio en el menú de owner, developer, admin, Contabilidad y Chofer (antes, pestaña de Calendario o sin entrada).
- [x] Push: un aviso creado segundos después de abrir una página se quedaba esperando a que alguien volviera a entrar. Ahora sale siempre; el candado de un minuto queda solo para los recordatorios. Probado en un iPhone real el 22 dic 2026.
- [ ] Servicios opcionales de Cloudflare, apagados hasta que tengan clave (24 dic 2026, pasos en `docs/referencia/cloudflare.md`): Turnstile (comida, transporte y recuperar contraseña) y AI Gateway (gasto de Claude). La puerta de IA no se ha probado con una cuenta real.
- [ ] Push con el portal cerrado (todos los recordatorios: sin esto solo salen si alguien está usando el portal): crear en Supabase › Integrations › Cron un trabajo por minuto a `/api/cron/correos?rapido=1` con `Authorization: Bearer CRON_SECRET`. Falta la dirección de producción y confirmar `CRON_SECRET` en Vercel.
- [x] Sala: las claves del servidor de video valen con cualquiera de sus nombres (`SFU_APP_*` o `TURN_KEY_*`, incluso mezcladas; `sfu-claves.ts`). No hay que renombrar nada en Vercel.
- [x] Sala: cada control lleva su nombre; «Terminar reunión» / «Salir de la reunión» en rojo y más grande (petición expresa del usuario: excepción a «rojo solo en la confirmación final»). En el teléfono, cinco controles y el resto en «Más».
- [x] Enlace para compartir la reunión (0223): se entra con cuenta del portal o como invitado con su nombre, y alguien de la reunión lo admite (en una clase, solo quien la da). El invitado recibe una identidad temporal al ser admitido, solo para el canal de esa sala, que se borra al terminar o al sacarlo; sale en el acta como «Invitado sin cuenta». Un «terminar» falso por el canal ya no echa a nadie: cada navegador lo confirma con el servidor.
- [x] Invitado sacado de la sala (26 dic 2026, `0240`): el servidor guarda sus sesiones de video y las cierra al retirarlo. Falta verlo en una reunión real.
- [x] Avisos: todo lo que entra en la campana sale al teléfono (antes solo solicitud, rendición, reunión y transporte). Recordatorios nuevos (`recordatorios.ts`): clase 30 min antes (estudiante y docente), tarea o examen sin entregar a 24 h y 3 h, tareas de trabajo hoy y mañana, reunión mensual víspera y mismo día, servicio 7, 2 y 0 días antes, correo al patrocinador 5, 2 y 0 días antes, y prematrícula a 2 días de cerrar. El material y los anuncios de clase ahora también avisan a sus estudiantes. `npx tsx scripts/probar-recordatorios-bd.ts`.
- [x] Fechas de la reunión mensual: desde enero de 2027 salen solas (`0243`). El límite del servicio, si no se pone, sigue siendo el último día del mes.
- [ ] Contratar Supabase Pro (decidido el 22 dic 2026): sube de 100 a 2,500 mensajes por segundo y de 1 a 100 GB de archivos. Después, `GRABACIONES_MAX_GB=50` en Vercel (sin ella el tope de grabaciones es 0.6 GB).
- [ ] Sala nativa: probada con varios navegadores en la misma máquina (22 dic 2026); falta entre dos equipos reales y con datos móviles.
- [ ] Sala: clave TURN aparte (Realtime › TURN Server) para quien esté detrás de una red cerrada o con datos móviles. Opcional; comparte los 1,000 GB gratis. Si se crea, antes hay que tener las dos `SFU_APP_*` puestas, porque hoy el video usa las `TURN_KEY_*`.
- [x] Supabase › Realtime › Settings: desactivar «Allow public access» para que solo funcionen canales privados. Hecho por el usuario el 22 dic 2026.
- [ ] Probar en el navegador: crear un evento como personal, ver que el estudiante no lo ofrece, registrar una carga con foto desde el teléfono del chofer.

**Cerrado el 15 dic 2026**

- [x] Botones con verbo primero (skill `vectorlab-ux-skills:verbs`): 61 etiquetas de acción en es y en. «Nuevo/Nueva X» pasa a «Crear X» (proyecto, tarea, solicitud, expediente…), «Agregar X» (proveedor, materia, universidad…) o «Registrar X» (recibo, asiento, factura, movimiento, promesa); las confirmaciones pierden el «Sí,» delante («Eliminar definitivamente», «Cerrar el período»); «Continuar» del examen es «Continuar examen»; el «Listo» del selector de fecha es «Cerrar»; tres etiquetas salen de Title Case. Los títulos de panel («Nuevo expediente») se quedan. `docs/ux-rules.md` regla 5 ya no pone «Nuevo expediente» de ejemplo.
- [x] Sistema de diseño publicado (privado) con los tokens de `globals.css` en claro, oscuro y acento negro: https://claude.ai/artifact/ByUUUpajhWMm7FPhStAyXd. Clasificación de las skills de Claude en `docs/referencia/skills-de-claude.md`.

- [x] Contraste (skill `antislop-human`, verificado con su `contrast-check.py`): `est-*` y `pri-*` oscurecidos lo justo para que su texto llegue a 4,6:1 sobre su tinte (antes desde 2,84) y con valores propios en `.dark` (antes 2,77–3,47 sobre la tarjeta); el texto de `INSIGNIA_SEMAFORO` un paso más oscuro (#177A52, #A25904) con el tinte SEMAFORO intacto y el token de estado en oscuro; 20 usos de `text-marca-500` como texto (pestaña activa de la barra inferior, barra de ajustes, cifras de nómina, inventario y activos fijos) pasan a `marca-700` (5,7:1); el anillo de foco del botón pasa de `brand-200` (1,30:1) a `--color-marca-500` (3,02 sobre el lienzo), que sigue al acento azul o negro, y a #3faacb en oscuro.
- [x] Enlace «Saltar al contenido» (WCAG 2.4.1, nivel A) en `app-shell.tsx`: primer Tab de toda pantalla interna, invisible hasta el foco; `<main id="contenido" tabIndex={-1}>`.

- [x] Gráficas (skill `dataviz`, su `validate_palette.js`): la serie por defecto eran cinco azules y grises en ciclo (falla de croma, banda de luz y ΔE 12 entre vecinos; con seis series se repetían) y `SERIE` estaba definida sin usarse. Ahora `SERIE_GRAFICO` = la marca (por variable, sigue el acento) y siete tonos de la paleta ampliada en un orden que pasa las cinco pruebas en claro y en oscuro (peor vecino ΔE 19,3 deuteranopía); arena y frambuesa salen; de la novena serie en adelante, gris. Norma al día en `CLAUDE.md`, `AGENTS.md`, `design-system.md` y `09-sistema-visual.md`.
- [x] Móvil (skills `antislop-layoutmobile`/`antislop-ui`): `/inicio` con toques de 44 px en táctil (avisos, pestañas, nombre de proyecto), cifras del owner apiladas bajo 640 px y lateral en dos columnas entre 768 y 1023 px; 43 pares blanco sobre `marca-500` (3,42:1) pasan a `bg-primary text-primary-foreground` en 29 archivos; 8 rejillas de 3 campos se apilan en el teléfono (nómina, orden de compra, calculadoras, reuniones, asiento). Sin verificar en navegador: falta sesión en `10.0.0.174:3000`.

- [x] Reuniones (`hub-reuniones.tsx`), tarjeta sin aspecto de plantilla: el estado con `StatusBadge`; tipo y folio como texto («Folio 010», ya no `#010` en mono turquesa); sin el icono de chispas en «Híbrida» (ahora `MonitorSmartphone` y la modalidad como dato); fecha legible («30 nov 2026») y hora sin mono; sin las líneas de arriba y abajo de la fecha; participantes como caras (5) con su número y el anfitrión, la lista completa al lector y al pasar el puntero; sin la fila de acciones vacía y sin el hueco por estirar la tarjeta; filtros sin cortar («Todos los…»). Sin verificar en navegador.

- [x] Calendario (`calendario-base.css` e `-interno.tsx`): los orígenes que no son trabajo ya no son cuatro turquesas, negro y gris (no se distinguían y el blanco sobre `marca-500` daba 3,42:1). Ahora cada uno va en su tono suave de la paleta ampliada (evento cielo, reunión lavanda, cita coral, clase menta, asignación ciruela, foro lima, solicitud arena; tareas y actividades por su estado, y sin estado en marca suave), con el `-700` sobre el `-50` entre 4,66 y 7,36:1. La leyenda de origen muestra el chip de color. Las pastillas de las vistas de semana y lista pasan de 10 a 11 px y son redondas; sin el punto repetido en la leyenda de estado ni la línea encima. `/calendario` usa `PageHeader`. Sin verificar en navegador.

- [x] Paginación en todas las listas (`src/components/app/paginado.tsx`, `<Paginado>`): 25 filas a la vez, sin controles si caben; rango «26–50 de 120» y flechas de 36 px (44 en táctil); vuelve a la página 1 si un filtro cambia el total; al imprimir o guardar en PDF muestra todas las filas. Envuelve las filas de 81 tablas y 133 listas (más las tarjetas de Reuniones). Fuera a propósito: reportes y libros contables (son documentos), editores y tablas con campos de formulario (un campo en otra página no se enviaría), detalle y líneas de nómina, presupuesto, rendición, matriz de roles, permisos, chat de Elly, mapa del sitio, exámenes y asistencia. Expedientes y registro de actividad siguen paginando en el servidor; Expedientes repite ahora los controles al pie y las flechas son redondas.
- [x] Proyectos: selector Tablero/Lista en píldora y con 44 px en táctil; «Crear proyecto» a tamaño normal. El tablero (kanban) no se pagina.
- [x] Proyectos: alta y edición en `SidePanelForm` (19 dic 2026): a la vista solo el nombre; responsable, estado, descripción y fechas en «Más detalles». Sin verificar en navegador.

**Cerrado el 19 dic 2026**

- [x] `EncabezadoPagina` → `PageHeader` en las 17 pantallas que quedaban fuera de Contabilidad (académico, 360,
  calificaciones, universidades, carreras, reuniones, patrocinador, en riesgo, costo por estudiante, roles de
  proyectos, línea de tiempo, sitemap, chat IA, banner del portal y cabecera del estudiante). Sin cambio visible:
  ni antetítulo ni subtítulo se pintaban. En Roles de proyectos, «Volver a proyectos» era un enlace con caja
  propia: ahora `Button` secondary. Contabilidad sigue con el viejo (ESLint la deja fuera a propósito).
- [x] `EstadoVacio` → `EmptyState` en los 33 vacíos de 26 archivos fuera de Contabilidad. Con botón: los que ya
  lo tenían, expediente inexistente («Volver a expedientes» pasa de encima del vacío a su acción), patrocinador
  sin becados («Asignar beca», con el mismo permiso que el botón de arriba), Permisos sin resultados («Limpiar
  búsqueda») y la línea de tiempo vacía («Ir a proyectos» o «Ver todo lo que hay», con su frase). Solo lectura
  con frase de a quién pedirlo: materias del docente y becados del patrocinador sin permiso. El resto, solo
  lectura: la acción ya está a la vista en la misma pantalla (formularios de pensum, carrera, solicitud, costos)
  o el vacío es informativo (sin estudiantes en riesgo, sin incidencias). Sin ver en navegador: el vacío nuevo
  es más alto y lleva borde de tarjeta.
- [x] `FilaChips`/`ChipFiltro` fuera de Contabilidad (19 dic 2026). Ninguno pasó a `FilterBar`: los 7 vivos eligen
  QUÉ se ve (período de calificaciones del estudiante, rango de Actividad, rol en Permisos, tramo y familias de la
  línea de tiempo, origen del calendario del estudiante, período en Costos e Historial de la ficha), sin lista que
  buscar, y `FilterBar` siempre pinta un buscador. Van a `FilaPildoras`/`PildoraFiltro`
  (`src/components/app/pildora-filtro.tsx`): enlace con `aria-current` si vive en la URL, botón con `aria-pressed`
  si es estado del componente (el período de una ficha no debe acabar en la URL). Mismo chip que `FilterBar`:
  30 px (44 en táctil), píldora y lo activo en marca. `PILDORA_FILTRO.activa` pasa de tinta a marca, así que los
  chips de los chats de IA también. Fuera el icono arriba de cada chip (estilo Airbnb); queda solo donde distingue
  (rol, origen, familia). Sin ver en navegador. Borrado `FiltrosExpedientes` (sin uso y con botón «Aplicar»).
- [x] **Fallo de `SidePanelForm` (19 dic 2026):** «Más detalles» plegado se DESMONTABA, así que sus campos no
  viajaban en el FormData y editar sin desplegar vaciaba en la base lo que no se veía (en Proyectos, `72204b65`:
  responsable, descripción, fechas y estado). Ahora se oculta con `hidden` y siempre se envía; si un campo plegado
  no pasa la validación del navegador, se despliega solo (`onInvalidCapture`).
- [x] Altas y ediciones en diálogo → `SidePanelForm` (19 dic 2026), lo obligatorio a la vista y lo demás en
  «Más detalles»: evento del calendario (alta; la edición sale del detalle con «Editar evento», sin modal sobre
  modal), actividad de proyecto, tarea del tablero y «Agendar
  reunión» (extraído a `reuniones/formulario-agendar-reunion.tsx`; el hub baja de 1105 a 765 líneas). De paso, la
  fecha por defecto de reunión sale de `claveDia()` (antes `toISOString`, regla 12). Siguen en
  diálogo, a propósito: detalle de evento, minuta y cancelación de reunión, comentarios de tarea. Sin ver en
  navegador. En reunión, modalidad y enlace quedan en «Más detalles»: si se elige virtual sin enlace, el aviso
  sale al enviar.
- [x] Formularios dentro de la lista → `SidePanelForm` (20 dic 2026): tarea de Clases 360 (título y período a la
  vista), materia de Académico (nombre), materia y ventana de Prematrícula 360 (nombre y cupo; período, tanda y
  fechas) y la carga de calificaciones (ahora botón «Subir calificaciones» como acción principal de la página; se
  abre solo si llega `universidadInicial` desde Estudiantes). Clave nueva `global360.editSubject`; el lápiz de cada
  materia decía «Guardar». Sin ver en navegador.
- [x] Entregas tardías: desmarcar la casilla no hacía nada (no se envía y el servidor leía `!== "false"`). Ahora
  va un oculto «false» y el servidor solo permite si llega «true» (o si no llega nada, como antes para otros).
- [x] Normas alineadas con el código: colores de estado, botón en píldora, campos de 40 px y chip activo en marca
  en `ux-rules.md`; `StatusBadge` con punto + texto en `ux-rules.md` y `design-system.md`; hex de la marca
  (#177a99, #156f8c, #74c5dd) en `CLAUDE.md`, `AGENTS.md`, `design-system.md` y `09-sistema-visual.md`.
- [x] Alta de expediente: ya era un `SidePanelForm` de 6 campos (`nuevo-expediente.tsx`, con `?accion=nuevo` desde
  ⌘K e Inicio), que es lo que pide §6. El diálogo de 6 secciones (`FormularioExpediente`, `LectorFicha`) era código
  muerto: retirado, junto con la acción `leerFichaEscaneada` que solo él usaba.
- [x] Limpieza visual fuera de Contabilidad (20 dic 2026): 114 radios viejos → `rounded-control`/`card`/`hoja`, 107
  textos de 10–11 px → 12 px (quedan a propósito las iniciales de avatar y logos y los contadores en círculos de
  16–18 px), 11 `<button>` con caja propia → `Button`, campos nativos del alta de inventario con `campo`, y el filtro
  de Materias de 360 en vivo con `FilterBar` (sin «Aplicar»). Siguen con «Aplicar», a propósito: Auditoría (rango de
  fechas) y la consola de consumo de IA (rango «últimos N»). Sin ver en navegador: la barra inferior móvil pasa de
  11 a 12 px; mirar que no se corte en teléfonos estrechos.
- [x] Etiquetas de botón: «Crear anuncio», «Editar preguntas», «Ver estudiantes», «Enviar correo», «Escribir por
  WhatsApp», «Editar parámetros y reglas» y sentence case en «Girar cámara», «Ajustar presupuesto» y «Finalizar
  viaje» (estaba en mayúsculas). La asistencia de una reunión mostraba el valor crudo («asistio»): ahora
  `reuniones.asistencia.*` y píldora estándar.
- [x] Corrección (20 dic 2026): la tarea rápida y la bitácora de Hoy (`colaborador/vista-hoy`) y los diálogos de editar,
  asignar y comentar tarea de `torre-dialogos` se dieron por convertidos a panel, pero eran código muerto: se
  borraron (con sus acciones `avanzarTarea`, `editarTareaTorre`, `comentarTarea`, `comentariosDeTarea`).
  `torre-dialogos` queda con `AvisoError` y `CLASE_SELECT`, que usa el equipo de un proyecto.
- [x] Ventana del fallo de «Más detalles» (00:05–00:12 del 20 dic, más el despliegue): consulta de solo lectura,
  ningún proyecto modificado entre las 00:00 y las 02:00. No se perdió nada.
- [x] Código muerto borrado (git lo guarda): `torre-equipo`, `torre-tareas`, `torre-proyectos`,
  `gestion-patrocinadores`, `colaborador/vista-hoy` e `inventario/tabla-activos`. Las rutas viejas de la Torre de
  control redirigían a `/bandeja` (que solo redirige otra vez): ahora a `/inicio` y `/inicio?vista=equipo`. Fuera los
  `--chart-1…6` de `globals.css` (sin uso, con ámbar/violeta/esmeralda).
- [x] **Elly AI en el catálogo de universidades (20 dic 2026):** al cargar materias, subir el pensum en PDF o foto y
  Elly lo pone en el cuadro (mismo formato de la carga manual) para revisarlo antes de guardar; al crear o editar
  una universidad, subir el reglamento (opcional) y Elly propone puntos por letra, letra mínima, retiradas, redondeo,
  índices mínimos, créditos, vigencia y resumen, SIN marcar «Reglas confirmadas». Alerta activa en Inicio
  (`reglas_indice_sin_confirmar`, proveedor `academico`, de fábrica para admin) por cada universidad activa sin
  reglas confirmadas. Sin probar en navegador.
- [x] **UTESA, oferta completa (20 dic 2026):** 24 pensums oficiales descargados de utesa.edu (sede Santiago) a
      `docs/PENSUMS/UTESA/` (ignorada por git). 22 cargados al catálogo con su lista en `db/datos/pensum-utesa-*.txt`
      (1.766 materias; sin las opciones de electiva, como en UCATECI; prerrequisitos que el PDF cita y no existen en el
      pénsum, anotados y omitidos). **Medicina y Nutrición** son escaneos sin texto: subirlos con «Leer el pensum con
      Elly AI» cuando haya clave de IA. PUCMM salió del catálogo (migración 0207); sus 3 becados quedaron sin universidad.
- [ ] **Pensums y reglas por investigar** (pendiente de la extensión de Chrome, decisión del usuario: se cargan como
  propuesta sin confirmar): UASD con 15 carreras sin pensum (uasd.edu.do
  solo publica listados de oferta y su visor de planes no carga: subirlos con «Leer el pensum con Elly AI»). Reglas del
  índice: cargadas las cuatro de su reglamento oficial (0232, 23 dic 2026). 12 de 13 becados sin carrera asignada.
  Decidido el 23 dic 2026: el índice es el de cada universidad y todo se configura en su ficha.
- [x] **Subida directa con progreso real (20 dic 2026, decisión del usuario):** el navegador sube a Storage con una
  URL firmada de un solo uso (bucket privado temporal `subidas`, migración 0203; `prepararSubida` firma
  `<usuario>/<uuid>.<ext>`, tope por tipo y 60 por hora); la acción lee con `leerArchivos(datos, campo, usuario.id)`,
  que rechaza rutas ajenas y entrega un `File` a la validación de siempre, y borra con `soltar()`. Lo abandonado lo
  barre el cron diario a las 24 h. Arregla de paso el tope de ~4,5 MB de Vercel (antes, archivos más grandes
  fallaban en producción pese al `bodySizeLimit` de 12 MB). `CampoArchivo` (`components/app/`): arrastre con
  animación (respeta movimiento reducido), vista previa, barra real, cancelar, reintentar, varios a la vez y
  `reducirImagenes` (fotos de Habitudes a ~300 KB en el teléfono). Migradas 22 subidas: entrega de tarea y buzón,
  portada de clase, adjunto y material de clase, editar tarea, pregunta de archivo de examen, materiales de
  academia, foto y lector en papel del expediente, logo de universidad, archivos académicos, importación de
  calificaciones, cotización (compra, solicitud dinámica, reemplazo), rendición y su OCR, visita a liceo, clases de
  hoy, recursos de Habitudes y evidencia de servicio. Sin probar en navegador.
- [x] Récord del liceo (reducción a 2000 px para el OCR, lee solo al terminar de subir), foto de perfil (se reduce
  en el servidor con sharp a 360 px; los avatares quedan siempre en `.jpg`) y adjuntos del chat de Elly AI
  (`abrirAlMontar`: el clip abre el selector directo) también en `CampoArchivo` (20 dic 2026).
- [ ] Siguen con el input de antes: las dos de Contabilidad (`acciones-factura`, `formularios-banco`: su equipo) y, a
  propósito, el CSV del pensum y el escáner QR (se leen en el navegador, no suben nada). `SidePanelForm` no tiene forma de
  desactivar solo su botón de guardar: mientras sube, lo frena la validez nativa del formulario.
- [x] **Velocidad, primera tanda (20 dic 2026, medida con el build):** el login baja de 272 a 69 KB de HTML y la
  portada de 511 a 309 KB (el layout raíz manda solo los textos de las rutas públicas; el juego completo lo pone
  el layout del portal); Elly AI flotante en diferido (fuera del JS de todas las páginas); supabase-js del login
  solo al pulsar «Google»; el motor de prioridades y las solicitudes por atender se calculan una vez por
  petición (antes layout y página repetían); pool de la base de 2 a 6 conexiones y 20 s de inactividad;
  presencia y auditoría del login después de responder; la barra inferior móvil ya no precarga pestañas enteras.
- [x] El armazón se pinta sin esperar insignias ni campana (`components/layout/diferido.tsx`, 20 dic 2026); fuentes
  pesadas de la portada fuera de `public` (`/media-fuente/`, ignorada).
- [x] `getClaims()` en vez de `getUser()` en proxy y `auth.ts` (llaves ES256 confirmadas en el JWKS, 20 dic 2026):
  una sesión revocada en Supabase vale hasta que caduca su token (≤ 1 h); desactivar una cuenta sigue siendo inmediato.
- [x] **Anthropic como proveedor de Elly** (21 dic 2026, `src/lib/anthropic-cliente.ts`): producción con
  `IA_PROVEEDOR=anthropic`, sin más proveedores (decidido el 22 dic 2026); en desarrollo los gratuitos (`groq,gemini`). Claude solo entra si la lista lo nombra.
- [ ] **Claves de IA:** Elly usa Claude Haiku por Cloudflare, sin clave de Anthropic (ver «Elly con Claude por Cloudflare», arriba). Cuando funcione en Vercel, quitar las claves de Groq, Gemini y OpenAI.
- [ ] El presupuesto mensual de IA (`asistente.presupuesto_mensual_usd`) solo informa, no corta: el tope de gasto se pone en la puerta de Cloudflare (AI Gateway › Policies).
- [x] Velocidad (21 dic 2026): el orbe de Elly de la barra inferior se carga aparte (`next/dynamic`, sin `motion` ni
  `thinking-orbs` en el juego base); `push_despacho` se intenta como mucho una vez por minuto POR INSTANCIA antes de
  tocar la base; `dispositivo_confiable.ultimo_uso` se anota como mucho una vez por hora; las fechas del sitemap
  las calcula `scripts/fechas-sitemap.mjs` en `prebuild` (antes la función trazaba el repositorio entero).
- [ ] Velocidad, lo que queda: `contab` (135 KB) sigue en el juego base del portal (sacarlo pide tocar las pantallas de Contabilidad).
- [x] Choques con VectorLab: se queda el estándar del portal (decisión del usuario, 20 dic 2026); 4 pesos, cuerpo
  14 px, 120/160/240 ms y pastilla de 22 px son norma propia (`docs/ux-rules.md`).
- [x] Formularios de página propia (alta de inventario, edición del expediente, rendición, documento de IA, viaje
  puntual) pueden quedarse: `PasoFormulario` es la sección aprobada.
- [x] **Permisos abierta al admin (decisión del usuario, 20 dic 2026):** la pantalla, sus consultas y sus acciones
  piden `usuarios.administrar`, la misma puerta que el menú (antes solo owner: el admin veía la entrada y rebotaba).
  Sin migración. Para que no sea una escalada, `src/lib/permisos-edicion.ts` pone topes que la acción aplica y la
  pantalla refleja: un admin no toca su propio rol, ni sus excepciones, ni cuentas owner/developer, y solo reparte o
  retira permisos que él mismo tiene; lo técnico sigue sin repartirse. La tarjeta de tope de IA por persona solo sale
  a quien pasa `requerirGestorCuotasIA`. Sin probar en navegador con una cuenta admin.
- [x] «Aplicar» en Auditoría y en la consola de consumo de IA: se quedan (decisión del usuario, 20 dic 2026). Filtran
  por rango de fechas y un rango a medio elegir dispararía consultas inútiles; anotado como excepción en
  `docs/ux-rules.md` regla 4.
- [x] Borde de los campos a 3:1 (WCAG 1.4.11, decisión del usuario, 20 dic 2026): token `--line-field`
  (`border-linea-campo`) en la utilidad `campo`, `#808b98` en claro (3,46:1 sobre blanco, 3,05:1 sobre el lienzo;
  antes `linea-fuerte`, 1,4:1) y `gray-500` en oscuro. Los separadores siguen en `linea-fuerte`. Los campos se ven más
  marcados en toda la app: mirarlo en pantalla.
- [x] 36 claves huérfanas fuera de es/en: los `*.pasos.*` de formularios que ya no usan `PasoFormulario` (proyecto,
  tarea, evento, materia, clase 360, patrocinador, academias, solicitud, reunión, torre) y `academic.apply/clear`.
  Comprobadas una a una contra los archivos que cargan su espacio de nombres, con usos dinámicos. Los `contab.*`
  no se tocaron (los mantiene su equipo).
- [ ] Revisión de todo (19 dic 2026), lo que queda de la migración fuera de Contabilidad: `FormularioGuiado` en 18,
  `rounded-md/lg/xl` 131 usos en 41 archivos, texto de 10–11 px 125 usos en 46 archivos y 9 archivos con
  `<button>` propio. Los `uppercase` restantes son legítimos (iniciales, extensiones, QR, landing).
- [~] Error «Slot failed to slot» de `/expedientes` (21 dic 2026): la causa más probable era que Dialog,
  Primitive y Collection de Radix traían su propia copia vieja de `@radix-ui/react-slot` (1.3.0, la que no
  resuelve hijos «lazy»); el arreglo de antes solo subió la copia directa. Ahora `overrides` en `package.json`
  deja una sola (1.5.4). Falta confirmarlo abriendo `/expedientes` con sesión en desarrollo.
- [x] Topes por IP compartidos (21 dic 2026, migración 0208 `limite_frecuencia`): login, recuperar, segundo
  paso, formularios públicos y webhooks cuentan en la base (clave en SHA-256), no por instancia; si la base
  falla, se usa la memoria de la instancia.

**Abierto que apareció el 15 dic 2026**

- [ ] Accesibilidad que queda (revisión WCAG 2.1 AA, 15 dic 2026), pendiente de decisión porque cambia el aspecto de todo:
  - Borde de los campos (`line-strong` #d3d9df) 1,42:1 y del botón secundario 1,25:1 (WCAG 1.4.11 pide 3:1): mínimo `#8f9498`; en oscuro `#535050` → `#666363`.
  - Resaltado de foco de menús y selects (`bg-accent`/`bg-muted`) 1,10:1 sobre blanco: necesita un anillo interior o un fondo de marca más fuerte.
- [ ] Botones de solo sustantivo que no empiezan por «Nuevo» («Detalles», «Configuración» en menús ⋯): la pasada de verbos solo miró «Nuevo/Nueva», «Sí,», «Listo», «Continuar» y Title Case.
- [x] Normas que no cuadran con el código: alineadas el 20 dic 2026 (ver arriba). Queda `--chart-1…6` con ámbar/violeta/esmeralda en `globals.css`, sin uso.

**Cerrado el 14 dic 2026**

- [x] Botones y campos con la misma forma: los campos de una línea pasan a píldora (`rounded-campo`, como el botón) y el área de texto a `rounded-area` (20 px). Aplicado en los primitivos (`Input`, `Select`, `CampoFecha`, `ComboboxBuscador`, `SelectBuscable`, `Textarea`) y en ~85 campos nativos sueltos que usaban 12 px o `rounded-md`; el botón de archivo (`file:`) también en píldora. Normas al día (`CLAUDE.md`, `AGENTS.md`, `design-system.md`, `09-sistema-visual.md`).
- [x] Alto, fondo y foco iguales en todos los campos: utilidad `campo` en `globals.css` (40 px, 44 táctil, `bg-campo`, borde `linea-campo` (3:1 desde el 20 dic 2026), halo de marca, borde SEMAFORO si es inválido). La usan los primitivos (`Input`, `Select`, `Textarea`, `CampoFecha`, `ComboboxBuscador`, `SelectBuscable`) y los 84 `<input>`/`<select>` nativos que tenían su propia cadena (32–48 px, `bg-card`, cuatro focos); en filas de tabla, `campo h-8 px-3 text-sm`. `e2e/ux-guard.spec.ts` ahora espera 40/44 (32 compacto).
- [x] Todo campo a 40 px (decisión del usuario, 14 dic 2026), login incluido: fuera los altos propios (`h-7`…`h-12`) de 75 campos en 38 archivos y la variante compacta de tabla; el botón del ojo de la contraseña en píldora. En táctil siguen a 44 px por el objetivo mínimo de toque.
- [x] Botones de las pantallas de acceso (entrar, Google, recuperar, clave nueva, código por correo, segundo paso) de 48 a 40 px, a juego con sus campos; esqueletos de carga igual.
- [x] Auditoría UX de las pantallas de acceso (14 dic 2026): en táctil los botones se quedaban en 40 px mientras los campos subían a 44; ahora llevan `pointer-coarse:h-11` (botones y esqueletos) y la sacudida del aviso de error pasa de 350 a 300 ms (token de movimiento).
- [x] «Volver al inicio», el logo y «Otro método» (segundo paso) de las pantallas de acceso a 44 px de alto (con margen negativo para no mover el formulario); «Otro método» gana además su anillo de foco.
- [x] Texto gris `tinta-3` (`--ink-3`) de #647080 a #606b7b: sobre el lienzo #eef1f4 daba 4.44:1 y no llegaba al 4.5 de AA; ahora 4.77 (revisión antislop-ui del acceso, 14 dic 2026).
- [x] Fondo de trazos del acceso (`campo-particulas.tsx`) quieto en reposo (decisión del usuario, 14 dic 2026): sin deriva; se anima solo mientras el ratón o el lápiz se mueven y el bucle se apaga al asentarse; el dedo no lo mueve, así que en el móvil queda fijo. Medido: 0 cuadros en reposo (escritorio y móvil) y 0 con el ratón quieto encima.
- [x] Revisión de móvil del acceso (antislop-layoutmobile, 14 dic 2026): sin desborde de 320 a 1280 px y tres estados reales (franja de foto de 64 px, 160 px y pantalla partida desde 1024). Los tres enlaces sueltos (`¿La olvidaste?`, `Pídelo a la fundación`, `Volver a entrar`) tenían 18 px de toque: ahora 44 en táctil, los dos con aire alrededor con un `::after` invisible y «¿La olvidaste?» agrandando su fila, pegada abajo para que la etiqueta siga junto a su campo. Escritorio sin cambios.

**Cerrado el 13 dic 2026 (tarde)**

- [x] UASD con su reglamento (Res. 2003-084, migración `0202`): semestres, índice de 0 a 100 (el motor reconoce notas numéricas; 30 o menos = retirada), normal ≥ 70 y prueba < 60, tope de 20 créditos, resumen para Elly y 15 carreras del Centro La Vega.
- [x] Conocimiento de Elly de producción: 26 documentos (`db/datos/conocimiento-produccion.mjs`, `scripts/sembrar-conocimiento.mjs`); los 17 «[PRUEBA]» borrados. 12 documentos esperan que Dirección los verifique en Configuración → Conocimiento.
- [x] Elly en conversación habla desde la primera frase (voz en flujo) y prepara el turno en paralelo; el esqueleto shimmer vuelve a verse; mapa de transporte sin «EN VIVO» falso; mapa de liceos usable en el teléfono; «Sabana Rey» también cuenta como zona de transporte.

**Abierto que apareció el 13 dic 2026**

- [x] `src/server/ia/reglamento.ts` corregido con las decisiones del 23 dic 2026: no hay Comité de Becas, las sanciones las decide la Fundación y la reunión suele ser el último domingo del mes. El índice mínimo es el de cada universidad y, si no tiene, el general.
- [x] UASD: índice de 0 a 100 a una décima (Art. 11), en el código y en `indice_estudiante` (0218), que además ignoraba las notas numéricas. El de graduación va sin redondear según su reglamento: el sistema no lo calcula todavía. Una materia repetida cuenta una vez, con su última nota, como en las demás: falta confirmarlo con la UASD.
- [x] Rancho Viejo entra en la ruta entre El Ranchito y Sabana Rey (migración `0209`, decisión del usuario 21 dic 2026). Su coordenada (19.196, -70.378) es APROXIMADA: ajustarla en el sitio con el chofer, como las de la `0127`.
- [x] **Transporte como pedido y espera de la noche (21 dic 2026, migración `0209`):** la pestaña del estudiante es un seguimiento tipo pedido (`SeguimientoViaje`: esperando → en camino → llegó, próxima parada y minutos) con mapa propio en SVG (`MapaRutaNativo`, sin teselas: la guagua siempre va sobre la línea de la ruta y se desliza hasta su posición). El viaje con `espera_a_todos` (hoy solo el de 8 PM) no arranca hasta que todos marcan «Terminé» (`TarjetaEspera`; `iniciarViaje` responde `esperando_listos`); cualquiera del viaje marca que otro «ya se fue» y el afectado puede decir «sigo aquí»; a un invitado sin cuenta lo marca quien lo invitó o cualquiera del viaje; no hay salida forzada (decisión del usuario). Al completarse se avisa al chofer por push una vez (`transporte_llamado`); si alguien se suma a última hora (se puede hasta que la guagua sale) se le avisa que espere. El chofer marca «a bordo» a recurrentes y puntuales (`transporte_pasajero_dia`), que antes no se podía.
  - [ ] Probar en pantalla y en un teléfono una noche real: el contador, el aviso push al chofer y la guagua moviéndose en el mapa nuevo (hoy hay 0 posiciones GPS guardadas).
  - [x] La puerta pública `/transporte` y Operaciones › Transporte usan también `SeguimientoViaje` y el mapa nativo (21 dic 2026); se borró el mapa Leaflet del transporte con la guagua 3D (`mapa-transporte-cliente`, `cinematica-timob`, `marcador-guagua-3d`, `guagua-3d-html` y su CSS).
- [ ] Solo owner o developer pueden verificar documentos de Elly compartidos entre agentes (`puedeGestionarAgentes`).
- [x] **Chat de Elly en página completa, en vivo (24 dic 2026):** `/chat-ia` y el del estudiante usan `/api/ia/chat`, como la ventanita: la respuesta aparece mientras se escribe, con sus pasos, tablas y listas (`texto-elly.tsx`, sin imágenes externas). Solo consultas; las acciones siguen en la ventanita. Retiradas `acciones.ts` y `acciones-interno.ts`. El tope del estudiante en esa página pasa de 20 a 30 por hora, el de su agente (Configuración › IA). Probado en navegador con respuesta simulada; falta con sesión y con el modelo real.
- [ ] Probar en el portal, con sesión, el shimmer y la conversación por voz (la sesión de pruebas `e2e/.auth/owner.json` venció: `npm run test:ux:login`).

**Depende de Dirección o del usuario** (datos y decisiones en [`por-entregar.md`](por-entregar.md))
- [ ] **Reglamento de cada universidad** (división del año, letras, retiradas, mínimos, graduación,
      calendario): ya se carga en el sistema desde la ficha de la universidad (`0200`); falta el calendario académico y
      confirmar el máximo de créditos.
- [ ] **Récord del liceo:** las cuatro materias principales, los otros factores para recomendar
      carrera, el promedio pedido por carrera y si se trunca o se redondea.
- [ ] **Prorrateo del transporte** (fase 3 del costo por estudiante): fórmula por días o cuota fija.
      Plan: [`plan-pendientes-grandes.md`](plan-pendientes-grandes.md) (a) y
      [`plan-costo-por-estudiante.md`](plan-costo-por-estudiante.md).
- [x] **Sanciones (23 dic 2026, `0224`):** nota con motivo (calificaciones, servicio o contrato) que le llega al estudiante y queda en su expediente. Sin escala automática ni cambio de estado: falta que la Fundación decida la escala.
- [x] **Reportes por correo (23 dic 2026, `0226`):** `/reportes/envios`, diario, semanal o mensual, en PDF o Excel; el permiso se revisa al enviar. Necesita `CRON_SECRET` y el DNS de Resend. Prueba: `scripts/probar-envios-reportes-bd.ts`.
- [ ] **Conocimiento de Elly:** 8 documentos actualizados el 23 dic 2026; falta que la Fundación los confirme en Configuración › Conocimiento.
- [x] `scripts/probar-push-bd.ts` dejaba correos «Zzprueba push» en la cola y llegaron a una cuenta real (8, el 22 dic 2026). Ahora se deshace todo.
- [ ] **Sanciones y reunión mensual, lo que queda:** la escala de sanciones (la decide la Fundación) y que Elly lea la foto
      de la lista física. Plan: [`plan-pendientes-grandes.md`](plan-pendientes-grandes.md) (b) y
      [`plan-expediente-academico.md`](plan-expediente-academico.md).
- [x] **Chofer: combustible y odómetro** (21 dic 2026, 0211): `/portal/chofer/combustible` registra cada carga (galones, monto, odómetro, foto del recibo) y muestra km por galón por mes; odómetro opcional al iniciar y al terminar el viaje. Solo registro, sin pago ni rendición (decisión del usuario). Sin probar en navegador.
      Desde la 0227 lo registra contabilidad. Falta decidir cómo se paga. Plan (c).
- [ ] **Segregación de funciones contables y «Ver como usuario»:** política sin decidir. Plan (d).
- [ ] **Módulos contables fuera del menú:** quedan 5 ocultos (calculadoras, centros de costo, comprobantes recibidos,
      fondos y rendición): fusionarlos o borrarlos. Plan (f).
- [ ] **Catálogo contable (lo resuelve Roy):** sin cuentas de depreciación, donaciones en especie ni pérdida cambiaria
      (`0154`). Resueltos: sobrante de caja chica a la 4.3.3; el número del banco vale el de Configuración.
- [ ] **Chofer y tareas:** si necesita ver tareas asignadas, ¿en `/inicio` o en la campana?
- [ ] **Configuración de correo** de la invitación y saldo de OpenAI (ver `por-entregar.md`).

**Técnico abierto**
- [x] **Flujo de caja proyectado con 50000 fijos** (23 dic 2026: promedio de 4.1.x en 90 días) de donaciones esperadas
      (`src/server/contabilidad/reportes/consultas.ts:1000`).
- [x] **Chat interno con control de participante (19 dic 2026):** `mensajesDeCanal`, `detalleCanal` y
      `listarCanalesUsuario` reciben quién pide y solo devuelven canales donde participa o de SU
      departamento (`departamento_colaborador`; antes todo canal de departamento era de todos);
      `enviarMensajeChat` y `reportarGastoDesdeChat` preguntan `puedeAccederCanal` y el canal directo
      exige un usuario activo. El módulo aún no tiene pantalla.
- [x] **Declaraciones DGII con permiso (19 dic 2026):** `guardarDeclaracion` exige `contabilidad.registrar`
      y `marcarDeclaracionPresentada` `contabilidad.aprobar`. Siguen sin pantalla que las use.
- [~] **Impuestos y conciliación (parcial, no pendiente):** 606/607/608/609 ya salen en TXT
      (`dgii/formatos-txt.ts`, `/api/contabilidad/exportar/[tipo]`) y la conciliación automática con
      coincidencia exacta existe (`bancos/acciones.ts:336`, n-a-m en la `0181`, solo extractos CSV).
      Falta coincidencia aproximada, otros formatos de extracto y el envío a la DGII. Plan (e).
- [x] **Bandeja de aprobaciones** (26 dic 2026): Inicio trae también facturas y órdenes de compra por aprobar, gastos rendidos y evidencias del servicio por revisar, cajas chicas bajas, conciliaciones abiertas y meses sin cerrar, cada una con el permiso de su acción (`providers/aprobaciones.ts`). Quien tenga «Qué atiende» personalizado tiene que marcar los tipos nuevos.
- [ ] **Guards por rol que no son permiso:** `/sitemap` y `/configuracion` usan
      `requerirRol(["admin", "owner"])` y 11 archivos de `/portal/estudiante` usan `requerirRol`;
      `/chat-ia` solo pide sesión. Decidir si pasan a permiso.
- [ ] **Global Effect 360, Períodos dentro del módulo:** el menú de 360 enlaza a
      `/academico/periodos`, fuera de `/academico/global-effect-360`.
- [ ] **Plan de experiencia de usuario** (archivado en
      [`plan-experiencia-de-usuario.md`](../historico/estado/plan-experiencia-de-usuario.md)), fases
      que siguen abiertas:
  - «+ Crear» global en la barra superior: no existe en `topbar.tsx`.
  - Selector de vista en Proyectos: solo Tablero/Lista (`gestion-proyectos.tsx:83`); Línea de tiempo
    es otra ruta y no hay vista Calendario.
  - Panel lateral de detalle: la vista rápida cubre proyecto, pero no tarea ni actividad.
  - Página de curso del docente igual a la del estudiante: siguen siendo dos páginas con componentes
    distintos (`portal/profesor/clases/[clave]` y `portal/estudiante/clases/[clave]`).
- [x] **ERD desactualizado** (22 dic 2026): los `.drawio` y el `.dbml` viejos se borraron; los sustituyen los 15
      diagramas de `docs/diagramas/Diagramas_Tesis.drawio`, dibujados desde la base actual.
- [ ] **Probar con sesión de cada rol** lo que no se vio con usuarios reales; sincronizar `rbac.ts`
      con `rol_permiso` para `admin` y `docente`; estados vacíos propios en los gráficos; la entrada
      «Habitudes» del docente sin liceo asignado.

**Resuelto desde el resumen anterior (verificado en código el 13 dic 2026)**
- [x] **Semáforo de beca con el mínimo de cada universidad:** `estudiantesEnRiesgo` lee
      `indice_minimo_acumulado` e `indice_minimo_periodo` de la universidad y cae al global solo si
      faltan (`src/server/academico/riesgo.ts:45-67`); el reglamento de cada universidad es editable
      desde la `0200_reglamento_por_universidad.sql`.
- [x] **Embudo de talento de Habitudes:** migraciones `0163` (flujo de reclutamiento), `0180`
      (reclutamiento desde la visita) y `0201` (entrevista de ingreso), y el tablero kanban en
      `/estudiantes/reclutamiento`.
- [x] **Global Effect 360 como módulo único:** grupo propio en el menú (Clases, Materias,
      Prematrícula, Períodos; `src/lib/nav.ts`). Solo queda Períodos dentro del módulo (arriba).
- [x] **Buscador global con registros:** `buscarEnPortal` (`src/server/busqueda/acciones.ts`) busca
      estudiantes, solicitudes, proyectos, patrocinadores y activos con el permiso de cada pantalla.
- [x] **Redacción vieja de los guards por rol:** `/configuracion/permisos` exige
      `requerirRol(["owner"])` (el rol anterior ya no existe) y `/ejecutivo` no existe: redirige a
      `/inicio` (`next.config.mjs`).
- [x] **Contadores de Bandeja que se contradecían:** obsoleto, `/bandeja` redirige a `/inicio`.
- [x] **Chofer con rendición:** `rendicion.enviar` (`src/lib/rbac.ts:326`) y `/portal/chofer/gastos`.
- [x] **Diccionario de datos:** regenerado como
      [`anexo-diccionario-de-datos.md`](../tesis/anexo-diccionario-de-datos.md) (125 tablas).

## Reunión del 20 dic 2026: filtros, estados del estudiante y flujo de datos

Notas completas en [`reunion-2026-12-20-filtros-estados-flujo.md`](reunion-2026-12-20-filtros-estados-flujo.md).
Son los cambios «a nivel de reclutador» que se anunciaron. Ninguno está hecho todavía.

- [x] **Buscador por nombre (Expedientes):** cada palabra escrita debe ser el comienzo de una palabra del nombre, en
      cualquier orden y sin tildes (`coincide_nombre`, migración 0205); cédula y matrícula por su comienzo; universidad
      solo por siglas exactas; ya no busca dentro de la carrera. Con los datos reales, «as» pasó de 6 resultados a 1.
      Falta llevar `coincide_nombre` a los otros buscadores de personas (académico, patrocinadores) si se pide.
- [x] **Filtro por estado:** desplegable junto al buscador con los 8 estados y su conteo (antes eran chips que ocultaban
      los estados vacíos); «En prueba académica» pasó al selector de situación. Encabezados de la tabla que ordenan
      con un clic (flecha doble): estudiante A–Z/Z–A, estado (en el orden del recorrido), universidad e índice.
- [x] **Estado «Entrevistado»** (migración 0206): la ficha que guarda el profesor de Habitudes nace «entrevistado» y ya
      no avisa a Administración; el reclutador (o el director) decide en la ficha (`decidirEntrevistaAction`). Las
      fichas anteriores siguen en «reclutado».
- [x] **Descalificación con motivo:** «Descalificar» abre una ventana con el motivo (índice académico o condición de vida)
      y una nota obligatoria; queda en el estado nuevo **«No calificado»** (no es «retirado»), con `descalificacion_motivo`
      y `descalificacion_nota`, a la vista en la ficha y en su impresión, y en el camino del reclutado.
- [ ] **Informe para el joven:** hoy es la impresión de la ficha con el bloque «No calificó en la entrevista»; falta
      decidir si hace falta un documento propio (PDF con membrete).
- [x] **Estados automáticos (parte 1):** aprobar la entrevista pasa solo a «Reclutado» y avisa a Administración.
      Reclutado → Postulado sigue siendo el primer filtro de Administración (un clic, ya existía); el paso en lote va
      con el punto de la Academia.
- [ ] **Cambio manual de situación del expediente:** Administración todavía puede poner «entrevistado» o «no calificado» a
      mano desde el expediente, sin motivo cerrado; limitarlo si molesta.
- [x] **Paso en lote:** Estudiantes › Reclutamiento tiene la pestaña «Pasar en lote» (solo con `expedientes.escribir`):
      se elige Reclutado → Primer filtro o Primer filtro → Academia, se marcan (o todos los del buscador), academia
      opcional, y un botón los pasa en una sola transacción (`moverEnLoteAction`, hasta 500); quien ya cambió de etapa
      se omite; historial por persona y un aviso por profesor. Academia → activo sigue de uno en uno (pide universidad).
      Probado en la base con 120 en 0,7 s (transacción deshecha); sin probar en el navegador.
- [x] **Micrófono de la entrevista con Elly que parpadeaba (20 dic 2026):** en Vivaldi, Brave o Arc el reconocimiento
      del navegador falla al instante («network») y `useTranscripcion` lo reencendía sin fin (cada vuelta pedía el
      micrófono). Ahora los errores fatales no se reenganchan, tres cortes seguidos en 2 s paran, y con «network» se graba
      en tramos de 20 s que transcribe ElevenLabs (`/api/ia/transcribir`), como el dictado.
      **21 dic:** sin el servicio del navegador la entrevista se transcribe EN VIVO con ElevenLabs Scribe v2 Realtime
      (`@elevenlabs/client`, pase de un solo uso de `/api/ia/transcribir/pase`, CSP con `wss://api.elevenlabs.io`, procesador
      de audio copiado en `public/vendor/elevenlabs/`: volver a copiarlo al actualizar el paquete); los tramos de 20 s quedan
      como último respaldo. **Pendiente:** probarlo en la Mac del usuario; los minutos en vivo no se descuentan todavía del
      presupuesto mensual de voz (`resumenVozDelMes` solo cuenta caracteres de voz).
- [x] **Expedientes: vistas, orden y exportar (20 dic 2026):** Lista · Tarjetas · Tablero · Pasar en lote son vistas de
      Expedientes (`?vista=`); la pestaña «Reclutamiento» desaparece y su ruta redirige al tablero. «Ordenar por» va aparte
      (`SelectorOrden`) y sale el filtro «Situación» (queda en la URL para los enlaces de En riesgo). La lista muestra la
      matrícula en vez de la cédula (la cédula solo dentro del expediente; la exportación de la lista también). Nuevo
      documento «Expediente completo» (ficha + récord + avance, PDF/Word) en el expediente y como acción en cada fila, y
      «Exportar por estado» (uno, varios o todos; una tabla y una hoja por estado). **Por confirmar:** si la Fundación
      tiene un código propio del estudiante distinto de la matrícula, hace falta un campo nuevo.
- [x] **Entrevista solo para el reclutador** (20 dic 2026): el expediente ya no tiene la franja «Entrevista con Elly» ni
      `cerrarEntrevistaAction` (borrada); queda su historial. La entrevista vive en la ficha de reclutamiento, con la puerta
      `puertaEntrevista` (`expedientes.postular` + `ia.usar` + la misma regla que editar la ficha).
- [ ] **Flujo de datos entrevista → expediente:** comprobar que nombre, apellido, código y demás no se mezclen con los
      de otro estudiante (prueba de punta a punta).
- [x] **Guía de preguntas en la entrevista** (20 dic 2026): las 48 preguntas del «Formulario - Visita de Facilitadores» de la
      Fundación, por sus secciones (`lib/guia-entrevista.ts`). Mientras Elly escucha, al lado de la transcripción: una pregunta
      se pone en verde cuando se oyen sus palabras clave (o el reclutador la marca o desmarca) y Elly escribe debajo la
      respuesta que va oyendo (`responderGuiaAction`, cada ~15 s con el tramo reciente). Al pausar se corroboran todas, más las
      5 observaciones confidenciales del facilitador; al terminar, el acta corroborada va PRIMERO en lo que lee Elly (manda
      sobre lo transcrito) y queda en el historial. **Pendiente:** probar con clave de IA (en local no hay) y en una entrevista
      real; afinar las palabras clave con lo que se oiga en campo; las preguntas que no tienen campo en la ficha (centro, director,
      remesa, profesión de los padres, techo, piso…) quedan en el acta pero no en una columna propia.
- [ ] **Entregar (Fundación):** dos entrevistas reales del profesor de Habitudes (una aprobada y una no) y la hoja de preguntas que
      usa, para la prueba positiva y negativa.
- [x] **Transporte (23 dic 2026):** el chofer marca a todos los pasajeros por parada (toque para marcar o deshacer) y el reporte cuenta quiénes subieron. Prueba: `scripts/probar-abordaje-bd.ts`.

## Revisión de accesibilidad del rediseño (14 dic 2026, guía UI/UX Pro Max)

**Cerrado:**
- Contraste medido: el texto de los nueve tonos (700 sobre 50) pasa AA en claro y oscuro (4.7–8.3:1); encabezado de tabla 5.3:1.
- Gráficas: coral, menta, mango, lima y arena de `SERIE` oscurecidos para 3:1 contra la tarjeta (antes 2.1–3.1).
- Barra de exportar e Imprimir a 44 px en pantallas táctiles (medido); cifra con desglose con objetivo táctil de 44 px.
- Exportar que falla avisa y ofrece «Reintentar» (antes no decía nada).
- Cursor de mano en botones, `summary` y etiquetas (Tailwind 4 lo había quitado); `not-allowed` en lo desactivado.
- Icono del saludo de Inicio en `mango-700` (el 500 daba 2.1:1).

## Reportes como documento (14 dic 2026)

Pedido: «debe de mostrarme el reporte, no esos dashboard en cada reporte; debe de ser el reporte y cada opción de exportar».

**Cerrado:**
- `EncabezadoReporte` con UNA barra (`BarraExportarReporte`): PDF, Excel, Word, CSV e Imprimir a la vista; exporta el reporte entero (todas las tablas y el período). `/api/exportar-tabla` acepta `tablas` (tope total de 5000 filas y 20 tablas, misma puerta y bitácora).
- Sin tarjetas de cifras ni gráficas: las cifras son la tabla «Resumen» (`CifrasReporte`); el desglose de ronda 4 pasa a la celda (`desgloses`).
- Migrados: académico, becas, clases y servicios, costo por estudiante, estudiantes, Global Effect 360, Habitudes (también `/habitudes/reportes`), materias, operaciones, patrocinadores, transporte, uso de IA, equipo (vía `BloqueDatos`) y registro de actividad (sin la pestaña de gráficos).
- Fuera los menús de documento aparte (estudiantes, patrocinadores, operaciones, materias) y los componentes que quedaron sin uso (`ExportarTabla`, `TablaCostoCarreras`, `GraficoImpacto`, `GraficasServicios`, `CifraDesglosable`, `BarrasDesglosables`, `TablaMateriasPeriodo`).
- Imprimir saca solo el reporte (`hoja-imprimible` en el layout de Reportes).
- Académico y 360: períodos, materias, entregas e inscritos por clase en tablas (antes tableros de gestión); 360 deja de pedir asistencia, períodos de tarea y asignaciones.
- Excel: una hoja por tabla, sin hoja «Datos» vacía; los montos (costo por estudiante, uso de IA) se exportan como número.
- Docentes ven ahora la barra en Materias: exporta solo sus clases (las filas ya filtradas).

**Abierto:**
- Reportes › Resumen sigue siendo el tablero ejecutivo (regla 15), ya con la barra de exportar para sus tablas: decidir si también pasa a documento.
- Verlo con sesión (`npm run test:ux:login`) y probar una descarga real de cada formato desde el navegador.
- El `modo="reporte"` de `GestionPeriodos`, `GestionMaterias` y `GestionClases360` ya no lo usa nadie (académico y 360 pasaron a tablas): se puede quitar.
- Los constructores de `server/exportar/documentos/reportes.ts` (estudiantes, patrocinadores, operaciones, materias) ya no tienen botón en Reportes: revisar si otro sitio los usa o se borran.

## Rediseño cálido: paleta ampliada, formularios, tarjetas, tablas e Inicio (14 dic 2026)

Pedido: «se parece demasiado a Asana». Decisión: paleta completa, estilo de app educativa cálida.

**Cerrado:**
- Nueve tonos (`coral` … `arena`) como tokens claro/oscuro y `src/lib/paleta-ampliada.ts`; `SERIE` con diez categorías.
- Formularios: campos de 40 px, radio 12, relleno suave y halo de marca; botones en píldora; `SidePanelForm` con icono en su tono y título de 20 px; `PasoFormulario` como sección con barra de color.
- Tarjetas: `StatCard`, `ActionTile` y `EmptyState` con icono en su tono; avatares sin foto con iniciales en su tono.
- Tablas: encabezado en velo de marca y versalitas, fila al pasar en el mismo velo; se quitaron los fondos grises de los `thead` (unos 40 archivos).
- Lo activo (chips de filtro, pestañas de módulo, filtro de periodo) en marca, ya no en negro. Radios globales 12/16/24.
- Inicio: banner de saludo (`BannerSaludo`: fecha, icono según la hora de RD, resumen, acción) para todos los roles; docente, estudiante y Habitudes ya no esperan al motor de prioridades para pedir lo suyo ni piden la agenda dos veces.
- Inicio: lateral en tarjetas con icono (agenda, accesos con color, proyectos con barra en su tono), pestañas en marca.

**Abierto:**
- Verlo dentro del portal con sesión (la de prueba venció: `npm run test:ux:login`) en claro y oscuro, móvil y escritorio.
- Los inicios de docente, estudiante y Habitudes usan el banner y el lateral nuevos, pero su cuerpo (clases, beca, impacto) no cambió.
- Las ~85 pantallas con `FormularioGuiado` heredan el estilo pero no migraron a `SidePanelForm`.

## Móvil y tablet como app (8 dic 2026, revisado en producción a 390 px)

- [x] `/estudiantes/expedientes` no cargaba («This page couldn't load»): `indice_efectivo()` es NUMERIC y `pg`
      lo entrega como texto, así que `.toFixed` reventaba. Ahora `::float8` en `listaExpedientes`.
- [x] `Sheet`: en el teléfono es hoja inferior (92 dvh, asa que se arrastra para cerrar, zona segura); desde `sm`
      sigue siendo panel a la derecha. Vale para la vista rápida, `SidePanelForm` y los 24 paneles.
- [x] Vista rápida: esqueleto con su forma (antes «Cargando…» y el contenido empujaba todo), precarga al apoyar el
      dedo (`pointerdown` táctil) y acciones en rejilla de 2 en el teléfono. La ficha del candidato en un «Alta de
      expediente» reserva su hueco (aparecía a los 1–2 s y movía «Aprobar»).
- [x] Solicitudes: tarjetas en < md con acciones de 44 px; la tabla queda desde md.
- [x] Desbordes horizontales: chips de `FilterBar` (`-mx-6` dentro de `px-4`), tablas `sr-only` de las gráficas
      (Contabilidad) y acciones de las clases de 360. Red de seguridad: `overflow-x-clip` en la columna del armazón.
- [x] Elly: el botón ya no queda encima de hojas y diálogos (z-40), respeta la zona segura y en el teléfono el
      chat es hoja a pantalla completa (bloquea el fondo, Escape cierra).
- [x] Táctil global: sin resaltado azul al tocar, `touch-action: manipulation`, respuesta al pulsar en
      `pointer: coarse` y sin selección de texto en navegación y botones.
- [x] Tablet: la lateral arranca en iconos entre 768 y 1023 px; el manifiesto ya no bloquea la orientación.
- [x] Elly en el centro de la barra inferior (sustituye al cajón de accesos rápidos); «Enviar aviso» pasa a la
      cabecera de la campana con el mismo permiso; sin `ia.usar`, cuatro pestañas.
- [x] Barrido a 390 px con «Ver como» en los 7 roles (Administrativo, Contabilidad, Docente, Estudiante, Director y
      Profesor de Habitudes, Chofer) y como usuario real (Yeimy Rodríguez, Roberto Gómez). Sin errores de servidor.
      Corregido: `PageHeader` con tres acciones se salía (Nómina, Universidades, Liceos, Reportes de Habitudes);
      rejillas `grid` sin columnas base tomaban el ancho del contenido (Liceos, **Por calificar del docente**, ~190
      más): regla base `:where(.grid)` → `minmax(0, 1fr)`; etiqueta de rol cortada en «Ver como usuario».
- [x] App instalada en negro al abrir: el servidor no mandaba nada hasta tener sesión, permisos y conteos del
      armazón. `[locale]/loading.tsx` con `PantallaArranque` (el globo del logo dibujándose trazo a trazo,
      `GloboAnimado`) sale al instante. Efecto: sin sesión, `/inicio` redirige a `/login` desde el navegador
      (JS o `meta refresh`) y no con un 307.
- [x] Pestañas del expediente en el teléfono: selector con la sección actual que abre una hoja con las cinco; en
      todas las filas de pestañas `overflow-y-hidden` (se arrastraban en diagonal).
- [x] Animación del logo como pieza reutilizable: el calco vive en `src/lib/marca/globo-trazos.ts` y de ahí salen
      `GloboAnimado` (app), `public/marca/globo-animado.svg` (SVG que se anima solo) y el bloque de video
      `videos/portal-proximamente/compositions/globo-logo.html` (HyperFrames, guiado por la variable «pasos»).
- [x] Video «Portal GlobalEffect — disponible próximamente» (24,5 s, sin voz, música de HeyGen): roles y Elly AI.
      Fuente en `videos/portal-proximamente/`; se renderiza con `npx hyperframes render` (los MP4 no se versionan).
- [ ] Probar en tablet real (820 px): el panel de Chrome no deja simular ese ancho.
- [x] Entrega en el teléfono: «Arrastra tu archivo aquí» se oculta en pantalla táctil (queda el botón).
- [x] «Por calificar» vacío lleva a «Mis clases».
- [x] Revisión de cierre (8 dic): Elly en el teléfono tapaba el diálogo de borrar un chat y dejaba la app sin
      respuesta (z-50 ahora; Escape de un diálogo ya no cierra Elly); la precarga al apoyar el dedo lanzaba una
      server action en cada deslizamiento y en cola con «Aprobar» (retirada) y un fallo de red quedaba en caché como
      «sin acceso»; el asa de la hoja tapaba la X; doble margen inferior en `SidePanelForm` en el iPhone; el
      armazón del portal pide campana, ventana de prematrícula y escritura suplantada a la vez que los contadores
      (antes en fila); fuera los textos del cajón de accesos rápidos.
- [ ] La vista rápida tarda 1–2 s por viaje (server action + `requerirUsuario` con segundo paso): medir y, si
      hace falta, una ruta de lectura con caché corta.

## Revisión UI/UX en producción (8 dic 2026)

Orden de trabajo: 1) cifras que no cuadran · 2) búsqueda global y «Nueva solicitud» de Inicio · 3) rechazo con
motivo y filtro de tipos en Solicitudes · 4) datos demo y fotos rotas · 5) botón de IA, banner y desbordes ·
6) pestañas de Contabilidad y estados vacíos.

**1. Cifras (hecho, migraciones 0191 y 0192):**
- [x] Un solo índice, `indice_efectivo` (materias o, sin ellas, historial): Expedientes, En riesgo, Reportes y
      exportes. En riesgo pasa de 1 a 5; índice promedio 2.63. Pedro e inactivos/suspendidos no cuentan (solo activos).
- [x] PUCMM en el catálogo; estudiantes enlazados a su universidad por las siglas escritas (UCATECI 5, UTESA 3).
- [x] Becas: una fila por estudiante (había 3 con dos becas activas; la vieja se cerró y la base ya no admite dos);
      sin inactivos, suspendidos, graduados ni retirados. «Sin patrocinador» se lee de `asignacion_beca` en todas partes.
- [x] Carrera: todas las pantallas leen el catálogo primero; `programa` sigue al catálogo cuando cambia.
- [x] Insignia de Solicitudes = chip «Por atender»; Reportes rotula «esperando a dirección» (es otra cifra).
- [x] 360: inscritos, con nota y promedio sobre las mismas inscripciones.
- [x] Contabilidad › Inicio: ingresos del mes desde el mayor (como la gráfica); total ejecutado del presupuesto
      cuenta cada cuenta una vez.
- [x] Inicio «Para mí»: sin las tareas vencidas de otros (escaladas), que siguen en «Equipo».
**2. Búsqueda y «Nueva solicitud» (hecho):**
- [x] ⌘K busca registros (estudiantes, solicitudes, proyectos, patrocinadores, activos) con el permiso de cada
      pantalla destino; se abre en blanco cada vez.
- [x] Botón dividido en Inicio: el texto abre el formulario de nueva solicitud (`/solicitudes?nuevo=1`) y la flecha
      el resto; «Nuevo expediente» abre su panel (`?accion=nuevo`); el menú ya no repite «Nueva tarea».
      `/solicitudes?id=` resalta la solicitud (enlaces de avisos y de la búsqueda).
- [ ] «Becas» está en el área Patrocinadores del menú pero vive en Estudiantes: decidir dónde va.
- [x] «Crear proyecto» de las acciones rápidas abre el alta directo (`/proyectos/tablero?accion=nuevo`, 20 dic 2026).

**3. Solicitudes (hecho):**
- [x] Rechazar ya pedía motivo obligatorio (fila, detalle y servidor): sin cambios.
- [x] Filtro «Tipo» con todos los tipos que aparecen en la vista (también Permiso, Carta, Cita y Constancia).
- [x] Comentario del detalle con etiqueta y texto de ayuda; «Tomar», «Aprobar»… explican qué hacen al pasar el cursor.
- [ ] Separar vistas (pestañas) de estados (filtro) y unificar el primer paso de «Nueva solicitud» en tarjetas.

**4. Datos de ejemplo y fotos (hecho):**
- [x] Fuera «[DEMO]», «[demo]» y «Ejemplo» (reuniones renombradas; tareas de clase, tarea, solicitud #56 y sus avisos
      borrados). Ningún expediente se tocó.
- [x] `npm run db:seed:ejemplos` (`scripts/seed-ejemplos.ts`): ensayos en PDF y análisis de caso en Word por
      corregir (Liderazgo, Ética), lienzo Canvas en Emprendimiento 360, primer parcial publicado con 4 intentos que
      esperan revisar la respuesta escrita, quiz de Ética en borrador y 3 postulados de Habitudes con su solicitud
      de alta enviada. Idempotente; `seed-reuniones` y `seed-portales` ya no crean «[DEMO]».
- [x] Activos con fotos de stock de Unsplash (bloqueadas por la CSP) quedan sin foto; el avatar de lista ya no
      tapa las iniciales con el icono de «sin foto».

**5. Botón de IA, banner y desbordes (hecho):**
- [x] El botón flotante de Elly se aparta al bajar y vuelve al subir o al final (tapaba columnas y «Rechazar»).
- [x] «Activa las notificaciones» solo en Inicio; «Ahora no» lo oculta 30 días (antes 24 h, en cada pantalla).
- [x] Chips de filtro: en escritorio pasan a dos filas en vez de cortarse; en el móvil se deslizan con difuminado.
- [x] Inventario: sin «Categoría» por debajo de 1280 px, `title` en lo truncado y la miniatura cae al icono si la
      foto no carga.
- [ ] Menú lateral: Reportes y Configuración quedan bajo el pliegue a 743 px de alto; dos buscadores (lateral y ⌘K).

**6. Contabilidad y estados vacíos (hecho):**
- [x] Las 14 pestañas de Contabilidad en 4 grupos con fila secundaria (Operación diaria, Pagos, Presupuesto y
      reportes, Cierre), con `grupo` en `PestanaNav` (sirve para cualquier módulo).
- [x] Inicio de Contabilidad: primero la lista de trabajo, después las gráficas.
- [x] Inicio «Esperando a otros» vacío: estado vacío con explicación y «Crear una solicitud».
- [x] Presupuesto: «Sin presupuesto» entero y con icono cuando un área tiene gasto y RD$0 presupuestado.
- [ ] La pestaña «Solicitudes» de Contabilidad duplica el módulo Solicitudes (filtrar allí por tipo).
- [ ] Hallazgos por módulo aún abiertos de la revisión: Habitudes («Compartir Recurso» pálido, pestaña
      «Habitudes» → «Materiales»), Calendario («+N más» en la vista Mes), Reportes (cada KPI a su lista filtrada),
      Calificaciones (etiquetas duplicadas), País en Patrocinadores (código vs nombre), cédula con formato,
      nombres de botones de crear unificados, vista móvil y los demás roles con «Ver como».

- [ ] **Decide la Fundación:** carrera real de Ashley Cabrera (catálogo: Ing. en Sistemas; texto: Psicología Clínica).
- [ ] **Decide la Fundación:** la cuenta 5.2.3.4 «Gastos de Viajes y Agenda» está en dos áreas del presupuesto
      (Otros Gastos y Gastos de Oficina): dejarla en una.
- [ ] **Entrega la Fundación:** índices mínimos de PUCMM (hoy usa el mínimo global).

## Revisión del flujo académico (8 dic 2026): admin → materia → profesor → estudiante

Corregido:
- [x] La asignación rápida de docente en Materias universitarias siempre fallaba (`UPDATE materia_universitaria`, tabla inexistente; `academico/acciones.ts`).
- [x] El admin (`academico.escribir`) no podía cerrar notas finales de 360: la puerta de `calificarInscripcion360` lo rechazaba antes del filtro.
- [x] El admin no podía abrir la clase de una materia universitaria (`requerirDocencia` lo sacaba): ahora entra a `/portal/profesor/clases/[clave]` (ve todas) y Materias tiene «Abrir clase».
- [x] La clase de 360 tomaba el período MÁS NUEVO (el de la prematrícula siguiente): tareas y asistencia caían donde nadie cursa. Ahora el último que ya empezó (`profesor/clases.ts`).
- [x] Clase de 360 sin estudiantes: publicar decía «Revisa los datos» / «Escribe un título» y la asistencia no hacía nada; ahora dicen que la clase aún no tiene estudiantes.

Abierto (decisiones del usuario):
- [x] El admin (`academico.escribir`) inscribe, retira y reactiva becados en una materia universitaria desde Materias › «Estudiantes» (panel lateral), fuera de la ventana de prematrícula, con el tope de créditos de su universidad; retirar deja la fila en `retirada` (historial) y lo ya calificado no se toca. El estudiante recibe aviso (`server/academico/inscripciones.ts`, 12 dic 2026).
- [x] Asignar docente a una materia universitaria avisa al docente (campana y correo según su preferencia, en su idioma, con enlace a la clase); solo cuando la materia cambia de manos (`avisarDocenteAsignado`, 12 dic 2026). Inscribir o retirar desde el panel de Estudiantes también avisa al estudiante.
- [x] Materias universitarias validan el docente en el servidor con `docentesAsignables` (como 360); el que ya la tenía se conserva al editar (12 dic 2026).
- [x] Al cerrar la nota final la clase ya no desaparece (21 dic 2026): queda en Clases del estudiante al final, con la marca «Clase cerrada», y se puede abrir para ver tareas, comentarios, notas y revisiones de examen, sin entregar (`VISIBLE_EN_ASIGNACION` para ver; `INSCRITO_EN_ASIGNACION` sigue cerrando la entrega). No cuenta en /inicio ni en «materias en curso».
- [x] Cambiar el período de una materia universitaria deja la lista de asistencia vacía y la nota sugerida sin las tareas nuevas.
  DECIDIDO (usuario, 12 dic 2026): lo cursado se queda en su período como historial; no se mueve nada. Se consulta en Reportes › Materias (abajo). Desde el 21 dic el formulario de la materia lo avisa debajo del período.
- [x] **Tablero del reclutamiento (12 dic 2026):** Estudiantes › Reclutamiento (`/estudiantes/reclutamiento`, `expedientes.leer`; mueve `expedientes.escribir`). Decisión del usuario: los requisitos se miden EN PERSONA, así que promover es solo pasar de un estado a otro en un kanban (Reclutado → Primer filtro → Academia de Liderazgo → Becado activo, y Retirado). Usa `KanbanBase`; cada movimiento pasa por `moverEnEmbudoAction` → `cambiarSituacionExpediente` (historial de etapas, cuenta, patrocinio, bitácora), llena `filtro_habitudes_por`/`validado_admin_por` y avisa al reclutador. Retirado pide motivo; activo exige universidad, carrera, plan y matrícula (si faltan, enlace al expediente). `cambiarSituacionExpediente` usaba la fecha UTC: ahora `claveDia()`. Con esto se cierra el pendiente de «filtros antes de la Academia» de `por-entregar.md`: no hay pasos en el sistema, se evalúa en persona.
- [x] **Reclutamiento de Habitudes con Elly y camino hasta becado (12 dic 2026):** el profesor hace la entrevista con Elly DESDE el formulario guiado (nuevo y editar; en la ficha, botón «Entrevista con Elly» → `editar?elly=1`): Elly llena solo los campos vacíos (`fichaDesdeEntrevista` en `lib/reclutamiento.ts`) y dice cuáles; en una ficha nueva la transcripción se guarda al guardar la ficha. Puerta propia `entrevistaReclutadoAction` (`expedientes.postular` + `ia.usar` + misma regla que editar la ficha); el expediente sigue con `cerrarEntrevistaAction` (ahora también exige `ia.usar`); lo común en `server/ia/entrevista-nucleo.ts`. Historial de entrevistas visible en la ficha y en el expediente (`HistorialEntrevistas`). En el expediente la entrevista es ahora una franja visible, no un botón suelto. La ficha de Habitudes muestra «Camino hasta becado» (reclutado → primer filtro → Academia → activo, con fecha, quién y motivo del retiro, de `estudiante_etapa`) y el profesor sigue viendo a su reclutado cuando es activo (solo los que llegaron por reclutamiento); al activar o reprobar la Academia se avisa al reclutador. Pendiente: los filtros entre postulado y Academia y lo que se exige al salir de la Academia siguen sin definir por la Fundación (`por-entregar.md`); probar la entrevista en producción (hasta hoy 0 entrevistas en la base).
- [x] **Selector de fecha y hora del portal (12 dic 2026):** `Input` con `type` date/time/datetime-local/month delega en `ui/campo-fecha.tsx` (Popover de Radix con calendario, meses, años y columnas de hora con la marca); el campo nativo se conserva (name, required, min/max, onChange) y se esconde su botón. Cubre los 95 campos del portal. Pendiente: probarlo en pantalla (el navegador de la sesión no abrió localhost) y en iPhone, donde el selector del sistema podría seguir saliendo al tocar el campo.
- [x] **Reportes: tablas primero y un solo tipo de gráfico (12 dic 2026):** `TablaReporte` exporta (Excel/PDF/Word/CSV, `/api/exportar-tabla`, lo que se ve, con bitácora); Resumen pasa de anillos/barras a tablas con %; Operaciones, Académico y 360 usan `BloqueDatos` (tabla + barras horizontales con desglose); Transporte pasa sus 4 gráficos a tablas; Becas pone la tabla antes de la tendencia. Lienzo del portal más apagado (`--canvas` #eef1f4). Pendiente: revisar en pantalla Equipo, Habitudes, Uso de IA, Patrocinadores y Estudiantes (sin gráficos mezclados según el inventario, pero sin probar el export de cada tabla).
- [x] **Entrevista de ingreso con Elly (12 dic 2026, migración 0201):** en el expediente de un reclutado/postulado/academia, «Entrevista con Elly» abre una ventana a pantalla completa: aviso de que Elly escucha, transcripción continua en vivo (Web Speech, se reengancha sola), pausar y corregir, y «Terminar y llenar la ficha». La transcripción se guarda en `entrevista_ingreso` (con lo propuesto en `datos`), la IA extrae los campos con las reglas del expediente en papel y el formulario de edición rellena SOLO los vacíos, marcados para revisar. No se guarda nada en el expediente sin la persona. Pendiente: probar la extracción en producción (en local no hay clave de IA); mostrar el historial de entrevistas en el expediente; transcripción con ElevenLabs Scribe (necesita permiso Speech to Text en la clave) si la del navegador no alcanza.
- [x] **Elly con acciones por voz y saludos (12 dic 2026):** la conversación va en modo Acciones si el rol puede actuar, con la tarjeta de aprobación dentro de la ventana; los saludos y pruebas ya no reciben «Solo puedo ayudarte…»; el botón de leer cambia solo en el mensaje que suena. Revisado: toda herramienta que escribe exige su permiso RBAC y aprobación (`puedeUsarHerramienta`, re-chequeado al aprobar).
- [x] Pasar lista con fecha: el panel «Pasar asistencia» de la clase (docente o coordinación) deja elegir el día (hoy por defecto, nunca futuro, dentro del período) y carga lo ya marcado ese día para corregirlo (`marcasDelDia`, 12 dic 2026).
- [x] Reportes › Materias (`/reportes/materias`, `server/reportes/materias.ts`): cada materia universitaria o de 360 en cada período con inscritos, retirados, promedio, aprobados, clases dadas y % de asistencia; el detalle muestra la lista con nota y la marca de cada día (presente/tarde/ausente). El docente ve solo sus materias; exportar (PDF/Word/Excel/CSV) es solo de administración porque el documento no filtra por docente (12 dic 2026).
- [x] Inscripción en lote en 360 con cupo (21 dic 2026): Prematrícula 360 › catálogo › «Estudiantes» en cada materia: período y tanda, contador de cupo, buscador y casillas; `inscribirLote360` (`server/global360/inscripcion-lote.ts`) bloquea la materia, respeta una materia por tanda y lo aprobado, entra hasta llenar el cupo y devuelve por nombre quién no cupo; avisa a cada estudiante. Inscribir desde el expediente ahora también respeta el cupo (`sin_cupo`).
- [ ] Rutas confusas: las materias universitarias viven en `/academico/global-effect-360/materias`.

## Pedido del 8 dic 2026 (2): tareas y exámenes del docente

Se pidió después del pedido de abajo y pasó delante de la voz de Elly y de la app móvil.

- [x] **Tramo 1 — tipo de tarea y entrega (migración `0187`):** al crear, el docente elige Tarea o Examen; las instrucciones se escriben con el editor con formato (`ui/editor-markdown.tsx`: negrita, títulos, listas, cita, código, enlace y vista previa; se muestra con `ui/texto-con-formato.tsx`, sin HTML crudo). La tarea dice cómo se entrega (`asignacion.modo_entrega`: escrita aquí, subiendo archivos o las dos) y qué archivos acepta (PDF, imagen, Word, ZIP; hasta 10 MB). El servidor impone el modo, y el ZIP se abre y se rechaza si trae programas, rutas `..`, más de 500 archivos o más de 200 MB descomprimido (`lib/zip-seguro.ts`). El tope de tamaño del docente ya no puede pasar de 10 MB (el servidor no aceptaba más).
- [x] **Tramo 2 — modelo y calificación (migración `0188`):** `examen_config`, `examen_pregunta` (la clave en su columna, nunca viaja al estudiante), `examen_intento` (un solo intento abierto por estudiante) y `examen_respuesta`, con RLS. Calificación pura en `src/lib/examenes.ts`: V/F, selección única, múltiple con crédito parcial (las incorrectas restan), completa (sin mayúsculas, tildes ni punto final), llena la frase (`[respuesta|otra]`, crédito por hueco), ejercicio (número con margen, o a mano) y archivo (a mano). `npm run test:examenes`.
- [x] **Tramo 3 — servidor y constructor:** `src/server/examenes/{motor,consultas,acciones}.ts`. El docente arma el examen en `/portal/profesor/clases/[clave]/examen/[id]` (Preguntas · Ajustes · Resultados); al crear un examen el panel lleva ahí, y la lista de tareas tiene «Preguntas». Guardar los Ajustes la primera vez lo publica y AHÍ se avisa a los estudiantes (crear el examen vacío ya no avisa). Con intentos hechos solo se corrigen textos, claves y puntos, y se recalifica solo sin pisar lo puesto a mano. Ajustes: abre/cierra (hora RD), duración, intentos, cuenta el mejor o el último, volver atrás o solo adelante, revisión al entregar / al cerrar / nunca, mostrar nota, mostrar respuestas, mezclar preguntas y opciones.
- [x] **Tramo 4 — tomar el examen:** `/portal/estudiante/examenes/[id]` (portada; con tiempo pide confirmar) e `/intento/[id]` (una pregunta por pantalla, barra de acciones fija abajo en el móvil, reloj del servidor, guardado solo al tocar/escribir/cambiar de pregunta; al acabarse el tiempo se entrega lo que haya, y si se cierra la pestaña el intento se cierra solo al volver). La misma URL muestra después la nota y la revisión según los Ajustes; con preguntas a mano dice «Nota parcial, pendiente de revisión». Desde Tareas, un examen con preguntas muestra «Ir al examen» y la entrega de siempre lo rechaza en el servidor.
- [x] **Tramo 5 — revisión a mano:** Resultados › Revisar: respuesta, clave y nota + comentario por pregunta. Mientras falte revisar, `entrega_estudiante.calificacion` queda en blanco (la nota parcial no entra al promedio de la beca) y el examen aparece en «por calificar».
- [x] Prueba en base con rollback: `npx tsx scripts/probar-examenes-bd.ts` (nota automática, espera de revisión, nota a mano, el mejor/el último, corrección de clave, intento vencido, un solo intento abierto).
- [ ] **Probar en el navegador** el flujo completo (crear → preguntas → publicar → tomar como estudiante en el teléfono → revisar a mano). La sesión de prueba del navegador se cerró; hace falta entrar con una cuenta docente y una de estudiante.
- [x] **Tramo 6 — pedido «exámenes incompletos» (migración `0189`):** (1) tipo **Respuesta escrita** (el estudiante redacta, el docente califica a mano; respuesta esperada opcional como guía). (2) Las preguntas nuevas se crean **en serie**: «Guardar y agregar otra» la agrega y deja abierta la siguiente («Pregunta N», mismo tipo y puntos) hasta «Guardar y terminar». (3) Ajuste **«Cómo ve las preguntas el estudiante»**: una por pantalla (paso a paso) o todas en una página; con «solo hacia adelante» siempre es paso a paso (lo exige también la base). La portada dice cuántas son y el examen muestra «Pregunta n de N» o «n de N respondidas». (4) **Plantillas** (`examen_plantilla`, `src/server/examenes/plantillas.ts`): «Guardar como plantilla» copia preguntas con su clave y los ajustes sin fechas (se puede aunque ya haya intentos); «Usar una plantilla» las agrega a un examen sin intentos y deja sus ajustes como punto de partida (`examen_origen`) SIN publicar. Las plantillas son de quien las guardó.
- [x] **Tramo 7 — archivo de la tarea:** al crear una tarea en la clase, el docente puede adjuntar el enunciado como PDF, imagen, Word o ZIP (hasta 10 MB; el ZIP se revisa igual que el de las entregas). Se revisa antes de crear la tarea, se sube después de comprobar que la clase es suya (`tareas-docente/<tarea>/…` en el bucket privado) y, si la subida falla, la tarea no queda creada. El estudiante lo abre desde la tarea con enlace firmado.
- [x] **Tramo 8 — editar, borrar y plantillas de tarea (migración `0190`):** cada tarea, examen o material de la clase tiene ⋯ con Editar (título, instrucciones, fecha, puntos, cómo se entrega, formatos y cambiar o quitar el archivo; en un examen con preguntas, cambiar los puntos recalifica), Guardar como plantilla (tareas) y Eliminar (con aviso si ya hay entregas). «Crear tarea» ofrece «Empezar desde una plantilla», que rellena el formulario y trae el archivo. Acciones en `src/server/profesor/acciones-tareas.ts`; el adjunto se comparte en `adjunto-tarea.ts`.
- [x] «Calificar» y el aviso de Inicio de un examen con preguntas llevan a Examen › Resultados (por calificar redirige); el revisor de entregas ya no lo lista ni le pone nota (las dos acciones lo rechazan en el servidor).
- [x] «Solo hacia adelante» marca también la pregunta a la que se pasa: recargar ya no devuelve a la anterior. El reloj se corrige con la hora del servidor (un teléfono adelantado no entrega antes). Mientras se contesta se esconde la barra inferior de la app.
- [x] «Mostrar la nota» vale solo en la pantalla del examen (decisión del usuario, 8 dic): en Tareas y Calificaciones se ve como siempre; el ajuste ahora lo dice. Al cerrar la última revisión a mano se avisa al estudiante en la campana, una sola vez.
- [x] Avisar al estudiante cuando el docente termina la revisión a mano: ya existía (`trasCalificarAMano` en `server/examenes/motor.ts`, una sola vez), igual que el aviso al calificar una entrega (`revisarEntrega`). Revisado el 21 dic 2026.
- [x] **Tramo 9 — que el docente encuentre los tipos de pregunta (26 dic 2026):** «Crear examen» tiene su botón en la clase y enseña los 8 tipos al crearlo; al crear se abre la primera pregunta. El editor ya no se parte en pasos (con 5 opciones las escondía). En Global Effect 360 crear un examen lleva a sus preguntas y la lista tiene «Editar preguntas». Ajustes por grupos y «Ver como estudiante» sin guardar nada. El estudiante no ve exámenes en borrador (`EXAMEN_PUBLICADO`), lee las reglas antes de empezar, salta a lo que dejó en blanco y puede repetir desde el resultado. Prueba: `scripts/probar-examen-borrador-bd.ts`.
- [x] Preguntas por pantalla a elección del docente: una, varias (de 2 a 20) o todas (26 dic 2026, migración `0235`, `examen_config.por_pagina`). «Solo hacia adelante» va por pantalla: dentro de la misma se contesta en cualquier orden y al recargar se vuelve a su inicio (`tamanoDePagina`, `inicioDePagina`). Viaja en las plantillas.

## Pedido del 8 dic 2026: expediente, reclutamiento, móvil, seguridad y Elly por voz

- [x] **Académica del expediente fallaba** (error de servidor al abrir la pestaña): `TabAcademica` (servidor) le pasaba el icono `History` a `SeccionDesplegable` (cliente). Ahora el historial vive en `HistorialPorCuatrimestre` (cliente). Probado en los 13 expedientes.
- [x] **Calificaciones por cuatrimestre en el expediente:** chips «Todos los cuatrimestres» + uno por período sobre el historial (en estado, no en la URL: las pestañas no recargan la ficha).
- [x] **Primer filtro de reclutados → Administración** (ver la sección del 2 dic más abajo).
- [x] **Números en el móvil:** la barra inferior no enseñaba los contadores del sidebar (vencidos de Inicio, solicitudes); ahora cada pestaña lleva el suyo y «Más» suma lo que esconde. La campana se refresca al volver a la app y al llegar un push (`postMessage` del service worker), y el push lleva `sinLeer` para poner el número en el icono de la app instalada (Badging API; Android/Chrome y iOS 16.4+ instalada).
- [x] **«Ver como» en el móvil:** en la barra de arriba (antes `hidden md:block`). El ojo solo no se reconocía y parecía que no estaba: ahora es una píldora con icono y texto «Ver como» / «Cambiar rol».
- [ ] **App móvil de verdad, módulo por módulo:** primero las piezas comunes (`Dialog`/`DropdownMenu` como hoja inferior < md, `SidePanelForm` a pantalla completa, acción principal fija abajo), luego auditoría a 390 px por módulo empezando por estudiante, docente, Habitudes y chofer, con lista por módulo en `docs/estado/`.
- [x] **Seguridad — guardián automático `npm run audit:seguridad`** (`scripts/probar-seguridad.ts`, analiza el código con el parser de TypeScript): 402 acciones, 153 páginas y 20 rutas con puerta; SQL sin valores interpolados (40 fragmentos revisados a mano, listados con su porqué); ninguna variable secreta en componentes de cliente. Va en «Antes de terminar» de `CLAUDE.md`/`AGENTS.md`.
- [x] **Segundo paso — saltos cerrados:** (1) `verificarTotp` aceptaba el `factor` del formulario y `prepararTotp` dejaba crear otro factor con solo la contraseña: quien la tuviera registraba su app y daba la sesión por verificada. Ahora el factor del formulario solo vale al configurar y crear otro exige sesión verificada. (2) Con la app como método, el código por correo también verificaba la sesión; ahora cada método solo verifica el suyo. (3) `olvidarDispositivos` exige sesión verificada.
- [x] **`usuarioVerificado()`** (`src/lib/auth.ts`): sesión + segundo paso sin redirigir. Lo usan las 11 rutas que tomaban `obtenerUsuarioActual()` a pelo (exportaciones de contabilidad, costos, actividad, archivos académicos, comprobantes, cotizaciones, chat de Elly, push), las acciones de «Ver como» y su buscador de personas (listaba nombres y correos del personal sin el segundo paso) y el panel técnico.
- [x] **Comedor público:** tope de 6 inscripciones por IP cada 10 min y nombre de 80 caracteres como máximo (antes un script podía llenar la lista y mandar a los becados a la espera).
- [x] **Elly:** el motor revalida el permiso de cada herramienta antes de ejecutarla, las automáticas solo leen y toda escritura pasa por `aprobarAccionIA` → `requerirUsuario` (bloqueada en «Ver como usuario»). `PERIODOS[periodo]` ahora con `Object.hasOwn`.
- [x] **API pública de Supabase cerrada (migración `0186`):** con la clave pública del navegador, 37 tablas se leían SIN sesión por `/rest/v1` (calificaciones en `resultado_materia`, récord del liceo, etapas del expediente, adjuntos de Elly…) y `contabilidad.centro_costo`/`fondo_liberacion` se podían MODIFICAR con cualquier cuenta. Ahora RLS en todas las tablas, fuera esas cuatro políticas y sin privilegios de `anon`/`authenticated` en tablas, secuencias y funciones (también las futuras). El portal no cambia: lee con `postgres` desde el servidor.
- [x] Topes por IP en la base (migración 0208, 21 dic 2026). (La comprobación de RLS y privilegios de `anon` en la base ya está en el guardián.)
- [x] **Voz de Elly (9 dic 2026):** voz propia con VoxCPM2 (Apache-2.0, vía VoiceStudio), la misma en español e inglés; `POST /api/ia/voz` + `useHabla` (chat, widget, lectura y conversación por voz, también en «llévame a…»), con la voz del navegador de respaldo. Probado de punta a punta con un servidor falso: voz propia, trozo siguiente pedido mientras suena, corte y respaldo. Ver `docs/referencia/voz-elly/`.
- [x] **Medidor y presupuesto de la voz, aparte del de texto (9 dic 2026):** `ai_uso_voz` (migración `0193`), costo estimado con el arranque y la ventana de Modal, tarjeta «Voz de Elly» en Reportes › Uso de IA y `voz.presupuesto_mensual_usd` ($30) en Parámetros; al llegar, voz del navegador.
- [x] **Inventario de servicios externos de pago:** `docs/estado/servicios-externos.md`.
- [x] **Reportes para decidir (11 dic 2026):** filtro de período día/semana/mes/año con flechas (`src/lib/periodo-reporte.ts`, `FiltroPeriodo`) y tres secciones nuevas en Reportes: **Transporte** (`transporte.gestionar`: viajes, pasajeros, estudiantes, viajes más llenos, por horario, día de la semana y parada; pasaje entregado por destino y monto; quiénes más lo usan), **Ingresos y salidas** (ingresos por `fecha_ingreso`; suspensiones, graduaciones, salidas y reactivaciones por `estudiante_etapa`) y **Clases y servicios** (por estudiante: materias, clases 360 con asistencia, servicio mensual y reuniones).
- [x] **Transporte: marcar la subida de los recurrentes.** Hoy solo los pasajeros puntuales tienen `presente`; el reporte cuenta inscritos por viaje, no quienes subieron. Para medir uso real, el chofer debería marcar a todos. Hecho: `marcarAbordajeEnBase` marca a todos (comprobado el 24 dic 2026).
- [ ] **Exportar los reportes nuevos** (PDF/Excel) como los de Estudiantes y Patrocinadores (`TipoExportacion`).
- [x] **OCR de expedientes en papel (11 dic 2026):** «Llenar desde papel» (PDF o hasta 5 fotos) lee la ficha completa —identidad, familia, vivienda, salud y entorno— con la IA (`src/server/ia/ocr-expediente.ts`, rastro en `extraccion_ocr`). En el alta: rellena lo mínimo, avisa si el estudiante ya existe (por cédula o nombre) y al crear abre la ficha con el resto precargado. En la ficha: SOLO rellena campos vacíos y los marca para revisarlos (`completarVacios`, `scripts/probar-expediente-papel.mjs`). Nada se guarda sin que una persona pulse Guardar. **Falta probar la lectura real en producción** (en local no hay clave de Gemini).
- [x] **Voz de Elly que no se oía (11 dic 2026):** el servidor de Modal arranca en frío en 40–80 s y el portal esperaba 50 s callado. Ahora: si la voz propia no llega en 6 s, esa lectura va con la del navegador y la petición sigue en segundo plano encendiendo el servidor; primer trozo corto (~2 s en caliente); servidor encendido 10 min tras usarse; calentamiento tras restaurar la foto de memoria (GPU snapshot); voz del navegador desbloqueada en el primer toque (iPhone).
- [x] **Login: «Confiar en este dispositivo» y móvil (10 dic 2026):** marcado por defecto; con él la sesión queda en cookies persistentes y se recuerda la cuenta («Continuar como…», solo contraseña); sin él, cookies sin caducidad (`ge-recordar=0`, `src/lib/sesion-recordada.ts`, aplicado en `server.ts` y `proxy.ts`) y no se recuerda el correo. Móvil: banda de foto más baja, campos de 48 px con `text-base` (sin zoom en iOS) y teclado adecuado. El segundo paso no cambia.
- [x] **Elly, modo conversación (10 dic 2026):** botón «Conversar», panel con orbe animado y barras de voz (escuchando / pensando / hablando) y micrófono que se reabre solo al terminar Elly (`panel-conversacion.tsx`). Pendiente: confirmar acciones por voz y llevarlo al chat de pantalla completa.
- [x] **Barra lateral oscura (10 dic 2026):** Mi perfil › Apariencia › Barra lateral (clara/oscura), `data-barra` en `<html>`; la barra toma los tokens oscuros (y la marca, si el acento es negro).
- [x] **Voz desplegada en Modal (10 dic 2026):** `https://daurissantana1--voz-elly-vozelly-web.us-east.modal.run`; arranque en frío ~74 s (sin torch.compile, `startup_timeout` 600), en caliente 5–8 s; Whisper transcribe es/en sin errores; sin clave, 401.
- [x] **Voz de Elly a ElevenLabs Multilingual v2 (12 dic 2026):** fuera Modal/VoxCPM2 (`servicios/voz-elly` retirado); ElevenLabs por API con una voz de la biblioteca («Sarah» por defecto, `ELEVENLABS_VOZ_ID` la cambia), medidor por carácter (`voz.precio_caracter_usd`, migración `0198`) y respaldo del navegador si el primer trozo tarda más de 6 s.
- [x] **Fuera el modo conversación (12 dic 2026):** sin botón «Conversar», panel ni micrófono manos libres; el dictado ya no se envía solo. Queda el botón de leer de cada respuesta y el interruptor «Leer las respuestas en voz alta».
- [x] **Clave de ElevenLabs en Vercel y `.env.local` (12 dic 2026):** voz «Fernanda» con Flash v2.5; probada directo contra la API en español e inglés (HTTP 200, < 1 s). Falta oírla dentro del portal con sesión.
- [x] **Reglamento de cada universidad editable (12 dic 2026, migración `0200`):** el tope de créditos por período pasa de cuatro parámetros fijos (UCATECI/UNPHU/UASD/UTESA) a la ficha de cada universidad (`creditos_maximos_periodo`, vacío = general); requisitos de graduación, resumen del reglamento, fecha de vigencia y PDF oficial (`archivo_academico` tipo `reglamento_pdf`). Elly lee el reglamento de cada universidad activa (texto del personal envuelto como datos). Las reglas del índice ya eran editables en la ficha.
- [x] **Reuniones y clases por enlace (12 dic 2026):** fuera las salas Jitsi embebidas (`reuniones-sala.ts`, `sala-llamada-embebida.tsx`, banner sin uso y Jitsi/8x8 de la CSP). Reunión virtual exige enlace https (Meet, Zoom, Teams, Webex…); clases de 360 y materias con `enlace_virtual` (migración `0199`) que pone el docente desde su clase; el estudiante ve «Entrar a la clase en línea». `BotonUnirseLlamada` abre la llamada en una ventana del portal en computadora (Zoom en su cliente web, `app.zoom.us/wc/join`) y en el teléfono pasa a la app de la plataforma. Meet y Teams no se dejan incrustar (X-Frame-Options: DENY): por eso ventana y no iframe.
- [ ] Probar con enlaces reales de Meet, Zoom y Teams que la ventana abre bien (Zoom en el navegador, no el lanzador de la app).
- [x] Clase del día en la agenda de Inicio y en los calendarios (24 dic 2026): lleva a la página de la clase, donde está el botón para entrar.
- [ ] Borrar `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL` de `.env.local` y `N8N_WEBHOOK_URL` de `.env.example` (sin uso).
- [x] ~~Elly actúa mientras se habla~~: descartado con el modo conversación (12 dic 2026).
- [x] **Vuelve la conversación por voz con diseño nuevo (12 dic 2026, a pedido del usuario):** «Conversar» en la barra del widget abre una vista que cubre el chat: orbe grande, subtítulos (lo que se entendió y lo que Elly contesta) y dos botones (hablar/interrumpir · terminar). Al callar se envía sola, la respuesta suena con ElevenLabs aunque «Leer en voz alta» esté apagado, y al terminar Elly el micrófono se reabre. Todo queda escrito en el chat. Ese mismo día pasó a una VENTANA propia a pantalla completa (`ventana-conversacion.tsx`, diálogo de Radix, Escape termina) con una animación grande hecha a medida (ondas al escuchar, arcos al pensar, núcleo y barras que laten al hablar; quieta con «reducir movimiento»), y llegó también al chat de pantalla completa (`chat.tsx`). El ciclo lo lleva `use-conversacion.ts`, compartido por los dos.

## Ronda 4 — R2 acciones por entidad y arreglos de móvil (4 dic 2026)

- [x] **Registro de acciones y vista rápida (`0185`):** `src/lib/acciones/registro.ts`, `EntityLink`, `ProveedorVistaRapida` en el armazón y `BarraAccionesEntidad` en el activo y el expediente (requisitos del mes, situación, patrocinador, tarea vinculada, prestar/devolver/custodio/mantenimiento/baja). Nombres que abren vista rápida: becados del patrocinador y de gestión de becas, en riesgo, patrocinador del expediente, solicitante y estudiante de la solicitud, líder del proyecto y liceo en evidencias y reclutados.
- [x] **Móvil:** el cajón de acceso rápido medía más que la pantalla del iPhone con 9 accesos (título y X fuera, velo intocable: pantalla «congelada»); ahora tiene tope `85dvh`, scroll propio y tarjetas sin subtítulo. Tocar un aviso de la campana cierra el menú, lo marca leído y después navega (antes la respuesta de la acción anulaba la navegación en redes lentas).
- [x] **R2 cerrado:** panel de «Alta de expediente» con el candidato y qué pasa al aprobar (Activo / Academia de liderazgo / sin cambio); `/inicio` resuelve `becado_sin_patrocinador` en panel y ofrece «Vista rápida» en el ⋯ de los ítems con entidad (`proyecto_atrasado` ahora va a su proyecto); «Tareas por actividad» en el detalle del proyecto; guía en `docs/referencia/acciones-por-entidad.md`.
- [ ] Verificar en un iPhone real el acceso rápido y la campana con sesión (la sesión guardada de `e2e/.auth` caducó: `npm run test:ux:login`).
- [ ] R4 scroll/sticky del sidebar, R5 pulido por pantalla y R6 QA con el guardián.

## Ronda 4 — R3 Reportes (4 dic 2026)

- [x] **Un solo nivel de navegación:** menú lateral interno (`src/lib/reportes.ts`, cada sección con el mismo permiso que su página): Resumen · Estudiantes (con Costo por estudiante) · Académico · Global Effect 360 · Patrocinadores · Operaciones · Habitudes · Equipo · Uso de IA · Actividad. `?vista=` y las rutas viejas redirigen. Fuera Finanzas (leía `transaccion`, vacía desde la 0036) y «Registrar materiales y transporte» (solo queda para Contabilidad sin `expedientes.leer`).
- [x] **Marco común:** `EncabezadoReporte` (PageHeader, intro en una línea, «Cifras de las …» en hora RD); cifras sin animación de conteo; gráficas de estado con `status-*`; ejes enteros; etiquetas completas en dos líneas; proyectos con el mismo nombre llevan «· inicia …»; Tareas por estado en barras horizontales ordenadas.
- [x] **Desglose:** clic en una cifra o barra (riesgo, prueba, solo Fundación, universidad, carrera, patrocinador, estado de proyecto y de tarea) → panel lateral con la lista y vista rápida con las acciones del registro (`src/server/reportes/desglose.ts`, mismo permiso que el reporte). Probado en Estudiantes, Patrocinadores y Operaciones.
- [x] **Uso de IA:** el medidor contaba solo `ai_uso` y marcaba 0 con Elly en uso (las respuestas sin modelo no dejan fila); ahora preguntas y personas salen de las conversaciones y los tokens/costo del modelo. Sin la línea técnica Entrada/Salida/Caché.
- [x] **Exportar:** Estudiantes, Patrocinadores y Operaciones en PDF (con logo y fecha), Word, Excel y CSV, de las mismas consultas que la pantalla (`server/exportar/documentos/reportes.ts`).
- [x] Exportar en Académico, 360, Habitudes, Equipo y Uso de IA. Hecho: están en `FORMATOS_DE` (comprobado el 24 dic 2026).
- [ ] Delta contra el período anterior y sparkline en las cifras (hace falta histórico por período: vistas `v_kpi_*` en migración, que también lea Inicio).
- [ ] Barra de filtros global en la URL (período + universidad/programa/liceo según el reporte); hoy solo Académico (período) y Estudiantes (mes del servicio).
- [ ] `<ReportChart>` único: título como pregunta, tabla de datos bajo cada gráfica, Top 10 + «Ver todos».
- [x] **Programar envío** (correo semanal o mensual): hay cron (`vercel.json` → `/api/cron/correos`), falta la tabla de suscripciones y el envío del PDF. Hecho: `reporte_envio` y `server/reportes/envios.ts`, en el cron de correos (comprobado el 24 dic 2026).
- [ ] Capturas de los 10 reportes en claro y oscuro a 1440 y 1054 px.

## Eliminación de Recibos, módulo «Asientos» y selección múltiple para procesar (3 dic 2026)

- [x] **Formulario «Tardanzas o Permisos» y tabla unificada «Formularios» en Nómina (`0184_nomina_tardanzas_permisos.sql`, aplicada en Supabase) (5 dic 2026):**
  - Renombrado el bloque inferior a **«Formularios»** con tabla unificada para *Vacaciones* y *Tardanzas o Permisos*, filtro rápido por tipo (`Todos` / `Vacaciones` / `Tardanzas o Permisos`), badge distintivo, Fecha/Período, Tiempo (días u horas), Monto, Nómina Vinculada, Estado y Acciones (volante B&N imprimible y anulación).
  - Agregada la opción **«Tardanzas o Permisos»** en el selector de formularios con mensaje informativo lateral, carga automática de Salario Mensual Base, Salario Diario (`÷ 23.83`) y Valor Hora Ordinaria (`÷ 8`), selectores de fecha (`DD/MM/YYYY`), Hora de Salida/Entrada (`HH:MM`), Horas a Descontar calculadas y editables, Período de Nómina (con Quincena si la nómina Normal está configurada quincenal), Motivo opcional y tarjetas resumen de Valor Hora, Horas y Monto a Descontar. Al guardar queda en `Pendiente de aplicar` sin generar asiento contable inmediato ni mover banco/caja.
  - Integrado en `recalcularLineasNomina`, `anularNomina`, `TablaLineasNomina`, `DialogoDetalleNomina` y `generarTxtTssSuirPlus`: descuenta las tardanzas/permisos pendientes del período para obtener el Salario Efectivo (`Salario Base - Tardanzas/Permisos`), calcula gasto de sueldos, TSS (empleado y patronal), INFOTEP, ISR y Salario Cotizable SUIR (`AM.txt`) sobre ese Salario Efectivo (y si coexiste con Vacaciones en el mismo mes, descuenta además el bruto anticipado del neto restante manteniendo el Salario Efectivo como base cotizable), resaltando la celda en rojo con tooltip detallado y marcando los formularios como `Aplicado`.
- [x] **Pestaña «Formularios» en Nómina y Formulario de Vacaciones integrado (`0183_nomina_vacaciones.sql`, aplicada en Supabase) (3 dic 2026):**
  - Agregada la pestaña `/contabilidad/nomina/formularios` al lado de «Nómina» (menú de pestañas `nav-modulos.ts`, `modulos.ts` y cabecera de `/contabilidad/nomina`) con selector de tipo de formulario (primera opción: **Formulario de Vacaciones**).
  - Creadas cuentas `5.1.2.2` («Vacaciones») y `1.1.2.7` («CxC Puente TSS Patronal»), códigos `NOM_VACACIONES_GASTO` y `NOM_PUENTE_TSS_PATRONAL`, secuencia `FV`, tabla `contabilidad.nomina_vacacion` y columnas de vacaciones en `contabilidad.nomina_linea`.
  - Formulario con cálculo automático de Salario Diario (`÷ 23.83`), días hábiles excluyendo sábados y domingos (editable), Monto Bruto, AFP (2.87%), SFS (3.04%) y Neto a Pagar Anticipado; al registrar crea el asiento anticipado (Débito Gasto Vacaciones y CxC Puente TSS Patronal; Crédito CxP TSS y Banco), el movimiento bancario y la tabla inferior con estado `Pendiente de aplicar`, **Asiento**, **Volante imprimible** y **Anular** (con reverso contable).
  - Integrado en `generarNominaAction`, `actualizarNominaAction`, `partidasDeNomina`, `TablaLineasNomina`, `DialogoDetalleNomina` y `generarTxtTssSuirPlus`: detecta vacaciones pendientes del período, muestra el **Salario Restante** resaltado en rojo con tooltip explicativo, calcula ISR y TSS sobre el Salario Base completo descontando la TSS ya retenida en vacaciones, reversa la CxC Puente TSS Patronal al contabilizar la nómina, marca el formulario como `Aplicado` (y lo libera si la corrida borrador se anula) y exporta el Salario Base completo en SUIR (`AM.txt`).
- [x] **Ajustes en Proveedores, Cuentas por Pagar y Facturas (`0182_factura_ncf_opcional.sql`, aplicada en Supabase) (3 dic 2026):**
  - Reorganizada la tabla de `/contabilidad/proveedores` con las columnas exactas: `Nombre del Proveedor`, `RNC`, `Estado`, `Crédito`, `Facturas`, `Saldo` y `Ver`, y retirada la opción «Formatos DGII» del menú junto a «Nuevo proveedor».
  - Convertida la sección de cuentas bancarias en `/contabilidad/proveedores/[id]` de tarjetas a tabla responsiva.
  - En `/contabilidad/cuentas-por-pagar`, eliminado el gráfico superior de concentración de gastos y todo lo relacionado con «Programar pago» (chip `programada`, formulario/acción `programarCxp`, herramienta IA `programar_pago_cxp`, marcas en Gantt y campos de fecha programada).
  - Eliminadas las opciones de **Cheque** y **Tarjeta** al pagar facturas (`AccionesCxp`, `pagarCxp` y Elly AI), dejando únicamente **Transferencia** y **Efectivo**.
  - NCF / e-CF opcional al registrar y aprobar facturas (`0182_factura_ncf_opcional.sql`, `FormularioFactura`, `guardarFactura`, `aprobarFactura`); retirados **Proyecto**, **Programa** y **Fondo** de la sección «Asignaciones» del formulario de factura.
  - Estandarizadas todas las fechas en Proveedores, Facturas y Cuentas por Pagar (tablas, fichas, paneles, formularios y exportación Excel) al formato `DD/MM/YYYY`.
- [x] **Conciliación bancaria con buscadores, selección masiva N-a-M, impuesto en libro y resumen de bancos sin código contable (`0181_conciliacion_n_a_m.sql`, aplicada en Supabase) (3 dic 2026):**
  - Agregados dos cuadros de búsqueda independientes en `Conciliador` (arriba de Libro diario y arriba de Transacciones del banco) con check «seleccionar todas las filas filtradas» en ambos lados y barra de totales Libro ↔ Banco.
  - Ampliado `conciliarPartida` e índice `idx_partida_par_vivo` (`0181`) para conciliar N-a-M validando suma neta igual en ambos lados bajo un solo `grupo_id`.
  - Habilitada la visualización del impuesto por transferencia (0.20%) en el lado libro de `porConciliar` tanto para pagos de facturas (CxP) vía transferencia como para egresos/ingresos bancarios con «Contiene impuesto».
  - Ocultado el código contable en el resumen de `/contabilidad/bancos` (mostrando únicamente el nombre de la cuenta contable y manteniendo «No. de Cuenta» bancaria).
- [x] **Ajustes en recibo bancario e impuesto de transferencia en conciliación (3 dic 2026):** en `imprimir-comprobante-banco.ts` se muestra únicamente el nombre de la cuenta contable (sin código numérico); en `transacciones.ts`, `bancos/consultas.ts` y `bancos/acciones.ts` la línea del impuesto por transferencia se registra con el nombre exacto de `impuesto_cargo` y queda excluida del lado libro de la conciliación bancaria (`porConciliar`), afectando solo la cuenta de gasto.
- [x] **Eliminación completa de Recibos en la aplicación y renombre del módulo a «Asientos»:** eliminadas las rutas `/contabilidad/recibos`, `/comprobante/recibo/[id]`, componentes `src/components/contabilidad/recibos/` y acciones/consultas `src/server/contabilidad/recibos/` (extrayendo los catálogos compartidos a `src/server/contabilidad/opciones.ts` para CxP/Facturas/Adjuntos); renombrado el módulo del menú a **Asientos** (`nav-modulos.ts`, `modulos.ts`, `nav.ts`, `rapidas.ts`, Elly AI y `/contabilidad`).
- [x] **Eliminación de `ajuste`, `apertura`, `cierre` y `recurrente` en toda la lógica:** reducidos `TIPOS_ASIENTO` a `['automatico', 'manual']`, eliminadas las rutas y plantillas de `/contabilidad/asientos/recurrentes`, simplificado `FormularioAsiento` a asientos manuales sin selector de tipo y actualizados los generadores automáticos (`activos-fijos`, `cajas`, `cierre`, `inventario`) a `'automatico'`.
- [x] **Asientos sin gráfico superior y con check en la última columna:** retiradas las tarjetas de gráficos sobre la tabla en `/contabilidad/asientos` y agregada la casilla de selección múltiple (con selector «todos» en cabecera) en la última columna de `ListaAsientos` para procesar múltiples asientos pendientes en lote.

## Histórico de Nómina, pago con asiento automático y comprobante B&N + Histórico en Bancos (3 dic 2026)

- [x] **Confirmar pago bancario → asiento automático, movimiento en libro de banco/caja y paso a Histórico (`/contabilidad/nomina/historico`):** corregido `fijarAccion` en `src/server/contabilidad/nomina/acciones.ts` (usando acciones canónicas admitidas por `bitacora_accion_check`: `'pagar'`, `'aprobar'`, `'anular'`, `'crear'`, `'editar'`), agregado registro automático en `contabilidad.movimiento_bancario` (egreso `transferencia_enviada` ligado a `contabilidad.nomina`) o `contabilidad.caja_movimiento` al confirmar el pago bancario, y retorno estructurado `{ ok, asientoPagoId | error }` en `pagarNomina` con redirección a **Histórico**.
- [x] **Histórico de Nómina (`VistaHistoricoNomina` y `TablaLineasNomina`):** muestra cada nómina pagada con su nombre y código (`NOM-YYYY-MM-...`); al hacer clic abre un modal amplio con la misma tabla de 11 columnas generada originalmente y botón para volver a descargar el archivo TXT de **TSS SUIR Plus**. Eliminado el label de «aprobada»/«aprobado» en `TablaNominaGenerada` y `DialogoDetalleNomina`.
- [x] **Comprobante bancario simple B&N de media hoja (`imprimir-comprobante-banco.ts`) e Histórico en Bancos (`DialogoHistoricoBanco`):** al registrar cualquier Ingreso o Egreso bancario se genera automáticamente un comprobante simple en blanco y negro (`<= 126mm`, mitad superior de hoja carta) con los datos de la transferencia y la línea de firma «Realizado por»; el botón **Histórico** al lado de **Egreso** despliega la tabla con tipo de ingreso o egreso, fecha, monto, referencia y concepto y permite reimprimir cualquier comprobante.

## Transacciones bancarias contra cuentas contables y ajuste de badge en Nómina (2 dic 2026)

- [x] **Etiqueta «borrador» removida junto a «Normal»/«Pascual» en Nómina:** `TablaNominaGenerada` ya no muestra el badge de estado cuando la corrida está en `borrador`.
- [x] **Ingreso y Egreso bancario contra cuentas contables (`/contabilidad/bancos/[cuenta]`):** creados `src/server/contabilidad/bancos/transacciones.ts` y `src/components/contabilidad/bancos/dialogo-transaccion-banco.tsx` con la misma lógica contable que Caja General, sin desglose de efectivo, reutilizando los mismos checks del catálogo (`agregar_a_caja_ingreso` / `agregar_a_caja_egreso` — etiquetas actualizadas a «Caja y Banco»), campo opcional **Referencia**, campo opcional **Comisión** (`5.2.3.2.2`), checkbox **Contiene impuesto** habilitado por defecto leyendo el parámetro legal de impuesto por transferencia (`contabilidad.impuesto_cargo`, `0.20%` → `5.2.3.2.1`) y botón **Asiento** dentro de ambos modales.
- [x] **Verificación de partida doble contra Cuentas por Cobrar (`1.1.2.x`):** confirmado que tanto `registrarIngresoCajaGeneralAction` como `registrarTransaccionBancoAction` debitan Caja/Banco (aumenta activo) y acreditan la cuenta por cobrar (disminuye activo de naturaleza deudora).

## Códigos de transacción de Nómina, Origen de fondos (Banco/Caja) y conteo al pie (2 dic 2026)

- [x] **Códigos de transacción de nómina (`0171_codigos_transaccion_nomina.sql`, aplicada en Supabase):** añadido el programa «Juan Bosch» y `NOM_SUELDO_JUAN_BOSCH` (`5.1.1.6`), consolidados `NOM_TSS_GASTO` (`5.1.1.7`) y `NOM_TSS_X_PAGAR` (`2.3.1`), conservados `NOM_ISR_X_PAGAR` y los códigos de INFOTEP, y actualizados `src/lib/contabilidad/codigos-transaccion.ts` y `src/server/contabilidad/nomina/asiento.ts` (agrupando sueldos por el programa asignado a cada empleado).
- [x] **Selector de origen de fondos (Banco o Caja):** botón junto a «Actualizar» en `TablaNominaGenerada` para elegir entre **Banco** (muestra bancos activos) o **Caja** (muestra cajas activas, excluyendo caja chica), conectado directamente a la vista previa **Asiento** y al detalle de pago en `DialogoDetalleNomina`.
- [x] **Conteo de empleados al pie de «Nombres»:** eliminado el label de cantidad de empleados de la cabecera y colocado únicamente el número total de empleados en el `<tfoot>` de la columna `Nombres`.

## Ajustes de UI en Nómina, Impresión de Prestaciones y Catálogo Contable v5 (2 dic 2026)

- [x] **Catálogo Contable v5 (`0170_catalogo_contable_excel_v5.sql`, aplicada en Supabase):** consolidadas las cuentas patronales TSS en `5.1.1.7` («Gastos de Tesorería de la Seguridad Social»), renumeradas `5.1.1.10 → 5.1.1.8` («Servicios Contratados Fuera de Nómina») y `5.1.1.11 → 5.1.1.9` («INFOTEP») preservando UUID/códigos/presupuesto, y eliminadas las 2 retiradas sin movimientos. Catálogo final: 130 cuentas activas, 0 inactivas, 0 diferencias vs. `Catalogo Contable.xlsx`.
- [x] **Modal «Ver volante y líneas» más ancho y botones alineados:** `DialogoDetalleNomina` ampliado con `md:w-[95vw] md:max-w-[1380px]` (sobrescribiendo `md:max-w-lg` de `DialogContent`); botones **Actualizar**, **Asiento** y **Ver volante y líneas** alineados con altura uniforme (`h-9`).
- [x] **Campos perfectamente alineados en Panel de Empleado (`PanelEmpleado`):** ancho `sm:max-w-xl`, grillas con `items-end`, `w-full` en selects y etiquetas con `leading-snug`.
- [x] **Preaviso e Impresión de Prestaciones (`CalculadoraLaboral` e `imprimir-prestaciones.ts`):** switch **«¿Ha sido preavisado?»** invertido (activado = `RD$ 0.00`, desactivado = calcula los días legales Art. 76) y botón **«Imprimir»** que genera el documento imprimible idéntico a `Prestaciones.pdf` (con Cédula, Nombre del Solicitante, Empleador, fechas, promedios, desglose Art. 76/80/177/219, SubTotal, Total a Recibir, nota legal y firmas).

## Mejoras de Nómina: Apellidos, Nacimiento, Modal amplio, TSS SUIR Plus, Asiento y Calculadora RD (2 dic 2026)

- [x] **Empleados — Primer/Segundo apellido y Fecha de nacimiento (`0169_nomina_empleado_apellidos_nacimiento.sql`, aplicada en Supabase):** agregadas `primer_apellido`, `segundo_apellido` y `fecha_nacimiento` en `contabilidad.empleado`; actualizados `guardarEmpleadoAction`, `PanelEmpleado` y el listado/buscador de `VistaNomina`.
- [x] **Modal amplio de detalle de nómina (`DialogoDetalleNomina`):** ampliado a `w-[95vw] sm:max-w-[1380px] max-h-[90vh]` con fila de `Totales` al pie de la tabla.
- [x] **Archivo TXT TSS SUIR Plus (`src/lib/contabilidad/tss-suir.ts` y `generarTxtTssSuirPlus`):** formato posicional oficial de ancho fijo (`EAM` + RNC + `MMYYYY`, registros `D001C...` con género `M`/`F`, `DDMMYYYY` y montos de 16 caracteres `0000000060000.00`, sumario `S000004` dinámico), validando que todos los empleados tengan fecha de nacimiento antes de exportar.
- [x] **Botón «Ver asiento contable»:** expuesto directamente en la barra de acciones de `TablaNominaGenerada` vía `BotonAsiento` (`previsualizarAsientoNominaAccion`) mostrando cuentas, Débitos, Créditos y cuadre antes de contabilizar.
- [x] **Calculadora de Prestaciones Laborales alineada al Ministerio de Trabajo (RD):** `prestaciones.ts` y `CalculadoraLaboral` actualizados con historial editable de 12 salarios mensuales + comisiones, botón «Completar», sumatoria/promedios (`/ 23.83`), switches interactivos en tiempo real (`Interruptor`) para Preaviso (Art. 76), Cesantía (Art. 80), Vacaciones (Art. 177/180) y Salario de Navidad (Art. 219), más Tiempo laborado, Sub-Total y Total a Recibir.

## Nómina en el menú del rol Contabilidad y limpieza final del catálogo contable (2 dic 2026)

- [x] **Módulo Nómina visible para el rol `contabilidad`:** registrados `/contabilidad/nomina` y `/contabilidad/nomina/configuracion` (con `permiso: "contabilidad.nomina"`) en `src/lib/contabilidad/modulos.ts` y añadido el módulo `nomina` (pestañas `Nómina` y `Configuración`) en `SIDEBAR_POR_ROL.contabilidad` y en `MODULOS.contabilidad` (`src/lib/nav-modulos.ts`). Verificado con `npx tsx scripts/probar-menu-por-permisos.ts`.
- [x] **Limpieza total de cuentas inactivas y `*.OLD_V3` (`0168_limpiar_cuentas_inactivas_catalogo.sql`, aplicada en Supabase):** reapuntada `contabilidad.activo_categoria` de la retirada `5.2.3.10` hacia `5.3.3` («Otros Gastos») y eliminadas las 12 cuentas inactivas sin movimientos ni referencias (`2.1.2.1..5`, `2.1.3`, `2.3.2.OLD_V3`, `2.3.3.OLD_V3`, `2.3.4.OLD_V3`, `5.1.3.OLD_V3`, `5.1.4`, `5.2.3.10`). Catálogo final: 132 cuentas activas, 0 inactivas, 0 `*.OLD_V3`.

## Módulo de Nómina — Etapa #3: Generación, Tabla Detallada y Recálculo Dinámico (2 dic 2026)

- [x] **Botón «Generar nómina» y modal de parámetros (`ModalGenerarNomina`):** solicita obligatoriamente Mes (12 meses + Año) y Tipo de nómina (`Normal` o `Pascual` vinculado a `contabilidad.nomina_tipo` de la Etapa #1); persiste la corrida y sus líneas en `contabilidad.nomina` y `contabilidad.nomina_linea` vía `generarNominaAction`.
- [x] **Tabla detallada de nómina generada (`TablaNominaGenerada`):** muestra las 11 columnas exactas (`ID empleado`, `Nombres`, `Apellidos`, `Salario base`, `SFS (3.04)`, `AFP (2.87)`, `ISR`, `SFS (7.09)`, `AFP (7.10)`, `RL (1)`, `INFOTEP`), con `tabular-nums`, alineación derecha en montos, fila de totales al pie y cálculo según la configuración vigente de la Etapa #1 (escala ISR con `excedente_desde`, tasas TSS/INFOTEP y regla de exención para Regalía Pascual).
- [x] **Botón «Actualizar» (recálculo dinámico):** `actualizarNominaAction` recalcula y persiste la corrida en estado `borrador` consultando el perfil más reciente de cada empleado activo (salario, estado, nombres/apellidos) y la configuración vigente de deducciones y escalas, mostrando confirmación clara en pantalla.

## Módulo de Nómina — Etapa #2: Programas, Empleados y Catálogo Contable v4 (2 dic 2026)

- [x] **Re-migración del Catálogo Contable (`0166_catalogo_contable_excel_v4.sql`, aplicada en Supabase):** sincronizadas las 132 cuentas activas desde `Catalogo Contable.xlsx` con 0 diferencias, preservando UUIDs, asientos, códigos de transacción y cuentas de presupuesto en todas las cuentas renumeradas (`1.1.1.1.2 ↔ 1.1.1.1.3`, `1.1.2.2 → 1.1.2.4`, `2.3.5..7 → 2.3.2..4`, `NOM_*_X_PAGAR → 2.3.1`, `5.1.1.7 → 5.2.4.8`, `5.1.3.1..2 / 5.1.4.1 / 5.1.5.1 / 5.2.1.7 → 5.1.1.7..11`, `5.1.5 → 5.1.3`, `5.2.1.4..5 → 5.2.4.3.3..4`, `5.2.1.6 → 5.2.1.4`) y desactivando sin borrar las cuentas retiradas del Excel.
- [x] **Mantenimiento de Programas en Configuración de Nómina (`0167_nomina_programas_empleados.sql`, aplicada en Supabase):** creada `contabilidad.nomina_programa` (con bitácora y 7 programas iniciales) y sección `MantenimientoProgramas` en `/contabilidad/nomina/configuracion` para crear, editar, activar/desactivar y listar programas (`guardarProgramaNominaAction`, `cambiarEstadoProgramaNominaAction`).
- [x] **Gestión y ficha de Empleados en `/contabilidad/nomina`:** extendida `contabilidad.empleado` (`nombres`, `apellidos`, `programa_id`, `sexo` restringido a `M`/`F`, `documento_identidad` único normalizado, `estado` con `activo`/`inactivo`), creada `guardarEmpleadoAction` (con sincronización automática de `contabilidad.tercero`), panel lateral `PanelEmpleado` (`SidePanelForm`) con validación estricta de `DD/MM/YYYY`, salario positivo, programa obligatorio y usuario vinculado opcional, y listado con buscador + filtros en vivo por programa y estado y edición directa en `VistaNomina`.

## Módulo de Nómina — Etapa #1: Configuración (2 dic 2026)

- [x] Migración `0165_nomina_configuracion.sql` aplicada en Supabase: creada tabla `contabilidad.nomina_tipo` (con bitácora y registros iniciales `normal` y `pascual`) y precargada la escala anual de ISR 2026 en `contabilidad.parametro` (`clave = 'isr.escala'`, `vigente_desde = '2026-01-01'`) con los 4 tramos de referencia (hasta RD$416,220.01 exento; 15% sobre excedente de 416,220.01 hasta 624,329.01; 31,216.00 + 20% sobre excedente de 624,329.01 hasta 867,123.00; 79,776.00 + 25% sobre excedente de 867,123.01), preservando la escala 2027 (Ley 30-26).
- [x] Nueva pantalla `/contabilidad/nomina/configuracion` accesible desde `/contabilidad/nomina` («Configuración de nómina»):
  - **Escala anual de ISR:** tabla editable por año con alta/baja de tramos y creación de nuevas vigencias anuales (`guardarEscalaIsrAction`, `crearEscalaIsrAction`).
  - **Seguridad social y aportes patronales:** AFP y SFS (empleado y empleador), Riesgo laboral e INFOTEP editables con decimales, validación de rangos y fecha de vigencia (`guardarTasasNominaAction`), sincronizados con `contabilidad.parametro` (`tss.*`) y los cálculos de nómina.
  - **Tipos de nómina:** configuración persistente de `Normal` (activo + frecuencia mensual/quincenal) y `Pascual` (activo + mes de pago + día límite de pago) vía `guardarTiposNominaAction`.
  - Los códigos de transacción contables (`NOM_*`) permanecen en Configuración de contabilidad (no se duplican aquí).

## Portada pública rediseñada (3 dic 2026)

- [x] **Hero a pantalla completa:** video de borde a borde (`100svh`), capa oscura plana (sin degradado; se retiró la excepción del velo), barra fija transparente con el logo blanco que pasa a sólida al bajar, y los accesos rápidos en cristal al pie del video ([`hero.tsx`](../../src/components/landing/hero.tsx), [`navbar.tsx`](../../src/components/landing/navbar.tsx), [`seccion-acceso.tsx`](../../src/components/landing/seccion-acceso.tsx)).
- [x] **Video también en el móvil** (salvo ahorro de datos o movimiento reducido); se recortó la marca de agua del globo que traía el video y el póster es ahora su primer fotograma (antes era otra foto con texto en inglés).
- [x] «¿Cómo entro?» como secuencia con línea e iconos; pie oscuro de cierre con llamada a entrar, anclas y enlaces legales. El mapa quedó igual.
- [x] Corregido `MISSING_MESSAGE: landing` en el cliente (el botón de pausa del video).

## Seguridad y app móvil (3 dic 2026)

- [x] **Verificación en dos pasos** (migración 0176) para owner, developer y contabilidad: app de autenticación por QR (MFA de Supabase) o código por correo (hash, 10 min, 5 intentos, uno por minuto). Voluntaria: se activa en Mi perfil (sin activar solo hay un aviso, no bloquea); activada, se exige en `requerirUsuario`; pantallas `/verificacion` y `/verificacion/configurar`; «Confiar en este dispositivo» hasta cerrar sesión; en Mi perfil cambiar método y olvidar dispositivos. Prueba: `npx tsx scripts/probar-segundo-paso-bd.ts`.
- [ ] Confirmar en el panel de Supabase (Authentication › Multi-Factor) que TOTP esté habilitado; si no, el método por app falla y queda el del correo.
- [x] Mapas: teselas de Esri (OSM bloqueaba la app con 418 y CARTO exige clave).
- [x] App instalada: arranca en `/inicio` (la pantalla negra venía de la cadena de redirecciones de `/es/bandeja`).
- [x] Notificaciones push de lo urgente (migración 0178): avisos de solicitud/rendición/reunión, reunión que empieza en 15 min y resumen de tareas que vencen hoy. Service worker `public/sw.js`, aviso para activarlas en el armazón (insiste a diario; en iPhone explica cómo instalar), despacho por actividad del portal (1/min) con el cron diario de respaldo. Prueba: `npx tsx scripts/probar-push-bd.ts`.
- [x] **Usuario:** copiar `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` de `.env.local` a las variables de entorno de Vercel (sin ellas no sale ningún push). **21 dic:** el par no existía en `.env.local`; se generó uno nuevo (subject `mailto:info@globaleffect.org`). Las 5 suscripciones guardadas antes se hicieron con otra clave pública y no recibirán push: cada persona debe volver a activar las notificaciones. Falta subirlas a Vercel desde la cuenta PERSONAL (la CLI de esta Mac está en la cuenta de GenialSense). **22 dic 2026:** el usuario confirma que las puso; falta comprobar que llegue un aviso.
- [ ] Sesión que se pierde en la app instalada: las cookies de Supabase duran 400 días; revisar en Supabase (Authentication › Sessions) si hay límite de inactividad o de duración.

## Retenciones de factura configurables (3 dic 2026, pedido de Contabilidad)

- [x] Catálogo de retenciones ISR/ITBIS en la base (`contabilidad.retencion_factura`, migración 0175, con bitácora), cargado con las 23 del folleto DGII que estaban en el código. Mantenimiento en Configuración › Contabilidad › Parámetros legales › «Retenciones de factura»: crear, editar nombre, porcentaje, etiqueta, base legal y a quién aplica, y activar o desactivar (no se borra). El `codigo` no cambia al editar: es lo que guardan las facturas.
- [x] «Agregar factura» (y la factura desde Solicitudes de CxP) ofrece las activas del catálogo; el servidor calcula y valida con la base. El detalle de una factura muestra su retención aunque se haya desactivado. Prueba: `npx tsx scripts/probar-retenciones-dgii.ts`.

## Notas GE del 3 dic 2026 (cola por hacer)

**Decisiones del usuario (3 dic, tarde):** owner también asigna developer (hecho, `fc8b1fff`); la lista física de la reunión mensual se fotografía y Elly AI marca presentes con confirmación (además del QR de un solo uso y la lista por grupos en tablet); Programas (Academia, Reyes…) pasan a ser proyectos del tablero y la pantalla Programas desaparece. Orden de trabajo: arreglos rápidos → Habitudes → notas y calificaciones → Elly AI y usuarios → lo demás.

Dictadas por el usuario; se cierran una por una. Las marcadas con (?) esperan una decisión suya.

- [x] **Habitudes, profesor — Visitas con el reclutamiento dentro (3 dic):** el módulo Visitas tiene dos pestañas, «Registrar visita» y «Reclutamiento» (`/habitudes/visitas/reclutamiento`; `/habitudes/reclutamiento/*` redirige 308 y el módulo aparte salió del menú). Al guardar una visita se ofrece «Reclutar estudiante de esta visita» → formulario GUIADO de página completa (`/nuevo?visita=…`, `/[id]/editar`) en 6 pasos con las secciones del expediente (liceo y datos personales, historia, familia, vivienda y economía, salud, revisión), validación por paso en el cliente y otra vez en el servidor (`faltantes` en `src/lib/reclutamiento.ts`), borrador en `localStorage` por persona y ficha con «Descartar borrador», y barra fija Atrás/Siguiente en el celular. Migración `0180` (`estudiante.visita_reclutamiento_id`): la ficha queda enlazada a la visita y en su liceo; solo el profesor de la visita (o el director) puede usarla. Excepción documentada a «sin modo guiado» (lo pidió la Fundación). El profesor ve ahora SOLO sus reclutados (antes también los de sus liceos asignados). Prueba: `npx tsx scripts/probar-reclutamiento-visita-bd.ts`.
- [x] **Habitudes, profesor — horario y evidencia por clase (3 dic):** migración `0179` (`habitudes_horario`, `habitudes_periodo_sin_clases` y `horario_id`/`hora_registro`/`distancia_m`/`en_liceo` en `habitudes_visita_evidencia`, una marca por bloque y día). En `/habitudes/evidencias`: «Mi clase de ahora» con «Marcar clase y subir evidencia» (cámara, GPS, fotos comprimidas), «Mi horario» y «Períodos sin clases» en panel lateral, y la galería con la marca de cada clase. La distancia la calcula el servidor con las coordenadas del liceo (radio `RADIO_EN_LICEO_M` = 300 m). Prueba: `npx tsx scripts/probar-habitudes-horario-bd.ts`.
- [x] **Habitudes, director — revisar fichas de reclutados (3 dic):** lista con foto, liceo, reclutador, fecha, estado y completitud («8/12» datos clave), filtros en vivo (estado con conteo, liceo, profesor solo para el director, búsqueda). Ficha `/habitudes/visitas/reclutamiento/[id]` armada como el expediente: encabezado con foto, liceo, estado, completitud y visita de origen; lo que falta arriba; secciones con icono (mismo `ResumenFicha` que el paso «Revisión»); decisión «Pasa a entrevista» (→ `postulado`) o «Rechazar» con motivo obligatorio; «Imprimir ficha» sin el armazón (el shell ahora lleva `print:hidden`). Pendiente: probar en un celular real el borrador sin señal y la impresión en papel.
- [x] **Habitudes, director — Profesores hoy y Liceos (3 dic):** `/habitudes/hoy` (nueva entrada del director; `/habitudes/equipo` redirige ahí) con cada profesor, sus bloques de hoy y su estado (en el liceo / fuera / sin marcar / no le toca / próxima, en `status-map`), su horario semanal editable y los períodos sin clases (propios o de todos). `/habitudes/liceos` sin KPIs ni gráfico de anillo: crear/editar/desactivar liceo en panel lateral, asignar y quitar profesores, vincular estudiantes y fijar la ubicación exacta en el mapa. Pendiente de probar en un celular real la marca con GPS dentro de un liceo.
- [x] **Materiales por rol (3 dic):** una sola pantalla `/habitudes/materiales` con Habitudes (`habitudes.recursos.leer`) y Academias (`academico.leer`); el Hub y Programas ya no existen (los programas pasaron a proyectos, migración 0177). «Personal» → «Usuarios» (`/configuracion/usuarios`). Antes: quitar el Hub y fundirlo en Materiales, clasificado por rol (Habitudes no ve los libros de la Academia). Programas: hoy solo se listan; convertirlos en proyecto o actividad anual (Academia, Reyes).
- [x] **Estudiante (parte 1, 3 dic):** «Mi beca» retirada (redirige 308); Comida, Transporte y Servicio mensual con entrada propia en el menú (Comida también en la barra móvil); servicio mensual con fechas que fija administración (`servicio_mensual_fecha`, migración 0173), evidencia en foto o PDF (`evidencia_servicio`) y aprobación o rechazo con motivo y vista previa en `/operaciones/servicios-mensuales`; recordatorios en `/inicio`. Prueba: `npx tsx scripts/probar-servicio-evidencia-bd.ts`.
- [x] **Notas y calificaciones (3 dic):** sin migración. `/portal/estudiante/calificaciones` en dos pestañas: «Este período» (cada materia con la nota de cada tarea sobre su máximo, suma y nota final: la del docente o la propuesta de `calcularNotaFinal`; tareas atadas por `origen + clase_id`, ya no por el nombre) e «Historial» (todas las materias de todos los períodos, carrera y 360 juntas, `src/lib/historial-academico.ts` sobre las lecturas que ya existían; el récord nativo manda sobre el historial anterior). El mismo historial en el expediente (pestaña Académica, «Historial académico completo»). Prueba: `npx tsx scripts/probar-historial-notas-bd.ts`.
- [ ] **Estudiante (resto):** clases 360 seleccionables; prematrícula solo si hay una activa; clases y sus tareas.
- [x] **Comida (3 dic, migración 0174):** inscripción hasta `comedor.cierre`; después y hasta `comedor.almuerzo` (parámetro nuevo, 12:00) lista de espera sin plato asegurado; quitarse solo desde el portal (sale tachado); la espera se aprueba en `/operaciones/comida` solo si hay cupo (retirados del cierre menos aprobados); la cifra para cocina es la del cierre. Prueba: `npx tsx scripts/probar-comida-espera-bd.ts`.
- [ ] **Docente:** materias asignadas, lista de estudiantes con tareas faltantes y ausencias.
- [ ] **Reuniones:** visibles en todo el sistema; para clases solo se habilitan en el horario programado; para el personal, reuniones directivas libres. Zonas horarias RD y EE. UU.
- [x] **Servicios mensuales (23 dic 2026, `0225`):** grupos, excusas con aprobación y asistencia a la reunión por QR que rota o por tableta. Falta que Administración reparta a los becados en grupos y publique las fechas.
- [x] **Expediente — calificaciones (3 dic):** «Registrar calificaciones del período» arriba de la pestaña Académica (`?seccion=calificar` abre el panel lateral) con selector de período (el de hoy en RD, los cinco anteriores y los del récord; «Otro período» para año y cuatrimestre), materias del pénsum y créditos; misma acción `registrarCalificaciones`. En Estudiantes, la universidad es un selector en línea con conteo, los chips de estado cuentan con los demás filtros, pastillas «Universidad: X ×» para quitar cada filtro, y «Subir calificaciones de X» abre la carga masiva (`/academico/calificaciones?universidad=`) con la universidad ya elegida.
- [ ] **Expediente:** iconos en sus pestañas; accesos rápidos entre Académico y Estudiantes.
- [x] **Académico — Períodos con histórico (3 dic):** debajo de la gestión, «Historial de períodos» (los de `periodo` y los que solo existen en las notas de la carrera), y `/academico/periodos/[periodo]` con cada estudiante y sus notas de la carrera y de 360, índice del período, filtros (buscador, programa) e «Imprimir» (`.hoja-imprimible` en `globals.css` deja fuera el armazón). Las notas exigen además `expedientes.leer`: el docente ve los períodos, no las notas de todos.
- [ ] **Académico:** Prematrícula y Materias dentro de Global Effect 360.
- [x] **Foto de perfil junto al nombre (3 dic):** un solo componente, `components/app/avatar-persona.tsx` (`AvatarPersona`, `PersonaConFoto`, `GrupoPersonasConFoto`); sin foto, la silueta por defecto (`UserRound` en gris), no iniciales. De dónde sale la foto: `server/personas/foto.ts` (cuenta → expediente del estudiante y al revés; para campos de texto como `proyecto.responsable`, la cuenta con ese nombre exacto). Cubierto: Solicitudes (bandeja, «mis solicitudes», tarjeta, panel con solicitante, quien respondió y cada paso de aprobación), tablero y «Mis tareas» (asignados), Proyectos (tarjetas, lista, detalle con el líder, actividades, torre «mis proyectos»), rendiciones de gasto (empleado) y alumnos de la clase del docente (lista y notas finales). Expedientes ya tenía foto.
  - [ ] Falta: torre del equipo (`torre-equipo`/`torre-tareas`), CxP y Habitudes (otro frente) siguen solo con el nombre.
- [x] **Línea de tiempo y tablero (3 dic):** `/proyectos/linea-de-tiempo` con selector Día · Semana · Línea de tiempo; Día y Semana son el calendario con horas en vertical (mismas entradas y reglas que `/calendario`, vía `server/calendario/entradas.ts`). `/proyectos/tablero` con Tablero · Lista (lista agrupada por estado, se recuerda en el aparato).
- [ ] **Reportes:** cambiar los gráficos antiguos al estándar y reunir todos los reportes por permiso.
- [x] **Configuración › Usuarios (3 dic, migración `0184`):** la lista incluye a TODAS las cuentas (personal, becados y externos) con foto, tipo, rol, estado y última actividad; filtros en vivo por estado, tipo, rol y búsqueda. Estados: activa / sin estrenar / sin uso (derivado: ni inicio de sesión ni acción en `audit_log` en `usuarios.dias_sin_uso` días, parámetro nuevo, 30 por defecto) / suspendida (`activo = false` con `suspendido_motivo`, `_por`, `_en`; el login responde «Tu cuenta está suspendida»; reactivar limpia). **Estudiante externo** (`estudiante.tipo = 'externo'`): se crea desde «Nueva cuenta → Estudiante externo» con su ficha mínima, se inscribe en 360 y entrega tareas, y queda fuera de expedientes, riesgo, patrocinios, costos, cartas, servicio mensual y comida; su sesión pierde sola el permiso nuevo `beca.beneficios` (Comida, Transporte y Servicio mensual del portal). Prueba: `npx tsx scripts/probar-usuarios-estados-bd.ts`.
  - [ ] Revisión de permisos: el catálogo de `rbac.ts` y la tabla `permiso` coinciden (58 con `beca.beneficios`). `rol_permiso` difiere del reparto de fábrica solo por decisiones del owner en `/configuracion/permisos` (admin sin `habitudes.*` desde el 19 nov y con `usuarios.administrar` desde el 28 nov; docente sin `habitudes.*`; contabilidad con `landing.administrar`): ¿se copian al reparto de fábrica? (?)
  - [x] Convertir un externo en becado (23 dic 2026): botón «Pasar a becado» en la ficha de la cuenta; misma ficha y cuenta, conserva su historial de 360. Prueba: `scripts/probar-externo-a-becado-bd.ts`.
- [ ] **Elly AI:** base de conocimiento de producción por rol (quitar la de prueba) y acciones con todos los permisos del usuario que pide.
- [ ] **Móvil como app nativa:** auditoría módulo por módulo y formulario por formulario.
- [ ] **Layout (?):** adaptar la distribución a la referencia «urban» que mencionó el usuario.

## URLs alineadas con el nombre de su módulo (3 dic 2026)

- [x] **Cada URL lleva el nombre de su módulo y submódulo** (lo empezó Antigravity y quedó a medias por cuota; se terminó aquí): `/estudiantes/{expedientes,en-riesgo,becas}`, `/academico/{calificaciones,global-effect-360}`, `/patrocinadores/{lista,cartas}`, `/solicitudes`, `/proyectos/{tablero,linea-de-tiempo,mis-tareas}`, `/operaciones/{inventario,servicios-mensuales,comida,transporte,rendiciones}`, `/habitudes/{programas,materiales,hub,visitas/registrar}`, `/contabilidad/{estados-financieros,registro-de-actividad}`, `/calendario/reuniones`, `/configuracion/{anuncios,contabilidad,herramientas-tecnicas}`, `/portal/profesor/por-calificar`, `/portal/chofer/gastos`.
- [x] **Registro de actividad general y costo por estudiante viven en Reportes** (`/reportes/registro-de-actividad`, `/reportes/costo-por-estudiante`), no en Operaciones ni en Contabilidad; pestaña movida en [`nav-modulos.ts`](../../src/lib/nav-modulos.ts).
- [x] Enlaces internos, `revalidatePath`, notificaciones y rutas de Elly AI reescritos (≈290 referencias); las rutas viejas redirigen con 308 desde [`next.config.mjs`](../../next.config.mjs).
- [x] Rutas de Elly AI hacia inicios retirados: verificado el 20 dic 2026, `asistente-global.ts` ya no menciona `/bandeja` ni `/portal/contabilidad`.

## Rediseño de Habitudes: Programas, Materiales y Hub (2 dic 2026)

- [x] **Programas (`/academias/programas`):** migración completa a `GestionProgramas` y `programas/page.tsx` con `PageContainer`, `PageHeader` (acción única `Nuevo programa` + enlaces rápidos a Materiales y Hub), `FilterBar` en vivo sin botón Aplicar (chips de estado con conteos y filtro por tipo), tarjetas limpias con `StatusBadge` + `MenuMasAcciones`, `EmptyState` y formulario en `SidePanelForm` (opcionales plegados en *Más detalles*).
- [x] **Materiales (`/academias/materiales`):** migración completa a [`GestionMateriales`](../../src/components/academias/gestion-materiales.tsx) y `materiales/page.tsx` con `PageContainer`, `PageHeader`, `FilterBar` en vivo (chips por tipo con conteos y selector por programa), grupos por programa con `StatusBadge`, descargas/enlaces con `Button`, `MenuMasAcciones`, `EmptyState` y `SidePanelForm`.
- [x] **Hub de Recursos (`/habitudes/recursos`):** unificado en [`HubRecursos`](../../src/components/habitudes/hub-recursos.tsx) y `recursos/page.tsx` con `PageHeader` (acción primaria `Compartir recurso`, botón `Limpiar Hub` para supervisión y enlaces a Programas, Materiales, Visita y Reclutamiento), buscador en vivo y chips con icono por categoría (`PILDORA_FILTRO`), `EmptyState` accionable, tarjetas limpias con `TipoBadge`, carga mediante `SidePanelForm` en panel lateral, borrado individual (`eliminarRecursoHabitudesAction` para autor o supervisión) y limpieza en lote (`limpiarRecursosHabitudesAction` total o por categoría para `habitudes.supervisar`/`esRolTotal`) con limpieza de archivos en Storage y trazabilidad en `audit_log`.

## Registro de actividad general y contable (2 dic 2026)

- [x] **Registro de actividad general (`/administrativo/actividad`) y específico de Contabilidad (`/contabilidad/actividad`):**
  - Motor de consulta en [`registro.ts`](../../src/server/actividad/registro.ts) y utilidades compartidas en [`registro-actividad.ts`](../../src/lib/registro-actividad.ts): modo general para `owner`/`developer`/`admin` (unifica `audit_log` ocultando entidades clínicas, `contabilidad.bitacora`, `ai_accion` e `inventario_historial`) y modo contable exclusivo sobre `contabilidad.bitacora` con verificación de cadena SHA-256 (`contabilidad.verificar_bitacora`) para `contabilidad`/`owner`/`developer`.
  - Visor [`VisorRegistroActividad`](../../src/components/actividad/visor-registro-actividad.tsx) con 6 tarjetas resumen, 3 pestañas (`Acciones del panel`/`Movimientos contables`, `Actividad en portales`/`Lecturas y exportaciones` y `Reportes y gráficos` con ECharts vía `@/components/ui/grafico`), selector de período (`Hoy`, `7 días`, `30 días`, `90 días`, `12 meses`, `Todo`), filtros en vivo, `<StatusBadge>` por acción y paginación.
  - Exportación real a **Excel (`.xlsx`)**, **CSV** y **PDF** en [`/api/actividad/registro`](../../src/app/api/actividad/registro/route.ts) con validación RBAC y trazabilidad de exportación, además de entradas de menú en [`nav.ts`](../../src/lib/nav.ts) y [`modulos.ts`](../../src/lib/contabilidad/modulos.ts).
  - Trazabilidad completa de cambios por rol y por usuario (`permiso.rol_concedido`, `permiso.rol_retirado`, `permiso.excepcion_guardada`, `permiso.excepcion_revertida`, `cuenta.rol_cambiado`, `ia.cuota_rol_guardada`, `ia.cuota_usuario_guardada`) y respeto de excepciones `ia.administrar` por rol y por usuario en [`permisos-conocimiento.ts`](../../src/server/ia/permisos-conocimiento.ts), [`acciones-admin.ts`](../../src/server/ia/acciones-admin.ts), [`configuracion/ia`](../../src/app/%5Blocale%5D/%28portal%29/configuracion/ia/page.tsx), [`configuracion.ts`](../../src/lib/configuracion.ts) y [`nav.ts`](../../src/lib/nav.ts).

## Alineación de Configuración, ancho completo y rediseño de IA con iconos (2 dic 2026)

- [x] **Submenú lateral de Configuración alineado a la izquierda y ancho completo:** [`AppShell`](../../src/components/layout/app-shell.tsx) retira el centrado `max-w-[1200px]` en rutas `/configuracion/*`, [`LayoutConfiguracion`](../../src/app/%5Blocale%5D/%28portal%29/configuracion/layout.tsx) y [`BarraAjustes`](../../src/components/configuracion/barra-ajustes.tsx) pegan el submenú de ajustes directamente al lateral principal con divisor limpio, y las pantallas (`personal`, `personal/[id]`, `apariencia`, `page`, `ia`, `conocimiento/[id]`) aprovechan todo el ancho disponible.
- [x] **Rediseño de Configuración > IA con iconos y limpieza de roles retirados:** migración [`0164_ia_agentes_roles_limpios.sql`](../../db/migrations/0164_ia_agentes_roles_limpios.sql) que reemplaza `super_admin` por `owner`/`developer` y `colaborador` por `chofer` en `ai_agente`, mapeo seguro en [`/configuracion/ia`](../../src/app/%5Blocale%5D/%28portal%29/configuracion/ia/page.tsx), iconos en pestañas y secciones (`BarChart3`, `SlidersHorizontal`, `BookOpen`, `Bot`, `Gauge`, `Coins`, `Upload`), y tarjetas [`EditorAgente`](../../src/components/ia-admin/formularios-uso.tsx) con icono por agente, métricas resumidas y `<StatusBadge>`.
- [x] **Menos texto y encabezados unificados en Configuración:** reemplazo de `EncabezadoPagina` por `PageHeader` sin subtítulos redundantes en `configuracion`, `personal`, `permisos`, `parametros`, `landing`, `perfil`, `apariencia`, `actividad`, `auditoria` y `conocimiento/[id]`, y recorte de descripciones extensas en `messages/{es,en}.json`.

## Estado de API en Cartas, accesos rápidos entre módulos y ficha ampliada de reclutamiento Habitudes (2 dic 2026)

- [x] **Estado de consulta a la API y registro de fallos en `/patrocinadores/correos`:**
  - Registro en `audit_log` de errores de envío (`correo.envio_error` en [`cola.ts`](../../src/server/correos/cola.ts)) y errores de recepción/rebotes (`correo.recepcion_error` y `correo.rebote` en [`/api/correo/resend`](../../src/app/api/correo/resend/route.ts)).
  - Consulta en vivo [`estadoApiCorreos`](../../src/server/correos/consultas.ts) (sonda a `api.resend.com/domains` diferenciando clave completa vs solo-envío, estado de webhook inbound, cola de envíos fallidos, rebotes y eventos de error), acciones [`reintentarColaCorreo`](../../src/server/correos/acciones.ts) / [`procesarColaCorreosAhora`](../../src/server/correos/acciones.ts) y panel visible [`EstadoApiCorreos`](../../src/components/correos/estado-api-correos.tsx) dentro de `/patrocinadores/correos`.
- [x] **Formulario ampliado de reclutamiento en Habitudes (ficha base del expediente):** [`reclutamiento.ts`](../../src/server/habitudes/reclutamiento.ts), [`reclutamiento-acciones.ts`](../../src/server/habitudes/reclutamiento-acciones.ts) y `reclutamiento-panel.tsx` ahora recolectan y muestran también lugar de nacimiento, nacionalidad, sexo según documento, religión, carrera/programa de interés, comunidad/ciudad/país, salud y alergias (`perfil_salud`), contacto de emergencia, familiares adicionales (`madrastra`/`padrastro`) y notas adicionales del reclutador.
- [x] **Accesos rápidos entre módulos correlacionados (respetando RBAC):** añadidos atajos directos por permiso en [`AccionesRapidasExpediente`](../../src/components/expedientes/acciones-rapidas-expediente.tsx) (nueva solicitud, clases 360, asignar patrocinador/beca, registrar costo, Habitudes), [`patrocinadores/[id]`](../../src/app/%5Blocale%5D/%28portal%29/patrocinadores/%5Bid%5D/page.tsx) (asignar beca, registrar donación, expedientes), [`universidades/[id]`](../../src/app/%5Blocale%5D/%28portal%29/academico/universidades/%5Bid%5D/page.tsx) (calificaciones y expedientes), `configuracion/personal` (permisos) y las páginas de Habitudes (`liceos`, `equipo`, `recursos`, `evidencias`, `reportes`, `reclutamiento`).

## Reglas de eliminación sin huérfanos y modernización de Reportes y Habitudes (2 dic 2026)

- [x] **Reglas de eliminación y limpieza de vínculos en Expedientes y Usuarios:**
  - [`eliminarExpediente`](../../src/server/expedientes/acciones.ts) amplía el conteo previo de dependencias (`enrollments`, `history` incluyendo `resultado_materia` y `record_liceo`, `requests`, `service` incluyendo `reunion`/`reunion_participante`, y `costs` para gastos/materiales/transporte asignados), maneja `23503` como `en_uso` y, dentro de transacción, limpia también la cuenta portal vinculada (`usuario` rol `estudiante` + `auth_user_id` vía `eliminarIdentidad` y `foto_url` vía `borrarAvatar`, o la desactiva si tiene historial propio) para no dejar cuentas activas huérfanas.
  - [`eliminarCuenta`](../../src/server/personal/acciones.ts) valida además vínculos operativos y de autoría (`estudiante`, `materia_360`, `materia`, `curso`, `habitudes_*`, `tarea_asignado`, `reunion_participante`, `audit_log`) antes de borrar, exigiendo desactivación cuando existe trazabilidad, y elimina la foto de perfil (`borrarAvatar`) al borrar una cuenta sin historial.
- [x] **Modernización de [`/reportes`](../../src/app/%5Blocale%5D/%28portal%29/reportes/page.tsx), [`/reportes/resumen`](../../src/app/%5Blocale%5D/%28portal%29/reportes/resumen/page.tsx) y gráficas de Personal/Servicios:** reemplazo de `EncabezadoPagina`, `CifraAcademica` y `PILDORA_FILTRO` por `PageContainer`, `PageHeader`, `StatCard`, pestañas modernas y componentes ECharts directos (`GraficoAnillo` + `LeyendaGrafico`, `GraficoBarras`, `GraficoLinea` con selector `Barras | Tendencia` en [`paneles-reportes.tsx`](../../src/components/reportes/paneles-reportes.tsx), [`graficas-personal.tsx`](../../src/components/personal/graficas-personal.tsx) y `graficas-servicios.tsx` (retirado el 14 dic 2026)).
- [x] **Modernización de Habitudes (Hub y Reportes):** nueva entrada [`/habitudes`](../../src/app/%5Blocale%5D/%28portal%29/habitudes/page.tsx), rediseño con `PageContainer`/`PageHeader`/`StatCard`/`EmptyState` en `recursos` ([`hub-recursos.tsx`](../../src/components/habitudes/hub-recursos.tsx)), [`reportes`](../../src/app/%5Blocale%5D/%28portal%29/habitudes/reportes/page.tsx), [`liceos`](../../src/app/%5Blocale%5D/%28portal%29/habitudes/liceos/page.tsx), `equipo`, [`evidencias`](../../src/app/%5Blocale%5D/%28portal%29/habitudes/evidencias/page.tsx) y `visitas/nueva`, junto a gráficos ECharts en `grafico-impacto.tsx` (retirado el 14 dic 2026) (`Barras | Tendencia` + ranking por liceo) y `graficos-director.tsx` (cobertura de liceos y visitas por profesor).

## CRUD completo de Personal y unificación en Configuración (2 dic 2026)

- [x] **Personal, Mi perfil y Apariencia dentro de Configuración:** nuevas rutas `/configuracion/personal`, `/configuracion/personal/[id]`, [`/configuracion/perfil`](../../src/app/%5Blocale%5D/%28portal%29/configuracion/perfil/page.tsx) y [`/configuracion/apariencia`](../../src/app/%5Blocale%5D/%28portal%29/configuracion/apariencia/page.tsx) bajo [`LayoutConfiguracion`](../../src/app/%5Blocale%5D/%28portal%29/configuracion/layout.tsx), conservando siempre visible `BarraAjustes` sin salirse de Configuración; `/administrativo/personal`, `/administrativo/personal/[id]` y `/perfil` redirigen limpiamente, y se actualizaron [`configuracion.ts`](../../src/lib/configuracion.ts), [`topbar.tsx`](../../src/components/layout/topbar.tsx), [`sidebar.tsx`](../../src/components/layout/sidebar.tsx), [`nav.ts`](../../src/lib/nav.ts), [`nav-modulos.ts`](../../src/lib/nav-modulos.ts) y [`asistente-global.ts`](../../src/server/ia/asistente-global.ts).
- [x] **CRUD completo de usuarios (Personal):** añadidas [`editarCuenta`](../../src/server/personal/acciones.ts) y [`eliminarCuenta`](../../src/server/personal/acciones.ts) sincronizadas con Supabase Auth (`actualizarIdentidad` y `eliminarIdentidad` en [`admin.ts`](../../src/lib/supabase/admin.ts)) y protegidas contra borrado con historial (`tiene_historial` → ofrece desactivación en un clic), junto a filtro por rol (`FiltroRolPersonal`), creación con idioma/descripción y menú completo por fila (`AccionesFilaPersonal`: editar en panel lateral, activar/desactivar, correo de recuperación, reinicio de clave temporal y eliminar).

## Consola ejecutiva «Consumo y Mediciones de IA» en `/configuracion/ia` (2 dic 2026)

- [x] Nuevo parámetro institucional [`asistente.presupuesto_mensual_usd`](../../src/lib/parametros.ts) (`$15.00 USD` por defecto, configurable de `$1` a `$10,000`) y acción `guardarPresupuestoIA` en [`src/server/ia/acciones-admin.ts`](../../src/server/ia/acciones-admin.ts) (guardada por `requerirGestorCuotasIA()` y auditada con `ia.presupuesto_guardado`).
- [x] Consulta analítica [`panelMedicionesIA`](../../src/server/ia/consultas-admin.ts) con zonas horarias RD (`America/Santo_Domingo`), comparación porcentual contra el período anterior equivalente, cálculo de costo real/fallback contra `ai_precio_modelo`, serie continua rellena con `generate_series` (`dia` / `semana` / `mes` / `ano`), desglose por operación y bitácora de hasta 200 llamadas reales.
- [x] Consola [`ConsolaConsumoIA`](../../src/components/ia-admin/consola-consumo-ia.tsx) en [`/configuracion/ia`](../../src/app/%5Blocale%5D/%28portal%29/configuracion/ia/page.tsx) (`tab=consumo` por defecto para admins/dev): cabecera con estado activo y botones `Parámetros y Reglas` + modal `Ajustar Presupuesto` (presupuesto mensual + tarifas por modelo), barra unificada de filtros temporales (`Hoy`, `Ayer`, `Últimos 7 días`, `Últimos 30 días`, `Esta semana`, `Semana pasada`, `Este mes`, `Mes pasado`, `Este año`, `Año pasado`, selector relativo `Últimos N días/semanas/meses` y agrupación `Día | Semana | Mes | Año`), 4 tarjetas KPI, tendencia ECharts (`GraficoLinea` con selector `Costo (USD) | Tokens | Peticiones`), desglose por operación y bitácora de auditoría buscable y filtrable.

## Flujo completo de reclutamiento Habitudes → Primer filtro → Administración → Academia → Becado (2 dic 2026)

- [x] Migración `0163_flujo_reclutamiento_habitudes.sql` aplicada en Supabase: trazabilidad en `estudiante` (`reclutado_por`, `liceo_id`, `filtro_habitudes_por`, `filtro_habitudes_en`, `validado_admin_por`, `validado_admin_en`, `academia_id`).
- [x] **Etapa 1 (Profesor de Habitudes — reclutador y docente en el liceo):** nueva ruta `/habitudes/reclutamiento` (en el menú vía `expedientes.postular` y con acceso directo desde [`/habitudes/visitas/nueva`](../../src/components/habitudes/formulario-visita.tsx)) donde recolecta liceo asignado, grado/sección, datos personales, historia de vida, familia y situación económica/vivienda (`guardarReclutadoHabitudesAction` en `reclutamiento-acciones.ts`, creando en estado `reclutado` y notificando a `dir_habitudes`).
- [x] **Primer filtro — pasa a Administración (8 dic 2026):** ya no lo decide el Director de Habitudes. `filtrarCandidatoHabitudesAction` exige `expedientes.escribir`; el aviso del reclutado nuevo va a `admin` con enlace al expediente; en el expediente, «Aprobar primer filtro → Postulado» y en Inicio el tipo `reclutado_por_filtrar`. Antes: **(Director de Habitudes):** en `/habitudes/reclutamiento`, el director (`habitudes.supervisar`) revisa fichas completas de reclutados y decide `reclutado → postulado` (o devolución con motivo vía `filtrarCandidatoHabitudesAction`), notificando a Administración.
- [x] **Etapas 2 y 3 (Administración → Academia de Liderazgo → Becado activo con universidad y carrera):** [`FlujoPipelineBeca`](../../src/components/expedientes/detalle/flujo-pipeline-beca.tsx) en `/expedientes/[id]` guía la validación administrativa (`validarPostuladoAdminAction`, `postulado → academia_liderazgo`) y la activación tras aprobar la Academia (`activarDesdeAcademiaAction`, `academia_liderazgo → activo`) exigiendo elegir universidad, carrera, pénsum y matrícula; actualizado también el cierre de solicitudes `alta_expediente` para no activar sin carrera asignada.

## Colores semánticos en chips de estado de FilterBar (2 dic 2026)

- [x] `FilterBar` ([`src/components/app/filter-bar.tsx`](../../src/components/app/filter-bar.tsx)) aplica los tokens semánticos oficiales (`CLASES_TOKEN`, `tokenDeEstado`, `esEstadoConocido` de [`src/lib/status-map.ts`](../../src/lib/status-map.ts)) y punto indicador por estado a todos los chips de filtro con estado conocido (y `status: "prueba_academica"` en `src/app/[locale]/(portal)/expedientes/page.tsx`).

## Expediente académico en 3 desplegables y Reglamento UCATECI 2025 (2 dic 2026)

- [x] Migración `0162_ucateci_indice_y_retiradas.sql` aplicada en Supabase: reglas de UCATECI alineadas con el Reglamento Académico de Grado (dic. 2025): `A(4), B(3), C(2), D(1 Reprobado), F(0), FI(0)` (`letra_minima_aprobar = 'C'`), exclusión de calificaciones sin puntuación (`R, P, NP, I, IT`, `retirada_cuenta_en_divisor = false`) y redondeo estándar a 2 decimales (`>= 5` sube centésima, Art. 37.5); función SQL `indice_estudiante()` y `catalogoDelEstudiante()` sustituyen reprobadas al volver a cursar (Art. 37.2–37.3).
- [x] Corrección en captura y lectura de calificaciones (`calificaciones.ts`, `calificaciones-nucleo.ts`, `consultas.ts`, `registrar-calificaciones.tsx`): soporte para letras de 2 caracteres (`FI`, `NP`, `IT`), exclusión de `R`/`I`/`IT`/`P`/`NP` de notas numéricas, visibilidad inmediata por defecto de materias **retiradas** y **reprobadas** (con contador de retiros Art. 27.1 y botón rápido «Volver a cursar / Calificar» por materia), y aviso claro cuando falta vincular pénsum.
- [x] Rediseño de la pestaña Académica del expediente (`/expedientes/[id]`, `TabAcademica`) en 3 desplegables ordenados (`SeccionDesplegable`) con filtros en vivo y acciones rápidas:
  1. `SeccionGlobal360` (filtros período/estado/búsqueda + modal rápido `registrar360Expediente`).
  2. `SeccionLiceoDesplegable` (promedios general/anual, filtros grado/rendimiento/materia + acceso directo al editor y captura por foto/manual).
  3. `SeccionUniversidad` (vínculo institucional, filtros período/estado/búsqueda, vistas Pénsum y Récord por cuatrimestre, modal **Agregar calificaciones** y modal **Subir Gradua / PDF**).

## Elly AI: movimiento continuo, estados en vivo en Acciones y parámetros por rol/permiso (1 dic 2026)

- [x] Movimiento continuo del lanzador (`ThinkingOrb` con prop `continuo`) y visibilidad de estados en vivo de `<AiOrb>` + progreso paso a paso (`fase`, `paso`, aprobación) exclusivamente en modo Acciones (`modo === "acciones"`).
- [x] Migración `0160_elly_acciones_y_config_por_rol.sql`: permiso `ia.acciones` independiente de `ia.usar` (configurable por rol y por usuario) y columnas `permite_acciones`, `max_pasos_accion`, `estilo_respuesta` en `ai_agente` desde `/configuracion/ia`.
- [x] Herramientas de Elly AI gobernadas por permisos RBAC del usuario (`puedeUsarHerramienta` sin bloqueos duros por rol) y acciones completas para Contable, Administrativo y Owner en `contabilidad.ts`, `administrativo.ts`, `academico.ts` y `generales.ts`.
- [x] Soporte multi-chat e historial en Elly AI (`conversaciones.ts`, `/api/ia/chat`, `WidgetFlotanteIA`, `/chat-ia`, `/portal/estudiante/chat`), barra visual de consumo de tokens en `MedidorConsumo`, cuotas base por rol (`0161_elly_chats_y_limites_tokens.sql`) y métricas + límites configurables por usuario en el reporte del propietario (`/reportes/resumen`) y en `/configuracion/permisos`.
- [x] Reemplazo total de diálogos nativos del navegador (`window.confirm`, `prompt`, `alert`) por popups modales `DialogoConfirmacion` (`confirm-dialog.tsx`) en calendario, Elly AI, anuncios de portada, órdenes de compra, cierre contable e inventario.
- [x] Visibilidad unificada de **IA** (`/configuracion/ia` con pestañas Parámetros y agentes, Conocimiento, Consumo y precios accesible al propietario) y pestaña **Consumo de IA** (`/reportes?vista=ia` y `/reportes/resumen`) con desglose completo de en qué se consume la IA (`desgloseConsumoIA`).

## Portadas de módulos y Calificaciones en 2 pestañas (1 dic 2026)
- [x] **Portada de clases y módulos (`0159_portada_materia.sql`, aplicada en Supabase):** columna `portada_url` en `materia_360` y `materia`; botón `BotonPortadaClase` + acción `guardarPortadaClase` (`src/server/profesor/acciones.ts`, bucket `avatares/clases/`) en `TarjetaClaseDocente` (`/portal/profesor/clases`) y cabecera visual en `TarjetaClase` (`/portal/estudiante/clases`) leyendo desde `clasesDelDocente` y `clasesDelEstudiante`.
- [x] **Calificaciones divididas en 2 pestañas (`src/app/[locale]/(portal)/portal/estudiante/calificaciones/page.tsx`, `src/components/layout/panel-con-pestanas.tsx`):** pestaña «Progreso de la calificación» (desglose de evaluaciones por módulo activo con promedio parcial) y pestaña «Calificación final» (notas finales publicadas con letra/índice + apartado dedicado de Global Effect 360).

## Sistema integral de correos transaccionales con Resend (30 nov 2026), COMPLETADO
- [x] **Plantillas de marca y paleta (`src/lib/correos-plantillas.ts`, `src/lib/paleta.ts` → `CORREO`):** diseño institucional bilingüe (`es`/`en`) con CSS en línea para bienvenida, recuperación de contraseña, reinicio de acceso, volante de pago de nómina y notificaciones por departamento.
- [x] **Despacho inmediato (`src/server/correos/cola.ts` y `src/server/compartidos/notificaciones.ts`):** `encolarCorreo`, `notificarUsuario` y `programarDespachoCorreo` ejecutan `vaciarColaCorreo` inmediatamente vía `after()` de Next.js manteniendo `correo_cola` + `Idempotency-Key` + cron diario (`/api/cron/correos`) como respaldo ante reintentos.
- [x] **Bienvenida y recuperación:** `crearCuenta` y `reiniciarAcceso` (`personal/acciones.ts`), `crearCuentaEInvitar` (`expedientes/acciones.ts`) y `solicitarRecuperacionContrasena` (`auth/acciones.ts` + `recuperar-form.tsx`) envían enlaces de un solo uso con plantilla de marca; `EstablecerClave` acepta tanto `#access_token` como `?code=`.
- [x] **Nómina (`contabilidad/nomina/acciones.ts` y `dialogo-detalle-nomina.tsx`):** `aprobarNomina` avisa a aprobadores y `pagarNomina` envía el volante detallado de pago en DOP por correo a cada colaborador (con botón manual «Enviar volantes por correo» en corridas pagadas).
- [x] **Avisos en todos los departamentos (`0156_correos_notificaciones.sql`):** trigger `trg_encolar_correo_notificacion` convierte nuevas notificaciones de tipo `solicitud`, `alerta`, `tarea`, `calificacion`, `reunion`, `proyecto`, `aviso`, `nomina` y `rendicion` en correos en `correo_cola`, dejando fuera pings GPS `info` de transporte. `DialogoEnviarAviso` permite marcar envío por correo, `habitudes` notifica auditorías de visitas, y todas las acciones departamentales despachan la cola al instante.
- [x] **Recuperación desde Configuración y creación de usuarios (1 dic 2026):** agregada tarjeta `RecuperacionUsuarios` en `/configuracion` (para enviar enlace de recuperación a cualquier usuario activo), botón rápido `BotonEnviarRecuperacion` en `/administrativo/personal` y `/administrativo/personal/[id]`, y mejorado `FormularioAlta` + `InvitarPersona` a formato vertical ancho completo para visualizar correos largos sin recorte.
- [x] **Personalización de correos con logo, tipografía y código OTP interactivo (1 dic 2026):** generado logotipo institucional `public/logo-email.png` (`360×78` PNG), actualizada `src/lib/correos-plantillas.ts`, `src/lib/correos-patrocinador.ts` y migración `0157_correos_logo_y_tipografia.sql` (`fn_encolar_correo_notificacion`) con `Plus Jakarta Sans` + `IBM Plex Mono`, cabecera con logo PNG (`__LOGO_URL__` resuelto en `cola.ts`), tarjeta interactiva de código de un solo uso (`email_otp` desde `enlaceYCodigoParaEstablecerClave`) y verificación manual de código (`VerificarCodigoCorreo` en `/recuperar/nueva` y `/establecer-clave` vía `?modo=codigo`).
- [x] **Trazabilidad completa de cartas a patrocinadores con Resend Inbound + Elly AI (1 dic 2026):** migración `0158_correos_buzon_y_trazabilidad.sql` (`buzon_destino`, `patrocinador_correo`, `resend_email_id` único y seguimiento de entrega `enviado`/`entregado`/`rebotado` ligado a `correo_cola.resend_id` y `clave_idempotencia`), parámetro `correos.buzon_recepcion`, webhook `/api/correo/resend` manejando `email.received`, `email.delivered` y `email.bounced` con limpieza de env vars y Svix HMAC, panel `ConfiguracionCorreos` (Manual vs. Automático + buzón receptor, solo roles admin con auditoría), tarjeta `ListaCartas` con tres bloques (**De quién llegó → A dónde llegó → A dónde va**) + edición opcional de traducción antes de aprobar, e historial `CartasEnviadas` en `/patrocinadores/correos`.
- [x] **Etiquetas y colores estándar de tareas en el calendario (1 dic 2026):** `CalendarioBase` (`calendario.ts`, `calendario-base.css`, `calendario-base-interno.tsx`), `/calendario` (`calendario.tsx`, `dialogo-entrada.tsx`), `CalendarioMensualEstudiante` y `CalendarioCompacto` aplican los tokens estándar `est-*` (`.fc-est-*`) y `pri-*` (`.fc-pri-*`) desde `src/lib/estados-trabajo.ts` con iconos, etiquetas de proyecto/asignatura/estado/prioridad en vistas de semana/día/lista, filtros por estado y prioridad en `/calendario` y leyendas debajo del calendario.
- [x] **Rediseño de la línea de tiempo / Gantt de proyectos (`GanttBase`, 1 dic 2026):** actualizados `gantt-base.css`, `gantt-base-lienzo.tsx`, `gantt-base.tsx`, `linea-tiempo.ts`, `administrativo/proyectos/[id]/page.tsx` y `calendario/gantt/page.tsx`: barras redondeadas (`8px` con `padding` interior para no recortar títulos), fuente `Plus Jakarta Sans`, columna izquierda ampliada (`320px`) con icono de fase/estado y conteo en píldora, colores por estado (`gb-est-*`) y prioridad (`gb-pri-*`) compartidos desde `estados-trabajo.ts` (`tokenTrabajoDe`), píldora `%` de avance, leyenda inferior y `StatusBadge` + prioridad en el panel de detalle.
- [x] **Migración global de gráficos a Apache ECharts y 6 gráficos ejecutivos de Contabilidad (1 dic 2026):** reemplazada la librería `recharts` por `echarts` en todo `src/components/ui/grafico/` (`tema.ts`, `lienzo-echarts.tsx`, `contenedor-grafico.tsx`, `grafico-linea.tsx`, `grafico-barras.tsx`, `grafico-anillo.tsx`, `index.ts`) con curvas spline suaves, degradado vertical en área, puntero vertical en cruz, barras cápsula redondeadas, anillos con separación suave y adaptación automática al modo oscuro; agregada consulta `obtenerPanelGraficoContable` y componente `PanelGraficosContabilidad` en `/contabilidad` y `/contabilidad/reportes` (pestaña `Gráficos financieros`) con los 6 gráficos solicitados (presupuesto vs ejecutado de gastos, presupuesto vs ejecutado de ingresos, ingreso vs gasto general, concentración de gastos e ingresos por cuenta contable mostrando solo nombres sin códigos, e ingreso vs gasto por mes), y actualizado el gráfico diario de tokens IA en `/configuracion/ia` a curva spline con área.
- [ ] **Pendiente operativo del usuario (dominio propio):** migrar `RESEND_FROM` del dominio de prueba a `noreply@globaleffect.org` cuando los registros DNS estén verificados.

## Diferencias del cuadre de Caja General (29 nov 2026)

- [x] Migración `0155_diferencias_caja_general.sql` aplicada: catálogo al día con el Excel (137 cuentas: 1.1.2.2 «Faltantes de Caja», 4.3.4 «Sobrantes de Caja», 5.3.3 «Otros Gastos») y códigos `CAJ_GENERAL_FALTANTE` (→ 1.1.2.2, débito) y `CAJ_GENERAL_SOBRANTE` (→ 4.3.4, crédito).
- [x] `cuadreYCierreCajaGeneralAction` genera el asiento de la diferencia con esos códigos (regla 18) contra la cuenta de la caja: faltante 1.1.2.2 a débito y caja a crédito; sobrante caja a débito y 4.3.4 a crédito. Usa la fecha del arqueo, la referencia `AR-n` y la justificación; una caja en USD se asienta en pesos a la tasa del día; con 0.00 no hay asiento. El saldo de la caja queda en lo contado. Solo Caja General: el arqueo de caja chica sigue con `CAJ_ARQUEO_*`.
- [x] (22 dic 2026: ya coincide con el Excel) El nombre del banco 1.1.1.2.1 difiere del Excel (editado a mano en Configuración): ver `por-entregar.md`.

## Módulo de Presupuesto (Etapa #2) y catálogo contable v3 (28 nov 2026)

- [x] **Contabilidad de prueba reiniciada** con `scripts/reiniciar-contabilidad.mjs --confirmar --borrar-bitacora-asientos` (ampliado: respaldo JSON completo en `.respaldos/`, fuera de git; incluye fondos de pasaje; desliga toda FK externa, como `solicitud.fondo_pasaje_id`; cajas cerradas con saldo y denominaciones en 0). Se borraron 13 asientos (30 líneas) y los documentos que los generaban (9 facturas, 8 CxP, 3 pagos, 5 recibos, 11 movimientos de caja, 3 bancarios, 4 arqueos, 2 fondos de pasaje), además de 6 órdenes de compra, 2 activos fijos, 3 donaciones con 12 cuotas, 5 comprobantes recibidos, 4 declaraciones y 4 alertas. De la bitácora salieron las 617 filas de `asiento`/`asiento_linea`; la cadena se renumeró y se recalculó (`verificar_bitacora()` = 0 fallas), así que un sello exportado antes ya no coincide. `secuencia` se conserva: el próximo asiento y la próxima factura siguen la numeración que traían.
- [x] `Catalogo Contable.xlsx` corregido (Inventario 1.1.3.1 / 1.1.3.2): coincide con la base, 0 diferencias.

- [x] **Presupuesto de ingreso igual al de gasto:** rutas `/contabilidad/presupuesto/[generalId]/[categoria]` y `/[categoria]/[tipoId]` (`gasto` | `ingreso`, se valida con `esCategoriaPresupuesto` de `src/lib/contabilidad/presupuesto.ts`). `obtenerResumenPresupuesto(generalId, categoria)` reemplaza a `obtenerResumenPresupuestoGasto`; el ejecutado de ingreso se mide como `haber − debe` (naturaleza acreedora). En ingreso, pasar del 100 % no se pinta como peligro y un Resultado negativo (se cobró de más) sale como favorable.
- [x] **Desglose por cuenta en cada mes:** cada fila del detalle de 12 meses se despliega (botón con `aria-expanded`) y muestra solo el nombre de las cuentas con saldo ≠ 0 en ese mes y su monto; el ejecutado del mes se arma sumando esas filas, así siempre cuadra. Si ninguna cuenta tuvo saldo, lo dice en una línea.
- [x] **Sin banners en Presupuesto ni en su configuración:** las reglas (máximo dos presupuestos, no se eliminan, bloqueo de Presupuestado y quién y cuándo lo bloqueó, cómo se calcula el ejecutado) pasan a `TooltipAyuda` junto al título o encabezado.
- [x] **Catálogo contable v3** (`0154_catalogo_contable_excel_v3.sql`, aplicada): 134 cuentas del Excel. Renumera sobre la misma fila (mismo id) Becas y Alojamiento a `5.2.4.x`, Comisiones bancarias a `5.2.3.2`, Eventos…Reunión mensual a `5.2.3.3`–`5.2.3.7` y Cambio de divisas a `5.3.1`; agrega `5.2.1.7`, `5.2.4` (Juan Bosch, Habitudes, Misiones, 360) y `5.3.2` (proyectos temporales). Asientos, códigos de transacción y áreas de presupuesto siguen a su cuenta. Respaldo de pasaje actualizado a `5.2.4.2.4`.
- [x] **`5.2.3.10 Otros Gastos`** resuelta por el Excel (que trae 5.3.3 «Otros Gastos»): la `0155` pasó `CALC_FACTURA_GASTO` y `CAJ_ARQUEO_FALTANTE` a 5.3.3 y desactivó la vieja.
- [ ] `scripts/seed-contabilidad.mjs` todavía siembra el catálogo viejo (`5.3.1` = «Alquiler»): no correrlo sobre la base compartida hasta alinearlo con la `0154`.

## Módulo de Presupuesto (Etapa #1, desde cero) (28 nov 2026)

- [x] Limpieza previa total y migración `0153_presupuesto_etapa1.sql` aplicada en Supabase: eliminadas las tablas heredadas (`presupuesto_linea`, `presupuesto`) y componentes obsoletos (`dialogo-presupuesto.tsx`, `vista-presupuesto.tsx`), creadas las 6 nuevas tablas (`presupuesto_tipo`, `presupuesto_tipo_cuenta`, `presupuesto_general`, `presupuesto`, `presupuesto_area_estado`, `presupuesto_mensual`) con restricciones duras de unicidad (máximo 1 Gasto y 1 Ingreso por Presupuesto General) y triggers de inmutabilidad (prohibido eliminar presupuestos y prohibido editar `Presupuestado` tras el primer guardado).
- [x] Pestaña **Presupuesto** en `Configuración > Contabilidad` (`SeccionPresupuestoConfig`): selector entre `Presupuesto de gasto` y `Presupuesto de ingreso`, creación/edición de tipos/áreas y asignación de una o varias cuentas contables auxiliares cuyo saldo alimenta el ejecutado.
- [x] Nuevo módulo `/contabilidad/presupuesto` con 4 niveles: Presupuestos Generales (`Título` + `Año`, sin opción de eliminar) → Presupuesto General (máximo 1 `Gasto` y 1 `Ingreso`, inmutables) → Vista general de `Presupuesto de gasto` (4 columnas exactas: `Área`, `Total presupuestado`, `Total ejecutado`, `Barra de porciento` segura ante división por cero) → Vista detallada mensual de 12 meses (`Enero` a `Diciembre`, columnas `Mes`, `Presupuestado`, `Ejecutado` dinámico por mes/año desde asientos vigentes, `Resultado = Presupuestado - Ejecutado`, fila de totales anuales y bloqueo permanente de `Presupuestado` tras el primer guardado).

## Ajustes de Caja, Desglose al Entregar Pasaje y Fondos de Pasaje — Etapa #3 (28 nov 2026)

- [x] Migración `0152_fondos_pasaje_etapa3.sql` aplicada en Supabase: tablas `contabilidad.fondo_pasaje` (con índice único parcial `uq_fondo_pasaje_uno_activo` para impedir más de un fondo activo simultáneo) y `contabilidad.fondo_pasaje_desglose`, vínculo de entrega en `public.solicitud`, y códigos de transacción `PAS_FONDO_ANTICIPO` (`1.1.2.1`) y `PAS_GASTO_TRANSPORTE` (`5.2.3.2.4`).
- [x] Formato de fecha `DD/MM/YYYY` aplicado en todo el módulo de Caja (`VistaCajaGeneral`, `ModalHistorialCajaGeneral`, `TablaArqueos`, detalle de caja y `ModalSolicitudesCaja`) y en `Ver fondos` / entrega de Pasaje.
- [x] Botón `Solicitudes` en Caja (`/contabilidad/cajas` y `VistaCajaGeneral`) con tabla `Tipo`, `Solicitado por` y acciones `Aprobar` / `Rechazar`: `Rechazar` pasa a `Rechazado`; `Aprobar` abre desglose de salida (cuando origen es Caja), pasa a `En fondo` y contabiliza `1.1.2.1 (Débito)` vs. Caja o Banco `(Crédito)`.
- [x] Tres botones superiores en Pasaje (`Solicitar fondo`, `Ver fondos`, y botón rojo `Cierre de fondo`): entrega de pasaje abre desglose de efectivo + actualiza `Utilizado` sin generar asiento + incluye botón `Rechazar` en la ventana de entrega; `Cierre de fondo` bloquea si hay pasajes pendientes, pide confirmación (`Sí`/`No`), abre desglose de reintegro hacia Caja, genera el asiento `5.2.3.2.4 + Caja (Débito)` vs. `1.1.2.1 (Crédito)`, cierra el fondo y mueve las entregas al Historial.

## PROMPT M1 · Bugs y deuda detectados (28 nov 2026), COMPLETADO
- [x] **Expediente → Costos (i18n):** añadida la namespace `"costs"` a `mensajesCliente` en `src/app/[locale]/(portal)/expedientes/[id]/page.tsx` para evitar que el `NextIntlClientProvider` anidado sobreescriba las traducciones de `costs.register.*`. Creado el guardián e2e `e2e/i18n-keys-guard.spec.ts` que valida que no aparezcan claves sin traducir en el DOM.
- [x] **Universidad, carrera y recinto (fuente de verdad):** migración `0151_unificar_universidad_estudiante.sql` aplicada con trigger automático `trg_sincronizar_universidad_estudiante`. En `tab-academica.tsx`, `donde_estudia` muestra prioritariamente el nombre del catálogo. Se reporta exactamente 1 estudiante con la inconsistencia (Ashley Cabrera: UCATECI vs UASD).
- [x] **Agente IA (etiquetas de roles):** `widget-flotante-ia.tsx` utiliza `ROLE_LABEL` mediante `tRoles(usuario.rol)`, eliminando el texto obsoleto «Super Admin» y usando «Propietario», «Desarrollador», etc.
- [x] **Agente IA (medidor de tokens):** corregido fallo de deducción de tipos en PostgreSQL `42P08` (`numeric versus integer`) en la consulta de inserción de `ai_uso` en `agente.ts` y `clasificador.ts` con casteo explícito (`$6::integer, $7::integer, $8::integer, $9::integer`, `$6::numeric...`). Sincronizado registro de uso en respuestas offline/fallback en `asistente-global.ts`.
- [x] **Agente IA (Markdown):** instalado e integrado `react-markdown` y `remark-gfm` con estilos del sistema en `mensaje-ia.tsx` para listas, negritas, código y saltos de línea sin HTML crudo.
- [x] **Inicio de Habitudes (plurales):** corregida la frase «Tienes ninguna visita esta semana» implementando claves simétricas en `messages/es.json` y `messages/en.json` (`summaryBoth`, `summaryOnlyVisits`, `summaryOnlyEvidences`, `summaryClear`) y renderizado condicional en `inicio-roles.tsx`.
- [x] **Cartas a patrocinadores:** confirmado que el estado «No envió» generalizado viene de **DATOS** (la tabla `correo_patrocinador` contiene 0 filas en la base de datos ya que ningún correo entrante de estudiantes ha sido procesado aún).
- [x] **Expediente (acción Editar y botones):** eliminada la pestaña duplicada `edit` de `PESTANAS` en `page.tsx` para mantener solo las pestañas de contenido. `AccionesRapidasExpediente` consolidado a una acción primaria destacada y un menú desplegable `⋯` para las acciones secundarias.
- [x] **Término «Subir el gradua o el récord»:** corregido a «Subir reporte de grado (GraduaWeb) o récord de notas» en `messages/es.json` y `messages/en.json`.
- [x] **Inventario (Sentence case):** convertidos todos los encabezados y etiquetas de Title Case a sentence case en `messages/es.json` y `messages/en.json` («Ubicación física», «Custodio asignado», «Nuevo activo», etc.).
- [x] **Datos `[PRUEBA]` y `[DEMO]`:** exportadas las 27 filas identificadas a `supabase/seed.dev.sql`. Lista detallada presentada al usuario a la espera de confirmación para aplicar la eliminación en producción.
- [x] **«Ver como usuario» (Owner y Developer):** habilitada la suplantación de personas en `auth.ts`, `buscar-personas.ts`, `acciones.ts` y `ver-como.tsx` tanto para `developer` como para `owner`, con barra visible, auditoría y bloqueo de escritura por defecto.

## Pago de Factura con Efectivo Integrado a Caja y Desglose de Salida — Etapa #2 (28 nov 2026)

- [x] Migración `0149_pago_cxp_efectivo_caja.sql` aplicada en Supabase: `contabilidad.pago` soporta salida por caja (`caja_id`, `caja_movimiento_id`, constraint `pago_origen_fondos`), y `lineas_recibo`, `contabilizar_recibo` y `lineas_pago_cxp` soportan egresos en efectivo desde Caja General sin generar movimientos bancarios.
- [x] Modal / formulario de pago en `/contabilidad/cuentas-por-pagar/[id]` (`AccionesCxp`): al elegir `Efectivo` oculta `Cuenta de salida` (banco) y `Referencia`, muestra selector `Caja` con únicamente cajas activas abiertas (excluyendo Cajas Chicas), valida saldo disponible y al presionar «Pagar» abre `ModalDesgloseEfectivo` (`modo="egreso"`) con stock físico en vivo por denominación.
- [x] Al confirmar el desglose (`pagarCxpEfectivoAction`): descuenta denominaciones y saldo de la caja, contabiliza asiento `Cuentas por Pagar (Débito) vs. Caja seleccionada (Crédito)` vía recibo de egreso, registra automáticamente el egreso en la tabla `Egresos` de la caja seleccionada (`Fecha`, `Concepto`, `Monto`) y sincroniza la solicitud vinculada a `Pagada` en «Mis Solicitudes».

## Actualización del Catálogo Contable (28 nov 2026)

- [x] Migración `0148_catalogo_contable_actualizado.sql` aplicada en Supabase: sincronizadas las 113 cuentas oficiales de `Catalogo Contable.xlsx`, reorganizando `1.1.1 Cajas y Bancos` en `1.1.1.1 Cajas` (`1.1.1.1.1 Caja General`, `1.1.1.1.2 Caja Chica`) y `1.1.1.2 Bancos` (`1.1.1.2.1 Banco Santa Cruz DOP`, `1.1.1.2.2 Banco Santa Cruz USD`), remapeando de forma atómica bancos, cajas, códigos de transacción y asientos vigentes, retirando las cuentas heredadas fuera de catálogo y actualizando los códigos por defecto en `FormularioCaja`.

## Módulo de Caja (Caja General) — Etapa #1 (28 nov 2026)

- [x] Migración `0147_caja_general_etapa1.sql` aplicada en Supabase: banderas `agregar_a_caja_ingreso` y `agregar_a_caja_egreso` en `contabilidad.cuenta_contable`, estado `abierta` + baja lógica controlada (`eliminada_en`/`eliminada_por`) + `fondo_fijo >= 0` en `contabilidad.caja`, y tipos `ingreso`/`egreso` + `cuenta_contrapartida_id` en `contabilidad.caja_movimiento`.
- [x] Creación, apertura y eliminación de Caja General: campo `Banco` oculto al crear tipo `Caja`; solo el Supervisor puede cargar desglose inicial (si no, queda en `0.00`) y solo el Supervisor puede eliminarla cuando saldo y desglose estén exactamente en `0.00`; botón de tarjeta alterna entre «Movimientos de caja» (Abierta) y «Abrir» (Cerrada).
- [x] Catálogo de cuentas auxiliares (`SI`): agregados checks independientes «Permitir en Tipo de Ingreso» y «Permitir en Tipo de Egreso» en `DialogoCuenta` + acciones de configuración.
- [x] Vista principal de Caja General (`/contabilidad/cajas/[id]`): 4 botones (`Ingreso`, `Egreso`, `Cuadre y cierre` solo Supervisor, `Historial`), filtros reactivos por rango de fecha y monto sin botón «Filtrar», dos tablas paralelas (`Ingresos` y `Egresos` con `Fecha`, `Concepto`, `Monto` y fila `Total`), flujo con desglose de efectivo + asiento contable cuadrado automático, «Cuadre y cierre» comparativo que traslada movimientos al Historial y cierra la caja saliendo automáticamente, e «Historial» paralelo con los mismos filtros reactivos y selector de cierre.

## Solicitudes, Cuentas por Pagar y Módulo Pasaje — Etapa #3 (28 nov 2026)

- [x] Migración `0146_solicitudes_etapa3_pasaje.sql` aplicada en Supabase: `multiplicar_por_dias` en `public.lugar_pasaje`, estado `'entregado'` en `public.solicitud` y columnas de entrega (`monto_entregado`, `entregado_por`, `entregado_en`, `en_historial_pasaje`).
- [x] Ajustes generales: columna `Solicitante` antes de `Tipo de solicitud` en Mis Solicitudes y CxP > Solicitudes; selector `Lugar` de Pasaje sin montos y etiqueta «Monto»; configuración de regla por días en `Configuración > Parámetros > Lugares de Pasaje`; modal «Atender» ampliado (`md:max-w-5xl lg:max-w-[1100px]`); checkbox «Incluir asignaciones» desmarcado por defecto.
- [x] Solicitudes tipo `OTRO` conectadas al mismo flujo de `MATERIALES` en CxP > Solicitudes, con alerta bloqueante de proveedor + RNC cuando el proveedor no está registrado en catálogo.
- [x] Nuevo módulo **Contabilidad > Pasaje** (`/contabilidad/pasaje`) con pestañas `Solicitudes` e `Historial`, cálculo por período (`×1`, `×5`, `×días` respetando la regla de `Lugares de Pasaje`), modal de entrega (`Monto a entregar` de solo lectura y `Entregado` editable sin asiento aún), actualización a `Entregado` en ambas vistas sin mover a Historial, habilitación de `Imprimir` y comprobante PDF (`/api/contabilidad/pasaje/[id]/pdf`) con firmas para solicitante y quien entrega.

## Datos de prueba y sembrado completo para todos los roles y estados (28 nov 2026), COMPLETADO

- [x] Sincronización y creación de los 8 roles de prueba (`admin`, `coordinacion`, `contabilidad`, `docente`, `estudiante`, `habitudes`, `director.habitudes`, `chofer`) con contraseña única `GlobalEffect2026!`.
- [x] Ajuste y compatibilidad de triggers contables (`app.usuario_id` vía `set_config`) en scripts de seed (`seed-portales.mjs`, `seed-operaciones.mjs`, `seed-demo-estados.mjs`, `seed-habitudes.mjs`, `seed-moodle-g360.mjs`).
- [x] Normalización de estados de tareas (`por_hacer` en vez de `pendiente` según migración `0074`) y cotización adjunta requerida para solicitudes de tipo compra (según migración `0084`).
- [x] Resolución de conflictos de unicidad en períodos cerrados, inscripciones de Global Effect 360 por tanda (`uq_inscripcion_360_una_por_tanda`), e inscripciones recurrentes de transporte (`uq_transporte_estudiante_dia_horario`).
- [x] Ejecución y verificación exitosa de todos los seeds: `db:seed:usuarios`, `db:seed:portales`, `db:seed:operaciones`, `db:seed:inventario`, `db:seed:reuniones`, `db:seed:contabilidad`, `db:seed:demo:contabilidad` y `db:seed:demo`.

## Solicitudes y Cuentas por Pagar — Etapa #2 (28 nov 2026)

- [x] Migración `0145_solicitudes_etapa2_cxp.sql` aplicada en Supabase: amplía `public.solicitud.estado` (`solicitado`, `aceptada`, `pagada`), vincula `contabilidad.factura_proveedor.solicitud_id` con índice único parcial para facturas activas y exige NCF/e-CF en `contabilidad.aprobar_factura`.
- [x] Retirada la pestaña y flujo de trámites académicos en `/portal/estudiante/solicitudes`, el filtro de tipos en `/administrativo/solicitudes` y `crearTramite`.
- [x] Tabla «Mis Solicitudes» (`TablaMisSolicitudes`) con exactamente 5 columnas (`Tipo de solicitud`, `Monto`, `Proveedor`, `Cotización`, `Estado` por defecto `Solicitado`) aplicada en portal del estudiante y en «Mías» del personal.
- [x] Pestaña «Rendiciones» de Cuentas por Pagar renombrada a «Solicitudes» (`/contabilidad/cuentas-por-pagar/solicitudes`) con la tabla de 5 columnas + columna sin encabezado con botón «Atender».
- [x] Flujo sincronizado de solicitudes `MATERIALES` → modal «Agregar Factura» (NCF/e-CF opcional en primer guardado → `Pendiente de llenado` en CxP y `Aceptada` en Mis Solicitudes) → completar NCF/e-CF y «Aprobar» (`Pendiente` en CxP) → al pagar la CxP (`pagarCxp`), la solicitud pasa a `Pagada` en Mis Solicitudes y CxP.

## Landing `/` como puerta del portal y Login `/login` (28 nov 2026), COMPLETADO
- [x] Rediseño de la landing `/`: hero con video en escritorio y foto optimizada en móvil, velo de legibilidad, accesos rápidos sin descripciones redundantes, estado del comedor en vivo, perfiles con pestañas y vista previa escalonada sin subtítulos innecesarios, primeros pasos claros, preguntas frecuentes con buscador sin acentos y schema JSON-LD, mapa interactivo inline con coordenadas de La Vega y pie con enlaces legales.
- [x] Selector «Ver como»: eliminadas las descripciones innecesarias de roles (`ROLE_DESCRIPTION`) para dejar una lista compacta y clara de opciones por etiqueta.
- [x] Rediseño de `/login` y recuperación de contraseña: botón de Google con marca SVG, formulario correo/clave con botón mostrar/ocultar contraseña, advertencia de Bloq Mayús, recordar correo en localStorage, mensajes de error amigables (`sin-acceso`), validación de `?next=` seguro (`destinoSeguro`) y flujo completo de recuperación (`/recuperar` y `/recuperar/nueva`) con medidor de fortaleza y mínimo 10 caracteres.
- [x] SEO / AEO / GEO según estándar GS-01: `@graph` JSON-LD unificado con NGO, WebSite, WebApplication, WebPage y FAQPage, `sitemap.xml`, `robots.txt` y OpenGraph image dinámico.
- [x] Pruebas y verificación de calidad: `npm run lint`, `npm run build` (251 páginas generadas), `npm run i18n:check` (8,138 claves es/en) y `npm run audit:ui` (0 infracciones de paleta) 100% en verde. Limpieza de archivos multimedia originales temporales en `public/`.

## Roles owner / developer, capa de datos y seguridad (28 nov 2026), SIN PROBAR en navegador

- [x] Migración `0144`: permisos `tecnico.*` solo del developer, `ia.administrar` fuera del owner, trigger `proteger_ultimo_owner`. `usuarioTienePermiso` niega lo técnico a todo rol que no sea developer. Reglas de asignación y de «Ver como» en `src/lib/roles.ts`; «Ver como usuario…» con cookie firmada (`src/lib/suplantacion.ts`) y guard de escritura en `requerirUsuario`. Pruebas: `npx tsx --test scripts/probar-roles.ts`; e2e escritos en `e2e/roles.spec.ts` (sin correr).
- [x] (22 dic 2026: ya hay un owner activo) **Hoy NO hay ningún owner activo** (los dos están `activo = false`): el trigger y la regla no pueden protegerlo hasta que se active uno. Decisión de la Fundación.
- [ ] Falta (UI): `/dev` con 403 amable, selector «Ver como» con `rolesVerComo` y «Ver como usuario…», aviso de `?suplantacion_bloqueada=1`/`?suplantacion_confirmar=1`, pantalla de parámetros técnicos (`guardarParametroTecnico`), filtro «Equipo de la fundación» (`?equipo=todos`), errores de cuenta en los botones activar/reiniciar.
- [ ] Falta (datos): fuente real para `error_produccion` e `integracion_caida` (no hay tabla de errores ni de salud de integraciones); las acciones que usan `obtenerUsuarioActual()` a pelo y los route handlers de escritura no pasan por el guard de suplantación.

## Sistema de botones (28 nov 2026), SIN PROBAR en navegador

- [x] **Un solo botón** (`ui/button.tsx` + `button-variantes.ts`, tokens `--btn-*` claro/oscuro): primary, secondary, ghost, danger, danger-solid; `sm` 32 / `md` 36 / `lg` 44 / `icon*`; `loading` sin cambio de ancho; ~60 archivos con alturas o colores propios llevados al sistema; barra superior a 36 px; chips de 30 px. Reglas `altura-botones`, `secundario-visible` y `acciones-dentro` en `e2e/ux-guard.spec.ts`; `/ui-kit` con la matriz completa en claro y oscuro. Documentado en `docs/ux-rules.md`.
- [x] **Acciones por fila** (`CeldaAcciones`, columna fija a la derecha, un botón + menú ⋯) en 11 listas.
- [ ] **Falta:** popover de motivo al rechazar (`@radix-ui/react-popover` no está instalado; hoy abre el diálogo de confirmación) con `danger-solid`; ~15 listas sin migrar (comedor, expedientes, donaciones, retenciones…); `DialogoRevertir` de asientos fuera del menú ⋯; toast con «Deshacer» en acciones reversibles; `text-tinta-2` sobre algunos ghost de «volver»; ejecutar `npm run test:ux` con la sesión renovada (no se corrió: la sesión de Playwright caducó) y revisar que `secundario-visible` no falle en tarjetas blancas (secondary blanco sobre tarjeta blanca).
- [ ] **Rendimiento de navegación (28 nov 2026):** hecho scroll al cambiar de módulo, barra de progreso, esqueleto tras 300 ms, chips en una línea, prefetch al apuntar, `staleTimes` 30 s, región `sfo1` y registro `DB_TIMING=1`. Falta la tabla de consultas por pantalla (necesita sesión: `npm run test:ux:login`), el `Suspense` con el encabezado fuera, esqueletos a medida, los índices y las reglas `carga`/`scroll-reset` del test.

## Correcciones de UX, 20 puntos (28 nov 2026), SIN PROBAR en navegador

- [x] Hechos: vencidas (hasta 5 + «Ver las N restantes», agrupadas por tipo y contexto), Crear rápido sin «Nueva solicitud», aire para el botón de IA, `PageHeader` con `items-end`, Ajustes con una sola navegación, «General» como datos de la institución, sin «Volver a configuración», encabezado de perfil simple, Proyectos con h1 y «Asignar por rol» en ⋯, inicio contable en `/contabilidad`, folios `.folio`, tabla de solicitudes con anchos fijos y sticky, «Por atender» sin aprobadas + chip «Por completar», «Tipo» inline, un solo «Volver al inicio», `Alert` danger, idioma como submenú, h1 = módulo (pestañas renombradas Agenda/Resumen/Directorio).
- [ ] Parciales: header a 390 px (el primario no se reduce a icono + texto corto: hace falta una prop `primaryActionShort`); «Asignar por rol» es ítem de menú, no botón secondary; año fiscal de solo lectura (no hay parámetro); folios sin aplicar en solicitudes, CxP, cajas y donaciones; las ~15 listas sin patrón de tabla.
- [ ] Capturas antes/después en claro y oscuro y `npm run test:ux` en verde: pendientes (sesión de Playwright caducada).

## Modo oscuro (28 nov 2026), probado solo en `/login` y `/ui-kit`

- [x] Escala de grises, override completo de `.dark`, Claro/Oscuro/Sistema, sin parpadeo, logo oscuro, sin «barra negra», barrido de colores fijos (bg-white 11→5, slate 1→0; el resto son excepciones legítimas), mapa de Transporte con tiles oscuros, kanban con borde superior de estado, banner de perfil sin degradado. Test: cada rol en claro y oscuro, reglas `sin-blanco` y `contraste-oscuro`.
- [ ] **Falta verificar con sesión** (`npm run test:ux:login`): capturas claro/oscuro de /inicio, /expedientes, /administrativo/solicitudes, /administrativo/proyectos, /contabilidad/recibos, /calendario, /perfil y /configuracion, y correr `npm run test:ux`. Sin comprobar visualmente: gráficos (series con `--color-marca-*`, no `--chart-*`), calendario, Gantt y la clave `por_hacer` del kanban en `status-map.ts`. `docs/referencia/ui-reference.html` no tiene botón Claro/Oscuro en este repo. El logo oscuro es un `.webp` recoloreado, no el SVG pedido (hace falta el vector original). El fondo de `/login` usa gris 900, no 950.

## Acceso y correo (28 nov 2026)

- [ ] **Acceso:** Google y correo/contraseña para todos, **solo si ya están registrados** (sin autoregistro). Documentado en [`correo-y-acceso-resend.md`](../referencia/correo-y-acceso-resend.md) §7.4. «Allow new users to sign up» se queda encendido por el registro por grupo (0245). Falta: probar con un Gmail no registrado, «¿Olvidaste tu contraseña?» y alta con invitación real.
- [x] **Correo entrante por Resend (28 nov 2026), SIN PROBAR con correo real:** `/api/correo/resend` (webhook `email.received` con firma Svix → pide el correo a la API de recepción → `recibirCorreo`). Se queda Resend; Mailgun descartado. Falta: dominio de recepción con su MX, webhook y `RESEND_WEBHOOK_SECRET` en producción, y comprobar que la respuesta de Resend trae `Authentication-Results` (si no, toda carta queda retenida por «desconocida»).

## Rediseño UX — base (26 nov 2026)

- [x] **Base creada:** `docs/ux-rules.md`, Plus Jakarta Sans + Plex Mono, escala `text-*`, botones 36/32/44, tokens `status-*`, `src/lib/status-map.ts` (105 estados) y `src/components/app/*`. Muestra en `/ui-kit` (solo desarrollo).
- [x] **Patrón Lista aplicado (26 nov 2026)** a `/expedientes`, `/patrocinadores`, `/patrocinadores/becas`, `/administrativo/solicitudes` (filtro «Por atender» por defecto, aprobar/rechazar inline con confirmación que nombra la solicitud), `/administrativo/rendiciones`, `/administrativo/inventario`, `/contabilidad/asientos`, `/contabilidad/recibos`, `/contabilidad/proveedores`, `/contabilidad/cuentas-por-pagar` y `/academico/universidades`: `PageHeader` con una primaria, `FilterBar` con conteos (sin «Aplicar»), tabla densa de 52 px, `StatusBadge`, acciones al hover y panel lateral al hacer clic. Comprobado en navegador a 1440×800: lista visible sin scroll y 0 botones «Aplicar» en las 11 rutas.
- [x] **Reportes de Solicitudes e Inventario (24 dic 2026):** `/reportes/solicitudes` (por período, sin montos) y `/reportes/inventario` (foto de hoy, equipos fuera y su fecha), como documento con tablas, exportables y programables por correo. Prueba: `scripts/probar-reportes-administracion-bd.ts`.
- [x] **Patrocinadores y cobertura de becas (24 dic 2026):** `/reportes/patrocinadores` suma reparto por tipo y estado, cobertura por universidad, patrocinios con fecha de término y los abiertos de quien no es becado activo; sin montos a propósito. No hay página aparte de cobertura para no repetir cifras; los movimientos siguen en `/reportes/becas` («Ingresos y salidas»). Prueba: `scripts/probar-reporte-patrocinadores-bd.ts`.
- [ ] **Reportes pendientes de crear:** al quitar KPIs y gráficas de esas listas se dejaron de renderizar (los componentes siguen en disco) y aún no existen `/reportes/<módulo>` que las reciban: rendiciones (anillo y barras por estado), CxP (antigüedad de saldos, `TablaAntiguedad`), recibos (totales por tipo y moneda).
- [x] **Formularios (27 nov 2026), SIN PROBAR en navegador:** el modo «Guiado» se quitó en todo el portal (`FormularioGuiado` ahora solo agrupa; sale de Mi perfil → Apariencia); toasts (`useToast`, `ToastProvider` en el layout); `CampoFormulario` (etiqueta visible, validación al salir del campo); **Nuevo expediente** en panel lateral con 6 campos (nombre, cédula, correo, teléfono, universidad, estado inicial «Postulado») + «Llenar desde documento», sin redirigir, con aviso «Ver» y fila resaltada (`?nuevo=<id>`); **Nueva solicitud** con tarjetas por tipo, asunto prellenado y lo opcional en «Más detalles». Compila y pasa lint/i18n/audit, pero el flujo no se recorrió en el navegador (la herramienta de Chrome dejó de responder).
- [x] **Portal del estudiante rehecho (27 nov 2026), SIN PROBAR en navegador:** `/portal/estudiante/clases` (tarjetas por clase + avance de 360 arriba), `/clases/[clave]` (Contenido por semanas · Tareas · Calificaciones · Asistencia; la clave es `u-`/`g-` + id y la puerta es la matrícula), `/tareas` (Vencidas · Esta semana · Próximas · Entregadas, entrega en panel lateral con arrastrar archivo), `/prematricula` en 3 pasos (tanda → materia → confirmar, plazo visible) y `/beca`. `aula-virtual` y `global-360` redirigen. Menú del estudiante en 8 entradas y barra móvil Inicio · Clases · Tareas · Más (sin botón central). Capturas 1440/390 pendientes: la extensión de Chrome no enlazó la pestaña. Pendiente: el «contenido por semanas» agrupa por fecha de publicación porque `asignacion` no tiene tema/semana (sería migración); Reuniones, Comida y Transporte ya no están en el menú (se llega por Mi beca/calendario); el historial de matrícula por período salió de Prematrícula; el inicio del estudiante aún tiene KPIs y gráficas fuera de la regla 2/3.
- [x] **Portal del docente rehecho (27 nov 2026), SIN PROBAR en navegador:** `/portal/profesor/clases` une «Clases de 360» y «Asignación de materias» (tarjeta con estudiantes, entregas por calificar y próxima sesión); `/clases/[clave]` (`u-`/`g-` + id; 404 si la clase no es suya) con pestañas Estudiantes · Tareas · Material · Asistencia · Notas finales y una acción primaria por pestaña; `/entregas` renombrada «Por calificar» (tareas agrupadas a la izquierda, primera pendiente abierta con la nota enfocada, Enter guarda y salta; al acabar una tarea pasa a la siguiente); asistencia en un paso (`guardarAsistenciaDelDia` crea la sesión de hoy) con Presente/Ausente/Tarde; material con archivo (`publicarMaterialDeClase` sube al bucket desde el servidor). Migración **0135** (`tarde` en `asistencia_360` y `asistencia_materia`, ya aplicada). Menú: `soloBusqueda` saca Rendiciones y Línea de tiempo (docente) y Reuniones/Comida/Transporte/Prematrícula (estudiante) del sidebar sin sacarlos de ⌘K. `/portal/profesor/materias` redirige; `/academico/clases-360` sigue para coordinación. Pendiente: capturas como docente y medir clics reales (en teoría Inicio → «Por calificar» → nota → Guardar = 2 clics); «Escribir a coordinación» abre `/administrativo/solicitudes?nuevo=1` sin texto prellenado porque el personal no tiene un tipo de solicitud de mensaje libre; las páginas viejas `gestion-materias-docente.tsx` y `gestion-clases-360.tsx` quedan sin enlace desde el docente (retirar tras probar); el inicio del docente aún tiene KPIs y gráficas fuera de las reglas 2/3; el portal del estudiante y las listas de asistencia de las vistas viejas no distinguen «tarde» todavía.
- [x] **Habitudes y chofer (27 nov 2026), SIN PROBAR en navegador:** el Hub dejó de tener pestañas: `/habitudes` es Inicio (4 cifras, acciones rápidas —«Postular candidato a beca» es una más, no el botón primario— y, para quien supervisa, «lo que necesita tu atención» con las visitas por auditar), y `/habitudes/recursos`, `/habitudes/visitas/nueva`, `/habitudes/evidencias` son entradas del sidebar; el director suma `/habitudes/liceos` (última visita y estado), `/equipo` (visitas del mes) y `/reportes` (impacto por mes y liceo, con gráfico: ahí sí). Registrar visita: Liceo, Fecha (hoy), Nº de estudiantes y Fotos + «Más detalles» (tema, tanda, observaciones; el tema ya no es obligatorio en la acción), cámara directa y reducción de las fotos a 1600 px antes de subir (una foto de celular pesaba más que el tope de 11 MB). Recursos: tarjetas con tipo PPTX/PDF/Guía/Dinámica con icono y color de los tokens `status-*` (no hay colores propios de formato: la marca no tiene arcoíris), «Abrir»/«Descargar». Chofer (sin tocar su estructura): badges En espera→neutral, En ruta→progress, Finalizado→success, vacío de pasajeros con «Anotar pasajero» y «Iniciar viaje» fijo abajo a 56 px en el móvil. **Corregido de paso:** el commit del docente había reemplazado por error el área «Clases de 360 / Materias / Prematrícula / Períodos» del menú de ADMINISTRACIÓN con las entradas del docente (y dejado el menú del docente sin cambiar); ya está restaurado y el cambio vive en `MENU_DOCENTE`. Pendiente: capturas a 390 px de los 3 roles; «Inicio según el Prompt 3» se interpretó con `ux-rules.md` (no tengo ese prompt); la vista de equipo no tiene botón «Asignar» propio (usa el centro de asignaciones de siempre); `registro-visita-liceo.tsx` queda sin uso (retirar tras probar); la miniatura del recurso sigue siendo la portada que ya generaba el hub.
- [x] **Motor de prioridades + `/inicio` (27 nov 2026), probado en navegador con datos reales:** `src/lib/prioridades/` (tipos, catálogo de 41 tipos, `defaults.ts` por rol, `score.ts`, `visibilidad.ts`; 11 pruebas en `npx tsx --test scripts/probar-prioridades.ts`), proveedores en `src/server/prioridades/providers/` (solicitudes, tareas, proyectos, expedientes, docencia, estudiante, contabilidad), motor con caché de 60 s por persona y rol, acciones en línea (aprobar/rechazar con motivo, completar, marcar tarea hecha, contabilizar asiento, posponer) con «Deshacer» de 5 s, migración `0136` (`responsabilidades_personal`, `prioridad_pospuesta`, RLS), página `/inicio`, «Qué atiende» en `/administrativo/personal/[id]` y `/api/dev/prioridades?as=<userId>` (solo dev).
- [x] **Fecha de devolución en Inventario (24 dic 2026, migración 0233):** se pone al prestar, al mandar a mantenimiento o en la ficha; Inicio avisa desde ese día (`prestamo_vencido`, `activo_en_mantenimiento_vencido`) y se marca devuelto ahí mismo. Prueba: `scripts/probar-devolucion-activo-bd.ts`. A los equipos que ya estaban fuera hay que ponerles la fecha a mano.
- [x] **«Esperando a otros» completo (24 dic 2026):** además de las solicitudes salen las tareas que uno repartió, con quién las tiene y «Reasignar». Docente, estudiante y Habitudes no veían nunca esa sección y, si solo tenían eso, la lista quedaba en blanco. Tareas tiene la vista «Las que asigné». Las tareas creadas antes de que se guardara quién las repartió no salen. Prueba: `scripts/probar-tareas-delegadas-bd.ts`.
- [ ] **Ver en pantalla con sesión (24 dic 2026):** los avisos nuevos de Inicio, «Reasignar», la fecha de devolución de Inventario, «Esperando a otros» y los reportes de Solicitudes e Inventario. Probado todo contra la base; el usuario prefirió seguir con el código.
- [ ] **Motor de prioridades — lo que falta:** (1) avisos sin construir (24 dic 2026; los otros ya salen, `scripts/probar-avisos-inicio-bd.ts`): `estudiante_en_riesgo_nuevo` (no se guarda cuándo entró en riesgo), y `caja_chica_baja`, `conciliacion_pendiente` y `cierre_mes_pendiente` (el criterio es de Roy); (3) los inicios de cada rol siguen siendo los actuales: falta que `/inicio` los reemplace (menú, redirecciones 308 de `/ejecutivo`, `/bandeja`, `/administrativo`, `/contabilidad/mi-dia`, `/portal/contabilidad`); (4) el umbral de compras para dirección está fijo en 1000 USD (`UMBRAL_COMPRA_DIRECCION_USD`): falta exponerlo en Parámetros; (5) escalar solo ve lo que los proveedores ya devuelven (tareas de todos); (6) «Posponer» oculta el ítem solo para quien pospone (no mueve fechas); (7) conteo del sidebar: se revalida el layout, pero el menú aún no muestra conteos de prioridades.
- [x] **Guardián de UX (27 nov 2026):** `npm run test:ux` (Playwright, `e2e/ux-guard.spec.ts`, 10 reglas, 8 roles con «Ver como», reporte en `e2e/reporte-html`). Sesión con `npm run test:ux:login` (`e2e/.auth`, ignorado por git). Se espera que casi todo falle: es el criterio de terminado de las siguientes sesiones.
- [x] **Inicio único `/inicio` (27 nov 2026), probado en navegador:** una sola entrada para todos los roles; `/ejecutivo`, `/bandeja`, `/administrativo`, `/contabilidad/mi-dia`, `/portal/contabilidad`, `/portal/profesor`, `/portal/estudiante` redirigen con 308 (`next.config.mjs`); `PORTAL_POR_ROL` y el menú (`menuDe` deja un solo «Inicio») apuntan a `/inicio`. El tablero ejecutivo pasó a `/reportes/resumen` (solo super_admin, enlace dentro de Reportes). Se borraron los componentes de la bandeja y los del inicio del estudiante, docente y contabilidad. Cabecera con saludo y frase de resumen, pastilla de prematrícula, pestañas Para mí / Esperando a otros / Equipo (dirección; de lectura con `?persona=`), secciones colapsables, agrupación por tipo (≥ 3), «Hoy en agenda», «Crear rápido», «Mis proyectos» y, solo en contabilidad, 3 cifras (la liquidez negativa es una prioridad).
- [x] **Tareas** (`/administrativo/tareas`, nueva entrada de menú): arranca en «Abiertas» (vencidas + hoy + próximas, por vencimiento) y muestra el chip rojo «Vencidas N».
- [ ] **`/inicio` — lo que queda:** «Crear expediente» y «Crear solicitud» ya abren su panel por URL (`?accion=nuevo`, `?nuevo=1`; verificado el 20 dic 2026); la pestaña Equipo cuenta solo tareas vencidas y es de dirección (no hay «personas a cargo» en el modelo); los inicios del estudiante y del docente perdieron su plan de estudios, semáforo de beca y cifras (ahora solo prioridades): decidir si esa información vuelve como página propia; Habitudes y chofer conservan su pantalla de trabajo además de `/inicio`. `docs/referencia/ui-reference.html` no existe en el repo: se siguió `docs/ux-rules.md`.
- [x] **Usuarios de prueba** (base compartida, sin cuenta de acceso): «Prueba Admin · Solicitudes» y «Prueba Admin · Expedientes» (`@globaleffect.test`), con responsabilidades distintas para comprobar `/inicio?persona=<id>`. Borrarlos cuando ya no hagan falta.
- [x] **Inicios por rol (27 nov 2026), probados en navegador a 390 px:** docente (por calificar por tarea con «Calificar» → `/portal/profesor/entregas?tarea=`, «Mis clases de hoy» con «Pasar asistencia» que abre ya esa pestaña vía `?tab=attendance`, agenda y accesos), estudiante (lo que tengo que hacer, Mis clases con avance, Mi beca con badges, pastilla de prematrícula que lleva a `/portal/estudiante/prematricula`, «Pedir constancia»), Habitudes y director (visitas y evidencias, línea «N estudiantes en M liceos este año», Recursos y Postular candidato). Nuevos proveedores: `materia_por_elegir`, `servicio_del_mes`, `reunion_del_mes`, `visita_hoy`, `visita_semana`, `evidencia_faltante`. El Hub `/habitudes` desapareció (308 a `/inicio`); el chofer conserva `/portal/chofer` como entrada. Las cuatro tarjetas de «Calificaciones» del estudiante son ahora un resumen sin KPI; se quitaron las dos gráficas de `/reuniones`.
- [ ] **Inicios por rol — lo que queda:** «visita de hoy» y «visita de la semana» no tienen calendario de visitas en el modelo (hoy = borradores; semana = liceos asignados sin visita esta semana); el chofer no recibió el «diseño del Prompt G» (no está en el repo); reportes de Habitudes no repiten las 4 métricas de antes (solo gráfica por mes y tabla por liceo).
- [x] **Sidebar de ≤ 9 enlaces por rol con pestañas (27 nov 2026), probado en navegador:** `src/lib/nav-modulos.ts` define los módulos (Estudiantes, Académico, Patrocinadores, Solicitudes, Proyectos, Operaciones, Habitudes, Contabilidad; Calendario/Reportes/Configuración abajo y en gris) y sus pestañas, que son las rutas de siempre (subrutas): ningún enlace guardado se rompe. `/estudiantes`, `/academico`, `/solicitudes`, `/proyectos`, `/operaciones` redirigen (308) a su primera pestaña y `?tab=` a la pestaña pedida. `PestanasModulo` (componente `Tabs`) y `TituloPagina` van dentro de `PageHeader`/`EncabezadoPagina`: el título de una pantalla de primer nivel es el de su pestaña o módulo. Migas solo en detalle. Sin eyebrows. Distintivos: vencidos en Inicio y solicitudes que me tocan. El menú completo (`menuDe`) sigue siendo el índice de ⌘K, con acciones «Nuevo expediente» y «Nueva solicitud».
- [ ] **Sidebar — lo que queda:** no existe pestaña «Compromisos» en Patrocinadores (no hay pantalla); «Servicios» de Mi beca (estudiante) no tiene ruta propia; «Hub» de Habitudes apunta a Recursos; Contabilidad del super_admin lista las pantallas como pestañas, no como módulos; «Nuevo expediente»/«Nueva solicitud» de ⌘K abren la lista (no el panel); faltan acciones de ⌘K para recibo y asiento; Chat IA, Mapa del sitio y Línea de tiempo suelta solo por ⌘K.
- [x] **Bug de fondo corregido:** «Slot failed to slot onto its children» (cada `Button asChild` recibía su hijo como referencia lazy y `@radix-ui/react-slot` 1.3.0 no la resolvía) → `@radix-ui/react-slot@1.5.0`. También el SQL del mayor analítico (`SELECT DISTINCT … ORDER BY` y parámetro sin pasar), que tumbaba `/contabilidad/reportes`.
- [x] **Patrón Lista y de tarea en seis pantallas (27 nov 2026), probado en navegador a 1440 px:** Personal (tabla con chips, «Invitar persona», detalle `/administrativo/personal/[id]` con pestañas Cuenta y Qué atiende; prioridades abiertas = tareas por hacer + solicitudes tomadas), Servicios mensuales (selector de mes, chip «Incumplen N», celdas con badge y clic), Comida (fecha ‹ › y Hoy, check «servido» con la migración `0137`, chips Sin servir/Servidos, vacío con «Compartir enlace»), Transporte (viajes de hoy primero, mapa plegado), Prematrícula (ventana con progreso, tabla de elección y «Recordar» que avisa por campana) y Períodos/Materias/Clases de 360 sin cifras ni gráficas. Lo quitado vive en `/reportes/personal`, `/reportes/servicios` y `/reportes/academico`, enlazados desde `/reportes`.
- [ ] **Seis pantallas — lo que queda:** Comida no distingue almuerzo y cena (el comedor sirve una sola comida; los chips son Sin servir/Servidos); en Transporte no hay «unidad» (no existe tabla de vehículos); el detalle de Personal es una página y no un panel lateral; la pestaña «Comida» salió de Mi beca del estudiante porque `/comida` es pública y está fuera del armazón; `/academias/programas`, `/academias/materiales` y `/configuracion` siguen con cifras o gráficas (regla 5); el test de UX usa los permisos de fábrica y por eso ve la pestaña «Hub» de Habitudes para admin aunque la base no se la dé.
- [x] **Tokens de color y forma (27 nov 2026), `docs/referencia/ui-reference.html` como objetivo visual:** `globals.css` define `--brand-*`, `--canvas`, `--surface*`, `--ink*`, `--line*` y los 7 estados con `-bg`/`-bd`; `--primary` = brand-600 (4,91:1 con texto blanco), `--destructive` = danger, `--ring` = brand-500, `body` en canvas. Botones, input (38 px, halo brand-100), tarjeta (12 px), badge (punto + borde del tono), sidebar, topbar (60 px), tablas y avatares siguen la referencia; contenedor único de 1200 px en el armazón. Barrido de colores sueltos en ~66 archivos (negros y slate oscuros → tokens). «Urgente» pasa a danger, Asientos usa warning/neutral/progress y los iconos de cifra son neutros. Test de UX: `tokens` y `sin-negro` pasan en las 121 rutas.
- [ ] **Tokens — lo que queda:** el StatusBadge usa punto y ya no icono (la regla de «siempre con icono» de `design-system.md` queda superada; actualizar el documento); hex en `paleta.ts`, gráficos, PDF, correos y landing (permitidos por `audit:ui`); el inicio no replica las fichas de acceso rápido ni los 4 indicadores de la referencia (decisión anterior: sin KPIs en Inicio); `accion-primero` falla en 21 rutas y `sin-dashboard-en-modulos` en 6.
- [x] **Roles `owner` y `developer` (28 nov 2026, migración `0138`):** `super_admin` pasó a llamarse `owner` y tiene TODOS los permisos (50) en todos los portales; nuevo rol `developer` con los mismos permisos. `esRolTotal` (rbac.ts) hace que ambos pasen cualquier `requerirRol` y puedan usar «Ver como» (también developer). Se arregló la hidratación del botón flotante de Elly AI (`tabindex` distinto con «reducir movimiento»). Recorrido de todas las rutas de cada rol (owner, estudiante, docente, admin, contabilidad, habitudes, dir_habitudes, chofer): 0 errores de consola ni páginas rotas.
- [ ] **Roles — lo que queda:** `docs/` histórico y las migraciones anteriores siguen diciendo `super_admin` (la `0138` renombra la fila); el test de UX no recorre `developer` (no se puede «ver como» developer: haría falta una cuenta real); owner pasa las pantallas de estudiante/docente/chofer pero con datos vacíos (la cuenta no es de ese rol); owner puede ahora operar contabilidad y dar el segundo visto bueno de solicitudes: queda a la persona, no al rol, la separación de funciones (nadie aprueba lo que pidió).
- [ ] **Formularios que faltan** (siguen como diálogo o página, ya sin toggle): recibo (página `contabilidad/recibos/nuevo`, ~16 campos: falta plegar lo opcional en «Más detalles» y valores por defecto = último libro/caja), asiento, proveedor, factura CxP, rendición de gasto (OCR → «Llenar desde documento»), activo de inventario, proyecto/actividad/tarea, visita Habitudes, reunión, usuario, universidad/carrera/pensum, materia, período, y los ~20 diálogos de contabilidad. Inventario completo de formularios en la sesión del 27 nov.
- [ ] **Falta migrar pantallas** al nuevo marco (sidebar por rol, `PageHeader`, `/inicio`, «Ver como» rápido): ver los encargos 2 y 3 del rediseño. Hasta entonces conviven los componentes viejos (`EncabezadoPagina`, `EstadoVacio`, `Badge`).
- [ ] Estados del código sin clasificar o dudosos: `repetido` (solo en TS, falta en el CHECK de la migración 0092), `reverso` (asiento), `prueba_academica` y estados de `periodos`/`cursos` sin CHECK. No hay «estado de beca» ni de comida.

## Récord de secundaria con foto y lectura por IA (26 nov 2026, migración `0133`)

- [x] **Foto o captura a mano → tabla para corroborar → confirmar → promedios.** En la pestaña «Académico» del expediente («Récord de secundaria»): se suben 1–4 fotos o PDF (se reducen a ≤ 2000 px en el navegador), la IA transcribe grado, año, centro y notas, el borrador queda guardado (`record_liceo.borrador`), una persona lo revisa y edita en una tabla (notas sin leer bloquean la confirmación; las de poca certeza se marcan) y al confirmar el servidor valida de nuevo, recalcula y guarda en una transacción. Código: `src/lib/record-liceo.ts` (cálculo puro), `src/server/record-liceo/`, `src/components/expedientes/record-liceo/`.
- [x] **Dos promedios, ambos visibles:** general (suma de todas las notas ÷ cantidad de notas; es el que manda) y por año (promedio de los promedios de cada grado). Redondeo mitad hacia arriba a 2 decimales. Quedan en `estudiante.promedio_secundaria` y `promedio_secundaria_anual` (escala 0–100).
- [x] **Varios liceos y años:** cada grado guarda su año escolar y su centro de procedencia; la clave es grado + año + centro. Se pueden agregar grados después (el 6.º) editando y volviendo a confirmar.
- [x] **Fotos originales** en `archivo_academico` (`tipo = record_notas`, con `mime`, `record_liceo_id` y `pendiente` hasta confirmar; descartar borra las pendientes). Se ven en la misma sección.
- [x] **Probado:** `node --test scripts/probar-record-liceo.mjs` (cálculo, validación, fusión) y `npx tsx scripts/probar-ocr-record-liceo.ts <fotos>` (lectura REAL de las dos fotos del récord de ejemplo: 51 notas, sumas 805/769/771/1101/1108, global 89,29, por año 88,93; transcripción sin datos personales en `scripts/fixtures/`).
- [x] **Probado en el navegador (26 nov 2026)** con un estudiante temporal (ya borrado): 2 fotos → lectura → tabla → confirmar (89,29 / 88,93, «Cumple el mínimo de 89») → promedio en la tarjeta de la lista → quitar récord (base limpia y bitácora con los valores). La prueba destapó un bug al confirmar (parámetro SQL repetido) que ya está corregido. La lectura de 2 fotos tardó ~59 s: conviene mostrar avance o leer en paralelo con otro proveedor.
- [ ] **Error de React al renderizar `/expedientes` (lista y ficha) en desarrollo:** «Slot failed to slot onto its children» (un `Button asChild` con más de un hijo). No sale en `/bandeja` y no viene de este cambio; hace que la ficha no se refresque sola tras una acción hasta recargar. Falta ubicarlo.
- [x] **Quitar récord** y promedio de secundaria en la lista de expedientes (con el mínimo `becas.promedio_liceo_minimo`). El candidato de Habitudes no tiene pantalla propia: es una solicitud de alta que luego es expediente.
- Es **aparte del índice universitario**: no escribe en `historial_calificacion` ni `resultado_materia`, no toca `indice_estudiante()` ni la beca. La parte universitaria de «explicar cómo se calcula el índice» sigue abierta.

## Historial (cierre del 25 nov 2026)

El resumen vigente está al principio del archivo («Resumen de lo abierto (13 dic 2026)»); lo de abajo es historial.

**Técnico, sin necesidad de decisión**
- [x] **Módulo de Solicitudes (Etapa 1), catálogos en Parámetros y Propósito en Proveedores (28 nov 2026, migración `0144`):** añadido campo obligatorio `proposito` (`gasto` / `estudiantes`) junto a Correo en `FormularioProveedor`, guardado y validado en `contabilidad.proveedor` y visible en detalle/panel; creadas tablas `public.tipo_material` y `public.lugar_pasaje` (inicia vacía, monto en DOP) con CRUD completo (crear, listar, editar, activar/desactivar) en pestañas de `/configuracion/parametros` (`PanelParametros`); ampliada `public.solicitud` con tipos `MATERIALES`, `PASAJE` y `OTRO`, moneda y columnas específicas; creado `FormularioSolicitudDinamica` (creación y edición) con doble validación frontend/backend (`guardarSolicitudDinamica`), carga opcional de cotización (PDF/imagen en bucket privado con descarga protegida) y vista de detalle actualizada en `/administrativo/solicitudes` y `/portal/estudiante/solicitudes`.
- [x] **Arqueo físico comparativo y Acta de Arqueo PDF imprimible (28 nov 2026, migración `0143`):** añadida columna `cantidad_esperada` en `contabilidad.arqueo_denominacion` para guardar el desglose esperado del sistema al cerrar cada arqueo; rediseñado `ContadorArqueo` con barra de KPIs compacta (Saldo según sistema, Saldo físico contado en acento de marca y badge dinámico Cuadrado/Faltante/Sobrante con tokens `status-*`), barra compacta de caja + fecha, tabla comparativa unificada (Sistema esperado en lectura vs Conteo físico editable + Dif. Cant. + fila de totales) y justificación obligatoria ante diferencias; creada ruta `GET /api/contabilidad/cajas/arqueos/[id]/pdf` con `pdf-lib` + logo de Global Effect (encabezado institucional, resumen del cuadre, tabla comparativa auditada, observaciones y firmas formales de Responsable y Supervisor), apertura/descarga automática al cerrar y firmar arqueo y botón «Reimprimir acta PDF» en `TablaArqueos`.
- [x] **Desglose de efectivo en reposición y validación estricta por denominación en salidas (27 nov 2026):** creado modal reutilizable `ModalDesgloseEfectivo` (`ingreso`/`egreso`) y utilidades numéricas `claveDenominacion`/`normalizarDesglose` en `src/lib/contabilidad/cajas.ts`; `ModalReposicionCaja` ahora abre el desglose antes de confirmar y `reponerCajaDesdeBancoAction` valida el total, registra el movimiento de ingreso (`tipo = 'reposicion'`) con su desglose JSONB y suma las cantidades en `contabilidad.caja_desglose` (`ON CONFLICT DO UPDATE`); `FormularioMovimientoCaja` y `registrarMovimientoCajaAction` validan estrictamente cada denominación contra el stock real en caja (mostrando columna «Disponible», deshabilitando denominaciones en 0, alertando con mensaje específico por denominación excedida y bloqueando en cliente y servidor con `FOR UPDATE` y `denominacion_insuficiente`); sincronizado además el desglose al abrir `DialogoConfigurarCaja`.
- [x] **Detalle de caja simplificado y ordenado (27 nov 2026):** en `/contabilidad/cajas/[id]`, retiradas las 4 tarjetas KPI superiores manteniendo la línea de metadatos bajo el encabezado, unificados los botones de acción a `h-9 whitespace-nowrap` en fila horizontal con `gap-2.5` (secundarios `outline` claros con tooltip explícito cuando «Reponer desde banco» no tiene monto pendiente y «Realizar arqueo físico» con acento principal) y reordenadas las secciones colocando «Movimientos de caja» arriba de «Historial de arqueos».
- [x] **Reposición de caja chica e Histórico de movimientos (27 nov 2026):** actualizado `ModalReposicionCaja` con resumen superior (Fondo, Efectivo en caja, Faltante, Por reponer = Fondo − Efectivo en caja) y campos Banco, Monto a reponer en lectura, Fecha, Concepto y `BotonAsiento`; actualizada `reponerCajaDesdeBancoAction` y `asientoPreviaReposicion` para debitar todas las cuentas contables de los gastos pendientes (más faltante si aplica) contra el banco en crédito y pasar todas las salidas a `completado` (Histórico); añadido `ModalHistoricoCaja` junto al botón «Realizar arqueo físico» con layout `flex-col` sin desbordamiento horizontal (`md:w-[92vw] md:max-w-[1100px]`), encabezado con cierre + título a la izquierda y «Limpiar filtros» a la derecha, grid de 12 columnas con filtros en vivo (fecha, tipo de comprobante, categoría de gasto, entregado a y rango de montos) y tabla compacta de 7 columnas con fila de total al final.
- [x] **Tabla de movimientos de caja y salidas sin asiento inmediato (27 nov 2026, migración `0142`):** añadida columna `cuenta_gasto_id` en `contabilidad.caja_movimiento`; las salidas ya no generan asiento individual (se contabilizarán al momento de la reposición); actualizada `TablaMovimientos` con las columnas exactas `No.`, `Fecha` (`DD/MM/YYYY`), `Comprobante`, `Concepto` (solo concepto), `Entregado a`, `Categoría de gasto` y `Monto`.
- [x] **Checks de catálogo para Facturas/Caja chica, asiento de apertura/ajuste de fondo y mejoras en Registrar salida (27 nov 2026, migración `0141`):** en `DialogoCuenta`, cambiado «Agregar a Facturas» a check y agregado el check «Agregar a caja chica» (`cuenta_contable.agregar_a_caja_chica`), que alimenta «Categoría de gasto» al registrar salidas de caja; retirado el adjunto de comprobante en `FormularioMovimientoCaja` y actualizado el saldo «Disponible» en tiempo real restando el monto ingresado; en `FormularioCaja` y `crearCajaAction`, añadidos Cuenta contable, Banco de origen (filtrado por misma moneda, guardado en `caja.cuenta_bancaria_id`), vista previa con `BotonAsiento` (débito Caja / crédito Banco) y contabilización automática con movimiento bancario; en `DialogoConfigurarCaja` y `actualizarCajaAction`, contabilizado asiento + movimiento bancario (con vista previa `BotonAsiento`) al aumentar o disminuir el fondo.
- [x] **Comprobantes fiscales en Configuración y flujo completo de Caja Chica con desglose y salidas (27 nov 2026, migración `0140`):** reemplazada la pestaña «Períodos» por «Comprobantes» (`contabilidad.comprobante_secuencia`, `SeccionComprobantes`, lista oficial de NCF/e-CF de RD en `comprobantes-rd.ts`, cálculo automático Desde = última secuencia + 1 y Hasta = Desde + Cantidad, columna Vigente con botón «Abrir» → «¿Este comprobante está vigente?» Sí/No en lectura y bloqueo cuando es «No»); añadida tuerca de configuración exclusiva para el supervisor (`DialogoConfigurarCaja`) que permite editar todo salvo Tipo de caja y añade el botón «Desglose» (`contabilidad.caja_desglose`) con monedas y billetes de RD bloqueando «Movimientos de caja» hasta guardarlo; simplificada `TarjetaCaja` (Número + tuerca, Tipo de caja, Responsable, Fondo, barra Fondo − Utilizado y solo botón «Movimientos de caja», sin «Cuadre / Arqueo»); actualizado «Registrar salida» (`FormularioMovimientoCaja`, `registrarMovimientoCajaAction`) con check «Factura con comprobante» desmarcado por defecto, comprobante automático B11 vigente en lectura (o editable al marcar), «A quien fue entregado», monto y paso obligatorio de desglose del efectivo utilizado igual al monto.
- [x] **Botón Anular compacto y formulario horizontal de Crear caja (27 nov 2026, migración `0139`):** reducido el botón «Anular» de Conciliadas (`h-6 px-2 text-[11px]`, sin icono); añadidas columnas `supervisor_id` y `tipo` (`caja_chica` / `caja`) a `contabilidad.caja` y rediseñado `FormularioCaja` en formato horizontal (`sm:max-w-3xl`, cuadrícula 3×2 alineada a `h-9`) con los campos Número (único), Responsable, Supervisor, Tipo de caja (Caja chica / Caja), Moneda y Fondo.
- [x] **Filtros en vivo en Movimientos y tabla de Conciliadas (27 nov 2026):** en Movimientos de bancos (`FiltrosMovimientosBanco`), retirado el botón «Filtrar» para aplicar automáticamente todos los filtros al cambiar (`Desde`, `Hasta`, `Tipo`, `Comisiones`, `Buscar` con debounce) dentro de una tarjeta alineada; en Conciliadas (`bancos/[cuenta]/page.tsx`, `partidasConciliadas`), reemplazada la lista de tarjetas por una tabla con 10 columnas (`Fecha`, `Desc. Banco`, `Ref. Banco`, `Asiento`, `Desc. Libro`, `Ref. Libro`, `Monto`, `Comisión` con insignia Sí verde / No rojo, `Usuario` y `Anular`).
- [x] **Carga CSV del 0.20%, conciliación múltiple de comisiones y filtro/totales en Movimientos (27 nov 2026, migración `0138`):** corregida `claveDeTransaccion` (`ref:<ref>|<monto>|<fecha>`) con backfill en `extracto_linea` para que el impuesto del 0.20% no se pierda al compartir referencia con la transferencia; habilitada la selección múltiple para todas las comisiones en `Conciliador` y `conciliarCargoBancario`, conciliando los cargos fijos (`0.20%`) sin volver a contabilizarlos en la cuenta del impuesto (`conciliacion_partida.asiento_linea_id` opcional e `impuesto_cargo_id` registrado); en Movimientos (`LibroBanco`), añadido el filtro «Comisiones» (desde Parámetros legales), alineados todos los filtros y sus etiquetas a igual altura (`h-9`), y agregados los totales de débitos y créditos debajo de la tabla.
- [x] **Ajustes de proveedores, facturas, CxP y conciliación bancaria (27 nov 2026, migración `0136`):** corregido el `CHECK` de `contabilidad.proveedor` para aceptar cédulas de 11 dígitos también en proveedores formales/jurídicos; retirado el aviso «Datos cargados desde la DGII» al consultar RNC/cédula; retirado el bloque de escaneo OCR en facturas; agregado `SelectBuscable` en «Tipo de gasto» y en «Banco» (lista de bancos de RD); campo «ITBIS» editable en facturas con cálculo automático solo si «Exento de ITBIS» está desactivado; en ficha de proveedor, movida «Cuentas bancarias» debajo de «Facturas» con 5 campos alineados (Banco con buscador, Tipo de cuenta, Moneda, Número de cuenta, RNC o Cédula en `proveedor_cuenta_bancaria.identificacion`) y añadida columna «Concepto» en facturas; alineados los detalles en `/contabilidad/cuentas-por-pagar/[id]`, `/contabilidad/facturas/[id]` y `PanelCxp`; en conciliación bancaria, excluidas las líneas del impuesto fijo por transferencia (0.20%) del libro diario y del emparejamiento automático por CSV para evitar colisiones de referencia (conciliables solo desde el banco con el desplegable Comisiones, enlazando el asiento existente sin duplicar), retirado el banner informativo al elegir comisión y reducida la fuente de ambos títulos con el desplegable junto a «Transacciones del banco».
- [x] **Actualización del catálogo contable desde `Catalogo Contable.xlsx` (27 nov 2026, migración `0135`):** 110 cuentas totales; agregadas `1.1.1.1 Caja General`, `1.1.2 Cuentas por Cobrar`, `1.1.2.1 Anticipos a Empleados y Fondos a Rendir` y `5.1.1.6 Salario de Programa Juan Bosch`; reubicadas conservando UUIDs y enlaces `1.1.1.2 Caja Chica`, `1.1.1.3 Banco Santa Cruz DOP (número de cuenta)`, `1.1.1.4 Banco Santa Cruz USD` e Inventario `1.1.3` / `1.1.3.1` / `1.1.3.2` (corrigiendo el código `1.1.2` duplicado en el Excel); sincronizados los nombres de `5.2.3.1.1`–`5.2.3.1.3` y actualizado el filtro de bancos en `contabilidad/nomina/page.tsx`.
- [x] **Impuestos y Cargos / Reglas legales en Parámetros legales y Conciliación de comisiones bancarias (27 nov 2026, migración `0134`):** reemplazada la interfaz de «Parámetros legales» (`SeccionParametros`) por vista en lista con selector superior derecho entre «Impuestos y Cargos» (`contabilidad.impuesto_cargo`, columnas: Impuesto/Cargo, Tipo de valor, Formato de valor, Valor, Propósito y Cuenta contable) y «Reglas legales» (`contabilidad.regla_legal`), sembrando «Impuesto por transferencia 0.20%» (`fijo`, `porcentaje`, `0.20`, `transferencia`, `5.2.3.4.1`) y «Comisiones bancarias» (`variable`, `transferencia`, `5.2.3.4.2`). En pagos de factura por `Transferencia` (`lineas_recibo`, `contabilizar_recibo`, `lineas_pago_cxp`), se agregan automáticamente los cargos fijos de transferencia al asiento y al libro bancario. En Conciliar (`Conciliador`, `conciliarCargoBancario`), añadido desplegable «Comisiones» junto a «Transacciones del banco» que permite conciliar impuestos fijos o múltiples comisiones variables directamente contra su cuenta configurada sin asiento previo en libros.
- [x] **Integración API TasaReal y botón «Actualizar tasas» (26 nov 2026, migración `0133`):** agregado selector obligatorio `codigo_institucion` (25 códigos de `instituciones.txt`) en configuración de bancos USD (`DialogoConfigurarCuentaBanco`), acción `actualizarTasasDesdeApi` contra `GET https://tasareal.com/api/v1/rates?currency=USD` (`Authorization: Bearer $TASAREAL_API_KEY`) que actualiza BCRD (`bcrd`) y cuentas USD según su código, tabla `contabilidad.tasareal_actualizacion` y botón «Actualizar tasas» junto a «Transferir entre cuentas» con restricción diaria activa (`MODO_PRUEBAS_TASAREAL = false`: habilitado a partir de las 8:00 AM hora RD, una sola ejecución por día). Probado en vivo (`HTTP 200 OK`, 25 instituciones).
- [x] **Tarifa bancaria USD en transferencias DOP→USD y retiro de modo Guiado (26 nov 2026, migración `0132`):** campo obligatorio `Tarifa` (DOP) al configurar cuentas en USD (`contabilidad.cuenta_bancaria.tarifa` y solicitudes); código de transacción `BAN_TRANSFER_TARIFA` enlazado a `5.2.3.4.2 · Comisiones por Servicios`; en `DialogoTransferencia`, retirado `FormularioGuiado` y colocado el botón «Asiento» en su lugar; debajo del campo de diferencia cambiaria se añade el check «Tarifa» (marcado por defecto) que cambia el título a «Tarifa (DOP)», aplica la tarifa del banco y calcula el monto a transferir como `Monto a recibir × Tasa de compra del banco`, conservando el cálculo de diferencia cambiaria con BCRD cuando se desmarca.
- [x] **Tasas en cuentas USD, tabla de Bancos, tuerca BCRD y transferencia DOP→USD con diferencia cambiaria (26 nov 2026, migración `0131`):** `tasa_compra` y `tasa_venta` obligatorias para cuentas en USD en `DialogoConfigurarCuentaBanco` (con asterisco rojo `#B4342B` en todos los campos); listado de `/contabilidad/bancos` convertido a tabla con las 8 columnas (Banco, Auxiliar contable, No. de Cuenta, Tipo de Moneda, Saldo conciliado en verde `#1E9E6A`, Saldo sin conciliar en rojo `#B4342B`, Última actividad en `DD/MM/YYYY` y Balance); retirada la sección «Tasa del día» y sustituida por la tuerca BCRD (`DialogoTasaBcrd`) junto al título «Bancos»; `DialogoTransferencia` reorganizado (Cuenta origen/destino, Monto a transferir/recibir) con cálculo automático en `DOP → USD` usando tasa de compra BCRD y tasa de venta del banco, registrando la diferencia cambiaria en `5.2.3.11 · Gasto por Cambio de Divisas` (`BAN_TRANSFER_PERDIDA_CAMBIARIA`).
- [x] **Tuerca de configuración de cuenta bancaria y flujo de autorización (26 nov 2026, migración `0130`):** retirado el subtítulo bajo el título de `/contabilidad/bancos/[cuenta]` y reemplazado por un botón de tuerca junto al título (`DialogoConfigurarCuentaBanco`) para editar Título, No. de cuenta, Moneda, Auxiliar contable y Saldo actual; solo el rol `contabilidad` modifica directamente y aprueba/rechaza solicitudes; los demás roles envían una solicitud en `contabilidad.solicitud_cambio_cuenta_bancaria` con notificación a Contabilidad.
- [x] **Conciliación bancaria automática, Movimientos desde CSV y dos tablas en Conciliar (26 nov 2026, migración `0129`):** columnas completas en `contabilidad.extracto_linea` (`fecha_posteo`, `no_cheque`, `retiros`, `depositos`); diálogo «Subir estado (.csv)» en dos pasos («Cargar» → vista previa → «Subir») que persiste omitiendo duplicados y concilia automáticamente coincidencias exactas de referencia + monto; pestaña «Movimientos» sin tarjetas de saldo, mostrando los movimientos del extracto con filtros funcionales; pestaña «Conciliar» con tablas «Libro diario» (izq.) y «Transacciones del banco» (der.), resaltado naranja (`pri-alta`) cuando coincide referencia pero difiere monto, corrección de contraste en modo oscuro (`bg-marca-500/15`), tooltips en títulos y confirmación explícita para anular desde «Conciliadas».
- [x] **Formatos de estado de cuenta bancario y vista previa CSV (26 nov 2026, migración `0126_formatos_estado_banco`):** nueva tabla `contabilidad.formato_estado_banco` sembrada con `Santa Cruz` (omite filas 1–8 y última fila de totales, extrae las 8 columnas reales con decodificación UTF-8/Windows-1252 y desenvuelto de filas con comillas dobles); pestaña de mantenimiento «Formatos bancarios» en Configuración contable (`?tab=formatos-banco`); el diálogo «Subir estado (.csv)» muestra el formato a subir, visualiza las columnas y datos extraídos en la misma ventana e incluye botón `×` para salir.
- [x] **Guagua 3D rehecha y líneas simuladas fuera (26 nov 2026):** modelo con volumen (techo blanco, ventanas, franja, puerta, parachoques, faros, ruedas con rayos) en `guagua-3d-html.ts` + `.guagua3d*` de `mapa.css`, comprobado con captura de Chrome sin cabeza. El mapa ya no dibuja el circuito fijo, ni la insignia del corredor ni una guagua simulada: la guagua solo aparece con el GPS real del chofer y el rastro punteado es el recorrido real. Sin viaje en curso, las paradas muestran el minuto programado de la ruta. Falta: trazar el recorrido propuesto desde la posición del chofer, quitar de la cabecera del mapa los filtros UNPHU/UASD/UTESA y la línea de estado para el estudiante.
- [x] **Guagua 3D animada (26 nov 2026):** `marcador-guagua-3d.ts` + `.guagua3d*` en `components/mapa/mapa.css`: prisma real con CSS 3D (techo, frente, trasera, dos costados con ventanas, cuatro ruedas), gira con el rumbo, ruedas y balanceo animados según la velocidad, intermitentes si está averiada, y se desliza entre lecturas de GPS en vez de saltar. **No se vio en un navegador** (la herramienta del navegador falló): revisar en `/transporte` con un viaje en curso que las caras y las ruedas queden bien orientadas en los cuatro rumbos.
- [~] **Transporte tipo Pedidos Ya (26 nov 2026, migraciones `0126`–`0127`):** hecho: la guagua solo va a UCATECI y a la oficina de la Fundación (se quitaron UNPHU, UASD y UTESA; sus inscripciones pasaron a UCATECI y la ruta inversa quedó inactiva), ruta con el orden real (Controba → Rincón → Jima Abajo → La Ceivita → El Ranchito → Sabana Rey → camino por dentro → UCATECI → Fundación) y avisos a los pasajeros por la posición del chofer («ya arrancó», «llegó a tu parada», «está llegando», sin repetirse; `src/server/transporte/avisos.ts`). **Las coordenadas de las 7 paradas nuevas son aproximadas: ajustarlas con el chofer.** Falta: el mapa (`mapa-transporte-cliente.tsx`, `cinematica-timob.ts`) aún dibuja el circuito universitario fijo y los filtros UNPHU/UASD/UTESA; trazar el recorrido en vivo desde la posición del chofer; línea de estado para el estudiante («viene por Rincón»); revisar el modelo 3D; horario de la noche variable; push al teléfono; las inscripciones antiguas con abordaje en UCATECI/UTESA hay que reasignarlas a su comunidad.
- [x] **Enviar aviso desde el acceso rápido del móvil (26 nov 2026):** el cajón de acciones rápidas tiene «Enviar aviso» (`operaciones.escribir`): audiencia = todo el personal o un rol, asunto y mensaje; llega a la campana de cada persona (`enviarAviso` en `src/server/notificaciones/acciones.ts`, auditado). Pendiente: notificaciones push al teléfono (no hay service worker), aviso por correo (cola Resend) y a personas concretas.
- [ ] **Global Effect 360 como módulo único (decidido, sin construir):** una sola pantalla con pestañas Grupos · Prematrícula · Períodos; varios grupos por materia, cada uno con docente, portada, horarios, fecha de inicio, activar/desactivar, estudiantes (agregar o abrir) y prematrícula propia; el estudiante solo ve grupos con prematrícula abierta y entra al aula solo si lo eligió y pertenece al grupo. Requiere migración (grupo, horarios, portada, ventana por grupo) y rehacer clases-360, materias y prematrícula.
- [x] **Resumen administrativo, migas y un solo revisor de entregas (26 nov 2026):** `/administrativo` (cifras que enlazan + módulos por permiso), migas de pan solo en Administrativo y Global Effect 360, y `/portal/profesor/entregas` como único sitio donde el docente califica (lista de estudiantes, vista previa del PDF/imagen y del texto, «Guardar y siguiente»); se retiraron las tres interfaces duplicadas de calificación (cola, materias y clases 360). Guía de correo y acceso en [`correo-y-acceso-resend.md`](../referencia/correo-y-acceso-resend.md). Pendiente: «¿Olvidaste tu contraseña?», restringir Google al Workspace y a los roles administrativos, alta de usuarios con invitación real y `vercel.json` con el cron; `revisarEntrega` (academico) quedó sin uso; fusionar o retirar elementos repetidos del resto de pantallas administrativas y de 360.
- [x] **Formulario de proveedores, tooltips y limpieza contable (26 nov 2026):** proveedores informales (`fisica`) permiten ingresar cédula sin consulta DGII; textos informativos del formulario de proveedores y edición de cuentas movidos a `TooltipAyuda`; campos obligatorios (Nombre/razón social, RNC/cédula, Actividad económica, Dirección, Estado y Días de crédito) con asterisco rojo (`#B4342B`) y validación en cliente y servidor; limpieza transaccional de contabilidad y eliminación de proveedores de prueba conservando catálogo, códigos de transacción y bitácora.
- [x] **Interconexión de actividades y colores como excepción (26 nov 2026):** las actividades salen en el Gantt del proyecto (sección propia), su responsable recibe aviso y cuenta como participante del proyecto (acceso al detalle desde el aviso), y suman a los avances de proyecto y de actividad. Los colores de estado, prioridad y módulo quedan escritos como EXCEPCIÓN acotada, sin tocar la marca, en `CLAUDE.md`, `AGENTS.md`, `design-system.md`, `docs/09` y `docs/estado/rediseno-app-web.md`. Pendiente: migrar al estándar los colores propios de expedientes, solicitudes y citas; definir el mapa de color por módulo si se quiere; reportes y asistente IA aún no desglosan por actividad.
- [x] **Administrativo tipo Asana (26 nov 2026, migración `0125`):** Proyectos es un Kanban por estado (arrastrar cambia el estado); nuevo nivel Proyecto → Actividad → Tarea (`actividad`, `tarea.actividad_id`) con Kanban de actividades en el detalle del proyecto; «Mis tareas» es mi Kanban (solo lo asignado, Hoy / Semana / Todas, proyecto › actividad en cada tarjeta, la persona asignada mueve lo suyo sin `operaciones.escribir`). Colores de estado y prioridad como excepción documentada (`est-*`, `pri-*`, `src/lib/estados-trabajo.ts`). Fuera los gráficos de proyectos, tareas, Mi día y Equipo (siguen en Reportes). Las actividades salen en el calendario del responsable (origen `actividad`, en su fecha de cierre). Pendiente: tabla de tareas del equipo completo para coordinación (antes `vista=tablero` con `puedeTodo`; ahora «Mis tareas» solo muestra lo propio), asignar tarea a actividad al editar, probar con sesión.
- [x] **Panel sin subtítulos ni descripciones (26 nov 2026):** `DialogDescription`, `CardDescription` y `EstadoVacio.texto` ya no pintan; se retiraron sus usos, las ayudas bajo campos, los placeholders explicativos y 237 claves huérfanas de es/en. Solo quedan títulos, etiquetas, datos y mensajes de estado o error. Perdidas a propósito: las tres cifras del docente en `clases-360` y el conteo de materiales en el diálogo «en uso» de programas. Sin revisar: `portal/contabilidad/page.tsx`; `vista-reportes` y `libros/page` conservan hex sueltos anteriores.
- [x] **Balanza de Comprobación de saldos y columna Balance de Auxiliares (26 nov 2026):** `balanza` y `totalesBalanza` (`src/server/contabilidad/libros/consultas.ts`, `src/components/contabilidad/libros/balanza.tsx`, `src/app/[locale]/(portal)/contabilidad/libros/page.tsx`, `src/server/contabilidad/excel/libros.ts`) calculan saldos netos por naturaleza (deudora `D - C`, acreedora `C - D`), agregan por árbol sin duplicar, liquidan cuentas cerradas en `0.00`, colocan valores siempre positivos en Débito/Crédito (sobregiros deudores en Crédito) y añaden la columna «Balance de Auxiliares» en pantalla y Excel.
- [x] **Tipo de gasto en facturas y "Agregar a Facturas" en catálogo (26 nov 2026, migración `0124`):** eliminada «Categoría contable» del registro/ficha de proveedores; añadida opción «Agregar a Facturas» (Sí/No) en las cuentas contables que reciben movimiento (`contabilidad.cuenta_contable.agregar_a_facturas`), vinculando el selector «Tipo de gasto» de `FormularioFactura` (`cuenta_gasto_id`) directamente a la cuenta contable mostrando solo el nombre del gasto; sustituidos los combobox de retenciones ISR/ITBIS por listas `<select>` simples; `categoria_id` opcional en `factura_proveedor`, `cuenta_por_pagar` y `recibo`.
- [x] **Cuentas por pagar: retenciones DGII y consulta RNC (26 nov 2026, migración `0123`):** agregadas las cuentas `2.3.6` (ITBIS Retenido a Terceros por Pagar) y `2.3.7` (ISR Retenido a Terceros por Pagar) y enlazadas a `PROV_*_RETENIDO_X_PAGAR` y `CALC_FACTURA_*_RETENIDO`. Formulario de proveedores con tipo Informal/Profesional independiente vs Formal/Jurídico, consulta en línea a DGII (`rnc.megaplus.com.do`, solo sin guiones) para autocompletar razón social, nombre comercial, actividad económica y administración local. Formulario de facturas sin ITBIS (ASFL) y con listas de retenciones ISR e ITBIS (`Retenciones-ISR-ITBIS.pdf`) con cálculo automático en cliente y servidor.
- [x] **Catálogo contable actualizado a 103 cuentas (25 nov 2026, migración `0121`):** reemplaza el catálogo de 88 cuentas (`0107`) con `Catalogo Contable.xlsx` (`1.1` Activos Corrientes, `1.2` Activos Fijos, dos cuentas de Banco Santa Cruz `1.1.1.2`/`1.1.1.3` listas para completar su número de cuenta, Inventario `1.1.2.x`, Proveedores `2.1.1` con movimiento, UAPA/UTESA `2.1.2.4`–`2.1.2.5`, retenciones de nómina desglosadas `2.3.1`–`2.3.5` y gastos `5.1`/`5.2`). Remapeadas categorías, bancos, presupuesto, artículos, activos y códigos de transacción; actualizados `reportes/consultas.ts` y selector de bancos en `contabilidad/nomina/page.tsx`.
- [x] **Código de transacciones (25 nov 2026, migraciones `0115`–`0120` aplicadas):** nueva pestaña en Configuración contable, asignación de códigos desde el Catálogo y motor `construirLineasPorCodigo`. Todos los módulos con asientos usan códigos de transacción y opción «Asiento». Ver [`codigos-de-transaccion.md`](../referencia/codigos-de-transaccion.md).
- [x] **ISR por pagar:** resuelto en la `0121` con `NOM_ISR_X_PAGAR` → `2.3.1` (`Impuesto Sobre la Renta Empleados por Pagar (ISR)`).
- [x] **Visibilidad fusionada con permisos (25 nov 2026, migración `0114` sin aplicar):** se eliminó `/configuracion/visibilidad` (queda una redirección a `/configuracion/permisos`), `src/server/visibilidad`, `src/components/visibilidad`, el parámetro `ocultos` de `menuDe`, `FUNCION_ASISTENTE` y el bloqueo por ruta del layout. Cada entrada de `nav.ts` declara `permiso`, `algunPermiso` o `universal: true`; el botón del asistente depende de `ia.usar`. En `/configuracion/permisos` cada interruptor dice qué módulos habilita y la vista previa «Verá estos módulos» (por rol y por persona) sale de `menuDe`. Verificación: `npx tsx scripts/probar-menu-por-permisos.ts`. **Falta aplicar `0114`** (ensayada con ROLLBACK; la tabla tenía 1 fila sin efecto).
- [ ] **Probar con sesión de cada rol** (nada de esto se vio con usuarios reales): calendario (arrastrar y crear), Gantt (tema, tooltip, móvil, acento negro), bandeja de entregas del docente, semáforo de beca, «Pendientes», tablero ejecutivo, rendición con solicitud, costos por estudiante, menús por rol.
- [ ] Semáforo de beca: usar el mínimo de **cada universidad** (`umbralesDeUniversidad`) y horas de servicio si algún día se registran.
- [x] ~~`admin` ve en su menú Habitudes y Clases 360 pero la base le quitó esos permisos~~: el menú ya sigue a los permisos (`habitudes.recursos.leer`, `academico.escribir`), así que si la base se los quita, desaparecen del menú. Sigue abierto sincronizar `rbac.ts` con `rol_permiso` para `admin` y `docente` (reparto de fábrica).
- [ ] **Guards por rol que no son permiso** (el menú los marca `universal`): `/sitemap`, `/configuracion`, `/ejecutivo` y todo `/portal/estudiante/*` usan `requerirRol`; `/configuracion/permisos` exige `requerirRol(["super_admin"])` aunque su entrada pida `usuarios.administrar`. `/calendario/gantt` y `/chat-ia` solo piden sesión (el menú es más estricto que la pantalla). `/habitudes` pasó de lista de roles a `requerirPermiso("habitudes.recursos.leer")`.
- [ ] La entrada «Habitudes» ya no se esconde al docente sin liceo asignado: esa regla del layout comparaba con una clave que ningún menú usaba y nunca tuvo efecto.
- [ ] Contadores de Bandeja que se contradicen y tarjeta «Entregas esperando nota» (informe 03 §1.4 y §1.6).
- [ ] Nombres de roles únicos (`ROLE_LABELS`), rutas sin convención y redirects (informe 01 §4 y §6); UX por rol (informe 02); tokens de movimiento (informe 03 §3).
- [ ] Bandeja de aprobaciones unificada para administración, expediente por pasos y 14 módulos de contabilidad retirados que siguen vivos en el código (informe QA P1/P2).
- [ ] Segregación de funciones contables y «Ver como persona» (informe 01 §3 y §5): política, aún sin decidir.
- [ ] Estados vacíos de varios gráficos muestran el título; faltan mensajes propios.
- [x] `flujo de caja proyectado` traía 50000 fijo de donaciones esperadas.


- [x] **Costo por estudiante becado, fases 1, 4 y 5 (25 nov 2026, migración `0112`):** plan en [`plan-costo-por-estudiante.md`](plan-costo-por-estudiante.md). `estudiante_id` + `pilar_costo` opcionales en factura de proveedor y línea de orden de compra (selector en `FormularioFactura` y en el diálogo de OC), tablas `estudiante_material_costo` y `estudiante_transporte_costo`, vistas `v_estudiante_costo_detalle` / `v_estudiante_costo_total` (sin doble conteo factura/OC/rendición), permiso `expedientes.costos.leer` (super_admin, contabilidad, admin), pestaña «Costos» en `/expedientes/[id]` y reporte `/contabilidad/reportes/costo-estudiantes` con Excel (`/api/costos/exportar`). El estudiante, docente, chofer y Habitudes no ven estas cifras.
  - [x] **`0111`, `0112` y `0113` aplicadas en la base** (25 nov 2026).
  - [x] **Fase 3 (registro manual, 25 nov 2026, migración `0113`):** pantalla `/contabilidad/reportes/costo-estudiantes/registro` (enlazada desde el reporte) y acciones en la pestaña «Costos» del expediente para cargar materiales entregados (concepto, cantidad, costo unitario, fecha, artículo de inventario opcional) y transporte por estudiante y cuatrimestre (días, costo, observaciones). Escribir exige `contabilidad.registrar` y `expedientes.costos.leer`. Nada se borra: se anula con motivo (columnas `anulado_*`, la vista de detalle ignora lo anulado) y cada alta o anulación deja su fila en `audit_log`. El selector marca a quien tiene inscripción de transporte y avisa si no la tiene. Código en `src/server/costos/acciones.ts` y `src/components/costos/`.
  - [x] **Prorrateo automático del transporte: descartado** (23 dic 2026, los viajes no se cobran ni se reparten). Antes: hoy el cobro por cuatrimestre se carga a mano y solo a quien usa la guagua (Rincón, Jima, Ranchito, Saba Rey y Rancho Viejo); falta decidir la fórmula (combustible + mantenimiento + chofer entre quienes tengan `transporte_inscripcion_recurrente` activa). Tampoco hay corrección en sitio: se anula y se vuelve a registrar.
  - [ ] **Rendiciones:** el selector de estudiante en el formulario de Rendición de gastos (Fase 2) lo añade el frente de la `0111`; mientras tanto la vista ya suma las rendiciones `aprobada`/`contabilizada` con `estudiante_id`. La rendición no guarda tasa: se suma tal cual (se asume DOP).
  - [ ] **Aportes del patrocinador** = `asignacion_beca.monto` (mensual) × meses completos transcurridos, solo asignaciones activas/finalizadas: es estimación, no hay tabla de aportes recibidos.
  - [x] **Contabilidad no abre `/expedientes/[id]`** (no tiene `expedientes.leer`): ve el costo en el reporte y registra materiales y transporte en `/contabilidad/reportes/costo-estudiantes/registro`.
  - [ ] **Observado, no tocado:** tras el catálogo contable `0107`, aprobar una factura puede fallar por falta de cuenta de proveedores. `crearOrdenCompra` solo pedía sesión: ahora exige `contabilidad.registrar`.

- [x] **Tablero ejecutivo del `super_admin` (25 nov 2026):** `/ejecutivo` (`src/server/ejecutivo/consultas.ts`, `src/components/ejecutivo/panel-donantes.tsx`), aterrizaje y primera entrada del menú solo de `super_admin`; `admin` sigue en `/bandeja`. Becados activos y reparto por universidad y carrera, índice promedio, becados en riesgo, sin patrocinador, solicitudes `pendiente_direccion`, saldo en bancos (RD$ y US$), aporte mensual de patrocinadores, cuotas de promesas (comprometido, cobrado, por vencer, vencidas) y cumplimiento de servicio y reunión del último mes cerrado.
  - [ ] **PENDIENTE DEL USUARIO — fórmula del índice académico:** el usuario va a explicar cómo se calcula el índice en cada universidad y en el liceo. Hasta entonces la cifra «Índice académico promedio» del tablero promedia `indice_estudiante()` (reglas de cada universidad, escalas distintas) y es solo orientativa; hoy solo 1 de 6 becados activos tiene índice nativo. No se inventó ni cambió ninguna fórmula. Al definirla, revisar `consultas.ts` del tablero (comentario `PENDIENTE`).
  - Saldos en bancos y cuotas de donantes salen en 0 / vacío por el reinicio contable y porque no hay promesas registradas.

- [x] **Portales (Chofer, Docente, Estudiante) y Portada (24 nov 2026):**
  - **Portal del Chofer (`src/components/transporte/pasajeros-chofer.tsx`, `messages/{es,en}.json`):** lista de pasajeros con filtros, marcación de abordaje/ausencia y acciones de ruta.
  - **Panel Docente (`src/app/[locale]/(portal)/portal/profesor/page.tsx`, `src/lib/nav.ts`):** botones directos «Asignar tarea (360)» y «Materias asignadas» (`/portal/profesor/materias`) en cabecera y `MENU_DOCENTE`; `src/app/[locale]/(portal)/layout.tsx` oculta `habitudes` del menú si el docente no tiene asignación activa en `habitudes_liceo_profesor`.
  - **Portal Estudiante (`src/app/[locale]/(portal)/layout.tsx`, `topbar.tsx`, `aula-virtual/page.tsx`):** aviso de prematrícula visible para `usuario.rol === "estudiante"` (incluyendo «Ver como») enlazando a `/portal/estudiante/global-360` y visible desde `sm:` en barra superior; Aula Virtual reorganizada en 2 columnas con «Tareas y Exámenes» primero arriba/izquierda y tarjetas + gráfico de entregas en barra lateral derecha (`aside`).
  - **Estabilidad SSR React 19 / Next.js 16:** reemplazado `<Button asChild>` sobre `<Link>`/`<a>` por `variantesBoton` en `portal/profesor/page.tsx`, componentes de estudiante/reuniones y la portada pública (`hero.tsx`, `navbar.tsx`, `seccion-patrocinadores.tsx`, `seccion-mapa.tsx`, `seccion-cierre.tsx`, `seccion-eventos.tsx`), eliminando `Slot failed to slot onto its children`.
- [x] **Auditoría Integral de QA, Usabilidad y Coherencia Operativa (24-25 nov 2026):** documentos [`docs/estado/informe-qa-portal.md`](../historico/estado/informe-qa-portal.md) y [`docs/estado/auditoria-coherencia-roles-modulos.md`](auditoria-coherencia-roles-modulos.md). Diagnóstico de sentido, lógica y cruce entre los 8 roles y los módulos.
      - [x] **P0 aplicado (24-25 nov 2026):** formulario de compra fuera del portal del estudiante (y `crearCompra` lo rechaza en el servidor), icono `GraduationCap` en su menú, «Materias» del docente apunta a `/portal/profesor/materias`, bandeja de entregas de profesor en una sola cola, semáforo de beca en el inicio del estudiante y acceso directo a Comida.
      - [ ] **P0 y P1 identificados en la revisión de coherencia de roles:**
        - **Chofer sin combustible:** conceder `rendicion.enviar` en RBAC y reemplazar «Torre de Control» por «Rendición de Gastos / Combustible» en su menú.
        - **Estudiante y reuniones:** restringir `reuniones.agendar` para estudiantes a solicitud de cita o tutoría, en vez de convocatoria libre a directivos.
        - **Director de Habitudes:** darle su propio menú directivo (`MENU_DIR_HABITUDES`) en vez de clonar el de facilitador.
        - **Seguridad en expedientes:** retirar `expedientes.eliminar` a `admin` (exclusivo de `super_admin`).
        - **Habitudes y Academia:** alinear permisos `academico.leer` para que los facilitadores puedan abrir la Academia de Liderazgo (`/academias/*`).

- [x] **Catálogo de universidades y pénsum — fase 2 del expediente (19 nov 2026, migración `0095`):** universidad → carrera → pénsum → materias (`/academico/universidades`), selector en cascada y matrícula en la pestaña Universidad del expediente, avance de créditos en la pestaña Pénsum. Detalle en `bitacora-tesis.md`.
      - [x] **Pénsum de UCATECI · Ingeniería en Sistemas de Computación (plan ISC-R2-2019, 110 materias, 237 créditos)** cargado desde `db/datos/pensum-ucateci-isc-r2-2019.txt` con `scripts/cargar-pensum.mjs` (base del usuario: `PensumPdf.pdf`). Las opciones de electiva (ISC123-130) no se cargaron: ocupan los cupos ELE013-016, así que una electiva aprobada no suma al avance hasta definir cómo se empareja.
      - [x] **Pénsums de `docs/PENSUMS` cargados (20 nov 2026): 13 de UCATECI y 25 de UNPHU**, cada uno con su carrera en su universidad (`db/datos/pensum-<universidad>-<carrera>-<versión>.txt`, cargados con `scripts/cargar-pensum.mjs`). Salieron de los PDF con un lector propio y solo se cargó lo que cuadra: créditos de cada período = total impreso, créditos del plan = total del plan donde lo trae, todo período con nombre y créditos. UCATECI además coincide campo por campo con la transcripción manual de Sistemas. Notas que quedan en el encabezado de cada `.txt`:
        - Las listas de electivas (opciones) y los correquisitos no se cargaron (la tabla no tiene dónde).
        - Los prerrequisitos que el PDF cita y no existen como materia del pénsum (p. ej. laboratorios `-L` en Odontología) se omitieron. Requisitos que no son materia («todas las asignaturas», «1ro al 7mo período») no caben y están anotados.
        - Dos erratas del PDF corregidas: `AR5-405` → `ARQ-405` (Arquitectura UNPHU) y `FI-221` → `EFI-221` (Educación Física UNPHU).
        - **Nombres cortados por el PDF** (la celda recorta el texto): en Educación orientación Matemática y Física y en Física orientada a la Educación Secundaria se completaron con el mismo código de otro pénsum de UNPHU; los que no tuvieron equivalente quedan cortados. Hay prerrequisitos cortados igual (`ARQ-609`, `FAR-390`, `FAR-390-L`): revisar contra el original.
        - El tope de créditos por materia en `leerListaDePensum` subió de 20 a 40 (Medicina UNPHU tiene bloques clínicos de 28).
      - [x] **Subir calificaciones guiado y con IA (20 nov 2026, migración `0102`):** `/academico/universidades/calificaciones` (botón «Subir calificaciones» en el catálogo). Asistente universidad → período → medio (PDF/foto con lectura por IA, o lista pegada); el programa empareja cada fila con su estudiante SOLO dentro de esa universidad (matrícula sin guiones; si no, nombre con las mismas palabras y un único candidato; matrícula de otra persona o nombre repetido queda «sin emparejar» para elegir a mano), la valida contra el pénsum y las letras de la universidad y deja un borrador para revisar. Al confirmar se escribe por estudiante (todo o nada, `fuente='carga'`) y se muestran las alertas por índice del período y acumulado. El archivo no se conserva. Lógica en `src/lib/carga-calificaciones.ts` y `src/server/universidades/carga-*.ts`; pruebas `scripts/probar-carga-calificaciones.mjs` y `probar-carga-calificaciones-bd.ts` (esta crea un estudiante temporal y lo borra).
        - **Parámetros por universidad** (en su ficha): índice máximo (UCATECI 4,00), mínimo del período y mínimo acumulado; vacío = se usa `becas.indice_minimo`. El expediente avisa ahora también cuando el índice del último período queda bajo el mínimo (`indice_periodo_bajo`).
        - **Elly AI** (administrativos): `preparar_carga_calificaciones` (borrador desde una lista pegada) y `confirmar_carga_calificaciones` (con aprobación).
        - [x] **Adjuntos en el chat de Elly (migración `0103`, 20 nov 2026):** el equipo (no los estudiantes) adjunta un PDF o foto con el clip del widget; el servidor comprueba la firma real y lo guarda UNA hora en `ia_adjunto` (se borra al usarlo para una carga). El modelo ve el documento en ese turno, dice qué es (listado de notas, cédula, factura u otro), enumera lo que ve y marca lo dudoso (reglas en `REGLAS_ADJUNTOS`, `server/ia/contexto.ts`). Herramientas: `preparar_carga_calificaciones` (ahora con `adjunto_id`) y `leer_documento_adjunto` (cédula/comprobante por los OCR validados). Probado con el motor y el modelo reales (`scripts/probar-adjuntos-elly.ts`): Elly identificó el PDF y preparó el borrador sola.
        - [x] **El OCR estaba roto y se arregló:** con `IA_PROVEEDOR=groq,openai` y OpenAI SIN CRÉDITOS (429 `insufficient_quota`), y Groq sin leer PDF, ninguna lectura de documentos funcionaba aunque hay clave de Gemini. Ahora, al leer PDF o foto, se añaden al final de la cadena los demás proveedores con clave que sí lo leen (`candidatos` en `src/lib/modelo-ia.ts`). Verificado de verdad: listado de notas (PDF y PNG), cédula (PNG) y factura (PDF) se leen bien. **Recargar saldo de OpenAI o quitarlo de `IA_PROVEEDOR`** evita el rodeo y el aviso en el log.
        - [ ] **Falta:** probar la lectura con listados REALES de cada universidad (las pruebas usaron documentos de muestra hechos a mano; sin muestra real, las instrucciones al modelo son genéricas); el aviso de Elly al usar el OCR en las pantallas que ya lo tenían (alta de expediente, rendición de gastos) sigue siendo el de siempre: la ayuda de Elly para interpretar el documento vive en el chat; gradua/listados de UNPHU, UTESA y UASD; `resultado_materia.ronda` sigue limitada a 1-3; no se probó el widget ni las pantallas en navegador.
      - [x] **PDF oficiales de los pénsums en la base** (no en el repo, `docs/PENSUMS/` está en `.gitignore`): 37 subidos al bucket privado y a `archivo_academico` (tipo `pensum_pdf`) con `scripts/subir-pdf-pensums.ts`, visibles en cada carrera. **UNPHU · Ingeniería en Sistemas Computacionales (23 MB) no se subió** por pasar del tope de 10 MB: hay que comprimirlo o subir otro.
      - [x] **Poner las notas de un estudiante, sencillo (20 nov 2026):** en su expediente se elige el período y salen SOLO las materias que le faltan, con una nota por materia (menú con letra y puntos, número opcional); sin escribir códigos. Las mismas reglas por debajo (`calificaciones-nucleo.ts`: plan del estudiante y letras de su universidad, todo o nada) y ahora aceptan códigos de cualquier universidad (UNPHU: `BIO-101`), antes solo los de UCATECI. **Elly** trabaja sobre la pantalla abierta (el widget manda la ruta y ella toma el estudiante del expediente) con `buscar_estudiantes`, `materias_pendientes_estudiante` y `registrar_calificaciones_estudiante` (con aprobación; al aprobar la pantalla se refresca). Para un grupo: `preparar_carga_calificaciones` con filas, lista o adjunto. Textos revisados para personas no técnicas («No encontramos al estudiante», «Guardar las notas»). Prueba: `scripts/probar-notas-elly-bd.ts`.
      - [x] **Expedientes + universidades + estudiantes: primera tanda de facilidad (22 nov 2026):** el estudiante ve «Mi plan de estudios» en su inicio (créditos que lleva, materias aprobadas, en curso y por cursar, lo que sigue y avisos amables de materias por repetir); la lista de expedientes tiene «Atención rápida» (en riesgo, sin universidad/carrera/matrícula, sin cuenta) a un toque; la ficha de universidad pliega las reglas del índice y las explica con ejemplos.
      - [x] **Segunda tanda (22 nov 2026):** logo a color en el acceso rápido del celular (el manifiesto apuntaba a iconos que no existían y el `icon.png` era blanco sobre transparente); estado «retirado» (migración `0104`); cambio de situación guiado con motivo y fecha (avisa que se suelta la cuenta); solo los activos son parte de la Fundación, así que pasar a activo exige universidad, carrera, plan de estudios y matrícula (alta, edición y cambio de situación); aviso a cada administrativo en su campana cuando un estudiante queda bajo los mínimos de su universidad (sin repetir en 7 días); «Crear cuenta e invitar por correo» en el expediente con página `/establecer-clave` para elegir la contraseña. La pre-matrícula del estudiante es solo de clases de la Fundación (no aplica prerrequisitos de la universidad). **Lo que hay que conseguir o decidir está en `docs/estado/por-entregar.md`.**
      - [x] **Tercera tanda (22 nov 2026):** (a) **imprimir o guardar en PDF cualquier pantalla**: botón en la barra superior, el menú y los botones no salen en el papel y cada hoja lleva logo y fecha (`globals.css` `@media print`, `CabeceraImpresa` en el layout del portal); (b) hojas del expediente en `/expedientes/[id]/imprimir` (ficha completa, récord de notas por cuatrimestre, avance en el plan de estudios); (c) **Excel/CSV** de la lista de expedientes con sus filtros, de estudiantes en riesgo y de todas las calificaciones de una universidad (`/api/exportar/{expedientes,riesgo,notas}`, con bitácora `exportacion.descargada`); (d) vista **«Estudiantes en riesgo»** (`/expedientes/riesgo`, `src/server/academico/riesgo.ts`) con motivo en palabras y botones de WhatsApp y correo, probada contra la base; (e) ficha del expediente con **5 pestañas** (Información, Familia/vivienda/salud, Académica, Seguimiento y patrocinio, Editar; los enlaces viejos `?seccion=` siguen funcionando); (f) **alta en dos tiempos**: «Registro rápido» (identidad y universidad) o «Completo», y tarjeta «Ficha completa al X %» con lo que falta (`src/lib/ficha-completa.ts`).
      - [x] **Corrección a la auditoría (22 nov 2026):** NO hay correos semanales de alertas. El único correo recurrente es la carta MENSUAL del estudiante que tiene patrocinador: llega al sistema, Elly la clasifica, traduce y revisa, y el sistema la reenvía al patrocinador que le corresponde (ya construido, `src/server/correos/*`). Un estudiante sin patrocinador no envía nada. Las alertas académicas siguen yendo solo a la campana de administración.
      - [ ] **Falta de esta tanda:** no se ha visto en navegador (impresión, vista de riesgo, pestañas, alta rápida); la constancia con firma y sello espera el formato oficial (ver `por-entregar.md`); en el celular el botón de imprimir de la barra superior no sale (se usa el menú del navegador); imprimir una lista larga imprime solo la página abierta (el Excel trae todo).
      - [ ] **Lo que falta del conjunto expedientes/universidades/estudiantes** (auditoría 22 nov 2026), lo que sigue pendiente: (8) prerrequisitos y tope de créditos contra el plan de la universidad (la pre-matrícula sigue siendo solo de Fundación); (9) requisitos de graduación y calendario académico por universidad (necesita los reglamentos); (10) convalidaciones (materias de otra universidad o carrera que cuentan; falta decidir cómo se registran).
      - [x] **Exportar e imprimir, rehecho (22 nov 2026):** se quitó «imprimir la pantalla» (botón de la barra superior, encabezado y reglas de impresión) y se construyeron DOCUMENTOS reales: PDF, Word, Excel y CSV generados en el servidor (`src/server/exportar/`: pdf-lib, docx, exceljs), con logo, fecha y paginación; menú **Exportar** en cada pantalla; 11 documentos listados en `docs/referencia/exportaciones.md` junto con los que faltan por hacer. Probados contra la base real (los 4 formatos de cada uno). Sin ver en navegador.
      - [x] **Materiales de Habitudes con portada y vistazo (migración `0106`):** al subir un material se saca su portada (imagen, primera página del PDF, miniatura del PowerPoint/Word) y un vistazo del contenido (páginas o diapositivas, títulos, primeras líneas); la tarjeta muestra la portada y el botón «Vistazo» abre el detalle. Los 5 materiales de demostración no tienen archivo real: se dibuja una portada con su categoría y descripción.
      - [x] **Menú lateral dividido por programa (22 nov 2026):** Académico (universidad: catálogo y subir calificaciones), Global Effect 360 (clases, asignación de materias, prematrícula, períodos) y Habitudes (hub y Academia de liderazgo), para administración y docentes.
      - [x] **Revisión de lógica del conjunto (22 nov 2026):** (1) una sola regla de riesgo (`estudiantesEnRiesgo`, mínimos de CADA universidad) para la vista, el aviso a administración, el filtro «en riesgo» de la lista y Elly (herramienta `estudiantes_en_riesgo`); (2) subir o releer un gradua también avisa de riesgo; (3) al salir de «activo» la cuenta del portal se DESACTIVA (antes solo se soltaba el vínculo y la persona seguía entrando) y al volver a activo recupera su misma cuenta por correo; (4) si sale del programa con beca vigente, administración recibe un aviso para revisarla. Probado contra la base (cuenta, riesgo, carga y notas).
      - [x] **Botones y cargas (22 nov 2026):** flechas `→`/`←` cambiadas por `>`/`<` (ChevronRight/Left) en todo el código; `Button` ahora es de cliente y se carga solo (formulario enviándose con `useFormStatus`, `onClick` que devuelve promesa, o `cargando` forzado), con un único spinner en lugar de los iconos; 124 botones pasaron de `disabled={pendiente}` a `cargando={…}` (los estilos pasaron a `button-variantes.ts` para los componentes de servidor); efecto **shimmer** nuevo sin degradado (franja plana difuminada, `animate-shimmer`) y `loading.tsx` en las 93 páginas que no tenían, con 4 formas (`CargaPagina`: lista, detalle, formulario, panel) más una red de seguridad en `(portal)/loading.tsx`. Pendiente: los ~100 `<button>` crudos (chips, menús) no tienen carga automática; no visto en navegador.
      - [x] **Historial de cambio de universidad, carrera o plan (migración `0105`):** al editar un expediente que ya tenía catálogo y cambiarlo, queda una fila con cómo estaba y cómo quedó (nombres, no ids) y quién lo hizo; se ve en la pestaña Académica. Probado contra la base; el guardado desde la pantalla no se ha probado en navegador.
      - [x] **Cerrados (22 nov 2026):** `/academico/historial` ya no existe: la dirección redirige a `/expedientes` y se quitó del menú (repetía el récord de cada expediente; sus consultas en `src/server/academico/consultas.ts` quedan sin uso y se pueden borrar). «Pénsum» pasó a «plan de estudios» en todos los textos visibles en español (se conserva solo entre comillas la frase oficial del gradua de UCATECI); el inglés ya decía «curriculum».
      - [ ] **Principio del proyecto:** lo usarán personas no técnicas; toda pantalla nueva debe ser guiada, con palabras de todos los días y un solo camino claro. Falta repasar con ese criterio las pantallas anteriores a esta tanda.
      - [ ] **Sin cargar de `docs/PENSUMS`:** UNPHU · Doctor en Medicina Veterinaria (folleto de dos columnas con celdas desalineadas y prerrequisitos escritos con «/» y «,» sin aclarar si son «y» u «o») y UNPHU · Ingeniería Agronómica (el PDF repite la etiqueta «Semestre 10» en dos tablas y los períodos no cuadran con los totales). Hace falta una persona que los transcriba o confirme la notación.
      - [ ] **Faltan:** pénsum de UTESA, UASD (y PUCMM), requisitos de graduación y fórmula del promedio/índice. Se cargan con la lista pegada o con `cargar-pensum.mjs`; el OCR de PDF es la fase 4.
      - [ ] **Versión de los pénsums de UNPHU:** los PDF sin sufijo (Industrial, Gestión Aeronáutica, Psicología Organizacional y las dos de Educación/Física) se cargaron como versión `2024`, el resto como `2024-1` (viene en el nombre del archivo). Confirmar con la universidad.
      - [x] **Confirmar las reglas de UCATECI** y las de las demás (0232, 23 dic 2026); la fase 3 las aplicará con `calcularIndice`.
      - [x] **Permisos propios (migración `0096`):** `catalogo.leer` y `catalogo.escribir` (admin y super_admin), en lugar de `academico.*`, que de fábrica también tienen docentes y estudiantes. La entrada «Universidades» del menú cuelga de `catalogo.leer`, así que aparece en `/configuracion/visibilidad` (se oculta o bloquea por rol, y el bloqueo alcanza a las rutas hijas) y en `/configuracion/permisos` (excepciones por persona).
      - [x] **Reglas de calificación por universidad** (`universidad.puntos_por_letra`, `letra_minima_aprobar`, `retirada_cuenta_en_divisor`, `redondeo_indice`, `reglas_confirmadas`) y `src/lib/indice-academico.ts` con 6 pruebas. La `R` es retirada. Para UCATECI el índice del reporte de validación (3,56) solo se reproduce contando los 3 créditos de la retirada en el divisor y truncando a 2 decimales (746/209 = 3,569): es una **deducción**, por eso `reglas_confirmadas` queda en falso hasta que el usuario las confirme con el reglamento.
      - [x] **Documentos de prueba de la base de conocimiento** (17, uno o más por agente, más casos de borde: vencido, inactivo, sin verificar, compartido): `db/datos/conocimiento-prueba.mjs`, `scripts/sembrar-conocimiento-prueba.mjs` y guía de preguntas en `docs/estado/pruebas-conocimiento.md`. Se borran con `--borrar`.
      - [x] **Logos de universidades (migración `0097`):** se suben al crear o editar una universidad (PNG, JPG o WebP, hasta 1 MB, validados por su firma real; SVG excluido) al bucket público `avatares`, carpeta `universidades/`. Sin logo se muestran las siglas. Aparecen en la lista, la universidad, la carrera y, vinculado a cada estudiante, en la portada y la pestaña Universidad de su expediente. **Logos cargados** de UCATECI, UNPHU, UTESA, UASD y PUCMM (esta última se creó porque ya figura en dos expedientes) con `scripts/cargar-logos-universidades.ts`; origen y licencias en `db/datos/logos/ORIGEN.md` (UNPHU y UASD vienen de Wikimedia Commons, CC BY-SA 4.0, porque sus sitios bloquean la descarga automática). Conviene reemplazarlos por los oficiales si se publican fuera del portal.
      - [x] **Carga del pénsum desde archivo** `.csv`/`.txt` (p. ej. Excel con «;») además de pegar la lista.
      - [x] **Corrección:** `/configuracion/conocimiento` no cargaba al haber documentos: la consulta devolvía `agentes` vacío (`array_agg(agentes)[1]` es NULL en Postgres) y la página recorría `null`. Corregido con subconsulta.
      - [x] **Universidad, carrera y pénsum del expediente como desplegables (alta y edición):** reemplazan los campos de texto libre «Universidad» y «Programa». El servidor valida la cadena (carrera de esa universidad, pénsum de esa carrera, universidad activa) y sigue escribiendo el texto espejo `universidad`/`programa` para listados y topes de créditos. Sin catálogo elegido se conserva el texto antiguo, que la pestaña Universidad marca como «sin vincular al catálogo». Flujo completo: universidad (catálogo) → expediente → cuenta (perfil) → pénsum.
      - [x] **PUCMM retirada del catálogo** (no forma parte del programa; la había creado yo por error). **Pendiente de decidir por el usuario:** Mariela Vargas y Yaritza Polanco conservan el texto «PUCMM» en su expediente y salen como sin vincular.
      - [x] **Archivos académicos (migración `0098`, bucket privado):** el «gradua» (validación de asignaturas) y el récord de notas se suben al expediente (pestaña Pénsum), y el PDF oficial de cada pénsum en su carrera. Solo PDF ≤ 10 MB (firma real), descarga con enlace firmado y bitácora por `/api/archivos-academicos/[id]`; se borran con el expediente. **Leerlos con OCR + pantalla de revisión (fase 4) sigue pendiente.**
      - [x] **Revisión del expediente completo (probada en navegador real con Playwright):**
        - **Guardado que vaciaba campos:** React 19 reinicia el formulario tras una acción y dejaba el pénsum en blanco; el envío de la edición ahora usa `onSubmit` + transición (no pierde lo escrito ni si falla).
        - **Datos que no llegaban al formulario:** las columnas de catálogo y la matrícula estaban en la consulta equivocada (la lista) y la edición los mostraba vacíos.
        - **Texto faltante `records.portada`** en el navegador: la página no entregaba los mensajes `records`/`catalog` a sus componentes cliente; ahora un solo proveedor para toda la ficha.
        - **Campos repetidos:** universidad/carrera/«dónde estudia» estaban en la portada, Información, dos veces en Universidad, Pénsum y Editar; ingreso/grupo/tiempo en Información y Graduación. Ahora Información = persona e ingreso; Universidad = catálogo (+ recinto); Pénsum = avance y archivos; Graduación = estado y fecha. «Dónde estudia» pasó a llamarse «Recinto o sede».
        - **Siglas con logo** en tarjetas, lista y portada; filtro y búsqueda por siglas del catálogo.
        - **Acciones rápidas** bajo la portada: editar, subir el gradua, pénsum de su carrera, patrocinador, cartas y servicios del mes (cada una solo si hay a dónde llevar y se tiene permiso).
      - [x] **Gradua leído y pénsum nativo (migraciones `0099`–`0101`, probado en navegador real):** subir el gradua (UCATECI) lo lee, lo valida (universidad, matrícula, versión, nombre) y reconstruye al estudiante en el formato nativo `resultado_materia`; el pénsum deja de decir «pendiente» donde corresponde (206 de 237 créditos, índice 3,56 igual al reporte, electiva en su cupo, retirada marcada). Récord por cuatrimestre con filtros y «solo con problemas»; registro de calificaciones por cuatrimestre (todo o nada, validado contra el pénsum y las letras de la universidad); alertas derivadas (índice bajo el mínimo, reprobadas, retiradas sin volver a cursar); quitar un resultado cargado a mano. UCATECI pasó a «reglas verificadas».
      - [x] **Un solo índice y un solo umbral:** lista, tarjetas, filtro «en riesgo», récord, portal del estudiante y Elly usan el índice nativo con respaldo al historial, y el umbral es `becas.indice_minimo` (antes 2,00 fijo en código y 3,00 en el reglamento). Hallazgos de la auditoría: la base impide ahora carrera de otra universidad o pénsum de otra carrera (trigger), seis textos de universidad normalizados, Elly conoce carrera/avance y las pantallas nuevas.
      - [ ] **Falta para «solo se suben las calificaciones»:** el listado de notas del cuatrimestre (PDF o Excel) para leerlo automáticamente: hace falta una muestra. Mientras tanto se pegan en el formulario del expediente.
      - [ ] **Falta:** gradua de UNPHU, UTESA y UASD (cada una imprime el suyo; hoy dicen «todavía no sabemos leer el gradua de X»), pénsum desde PDF con vista previa, y el tope de créditos por universidad aún vive en parámetros fijos y no en la universidad.
      - [ ] **Voz de Elly:** las cuatro voces de Piper en español están descargadas y con licencia revisada (Claude Apache-2.0, davefx CC0, sharvard CC BY 3.0, daniela CC BY-SA 4.0), pero Piper no sintetiza en este Mac (ruta de datos del fonemizador mal empaquetada en la versión instalada). Sin muestras todavía.
      - [ ] Confirmar el régimen real de cada universidad (se sembró «cuatrimestre» en las cuatro).
      - [ ] Ver en pantalla `/academico/universidades` y la pestaña Universidad/Pénsum (no probado en navegador).

- [x] **Gráficos en Servicios mensuales, Prematrícula 360 y Reuniones + fixes en Patrocinadores (24 nov 2026):**
      - **Servicios mensuales (`/servicios-mensuales`):** anillo de balance de cumplimiento y barras por requisito (`graficas-servicios.tsx`, `servicios-mensuales/page.tsx`).
      - **Prematrícula 360 (`/academico/prematricula`):** anillo del catálogo 360 por estado y barras de inscritos por clase (`administracion.tsx`).
      - **Reuniones (`/reuniones`):** anillo por modalidad y barras por tipo de reunión (`hub-reuniones.tsx`).
      - **Patrocinadores (`/patrocinadores`, `/patrocinadores/becas`, `/patrocinadores/[id]`):** clave faltante `sponsors.state.pausado` en `messages/{es,en}.json` y reemplazo de `<Button asChild><Link /></Button>` por `<Link className={variantesBoton(...)}>`.

- [x] **Gráficos interactivos en Períodos y Programas de Academia + fix `Slot` en Bandeja (24 nov 2026):**
      - **Períodos (`/academico/periodos`):** anillo por estado, barras de matrículas por período (top 6) y chips de filtro por estado (`gestion-periodos.tsx`).
      - **Programas de Academia (`/academias/programas`):** anillo por tipo y barras de participantes por programa (top 6) (`gestion-programas.tsx`).
      - **Bandeja (`/bandeja`):** sustitución de `<Button asChild><Link /></Button>` por `<Link className={variantesBoton(...)}>` en `bandeja/page.tsx` para evitar el error de `Slot` en React 19 RSC.

- [x] **Gráficos interactivos y filtros en Personal, Solicitudes, Rendiciones, Patrocinadores/Becas y Clases 360 (23 nov 2026):**
      - **Personal (`/administrativo/personal`):** anillo de estado de cuentas y barras de reparto por rol (`graficas-personal.tsx`, `personal/page.tsx`).
      - **Solicitudes (`/administrativo/solicitudes`):** anillo de resumen de bandeja y barras de solicitudes por tipo (`graficas-solicitudes.tsx`, `solicitudes/page.tsx`).
      - **Rendiciones (`/administrativo/rendiciones`):** anillo por estado y barras de monto total DOP por estado (`lista-rendiciones.tsx`).
      - **Patrocinadores y Becas (`/patrocinadores`, `/patrocinadores/becas`):** anillo por tipo y barras de becados por patrocinador (`gestion-patrocinadores.tsx`); anillo de cobertura y chips de filtro por patrocinio (`gestion-becas.tsx`).
      - **Clases de 360 (`/academico/clases-360`):** barras de inscritos por clase y anillo de entregas por revisar vs calificadas (`gestion-clases-360.tsx`).
      - **i18n simétrico:** claves nuevas en `messages/{es,en}.json` (`6012` claves verificadas).

- [x] **Área Administrativa y Operaciones — Fases 1–3, gráficos interactivos y referencia técnica (19 nov 2026):**
      - **Documentación (`docs/referencia/area-administrativa.md`):** referencia completa de `/bandeja`, `/administrativo/tareas`, `/administrativo/tareas/hoy`, `/administrativo/proyectos`, `/administrativo/proyectos/[id]`, `/administrativo/proyectos/roles`, `/administrativo/torre-control` (`/equipo`) y módulos ERP (`/personal`, `/solicitudes`, `/rendiciones`, `/inventario`).
      - **Fase 1 (operación diaria):** chips de filtro y completar rápido en `/bandeja` (`tareas-bandeja-interactiva.tsx`, `tareas-bandeja.tsx`); búsqueda, filtros por proyecto/prioridad/vencidas y resaltado drag-over en `/administrativo/tareas` (`tablero-tareas.tsx`); métricas vivas y filtro por programa asignado al rol en `/administrativo/tareas/hoy` (`vista-hoy.tsx`).
      - **Fase 2 (proyectos y torre de control):** KPIs globales, búsqueda y filtros por estado en `/administrativo/proyectos` (`gestion-proyectos.tsx`); búsqueda y filtro de prioridad en `/administrativo/torre-control` (`torre-tareas.tsx`); ordenamiento por abiertas/vencidas/horas/nombre en `/administrativo/torre-control/equipo` (`torre-equipo.tsx`).
      - **Fase 3 (roles, personal e inventario):** revalidación de `/administrativo/tareas/hoy` al actualizar `proyecto_rol` (`src/server/colaborador/acciones.ts`), buscador en `matriz-proyectos-roles.tsx`, buscador + filtro por rol en `gestion-cuentas.tsx` y selector de estado en `tabla-activos.tsx`.
      - **Gráficos interactivos (`GraficaAnillo` y `GraficaBarras`):** integrados en `/administrativo/proyectos`, `/administrativo/torre-control/equipo`, `/administrativo/tareas`, `/administrativo/tareas/hoy` y `/administrativo/inventario`.
      - **Gestión Administrativa de Transporte (`/administrativo/transporte`, 22 nov 2026):** nuevo módulo enlazado en `MENU_ADMINISTRACION` bajo permiso `transporte.gestionar` (`src/lib/nav.ts`, `src/app/[locale]/(portal)/administrativo/transporte/page.tsx`, `src/components/transporte/panel-admin-transporte.tsx`, `obtenerResumenAdminTransporte`, `alternarHorarioTransporte`) con mapa en vivo TIMOB, KPIs diarios, listado de pasajeros por turno, activación/pausa de horarios oficiales y bitácora de incidencias. Documentado en `docs/referencia/area-administrativa.md`.

- [x] **Dashboard gráfico e interactivo del Portal Docente (19 nov 2026):**
      - **KPIs animados y retiro de accesos rápidos redundantes (`src/components/profesor/dashboard-inicio-docente.tsx`, `portal/profesor/page.tsx`):** `KpisAnimadosDocente` añade conteo animado, barra de progreso y enlaces directos para Clases, Estudiantes, Notas finales y Por revisar; se eliminó la rejilla `<AccesosPortal />` del inicio docente.
      - **Gráficos y calendario interactivo (`src/server/profesor/consultas.ts`, `dashboard-inicio-docente.tsx`):** gráfico de barras comparando inscritos frente a notas finales cerradas por clase (`BarChart`), gráfico de anillo de entregas por revisar vs calificadas (`PieChart`) y calendario mensual interactivo (`agendaDocente` con reuniones, vencimientos de tareas y eventos).

- [x] **Videollamadas embebidas en Reuniones, banner de llamadas activas y buzón Moodle ampliado (19 nov 2026):**
      - **Salas de videollamada integradas en la web (`src/lib/reuniones-sala.ts`, `src/components/reuniones/sala-llamada-embebida.tsx`, `hub-reuniones.tsx`, `reuniones/page.tsx`):** al agendar reuniones `virtual` o `hibrida` sin enlace manual se genera automáticamente una sala de Jitsi Meet (en `meet.jit.si`, con prefijo propio); nueva acción `cambiarEstadoLlamadaAction` (`src/server/reuniones/acciones.ts`) para iniciar (`en_curso`, con notificación a convocados) o finalizar (`realizada`) la llamada, y visor embebido en `/reuniones` con deep-link `?sala=<id>`, pantalla expandible y respaldo en pestaña externa para enlaces de Google Meet/Zoom.
      - **Banner «Llamadas activas ahora» (`src/server/reuniones/consultas.ts`, `src/components/reuniones/banner-llamadas-activas.tsx`, `portal/estudiante/page.tsx`, `portal/profesor/page.tsx`):** `reunionesActivasParaUsuario` muestra en el inicio de estudiantes y docentes las reuniones en curso en las que participan, con entrada en 1 clic a la sala en vivo.
      - **Buzón de entregas Moodle ampliado (`src/components/estudiante/boton-buzon-moodle.tsx`, `buzon-tarea-moodle.tsx`):** ampliación del modal a `w-[95vw] sm:max-w-4xl max-h-[92vh]` y ajuste `flex-wrap`/`break-words` para evitar cortes en títulos, badges y nombres de archivo.
      - **Documentación del Portal del Estudiante (`docs/referencia/portal-estudiante.md`):** referencia completa de arquitectura, rutas, capa servidor, componentes y reglas académicas del área estudiantil.

- [x] **Dashboard gráfico e interactivo del Portal del Estudiante y semáforo de Condición (19 nov 2026):**
      - **Etiqueta «Inicio» (`messages/{es,en}.json`):** sustitución de «Mi portal» por «Inicio» / «Home» en `nav.studentPortal` y `studentPortal.eyebrow`.
      - **Inicio interactivo y KPIs animados (`src/components/estudiante/dashboard-inicio-estudiante.tsx`, `src/server/estudiantes/portal.ts`, `portal/estudiante/page.tsx`):**
        - `KpisAnimadosEstudiante`: conteo animado progresivo, barra de progreso y enlaces directos para *Promedio*, *Índice*, *Aprobadas* y *Créditos*.
        - `DashboardGraficoEstudiante`: gráfico semanal de tareas (`recharts` `BarChart` con pendientes, entregadas y vencidas) y calendario mensual interactivo (reuniones de `reunionesEstudiante`, tareas, anuncios/foros y eventos próximos integrados, eliminando el bloque duplicado de próximos eventos del final de la página).
      - **Secciones interactivas en el inicio (`src/components/estudiante/dashboard-secciones-estudiante.tsx`):** dona de distribución de créditos en *Materias en curso*, gráfico de barras con progreso en *Mis calificaciones*, y barra de distribución + filtros por estado en *Mis solicitudes*.
      - **Semáforo verde/naranja/rojo en Condición en la Fundación (`src/lib/paleta.ts`, `src/components/estudiante/condicion-fundacion.tsx`):** incorporación de `advertencia` (`#D97706`) en `SEMAFORO` / `INSIGNIA_SEMAFORO` con indicador global (`Al día`, `En observación`, `En riesgo`) y badges por mes.
      - **Gráficos dinámicos en todos los módulos académicos del estudiante (`src/components/estudiante/graficos-modulos-estudiante.tsx`, `calificaciones/page.tsx`, `aula-virtual/page.tsx`, `global-360/page.tsx`, `prematricula/page.tsx`):** evolución histórica de promedio (`AreaChart`), resumen de entregas en Aula Virtual (`PieChart`), avance y asistencia en Global Effect 360 (`PieChart` + `BarChart`), y carga de créditos en Prematrícula (`BarChart`).
      - **Calendario mensual completo del estudiante (`src/components/estudiante/calendario-mensual-estudiante.tsx`, `portal/estudiante/calendario/page.tsx`):** sustitución de la agenda en lista por una rejilla mensual interactiva de 7 columnas (Lu–Do) con navegación libre entre meses (`?mes=YYYY-MM`), botón «Hoy», filtros por origen (clases, tareas, reuniones, eventos y trámites) y panel animado de detalle diario.

- [x] **Cierre de Portal del Estudiante/Académico, Dependencias Gantt, Modularización de Transporte y Limpieza UI — Gabriela (18 nov 2026):**
      - **Tope de créditos por pauta universitaria (`src/lib/reglas-academicas.ts`, `src/lib/parametros.ts`, `src/server/estudiantes/acciones-matricula.ts`, `elegir-materias.tsx`, `portal/estudiante/prematricula/page.tsx`):** nuevas funciones `detectarUniversidadConvenio` y `topeCreditosDeUniversidad` que aplican el tope de créditos por período según la universidad del estudiante (`UCATECI`: 24 cr., `UNPHU`: 22 cr., `UASD`: 20 cr., `UTESA`: 24 cr., general: 24 cr.), respaldadas por parámetros institucionales editables en `/configuracion/parametros` (`becas.creditos_maximos_ucateci`, `becas.creditos_maximos_unphu`, `becas.creditos_maximos_uasd`, `becas.creditos_maximos_utesa`, `becas.creditos_maximos_cuatrimestre`). Validación atómica en el `INSERT` de `inscribirseEnMateria` (estado `tope_creditos`) y visualización en barra resumen (`X / Y créditos · Pauta <Universidad>`).
      - **Nota mínima de aprobación parametrizada en Global Effect 360 (`src/lib/notas.ts`, `academico/clases-360/page.tsx`, `gestion-clases-360.tsx`, `fila-inscrito-360.tsx`, `src/server/ia/{estudiante,reglamento}.ts`):** conexión del parámetro institucional `becas.nota_minima_360` (por defecto `70`) en la sugerencia de aprobación/reprobación docente y en el contexto del asistente estudiantil.
      - **Protección en servidor del mínimo de 2 clases en retiros (`src/server/estudiantes/acciones-matricula.ts`, `src/server/global360/acciones.ts`, `elegir-materias.tsx`, `acciones-materia.tsx`):** `quitarseDeMateria` y `retirarPrematricula` bloquean en SQL con estado `minimo_clases` cualquier retiro que deje a un estudiante universitario por debajo de 2 clases activas una vez alcanzado el mínimo o iniciado el período académico.
      - **Filtros combinados por materia y estado en Aula Virtual (`portal/estudiante/aula-virtual/page.tsx`):** nuevo filtro por materia (`?materia=`) combinable en la URL con el filtro por estado (`?estado=pendiente|entregado|calificado|vencida`), actualizando KPIs, tareas evaluables y recursos/anuncios.
      - **Retiro de `standby_tecnico` del embudo activo (`db/migrations/0086_retirar_standby_tecnico.sql`, `src/lib/expedientes.ts`, `formulario-solicitud.tsx`, `src/server/{dashboard,expedientes,reuniones,solicitudes}/*`):** se retira `standby_tecnico` de `ESTADOS_ESTUDIANTE` y de las consultas del embudo activo (conservando compatibilidad visual en `ESTADO_VISUAL`), y la migración `0086` pasa cualquier registro histórico en `standby_tecnico` a `postulado`.
      - **Dependencias (`tarea_dependencia`) dibujadas en Línea de Tiempo Gantt (`src/lib/linea-tiempo.ts`, `src/server/calendario/gantt.ts`, `calendario/gantt/page.tsx`, `administrativo/proyectos/[id]/page.tsx`, `linea-tiempo.tsx`):** conectores curvos en SVG entre el fin de la tarea predecesora y el inicio de la dependiente, insignia de dependencias en la columna fija y lista interactiva «Depende de» en el panel de detalle.
      - **Modularización de la cabina del chofer (`src/components/transporte/{panel-chofer,cabecera-chofer,pasajeros-chofer,dialogo-incidencia-chofer}.tsx`):** separación de `panel-chofer.tsx` en 3 subcomponentes dedicados (cabecera de mando táctil, lista/alta asistida de pasajeros y diálogo de incidencia).
      - **Mapa en vivo de transporte estilo TIMOB con circuito universitario (`db/migrations/0087_transporte_circuito_universidades_timob.sql`, `src/components/transporte/cinematica-timob.ts`, `src/components/transporte/mapa-transporte-cliente.tsx`, `src/components/mapa/marcadores.ts`):** sustitución de las teselas CARTO (que mostraban marca de agua `API KEY REQUIRED`) por cartografía libre de OpenStreetMap; actualización de las paradas oficiales del circuito para conectar el **Edificio Fundación Global Effect** (`Av. Pedro A. Rivera #325`) con las 4 universidades del convenio (**UNPHU — Recinto La Vega**, **UASD — Centro La Vega**, **UCATECI — Campus Universitario** y **UTESA — Recinto / Conexión Universitaria**); trazado vial OSRM real de 162 vértices con doble polilínea e insignia `GE-360`; motor cinemático de telemetría en vivo cada 1 segundo con cálculo de rumbo geodésico y relojes de ETA por parada; píldoras de enfoque rápido por universidad/sede, botón «Seguir Guagua», botón «Mi Ubicación» y expansión de mapa.
      - **Isotipo/logo no cliqueable en barras de navegación (`src/components/layout/sidebar.tsx`, `src/components/layout/topbar.tsx`):** el logo en la barra lateral y el isotipo que aparece en la barra superior al colapsar el menú lateral pasaron a contenedores estáticos (`pointer-events-none select-none`) sin redirección ni acción en ningún portal.
      - **Persistencia de foto de perfil y sincronización con expediente estudiantil (`src/components/perfil/formulario-perfil.tsx`, `src/server/perfil/acciones.ts`, `src/lib/supabase/almacen.ts`, `src/server/estudiantes/portal.ts`):** normalización automática en cliente mediante `<canvas>` (`360×360` JPEG, ~30–50 KB) retenida en estado de React (`archivoFoto` + `foto_data_url`) para impedir que el reinicio automático de `<form>` en React 19 vacíe el `<input type="file">`; bust de caché (`?v=<timestamp>`) en el bucket `avatares` con respaldo en base de datos, sincronización de `estudiante.foto_url` y `router.refresh()` inmediato al guardar.
      - **Pulido integral del Portal Docente y simetría entre Clases 360 y Materias Asignadas (`db/migrations/0088_inscripcion_nota_final.sql`, `portal/profesor/page.tsx`, `academico/clases-360/page.tsx`, `src/components/profesor/gestion-materias-docente.tsx`, `src/server/profesor/{consultas,acciones}.ts`, `src/server/moodle/acciones.ts`, `src/server/estudiantes/portal.ts`):**
        - En `/portal/profesor`, los enlaces «Revisar» de la tarjeta de entregas pendientes ahora dirigen con deep-link exacto a `/portal/profesor/materias?materia=<id>&accion=publicaciones#materia-<id>` o `/academico/clases-360?clase=<id>&accion=publicaciones#clase-<id>` según el origen de la tarea; el KPI «Notas puestas» suma calificaciones finales tanto de Clases 360 como de Materias Asignadas; y cada materia asignada muestra botón «Publicaciones (N)», conteo de calificados y promedio.
        - En `/portal/profesor/materias` (`GestionMateriasDocente`), se añadió la tarjeta superior **«Por revisar»** exclusiva para entregas pendientes de materias asignadas (separándolas de las entregas de 360 en `/academico/clases-360`); el formulario de publicación de tareas incorpora enlace de recurso (`archivo_url`), rúbrica/instrucciones, formatos permitidos, límite en MB y entregas tardías; la lista de publicaciones muestra peso, puntaje máximo, enlace al recurso y auto-despliega entregas pendientes; y cada alumno inscrito (`inscritosDeMateria` / `FilaInscritoMateria`) calcula su **cumplimiento (`entregadas/tareas`)**, **nota propuesta (`calcularNotaFinal`)** con botón «Usar propuesta» y sugerencia automática de `Aprobada` / `Reprobada`.
        - En `notasDelEstudiante` (`src/server/estudiantes/portal.ts`), las materias cuya nota final cierra el docente en `inscripcion` (`estado IN ('aprobada', 'reprobada')`) se integran automáticamente con `historial_calificacion` sin duplicados para que el estudiante vea su calificación e índice al instante en `/portal/estudiante/calificaciones`.
      - **Limpieza de tokens, adopción de `Dato`/`FilaDatos` y retiro de componentes huérfanos:** sustitución de colores hexadecimales sueltos por tokens de marca en `event-manager.tsx`, `tarjeta-solicitud.tsx` y `formulario-perfil.tsx`; uso de `Dato`/`FilaDatos` en `matricula-cuatrimestral-360.tsx`, `elegir-materias.tsx`, `aula-tarjeta.tsx`, `tarjeta-solicitud.tsx` y `gestion-materias-docente.tsx`; eliminación de archivos sin uso (`en-construccion.tsx`, `evaluador-entregas-moodle.tsx`, `entregar-tarea.tsx`, `acciones-aula.ts`).
      - **Áreas reservadas para Dauris (NO tocadas en este bloque para evitar conflictos de merge):**
        - **Habitudes** (`/habitudes`, `src/server/habitudes/*`, `src/components/habitudes/*`).
        - **Contabilidad** (`/contabilidad/*`, `src/server/contabilidad/*`, `src/components/contabilidad/*`: conciliación bancaria uno a varios, validación tasa Cat. 3 DGII 15 %, semilla contable con asientos reales y recorrido en navegador de Observaciones #1).
        - **OCR e IA contable** (`src/server/ia/ocr.ts`, `/contabilidad/mi-dia`: flujo cotización → solicitud → OC, borradores 606/607/608/609 y clave `ANTHROPIC_API_KEY`).
        - **Expedientes** (`/expedientes/*`, `src/server/expedientes/*`, `src/components/expedientes/*`: unificación de `envio_correo_patrocinador`, filas dinámicas de hermanos en `familiar` y carga de fotos de demostración).

- [x] **Mínimo de 2 clases obligatorias para universitarios y gestión docente de todas las materias asignadas (17 nov 2026):**
      - **Regla cuatrimestral para universitarios (`src/lib/reglas-academicas.ts`, `src/server/estudiantes/portal.ts`, `aviso-minimo-cuatrimestral.tsx`):** `esEstudianteUniversitario` identifica a los estudiantes con institución universitaria registrada (`estudiante.universidad`) y `cumplimientoCuatrimestralEstudiante` evalúa el mínimo obligatorio de 2 clases por cuatrimestre (360 + carrera). Visible en `/portal/estudiante`, `/portal/estudiante/global-360` y `/portal/estudiante/prematricula`; para no universitarios se aclara que la obligatoriedad no aplica.
      - **Asistencia en materias asignadas (`db/migrations/0085_asistencia_materias.sql`, `src/server/profesor/asistencia.ts`, `src/server/profesor/acciones-asistencia.ts`):** nuevas tablas `sesion_materia` y `asistencia_materia` con trigger de integridad `tg_integridad_asistencia_materia` y acciones `guardarSesionMateria`, `borrarSesionMateria` y `marcarAsistenciaMateria` (validado por `profesor_usuario_id` o `academico.escribir`).
      - **Gestión de materias asignadas en el Portal Docente (`src/server/profesor/{consultas,acciones}.ts`, `src/components/profesor/gestion-materias-docente.tsx`, `portal/profesor/materias/page.tsx`, `portal/profesor/page.tsx`, `src/lib/nav.ts`):** el profesor puede ver todas las materias que administración le asigne (con enlace directo en la barra lateral `nav.assignedSubjects`), consultar inscritos con porcentaje de asistencia, avance de entregas y nota propuesta (`calcularNotaFinal` + botón «Usar propuesta»), pasar lista, asignar tareas/exámenes/materiales/anuncios (`publicarTareaMateria`, incluyendo enlace de recurso y rúbrica), eliminar publicaciones, calificar entregas (`calificarEntregaMoodleAction`) y cerrar la nota final (`calificarInscripcionMateria`). `cifrasDocente` unifica estudiantes de 360 y de materias asignadas, «Entregas por revisar» enlaza contextualmente a `clases-360` o `portal/profesor/materias`, y Clases 360 incluye botón directo «Asignar tarea» en `/portal/profesor`.
      - **Asistencia de materias visibles para el estudiante (`src/server/profesor/asistencia.ts`, `portal/estudiante/prematricula/page.tsx`):** `asistenciaMateriasDelEstudiante` muestra al estudiante su porcentaje de asistencia de `asistencia_materia` dentro de Prematrícula / Mis materias.
      - **Pruebas unitarias e i18n (`scripts/probar-academico-360.mjs`, `messages/{es,en}.json`):** 10/10 pruebas unitarias aprobadas y claves simétricas en español e inglés.

- [x] **Internacionalización de códigos de calificación Moodle y vistas contables de Activos Fijos e Inventario (16 nov 2026):**
      - **Códigos i18n en `calificarEntregaMoodleAction` (`src/server/moodle/acciones.ts`, `messages/{es,en}.json`):** sustitución de cadenas literales en español por códigos en `moodle.gradeResult.*`.
      - **Vistas de Activos Fijos e Inventario Contable (`vista-activos-fijos.tsx`, `vista-inventario.tsx`, `messages/{es,en}.json`):** localización de KPIs, cabeceras de tablas y etiquetas de estado bajo `contab.activosFijos` y `contab.inventarioContable`.
- [x] **Vivienda en mapa de transporte, trigger diferido de cotización en compra e i18n en acciones de Reuniones (16 nov 2026):**
      - **Marcador de vivienda del estudiante en el mapa (`src/server/transporte/consultas.ts`, `mapa-transporte-cliente.tsx`, `portal/estudiante/transporte/page.tsx`):** nueva consulta `viviendaEstudiante` que lee `latitud`/`longitud` de `perfil_vivienda` y dibuja el marcador «Mi vivienda» en el mapa de transporte en vivo.
      - **Trigger diferido que exige adjunto en `compra` (`db/migrations/0084_compra_con_adjunto.sql`):** `CONSTRAINT TRIGGER tg_solicitud_compra_con_adjunto` (`DEFERRABLE INITIALLY DEFERRED`) que verifica al hacer `COMMIT` que toda solicitud con `tipo = 'compra'` tenga su cotización en `solicitud_adjunto`.
      - **Internacionalización de mensajes en Reuniones (`src/server/reuniones/acciones.ts`, `hub-reuniones.tsx`, `messages/{es,en}.json`):** sustitución de literales en español por códigos (`reuniones.feedback.*`) traducidos simétricamente en `es.json` y `en.json`.
- [x] **Reemplazo de cotización en Compras, filtro por período en Gantt, permisos en Habitudes y enlace en Mi día (16 nov 2026):**
      - **Reemplazar cotización en `compra` (`src/server/solicitudes/acciones.ts`, `tarjeta-solicitud.tsx`, `messages/{es,en}.json`):** nueva acción `reemplazarCotizacionCompra` que permite al solicitante sustituir el archivo de cotización mientras la solicitud está en `enviada` o `en_revision`, borrando el archivo anterior del bucket privado y auditando el cambio.
      - **Filtro por período en tareas del Gantt (`src/server/calendario/gantt.ts`, `calendario/gantt/page.tsx`):** `familiaTareas` recibe `periodoId` en modo «Por período» y filtra `coalesce(a.periodo_id, mu.periodo_id) = $3`.
      - **Facilitadores de Habitudes por permiso efectivo (`src/server/habitudes/consultas.ts`):** `monitoreoProfesoresHabitudes` y `listarDocentesYEstudiantesParaAsignacion` consultan el permiso efectivo `habitudes.evidencias.subir` (`rol_permiso` + `usuario_permiso`) en lugar de nombres de rol fijos.
      - **Enlace de órdenes pendientes en «Mi día» (`contabilidad/mi-dia/page.tsx`):** apunta a `/administrativo/solicitudes` en lugar de la ruta retirada del menú `/contabilidad/ordenes-compra`.
- [x] **Blindaje final de base de datos, pruebas unitarias 360, control de frecuencia por IP y tokens de marca (16 nov 2026):**
      - **Trigger de integridad en `asistencia_360` (`db/migrations/0083_integridad_asistencia_360.sql`):** función `public._fn_integridad_asistencia_360` y trigger `tg_integridad_asistencia_360` (`BEFORE INSERT OR UPDATE`) que impide en PostgreSQL marcar asistencia de una inscripción de 360 ajena a la materia y período de la sesión.
      - **Pruebas unitarias de Académico / Global Effect 360 (`scripts/probar-academico-360.mjs`, `package.json`):** suite con `node:test` (`npm run test:academico`) que verifica `esDiaValido`, `aDia`, `validarPeriodo` (`src/lib/periodos.ts`) y `calcularNotaFinal` (`src/lib/nota-final.ts`: ponderación con escalas distintas, tareas vencidas no entregadas = 0, tareas vencidas entregadas sin revisar excluidas).
      - **Control de frecuencia por IP en Transporte (`src/lib/frecuencia.ts`, `api/transporte/posicion/route.ts`, `src/server/transporte/acciones.ts`):** limitador en memoria por ventana deslizante (`permitirFrecuencia`, `ipDeCabeceras`) aplicado a `/api/transporte/posicion` (60/min por IP → `429`) y a la inscripción pública `inscribirPuntualDiaria` (12 cada 10 min por IP).
      - **Unificación de tokens de marca (`marca-500`/`marca-600`/`marca-700`):** sustitución de `#2096BA`/`#187a99`/`#0a6a8a` escritos a mano en `comida/page.tsx`, `tablero-tareas.tsx` y los módulos contables de `nomina`, `activos-fijos` e `inventario`.
- [ ] **Observaciones #1 de Contabilidad (12 nov 2026)** — en la base y en `main`, falta prueba en navegador:
      - ~~Aplicar `0080` y `0081`~~ — aplicadas en la base real el 12 nov 2026; consultas de libros, asientos, inicio y bancos verificadas contra ella.
      - Probar en navegador: periodo del inicio con flechas; procesar un asiento (ficha y selección en lista); diario con mayores y auxiliares; mayor plegable con rango de cuentas; balanza solo débito y crédito; subir dos veces el mismo .csv (la segunda debe decir «ya estaban»); conciliar, ver en «Conciliadas» y anular.
      - ~~`scripts/probar-contabilidad.mjs` (§ conciliación) todavía prueba la conciliación por lotes de la `0036`: reescribirlo para `extracto_linea`/`conciliacion_partida`.~~ — actualizado el 16 nov 2026 (`l1`–`l3`: deduplicación por clave en `extracto_linea`, unicidad de pareja viva en `conciliacion_partida` y liberación al anular).
      - **Permiso `reuniones.leer` para `chofer` (`0082`, 16 nov 2026):** migración `0082_chofer_reuniones_leer.sql`, `PERMISOS_POR_ROL.chofer` en `src/lib/rbac.ts` y botón «Mis reuniones» en `panel-chofer.tsx`.
      - **Conciliación uno-a-varios y cuentas compensatorias (`0086`, 18 nov 2026):** migración `0086_cuentas_compensatorias_y_conciliacion.sql` aplicada; soporte en `conciliarPartida` para agrupar múltiples líneas contables contra una sola transacción del extracto bancario bajo un mismo `grupo_id` verificando igualdad de sumas; anulación atómica del grupo completo; soporte de checkboxes y barra de sumas en `conciliador.tsx`; columnas `naturaleza` y `es_compensatoria` en `cuenta_contable` para que cuentas como depreciación acumulada (`1.2.09`, `1.2.01.02`) calculen su saldo como acreedoras sin signo negativo espurio en libros y balances; prueba `(l4)` añadida a `probar-contabilidad.mjs`.
      - Módulos fuera del menú de contabilidad (rutas vivas): nómina, impuestos, retenciones, activos fijos, consumibles, calculadoras, centros de costo, órdenes de compra, comprobantes recibidos, terceros, fondos, donaciones, rendición por fondo y `/reportes`. «Mi día» todavía enlaza a órdenes de compra si hay alguna pendiente.
- [x] **Cruce Estudiante ↔ Docente (Pasos 4 y 5): historial/recalificación de entregas por tarea y conexión de Reuniones y Tutorías (12 nov 2026):**
      - **Inspección y recalificación de todas las entregas (`src/server/profesor/consultas.ts`, `academico/clases-360/page.tsx`, `gestion-clases-360.tsx`):** nueva consulta `entregasDeClases360` que trae tanto entregas pendientes como ya calificadas, con firma de enlaces del bucket privado (`enlaceDeDocumento`); `ListaAsignacionesClase360` permite desplegar las entregas de cualquier tarea o examen publicado para consultar archivos, textos y recalificar o ajustar retroalimentación; soporte de deep-link `?clase=<id>&accion=publicaciones`.
      - **Conexión de Reuniones y Tutorías en ambos portales y privacidad estudiantil (`portal/profesor/page.tsx`, `portal/estudiante/page.tsx`, `reuniones/consultas.ts`, `reuniones/page.tsx`, `messages/{es,en}.json`):** accesos rápidos a `/reuniones` en el portal docente y en el portal estudiantil cuando el usuario tiene `reuniones.leer`; botón directo a «Publicaciones» desde cada clase en `/portal/profesor`; `listarCandidatosParticipantes` filtra por `usuario_id` cuando el rol es `estudiante` para no exponer los nombres y correos de los demás becados.
- [x] **Cruce Estudiante ↔ Docente (Paso 3): publicación de materiales/anuncios y listado/eliminación de publicaciones por clase (12 nov 2026):**
      - **Publicación completa (`src/server/profesor/acciones.ts`, `gestion-clases-360.tsx`):** `publicarTarea` y `FormularioTarea` admiten los 4 tipos de `tipo_asignacion` (`tarea`, `examen`, `material`, `anuncio`) y enlace de recurso opcional (`archivo_url`), alimentando la sección de Recursos y Anuncios del Aula Virtual estudiantil.
      - **Gestión de publicaciones por clase (`src/server/profesor/consultas.ts`, `acciones.ts`, `academico/clases-360/page.tsx`, `gestion-clases-360.tsx`):** nueva consulta `asignacionesDeClases360`, acción `borrarAsignacion360` (validada en SQL por `docente_id` y auditada en `audit_log`) y vista desplegable `ListaAsignacionesClase360` en cada clase con conteo de entregas, metadatos y eliminación.
      - **i18n (`messages/es.json`, `messages/en.json`):** 7 nuevas claves simétricas en `academic.classes360`.
- [x] **Cruce Estudiante ↔ Docente (Paso 2): notificaciones bidireccionales en la campana (12 nov 2026):**
      - **Lado docente (`src/server/profesor/acciones.ts`, `src/server/moodle/acciones.ts`):** `publicarTarea` notifica en `notificacion` a todos los estudiantes con cuenta activa inscritos en esa clase y período (`/portal/estudiante/aula-virtual`); `revisarEntrega` y `calificarEntregaMoodleAction` avisan al estudiante cuando recibe calificación o retroalimentación de su entrega; `calificarInscripcion360` avisa al estudiante al cerrarse su nota final de Global Effect 360 (`/portal/estudiante/calificaciones`).
      - **Lado estudiante (`src/server/moodle/acciones.ts`):** `entregarTareaMoodleAction` inserta dentro de la misma transacción el aviso para el docente responsable (`docente_id` / `profesor_usuario_id` / `creada_por_id`) con enlace directo a `/academico/clases-360`.
- [x] **Cruce Estudiante ↔ Docente (Paso 1): asistencia autónoma en 360 y descarga/respuesta en Buzón Moodle (12 nov 2026):**
      - **Asistencia 360 (`src/server/profesor/acciones-asistencia.ts`, `academico/clases-360/page.tsx`):** `guardarSesion360` y `borrarSesion360` admiten ahora `docencia.impartir` además de `academico.escribir`, restringido en SQL a las clases donde `materia_360.docente_id = usuario.id`. El docente ya puede programar, editar y eliminar sesiones de asistencia de sus propias clases sin depender de que coordinación pre-cree la fecha.
      - **Buzón Moodle del estudiante (`src/lib/moodle.ts`, `src/server/estudiantes/aula.ts`, `aula-virtual/page.tsx`, `boton-buzon-moodle.tsx`, `buzon-tarea-moodle.tsx`):** `asignacionesDelEstudiante` expone `entrega_archivo_url`, `entrega_texto_respuesta`, `revisada_por_nombre` y `revisada_en`; `aula-virtual/page.tsx` entrega el namespace `moodle` al cliente y firma en servidor los enlaces del bucket privado (`enlaceDeDocumento`); el buzón muestra y precarga la respuesta escrita del estudiante y permite descargar el archivo entregado.
- [x] **Lista de expedientes: filtros y vistas con foto (9 nov 2026):** chips de estado; universidad, situación (en prueba académica, sin notas, activos sin cuenta, sin foto) y orden (nombre, índice, ingreso) en la URL (`lib/filtros-expedientes.ts`). Tarjetas con la foto a todo el ancho y lista en tabla (≥ md) o filas (< md), con foto en ambas. Regla: solo los estudiantes **activos** llevan cuenta del portal (`ESTADO_CON_CUENTA`); `vincularCuenta` rechaza otros estados y la portada solo deja soltar la que haya quedado.
      - Sin foto se ve una silueta con el aviso «Sin foto» (píldora en tarjetas, icono en la esquina en lista, portada y vista rápida). **Falta:** ningún expediente tiene foto todavía; subirlas desde la edición del expediente. No se desvincula sola la cuenta al pasar de activo a suspendido: hoy es manual desde la portada.
- [x] **Formularios Normal / Guiado (9 nov 2026):** pieza común `ui/formulario-guiado.tsx` (selector en cada formulario + preferencia en Mi perfil → Apariencia, guardada en el navegador). Aplicada a ~45 formularios de captura (contabilidad, académico, 360, academias, patrocinadores, operaciones, reuniones, calendario, IA, transporte, expediente, inventario, rendición, solicitudes, Habitudes). El expediente deja las pestañas: guiado = una sección por paso, normal = las seis apiladas, y ahora se envían siempre las seis.
      - **Probar a mano:** guardar un expediente nuevo y uno editado en los dos modos; que «Siguiente» se detenga en un `Select` obligatorio vacío (depende del `<select>` oculto de Radix); el mapa de Vivienda en modo guiado.
      - **Deuda vista y no tocada:** literales en JSX y `bg-[#2096BA]`/`accent-[#2096BA]` sueltos en nómina, activo fijo, inventario contable, tablero de tareas y `inventario/formulario-activo.tsx` (este sin i18n); claves sin uso `records.form.progress/next/previous`.
- [x] **Portada del expediente (9 nov 2026):** tarjeta con la foto del estudiante, estado, universidad, programa, cédula, ingreso y la cuenta del portal vinculada (vincular/cambiar/desvincular con `expedientes.escribir`, acción `vincularCuenta`). La ficha muestra además las materias de la universidad por período con su estado, las clases de Global Effect 360 y las tareas del aula virtual (origen 360/universidad, docente, vencimiento, nota). Estados de entrega movidos a `src/lib/estado-entrega.ts`.
- [x] **Datos de demostración en todos los estados (9 nov 2026):** `npm run db:seed:demo` (esquema público) y `npm run db:seed:demo:contabilidad`. Idempotentes (ids derivados de claves fijas, no borran nada). Una fila por cada valor de estado de: estudiante (los 8), solicitud (7), rendición (5), reunión (5), viaje (5), inscripción 360 (5), tarea (5, para cada uno de los 6 roles operativos), proyecto, inventario, entrega, visita Habitudes, acción de IA, correo, y en contabilidad factura, cuenta por pagar, orden de compra, donación, comprobante recibido, declaración, presupuesto. Más chat, notificaciones por rol, patrocinadores y becas.
      - **Límite:** los documentos contables «aprobados» no traen `asiento_id` (un asiento a mano puede descuadrar el libro o romper la cadena de hash; verificada: 0 eslabones rotos). El recibo «contabilizado» ya lo traía la siembra contable.
      - **Falta:** pagos, nómina y conciliación bancaria en estados intermedios (exigen movimientos y asientos reales: hay que crearlos por la capa servidor, no por SQL); `inscripcion_360` solo cubre el período activo y 2025-III; no hay contraseñas nuevas porque no se crearon cuentas de Auth (los 8 roles ya tenían usuario).
- [x] **Auditoría de flujos entre roles: Habitudes, Transporte, Comida e Inventario (9 nov 2026):**
      - Habitudes: la evidencia de una visita ya se sube al bucket privado (antes el cliente mandaba URLs inventadas) y se firma al leer; nueva acción `auditarVisitaHabitudesAction` (`habitudes.evidencias.auditar`) con botón en la galería y estado «Auditada» visible; galería y Hub leen de las props para reflejar lo recién subido; el recurso ya no se guarda con una URL falsa si falla la subida; fecha de visita en hora RD.
      - Transporte: `listarRutasConParadas` pone primero la ruta con turnos (antes salía la inversa, sin horarios, en el mapa y formularios del estudiante y de la puerta pública); la cabina del chofer muestra los errores de iniciar/finalizar/incidencia/parada y retoma el horario real del viaje abierto; el horario semanal del estudiante ya no descarta días en silencio; la alerta de incidencia llega también a los anotados del día.
      - Comida: apertura, cierre, «hoy» y hora de inscripción en hora de La Vega (`SQL_HORA_RD`); con `CURRENT_TIME` en UTC el comedor abría de 2:00 a 4:30 a. m.
      - Inventario: `buscarActivoPorCodigoAction` exige `inventario.leer`.
- [x] **Inventario: botón de eliminación (`inventario.eliminar`) e internacionalización completa (12 nov 2026):**
      - Botón para eliminar activos (`eliminarActivoAction`) con confirmación y estado de carga en `tabla-activos.tsx` (escritorio y móvil) y en `formulario-activo.tsx` al editar un activo cuando el usuario tiene `inventario.eliminar`.
      - Localización i18n completa (`admin.inventario` y `admin.activoFormulario` en `messages/es.json` y `messages/en.json`, y entrega de `mensajesCliente(["admin"])`) en `tabla-activos.tsx`, `formulario-activo.tsx`, `escanear-qr.tsx`, `etiqueta-qr-imprimible.tsx` y las 5 páginas de `/administrativo/inventario`.
- [x] **Auditoría de flujos entre roles: solicitudes, rendiciones y contabilidad (9 nov 2026):**
      - Solicitudes: `/administrativo/solicitudes` lee `?tipo=`; el alta de expediente admite un candidato nuevo (ficha mínima `postulado` + perfiles vacíos en la misma transacción), y quien no lee expedientes solo nombra candidatos del embudo; los avisos cuentan `usuario_permiso`; dirección no aprueba el segundo nivel de lo que ella misma pasó a dirección; las consultas exigen la persona con permisos de sesión.
      - Contabilidad: «Para hoy» contaba compras en estado `pendiente`, que no existe (siempre 0); `comprobantes-recibidos` entra por `contabilidad.leer` y solo enseña los botones con `contabilidad.registrar` (antes admin/super_admin entraban por rol y el clic los sacaba de la pantalla); el panel enseña el error y refresca.
      - Rendiciones: el comprobante se sube de verdad al bucket privado y se baja por `/api/rendiciones/[id]/comprobante` (antes se guardaba la URL `blob:` del navegador); aviso a quien revisa al enviar y a quien rindió al decidir; transiciones de estado protegidas; quien rinde no revisa lo suyo si hay otro revisor; «Contabilizar» no hacía nada (estado leído antes de fijarse); se pueden revisar las que están `en_revision`; errores visibles; el atajo a contabilidad apuntaba a `/portal/contabilidad/gastos` (no existe).
- [x] **Rendiciones y Expedientes: OCR real de comprobantes fiscales, códigos de error i18n y desvinculación automática de cuenta (16 nov 2026):**
      - **OCR real en Rendiciones (`src/server/ia/ocr.ts`, `src/server/colaborador/acciones.ts`, `formulario-rendicion-gasto.tsx`):** nueva función `leerComprobanteFiscal` (con validación campo por campo y registro en `extraccion_ocr`) y acción `extraerComprobanteOcrAction`; se eliminó el `setTimeout` que rellenaba datos fijos de «Ferretería & Suministros Cibao SRL». Si el entorno no tiene `ANTHROPIC_API_KEY` o el archivo no es legible, adjunta el comprobante sin pisar los campos con datos ficticios.
      - **Mensajes de `enviarRendicionGastoAction` con i18n (`src/server/colaborador/acciones.ts`, `formulario-rendicion-gasto.tsx`, `messages/{es,en}.json`):** sustitución de cadenas literales en español por códigos (`submitErrorCode.*`) traducidos en `es.json` y `en.json`.
      - **Desvinculación automática de cuenta en Expedientes (`src/server/expedientes/acciones.ts`):** `actualizarExpediente` limpia `usuario_id = NULL` cuando el nuevo estado del estudiante no pertenece a `ESTADO_CON_CUENTA` (`!llevaCuenta(estado)`), evitando que un estudiante suspendido o retirado conserve acceso al portal.
- [x] **Solicitudes: filtro por estado para revisores/contabilidad, activación automática en `alta_expediente` y destrabe de dirección única (16 nov 2026):**
      - **Filtro por estado (`/administrativo/solicitudes`, `src/server/solicitudes/consultas.ts`):** nueva consulta `solicitudesRevisionPorEstado` y barra de píldoras en `/administrativo/solicitudes?estado=...` para que contabilidad, administración y dirección puedan filtrar las solicitudes de su área por cualquiera de los 7 estados (`enviada`, `en_revision`, `pendiente_direccion`, `aprobada`, `rechazada`, `completada`, `cancelada`) además de la bandeja «Por atender».
      - **Activación automática en `alta_expediente` (`src/server/solicitudes/acciones.ts`, `consultas.ts`):** al aprobar una solicitud de `alta_expediente`, el estudiante vinculado pasa de su estado en el embudo (`reclutado`, `postulado`, `academia_liderazgo`, `standby_tecnico`) a `activo` dentro de la misma transacción.
      - **Segundo nivel cuando hay un solo director (`src/server/solicitudes/consultas.ts`):** `APROBO_PRIMER_NIVEL` solo bloquea al aprobador del primer nivel si existe al menos otro usuario activo con `solicitudes.direccion` (por rol o excepción personal) distinto del solicitante, evitando que las solicitudes queden atascadas en `pendiente_direccion` cuando hay un único director.

- [x] **Auditoría por rol y asistente con orbe animado (9 nov 2026, migraciones `0073`–`0075`, `0079`):**
      - **Cuentas y permisos:** `chofer` y `dir_habitudes` no tenían usuario en Supabase Auth (el seed no incluía al chofer); `rol_permiso` no daba `ia.usar`, `reuniones.agendar` ni `reuniones.gestionar` a `dir_habitudes`, ni `ia.usar` a `chofer` (`0073`). El asistente solo se muestra con `ia.usar`.
      - **Tareas:** vocabulario único `por_hacer`/`en_progreso`/`en_revision`/`completada`/`cancelada` con `CHECK` (`0074`); el tablero tenía 3 columnas y ocultaba la mitad de las tareas. `proyecto_rol` admite `dir_habitudes` y `chofer` (`0075`). `agente_colaborador` pasa a `chofer` (`0079`).
      - **Corregidos por flujo:** reuniones (avisos a convocados, errores visibles), solicitudes (`?tipo=`, postulación de candidato nuevo, dirección no aprueba sus dos niveles, avisos por `usuario_permiso`), rendiciones (comprobante real, avisos, botones), comprobantes recibidos por permiso, Habitudes (fotos reales, acción de auditar), transporte (ruta con turnos, errores de cabina), comida y landing en hora RD, 360 (nota final con `docencia.impartir`, vencimientos y ventanas en hora RD, cupo por período). Detalle por archivo en el historial de git.
      - **Asistente de IA:** `AiOrb` (`components/ui/ai-orb.tsx`, de 21st.dev sobre `thinking-orbs`, con tokens de marca) en el widget, el chat de página y la tarjeta de aprobación del agente; `StatCard` cuenta hasta su valor. El modo Acciones solo ofrece pantallas que el usuario puede abrir (misma regla que la guardia de cada página).
      - **Pendiente:** OCR de rendición simulado; mensajes literales en español en rendiciones, reuniones y chat de comprobantes; botón para borrar activos; textos sin traducir en inventario (`tabla-activos`, `formulario-activo`, `escanear-qr`); componentes de calificación Moodle sin usar (`evaluador-entregas-moodle`, `entregar-tarea`); segundo nivel de solicitudes atascado si hay un solo director; `chofer` sin `reuniones.leer`; recorrido manual en navegador con datos reales (casi no hay datos de 360).

- [x] **Optimización integral de roles y flujos de trabajo dedicados (8 nov 2026):**
      - **Rol `docente`:**
        - Enlace directo desde el portal `/portal/profesor` a la clase específica en `/academico/clases-360?clase=...&accion=...#clase-...` para pasar asistencia o ver alumnos sin fricción ni búsquedas manuales.
        - Auto-apertura de la sesión de asistencia del día de hoy (`sesionHoy`) al abrir la asistencia de una clase.
        - Enlace directo a cada materia universitaria en el catálogo desde el portal docente.
        - Enlace de calificación directa en cada entrega pendiente (`reviewSubmission`).
        - Sustitución de colores hexadecimales crudos en badges por `INSIGNIA_SEMAFORO.dentro` y `INSIGNIA_SEMAFORO.alerta`.
      - **Rol `estudiante`:**
        - Accesos directos a Global Effect 360 y Transporte en Vivo en el inicio del portal.
        - Insignias de estado de reunión traducidas y tokens de diseño unificados en formularios de solicitud.
      - **Roles `habitudes` y `dir_habitudes`:**
        - Geolocalización de evidencia en visitas a liceos con botón "Detectar más cercano" (`distanciaMetros`) en `registro-visita-liceo.tsx`.
        - Botón de acción directa "Postular candidato a beca" (`UserPlus`) en la cabecera del Hub para crear solicitudes de `alta_expediente` al instante.
        - Subida real de archivos pedagógicos (diapositivas, manuales, dinámicas) a Supabase Storage (`subirMaterial`) y generación de URLs privadas firmadas (`enlaceDeDocumento`).
        - Limpieza de tokens en tabs de supervisión (`text-marca-500`).
      - **Rol `chofer`:**
        - Bloqueo de suspensión de pantalla con Screen Wake Lock API (`navigator.wakeLock.request`) para dispositivos móviles en ruta activa.
        - Acceso directo "Reportar gasto / compra de repuesto" desde la cabina para imprevistos de ruta y mantenimiento (`/administrativo/solicitudes?tipo=compra`).
        - Asistencia de abordaje y reporte de incidencias en tiempo real.
      - **Rol `contabilidad`:**
        - Agrupación por par de cuentas en depreciación de activos fijos (`0071`).
        - Creación automática de Cuentas por Pagar (CxP) para solicitudes de tipo `compra` aprobadas (`0072`).
        - Integración de solicitudes de compra pendientes en la sección "Para hoy" (`/portal/contabilidad`) con acceso directo a `/administrativo/solicitudes`.
        - Localización i18n completa de `/contabilidad/comprobantes-recibidos` y su panel de revisión (36 nuevas claves simétricas en `messages/es.json` y `messages/en.json`).
        - Limpieza de colores fuera de paleta institucional en revisión de comprobantes fiscales.
      - **Roles `admin` y `super_admin`:**
        - Acciones de cabina en `EncabezadoPagina` de `/bandeja`: accesos directos de un clic a Torre de Control (`/administrativo/torre-control`), Línea de Tiempo Gantt (`/calendario/gantt`) y Agendar Reunión (`/reuniones?agendar=true`).
        - Interactividad directa en tarjetas de la bandeja: clic en tarea redirige a su tablero (`/administrativo/tareas`), clic en reunión realiza scroll automático a su tarjeta (#reunion-id) en la agenda institucional (`/reuniones`).
        - Normalización en consulta de pendientes institucionales (`pendientesDeLaFundacion`): conteo de tareas abiertas urgentes y vencidas incluyendo `'por_hacer'` y `'en_revision'`, sincronizando con el modelo real de tareas y la torre.
        - Entrada directa a Permisos (`/configuracion/permisos`) incorporada en el menú lateral bajo Configuración para administradores con `usuarios.administrar`.
      - **Mapas, contraste visual y blindaje de archivos:**
        - Carga de estilos de mapa (`mapa.css`) en transporte en tiempo real, con observador de mutaciones (`MutationObserver`) para alternar teselas claras y oscuras de CARTO al cambiar de tema.
        - Rediseño de popups y marcadores de paradas de guagua con alto contraste y legibilidad tanto en tema claro como oscuro.
        - Validación estricta en servidor de formatos admitidos (.pdf, .png, .jpg, .pptx, .docx, .xlsx, .zip) y límite de capacidad (20 MB) en recursos pedagógicos de Habitudes.
        - Unificación de tokens de diseño (`rounded-card`, `bg-card`, `shadow-card`) en etiquetas patrimoniales QR de inventario.
      - **Calidad institucional:**
        - 100% páginas estáticas/dinámicas compiladas (194/194 en `npm run build`).
        - Cero advertencias ni errores en `npm run lint`.
        - Cero colores fuera de norma en `npm run audit:ui`.
        - 5,072 claves simétricas y validadas en `npm run i18n:check`.
        - 95/95 pruebas de contabilidad aprobadas en `npm run test:contabilidad`.

- [x] **Etapa 4 (B): solicitudes de compra a contabilidad con cotización (1 nov 2026, migración `0070`):**
      - Tipo `compra` para todos los roles, cotización obligatoria (pdf/png/jpg/docx, 10 MB, validada en servidor), descarga protegida, contabilidad aprueba o rechaza (motivo obligatorio), estado y línea de tiempo visibles para ambos, menús de contabilidad y chofer con "Solicitudes".
      - **Migración `0070` aplicada** en la base real (1 nov 2026). Falta recorrido manual en navegador: enviar una compra con cotización, rechazarla con comentario y bajar el archivo.
      - **Pendiente:** reemplazar cotización, vista de contabilidad filtrada por estado, trigger que exija adjunto en `compra`.

- [x] **Etapa 3: Global Effect 360 como portal estudiantil completo (1 nov 2026, migraciones `0067`–`0069`):**
      - **Entrega real:** archivo subido en servidor, inscripción verificada, formatos cerrados (sin `zip`), respuesta escrita, la revisión se anula al re-entregar; calificación acotada a la clase del docente (detalle de la auditoría en `bitacora-tesis.md`).
      - **Asistencia (`0068`):** `sesion_360` programada por administración y `asistencia_360` marcada por el docente de la clase; vista del estudiante y del expediente.
      - **Cuatrimestres:** `validarPeriodo` (`lib/periodos.ts`) en `guardarPeriodo`, `guardarVentana` y `moverBarra`; `guardarMateria360` escribe docente, horario, aula y cupo.
      - **Notas (`0069`):** tareas por período con `peso`; nota final propuesta (`lib/nota-final.ts`) con anulación auditada; el profesor decide aprobó/reprobó (`decidida_por/en`); escala hasta 1000 puntos; `prematriculada → cursando` perezoso; cupo por período.
      - **Expediente e historial:** 360 por cuatrimestre aparte de la carrera; índice de la carrera separado del promedio de 360.
      - **Migraciones `0066` a `0069` aplicadas** en la base real (1 nov 2026), verificadas por esquema. Las consultas nuevas siguen sin recorrido manual en navegador.
      - **Pendiente:** pruebas unitarias de `validarPeriodo` y `calcularNotaFinal` (no hay marco de pruebas); trigger que impida marcar asistencia de una inscripción ajena a la sesión; `gantt.familiaTareas` sigue sin filtrar por período (vista global); clave `taskAverage` huérfana; mensajes de `moodle/acciones.ts` y de inventario con literales; aplicar `Dato` al resto de tarjetas (etapa 2).

- [x] **Etapa 2: un solo acento, sin degradados, datos con icono (1 nov 2026):**
      - **Acento a elección:** Mi perfil → Apariencia ofrece Azul o Negro (`data-acento`, en el navegador). El negro reasigna `marca-*` en `globals.css`; solo en claro (de noche manda el azul).
      - **Cero degradados:** botón, perfil, hero, avatares, barra inferior, widget de IA, anuncios y cáscara de carga (ahora "respira" en opacidad). Se borran `GRADIENTE`, `GRADIENTE_OSCURO`, `PORTAL_BANNER` y `ESTILO_POR_ROL` (sin usos). `audit:ui` falla si reaparecen.
      - **Sin subtítulos:** `AccesosPortal` y `BannerPortal` pintan solo icono y título; nuevo primitivo `Dato`/`FilaDatos` aplicado a "Lo próximo" y a las filas de tareas.
      - **Norma actualizada:** `docs/09-sistema-visual.md` §2.9–2.10 y `.claude/rules/design-system.md` §2b.
      - **Pendiente:** aplicar `Dato` al resto de tarjetas (tabla de notas, aula, solicitudes, matrícula, Habitudes…); probar en navegador el acento negro (contrastes de insignias y foco).

- [x] **Transporte, etapa 1: nombres cortos, invitados e inscripción asistida (1 nov 2026, migración `0066`):**
      - **Nombres de viaje:** los cuatro turnos pasan a `Mañana`, `Mediodía`, `Tarde` y `Noche`; el selector muestra `nombre · hora`.
      - **Invitados:** nueva pestaña "Invitados" en el portal del estudiante (`inscribirInvitado`, `quitarInvitado`, `invitadosDeUsuario`): anota a otra persona en un viaje de hoy o de otro día, ve a quién anotó y la quita. Tope de 8 por día.
      - **Inscripción asistida:** botón "Anotar pasajero" en la cabina del chofer (`inscribirPasajeroAsistido`, permiso `transporte.operar`, que también tiene administración) para quien no tiene internet y lo pidió por teléfono o en persona.
      - **Una sola validación** (`registrarInscripcionDiaria`) para las tres vías (`publica`, `estudiante`, `asistida`, columna `via` + `inscrito_por`); origen y destino deben ser distintos, en la acción y como `CHECK` en la base (`NOT VALID`, no toca filas viejas). `FormularioPuntual` recibe la acción por prop.
      - **Recomendación de mapa/API y Google Workspace:** `docs/referencia/mapas-y-google-workspace.md`.
      - **Pendiente:** aplicar `npm run db:migrate`; límite de frecuencia por IP en `/api/transporte/posicion`; inicio de sesión con Google para el personal; marcar la vivienda del estudiante en el mapa.

- [x] **Línea de tiempo rediseñada y unificada (1 nov 2026):**
      - **Un solo componente** (`components/linea-tiempo/linea-tiempo.tsx`, tipos y aritmética de días en `lib/linea-tiempo.ts`) para las tres líneas de tiempo: panorama (`/calendario/gantt`), detalle de proyecto y vencimientos de cuentas por pagar. Se borra `visualizador-gantt.tsx`.
      - **Función:** además de ver qué corre a la vez, se editan fechas arrastrando (mover el cuerpo, estirar los extremos); con teclado, flechas ±1 día y Mayús+flechas para el fin. Optimista con reversión si el servidor rechaza. `moverBarra` (`server/calendario/acciones-gantt.ts`) decide por clase: `proyecto` y `tarea` con `operaciones.escribir`, `periodo` con `academico.escribir`; la tarea mueve también su evento del calendario; audita. Materias, clases 360 y entregas no se mueven (heredan o se deducen).
      - **Diseño:** rejilla con nombres fijos y eje con meses y días, línea de hoy, escala semana/mes/período, barras redondeadas con progreso, hitos como rombo, detalle al tocar; en móvil, lista por fechas. Lo vencido va con icono de aviso y tinta, no en rojo. La tarea ahora empieza en su `fecha_inicio` (antes, siempre su creación).
      - **Filtros en la URL** (`filtros-linea-tiempo.tsx`): período, "todo" y familias.
      - **Corregido de paso:** los componentes cliente de transporte y los de `/configuracion/permisos` no recibían sus mensajes (`useTranslations` sin espacio entregado fallaría en ejecución aunque el build pase): las páginas ahora entregan `transport` y `permisosAdmin` con `mensajesCliente`; `lineaTiempo` pasó a espacios base.
      - **Pendiente:** no se probó el arrastre en navegador (solo tipos, lint y build); dependencias entre tareas (`tarea_dependencia`) sin dibujar.

- [x] **Roles definitivos, permisos granulares y portal limpio (1 nov 2026, migración `0065`):**
      - **Roles:** quedan `super_admin`, `admin` (administrativo), `docente`, `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes` y `chofer`. Se retira `colaborador`: la `0065` pasa sus cuentas a `admin` (avisa cuántas con `RAISE NOTICE`) y borra el rol, su `rol_permiso` y su `visibilidad_menu`; se elimina `/portal/colaborador`. El módulo "colaborador" (torre de control, rendiciones, tareas) sigue: lo usan los demás roles.
      - **Permisos por rol editables:** la sesión carga `rol_permiso` del rol efectivo (`permisosRol`, `permisos` en `UsuarioSesion`); `PERMISOS_POR_ROL` pasa a ser reparto de fábrica. Los ~95 `tienePermiso(usuario.rol, …)` pasaron a `usuarioTienePermiso(usuario, …)`; `menuDe`, `ajustesDeUsuario`, solicitudes, IA y calendario reciben la persona, no el rol.
      - **Permisos por persona:** `/configuracion/permisos` (solo `super_admin`, auditado) con dos vistas: por rol (`guardarPermisoRol`; `super_admin` no se edita) y por persona (`guardarExcepcionPermiso`; un interruptor por permiso, igual al rol = sin excepción). Nuevo primitivo `Interruptor`.
      - **Permiso de capacidad `docencia.impartir`:** nativo de `docente`. Habilita a otro rol (p. ej. profesor de Habitudes que da una clase de 360) el portal de profesor, `clases-360`, publicar tareas, calificar y aparecer como docente asignable; el menú le suma el área de docencia. Guardia nueva `requerirDocencia`.
      - **Contables:** un solo rol `contabilidad`; jefe, contables locales y contable externa se diferencian con permisos por persona.
      - **Limpieza visual (6 frentes):** landing, portal del estudiante, dirección/agenda, administrativo/configuración, contabilidad y académico/Habitudes/transporte. Fuera subtítulos, antetítulos, introducciones y ayudas redundantes; cabeceras con `EncabezadoPagina` solo con título; `animate-entrada` en las pantallas.
      - **Migración `0065` aplicada** (1 nov 2026): `docente` ya tiene `docencia.impartir` y `colaborador` no existe. **Pendiente:** revisar las cuentas que eran `colaborador` (ahora `admin`) y bajarles permisos desde la pantalla nueva.
      - **Pendiente:** podar claves de i18n sin uso (`*Hint`, `subtitle`, `eyebrow`, `FichaRol`…); `BannerPortal` e `AccesosPortal` (`components/layout/`) aún aceptan `insignia`/`subtitulo`/`texto`; páginas sobre 300 líneas (`expedientes` ~690, `gantt` ~580, `reportes` ~555, `auditoria` 409, `actividad` 362, `sitemap` ~320, `portal/administrativo` ~305); literales sin i18n en inventario, `comprobantes-recibidos` y `vista-nomina`; `comida/page.tsx` con hex y `rounded-xl/lg`; renombrar el namespace i18n `colaborador` (ya no es un rol); los roles con `habitudes`/`docente` siguen compartiendo listas en `server/habitudes/consultas.ts` por nombre de rol.

- [x] **Revisión y corrección de los commits del 1 nov 2026 contra el plan (transporte, calendario, portal del estudiante):**
      - **Nombres:** las acciones de `src/server/transporte/acciones.ts` pierden el sufijo inglés `Action` y quedan como verbos en español (`iniciarViaje`, `finalizarViaje`, `reportarIncidencia`, `actualizarPosicionViaje`, `actualizarParadaViaje`, `guardarInscripcionRecurrente`, `inscribirPuntualDiaria`, `cargarPasajerosHorario`), como `solicitudes` y `comida`.
      - **Capa servidor:** el SELECT del viaje estaba copiado 5 veces; ahora hay una sola fuente (`SELECT_VIAJE`) y `obtenerViajePorId`. La ruta `/api/transporte/posicion` ya no lleva SQL ni expone `chofer_id`. `obtenerPasajerosHorario` dejó de interpolar SQL (regla 3): la fecha viaja como parámetro.
      - **Zona horaria:** la BD corre en UTC y `CURRENT_DATE` mandaba el turno de las 8 PM al día siguiente (sin pasajeros ni viaje de "hoy"). Ahora `SQL_HOY_RD`, `minutosActualesRD()` y `fechaHoyRD()` (`src/lib/transporte.ts`) usan `America/Santo_Domingo`; el turno sugerido tampoco depende de la zona del servidor.
      - **Control de acceso:** `reportarIncidencia`, `finalizarViaje`, `actualizarParadaViaje` y `actualizarPosicionViaje` solo operan sobre viajes del chofer que llama (antes cualquiera con `transporte.operar` podía marcar averiado el viaje de otro) y auditan solo si hubo cambio. `/portal/chofer` usa `requerirPermiso("transporte.operar")`.
      - **Puerta pública:** `inscribirPuntualDiaria` valida uuids, longitudes y fecha (nunca pasada) antes de insertar.
      - **Diseño:** un error ya no es rojo (`bg-tinta text-background` con `AlertCircle`); sin `rounded-lg/xl/md` ni `shadow-sm/md` (`rounded-control/card`, `shadow-card/elevada`); fuera los emoji (🚐, ⏱️); hex del marcador, la polilínea y los popups salen de `paleta.ts`; los popups de Leaflet escapan el HTML; `<label>` crudos pasan a `Label`; el éxito del formulario público va en marca, no en semáforo. `COLOR_ORIGEN` del calendario usa tokens.
      - **Pantallas:** `loading.tsx` para `/portal/chofer`, `/portal/estudiante/transporte` y `/transporte`.
      - **Limpieza:** se borra `AvisoSinFicha` (quedó sin usos al desacoplar el portal del expediente) y la entrada duplicada de transporte en este archivo.
      - **Pendiente:** `panel-chofer.tsx` (~500 líneas) conviene partirlo en `components/transporte/` (cabecera de mando, lista de pasajeros, diálogo de incidencia); la puerta pública `/transporte` no tiene límite de frecuencia por IP; `event-manager.tsx` aún trae hex de commits anteriores (días "hoy", chips) que `audit:ui` exceptúa.

- [x] **Sistema de Transporte Institucional en Tiempo Real y Cabina del Chofer (1 nov 2026, migración `0064`):**
      - **Migración `0064_sistema_transporte_institucional.sql`:**
        - Tablas creadas: `transporte_ruta`, `transporte_parada`, `transporte_horario`, `transporte_inscripcion_recurrente`, `transporte_inscripcion_diaria`, `transporte_viaje` y `transporte_incidencia`.
        - Carga de semillas con los 4 turnos fijos diarios (06:00 AM Matutino, 12:00 PM Mediodía, 06:00 PM Tarde y 08:00 PM Noche) y paradas geográficas reales en La Vega: UCATECI, Oficina Central, Cruce de Controba, Rincón, Jima Abajo (Cimabajo), La Ceivita, El Ranchito, Sabana Rey y conexión interior.
      - **Rol `chofer` y Permisos RBAC (`src/lib/rbac.ts`):**
        - Rol `chofer` incorporado al sistema con permiso `transporte.operar`. Portal directo `/portal/chofer`.
        - Permisos `transporte.operar` y `transporte.gestionar` integrados en la matriz RBAC.
      - **Portal Minimalista del Chofer (`/portal/chofer`):**
        - Operación táctil móvil con una sola mano: botón gigante "INICIAR VIAJE" y "FINALIZAR VIAJE".
        - Transmisión continua de geolocalización en segundo plano con `navigator.geolocation.watchPosition` (latitud, longitud, rumbo y velocidad).
        - Respaldo de paradas manuales (`actualizarParadaViaje`) y aviso visual si el GPS se corta o se deniega el permiso.
        - Botón de emergencia "Reportar avería / problema" con modal rápido (Avería mecánica, Tránsito, Desvío, Accidente) que despacha alertas inmediatas a los estudiantes inscritos en ese viaje.
      - **Portal del Estudiante (`/portal/estudiante/transporte`):**
        - Pestaña "Dónde viene la guagua": mapa interactivo en vivo con el autobús animado en 3D (`iconoGuagua3D`), orientación de rumbo (`heading`), pulso en ruta y parada aproximada con cálculo de tiempo estimado.
        - Pestaña "Mi horario semanal": matriz de Lunes a Sábado para configurar turnos y paradas fijas, eliminando la necesidad de anotarse a diario.
      - **Puerta Pública de Transporte (`/transporte`):**
        - Acceso público sin login previo (similar a `/comida`) con mapa en vivo, información de próximos turnos e inscripción puntual para viajes del día.
        - Enlace integrado en el pie de página institucional (`src/components/landing/footer.tsx`).
      - **API de Rastreo (`/api/transporte/posicion`):** Sondeo periódico liviano en vivo cada 4 segundos durante viajes en curso.
      - **Calidad:** 4,828 claves i18n simétricas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`), `npm run lint` y `npm run build` en verde al 100% (194/194 páginas).

- [x] **Aislamiento Estricto de Agendas y Calendarios por Rol y Proyección de Clases Semanales (1 nov 2026):**
      - **Aislamiento Estricto y Privacidad por Rol:**
        - Garantizado que cada usuario (estudiante, docente, colaborador, personal) vea en su agenda y calendario ÚNICAMENTE lo que le compete a él: sus propias clases, sus trámites/citas solicitadas (`solicitante_id` o `estudiante_id`), y las reuniones institucionales donde es organizador o participante convocado (`reunion_participante`), sin fuga de eventos de otros usuarios.
        - En `/reuniones` (`src/server/reuniones/consultas.ts`), la consulta resuelve participantes cruzando `usuario_id` y `estudiante.usuario_id`, garantizando que convocatorias hechas a la ficha de estudiante aparezcan en su portal.
      - **Proyección de Clases Semanales (`src/lib/horarios.ts`):**
        - Motor de análisis e interpretación de cadenas de horarios en español (ej. "Viernes 08:00 - 10:00", "Lunes y Miércoles 14:00 - 16:00", etc.).
        - Proyección periódica `proyectarClasesEnRango`: genera las instancias exactas en los días de la semana correspondientes acotadas estrictamente a los límites del período académico activo (`fecha_inicio` y `fecha_fin`).
      - **Integración en Calendario Institucional (`src/server/calendario/consultas.ts`) y Portal del Estudiante (`src/server/estudiantes/agenda.ts`):**
        - Se integró el origen `clase` en `calendarioDelMes` para estudiantes y docentes con sus materias inscritas (regulares y 360).
        - En `agendaDelEstudiante`, se proyectan las clases de la semana en el mes seleccionado y se integran con vencimientos de asignaciones, citas y reuniones.
        - En `mesesConAgenda`, se expanden los meses cubiertos por los periodos con materias inscritas para permitir seleccionar los meses del ciclo lectivo.
      - **Interfaz de Usuario y Tokens de Marca (`src/components/calendario/event-manager.tsx`, `src/components/estudiante/dia-agenda.tsx`):**
        - Color de `clase` con tokens de marca (`bg-marca-500/20 text-marca-700 border-marca-500/40`) en EventManager y badge `t("agenda.classBadge")` con icono `BookOpen`.
        - Filtro por origen en el calendario con opción de "Clase" y "Reunión institucional".
      - **Calidad:** 4,737 claves i18n simétricas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`), `npm run lint` y `npm run build` en verde al 100% (187/187 páginas).

- [x] **Independencia del Portal del Estudiante del Expediente Administrativo (1 nov 2026):**
      - **Restricción de Acceso:** Confirmado y blindado que el rol `estudiante` NO tiene acceso a su propio expediente administrativo ni a la ruta `/expedientes` (solo manejado por personal administrativo; no posee el permiso `expedientes.leer`).
      - **Desacoplamiento Total del Portal:**
        - `estudianteDeUsuario(usuarioId)` (`src/server/estudiantes/portal.ts`): La sesión se fundamenta directamente en el usuario autenticado (`usuario`). Si existe una fila en `estudiante` enlazada por `usuario_id`, resuelve su `id` y `tieneExpediente: true`; si no está enlazada aún, retorna una sesión válida basada en `usuario` con `id: null` y `tieneExpediente: false`, impidiendo cualquier bloqueo del portal.
        - Retiro de `AvisoSinFicha` de todas las páginas del portal del estudiante (`/portal/estudiante`, `aula-virtual`, `calificaciones`, `global-360`, `prematricula`, `calendario`, `solicitudes`, `chat`): el estudiante siempre puede navegar su portal, consultar el catálogo, revisar eventos institucionales, enviar solicitudes y chatear con el asistente de IA.
        - Capa de consultas (`portal.ts`, `aula.ts`, `academico.ts`, `agenda.ts`, `global360/consultas.ts`, `moodle/consultas.ts`): aceptan `estudianteId: string | null` y devuelven estados vacíos ordenados y limpios sin errores de consulta ni fallas de renderizado.
        - Sincronización al final de cuatrimestre: las vistas, estadísticas y calificaciones reflejan los cierres oficiales de término hechos por coordinación académica (`termUpdateHint`).
      - **Calidad:** 4,732 claves i18n simétricas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`), `npm run lint` y `npm run build` en verde al 100% (187/187 rutas).

- [x] **Ver como, configuración por iconos, torre de control, cuadre de caja, mapas, landing y movimiento (31 oct 2026, migración `0063`):**
      - **Ver como (super_admin):** cookie `ge_ver_como` honrada solo si el rol REAL es `super_admin` (`src/lib/auth.ts`, `rolReal`); acción `verComoRol` auditada; control en la barra superior y franja fija mientras se ve como otro rol (`components/layout/ver-como.tsx`). Se actúa con los permisos del rol mirado.
      - **Configuración:** barra de iconos en `configuracion/layout.tsx` (`lib/configuracion.ts`, `components/configuracion/barra-ajustes.tsx`); el índice de tarjetas se retiró.
      - **Roles:** menús cruzados contra la guarda de cada página; se quitó «Postulantes» de Habitudes (enlace muerto) y «Mi día» del colaborador (sin traducción, duplicaba la torre). Subtítulos y notas técnicas fuera de las portadas; accesos rápidos móviles traducidos y abiertos a `dir_habitudes`/`colaborador`.
      - **Torre de control:** `/administrativo/torre-control` (de cada usuario; `?usuario=` solo con `operaciones.escribir`) y `/torre-control/equipo`. Migración `0063` (`proyecto.responsable_id`, `proyecto_miembro`, `tarea_comentario`), aplicada.
      - **Contabilidad:** ~50 consultas rotas contra el esquema real corregidas (asientos de activos, calculadoras, donaciones, inventario, nómina; dashboard con 500 por `saldo_dop`). Tablero con periodo, KPIs clicables, gráfica y pendientes. Caja chica de fondo fijo: gasto con categoría, comprobante y asiento; vales con liquidación; arqueo por denominación DOP aprobado por otra persona, con asiento de faltante/sobrante; reposición como recibo de egreso.
      - **Mapas:** CARTO Positron/Dark Matter, marcadores de marca, agrupación, filtros, «Cómo llegar», ubicar liceo y comprobar presencia en la visita.
      - **Landing:** hero, cifras públicas reales, programas (sin formación técnica), noticias, FAQ y cierre rediseñados; revelado al scroll con `animation-timeline`.
      - **Movimiento:** tokens y keyframes en `globals.css`, primitivos y armazón animados, `template.tsx` de entrada; todo neutralizado con `prefers-reduced-motion`.
- [ ] **Probar con sesión en pantalla:** ver como (cada rol), torre de control, flujo completo de caja chica (gasto → arqueo → aprobación → reposición) contra la base.
- [x] **Geolocalización en Habitudes, Wake Lock en Transporte y CxP para Compras (8 nov 2026, migración `0072`):**
      - **Transporte y Cabina del Chofer:** Implementación de *Screen Wake Lock API* en [`panel-chofer.tsx`](../../src/components/transporte/panel-chofer.tsx) para mantener encendida la pantalla del smartphone del chofer durante los viajes en curso sin suspensión automática ni toques manuales en el soporte del vehículo.
      - **Habitudes y Liceos de La Vega:** Migración `0072` agrega columnas `latitud` y `longitud` a `habitudes_visita_evidencia`. Se incorporó el botón "Detectar más cercano" en `registro-visita-liceo.tsx` con cálculo de distancia geodésica (`distanciaMetros`), auto-selección del liceo más próximo y almacenamiento de las coordenadas exactas de la visita.
      - **Contabilidad y Compras:** Actualización de `contabilidad.crear_cxp_desde_solicitud` en la base de datos y en [`src/server/solicitudes/acciones.ts`](../../src/server/solicitudes/acciones.ts) para generar automáticamente la Cuenta por Pagar (`CxP`) al aprobar una solicitud de compra con cotización.
      - **Calidad:** 5,028 claves i18n simétricas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`), `npm run lint` y `npm run build` en verde al 100% (194/194 rutas).
- [x] **Contabilidad, Torre de Control, Agendas y ERP — Cierres de Auditoría (8 nov 2026, migración `0071`):**
      - **Contabilidad:**
        - Cuentas de depreciación de activos fijos agrupadas por cada categoría (`cuenta_gasto_depreciacion_id` y `cuenta_depreciacion_acumulada_id`) en `src/server/contabilidad/activos-fijos/acciones.ts`, evitando imputar todas las categorías a las cuentas del primer activo.
        - Retiro formal de la función PL/pgSQL obsoleta `contabilidad.reponer_caja` en la base de datos (migración `0071`), ya que la reposición se ejecuta de forma integral y transaccional desde `reponerCajaDesdeBancoAction`.
        - Creación de `src/app/[locale]/(portal)/contabilidad/cajas/loading.tsx` con esqueletos visuales conformes a los tokens de diseño.
      - **Agendas y Reuniones:**
        - Aislamiento estricto de métricas en `metricasReuniones` (`src/server/reuniones/consultas.ts`): los usuarios sin rol de administración ven únicamente los conteos de reuniones en las que participan u organizan, blindando la privacidad institucional.
        - Blindaje RBAC en `src/app/[locale]/(portal)/reuniones/page.tsx` utilizando `await requerirPermiso("reuniones.leer")` y eliminación de mensajes literales de error en JSX.
      - **Torre de Control y Proyectos:**
        - Internacionalización completa de `/administrativo/proyectos/[id]` (claves `backToProjects`, `notFound`, `leader` en `messages/es.json` y `messages/en.json`), eliminando textos literales en JSX.
        - Verificación integral de flujos de asignación, avance de tareas, comentarios y vista de equipo en la Torre de Control (`torre-control` y `torre-control/equipo`).
      - **Calidad:** 5,026 claves i18n simétricas (`npm run i18n:check`), 0 alertas de colores/degradados (`npm run audit:ui`), `npm run lint` y `npm run build` en verde al 100% (194/194 rutas).
- [ ] **Landing:** fotos reales de la Fundación en el hero. (Claves sin uso `work_*_tag`, `work_training_*`, `access_*_f1–f3` ya depuradas y botón de transporte añadido junto a comida en navbar).
- [ ] **Costo Integral por Becado (TCO Educativo):** Plan diseñado en [`docs/estado/plan-costo-por-estudiante.md`](plan-costo-por-estudiante.md) para vincular en el expediente los 4 pilares de costo (pagos de universidad, materiales de inventario, transporte prorrateado y rendiciones/gastos directos) y calcular el costo promedio por carrera/egresado.
- [ ] **Documentar** los nuevos tokens de movimiento en `docs/09-sistema-visual.md` §2.8 y `.claude/rules/design-system.md`.

- [x] **Flujo de Fondos, Diagnóstico de Liquidez y Cuadre de Caja en Portal Contabilidad (31 oct 2026):**
      - **Visión Institucional de Fundación (`src/app/[locale]/(portal)/portal/contabilidad/page.tsx`):**
        - Integración del panel de Flujo de Fondos en tiempo real: Dinero que entra (ingresos/donaciones del mes en DOP), Dinero que sale (egresos/gastos y movimientos de caja), Liquidez total disponible consolidada (Bancos + Cajas chicas) y Compromisos pendientes de pago (CxP).
        - Diagnóstico de fondos ("¿Hay que solicitar más dinero?"): Alerta automática cuando los fondos operativos no cubren compromisos o cuando una caja chica está por debajo del 25% de su fondo fijo, con botón directo para "Solicitar fondos" (`/administrativo/solicitudes`).
      - **Cuadre de Caja y Arqueo Físico:**
        - Acceso directo y visible a "Cuadre de caja" en la cabecera del portal y tarjetas individuales por cada caja chica activa con barra de nivel del fondo fijo y botón "Hacer arqueo" (`/contabilidad/cajas/[id]/arqueo`).
        - En `/contabilidad/cajas/page.tsx` y `cajas/[id]/page.tsx`, estandarización de las acciones de "Cuadre / Arqueo" y retiro de cadenas literales por claves de internacionalización.
      - **Módulos del Departamento (`src/lib/contabilidad/modulos.ts` y `messages/{es,en}.json`):**
        - Añadidas las claves de traducción faltantes para `nomina`, `activos-fijos` y `consumibles`, definiendo explícitamente la función de cada módulo institucional para donaciones, fondos restringidos, compras y rendición.
      - **Calidad:** 4,381 claves i18n simétricas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`), `npm run lint` y `npm run build` en verde al 100%.

- [x] **Rediseño y simplificación de la Landing y botón de retorno en Login (31 oct 2026):**
      - **Login (`src/app/[locale]/(auth)/login/page.tsx` y `layout.tsx`):** se incorporó el botón "Volver al inicio" con icono de flecha tanto en el encabezado de la tarjeta principal (junto al logotipo institucional) como en la parte superior del marco de autenticación para facilitar el retorno inmediato a la página principal.
      - **Landing de inicio (`src/app/[locale]/page.tsx` y componentes en `src/components/landing/`):**
        - Eliminación de subtítulos redundantes en todas las cabeceras de sección (`CabeceraSeccion`) y en la franja de roles.
        - Supresión de listas de viñetas innecesarias en las puertas de acceso (`SeccionAcceso`), retirando textos redundantes y simplificando el contenido de las tarjetas de noticias.
        - Rediseño unificado del formato de tarjetas (`TarjetaAnuncio` en `piezas.tsx`, tarjetas de acceso en `seccion-acceso.tsx` y garantías en `seccion-patrocinadores.tsx`): contenedor cerrado con bordes definidos, elevación suave al interactuar (`hover:-translate-y-1 hover:shadow-elevada hover:border-marca-300`), cabecera visual integrada, espaciado proporcional (`p-5`/`p-6`) y botón de acción con icono alineado en el pie.
      - **Calidad:** `npm run lint`, `npm run build`, `npm run i18n:check` y `npm run audit:ui` pasando en verde al 100%.

- [x] **Alineación de Navegación Contable y Vinculación de Programas a Comprobantes (25 oct 2026):**
      - **Navegación Contable (`src/lib/nav.ts`):** `MENU_CONTABILIDAD` reestructurado en 7 áreas funcionales por ciclo contable (Contabilidad General, Tesorería, Ingresos, Gastos, Impuestos, Activos, Gestión/Herramientas), dotándolo de acceso a Calendario, Reuniones y Chat IA. En `MENU_ADMINISTRACION`, el acceso directo a Contabilidad se nombró `Inicio` para eliminar redundancias.
      - **Vinculación de Programas a Comprobantes:** en `src/components/contabilidad/comprobantes/panel-revision-comprobante.tsx` y `comprobantes-recibidos/page.tsx`, se integró el catálogo de proyectos activos (`programasParaRendicion`) permitiendo ver y asociar cada comprobante/factura/foto escaneada a un programa misional de la Fundación (Beca Universitaria, Global Effect 360, Comedor, etc.).
      - **Acceso Universal a Apariencia y Modos (`topbar.tsx`):** se expuso en el dropdown del avatar el acceso a `Apariencia y tema` (`/perfil`) para todos los roles, y acceso directo a `Configuración contable` para el rol contable.
      - **Auditoría Documentada:** reporte exhaustivo en `recuento_modulos_roles_y_contabilidad.txt`.
      - **Calidad:** 4,359 claves simétricas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`), `npm run lint` y `npm run build` pasando al 100%.
- [x] **Proyectos Avanzados, Fases y Cronograma Gantt (25 oct 2026, migración `0062`):**
      - **Migración `0062_proyectos_avanzados_fases_gantt.sql`:**
        - Tabla `public.proyecto_fase` (fases ordenadas cronológicamente con color de marca).
        - Tabla `public.proyecto_hito` (hitos/milestones institucionales con indicador de alcanzado).
        - Extensión de `public.tarea` con `fase_id`, `tarea_padre_id` (subtareas jerárquicas), `fecha_inicio`, `progreso` (0-100%), `horas_estimadas`, `horas_reales` y bandera `es_hito`.
        - Tabla `public.tarea_dependencia` para dependencias lógicas (FS Fin-Inicio, SS Inicio-Inicio) y días de desfase sin autodependencias cíclicas.
      - **Capa Servidor:**
        - `src/server/operaciones/gantt-consultas.ts`: consulta optimizada `proyectoParaGantt` con cálculo de fechas, asignados y mapa de dependencias.
        - `src/server/operaciones/gantt-acciones.ts`: `actualizarFechasTareaGantt` (reprogramación interactiva), `agregarDependenciaTarea`, `eliminarDependenciaTarea` y `crearFaseProyecto`.
      - **Componentes y UI:**
        - `src/components/operaciones/visualizador-gantt.tsx`: visualizador SVG/HTML con selector de escala (Días / Semanas), timeline con barras proporcionales al avance, progreso visual interno y panel modal de detalle.
        - Nueva ruta: `/administrativo/proyectos/[id]` (`src/app/[locale]/(portal)/administrativo/proyectos/[id]/page.tsx`) con navegación directa desde la tarjeta de proyectos.
      - **Calidad:** 4,355 claves simétricas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`) y 95 pruebas pasando (`npm run test:contabilidad`).
- [x] **Elly AI, fases 1–5 y parte de la 6–7 (24 oct 2026).** Migraciones
      `0057`–`0059` aplicadas. Agente por rol, medidor y cuotas, chat con
      streaming (`/api/ia/chat`), herramientas con aprobación y deshacer,
      conocimiento por agente, «Mi día» de Contabilidad y apariencia
      (tema claro/oscuro y barra lateral negra, en Mi perfil). Detalle y lo que
      falta en [`plan-elly-ai.md`](plan-elly-ai.md). La revisión del trabajo del otro agente
      (24 oct) se retiró el 13 dic 2026; lo que sigue abierto de ella está en los puntos de abajo.
- [x] **Actividad del equipo, visibilidad por rol y modo oscuro (25 oct 2026).**
      `/configuracion/actividad` (quién hizo qué y a qué hora, con 4 gráficas,
      «quién está activo», línea de tiempo unificada de las 4 fuentes de rastro y
      descarga en CSV), `/configuracion/visibilidad` (el administrador maestro
      oculta o bloquea módulos y el botón del asistente por rol; migración `0060`),
      inicio y cierre de sesión y otras acciones que no dejaban rastro ahora lo
      dejan, y ~700 colores fijos del portal pasaron a tokens para que el modo
      oscuro se lea. `next build` pasa por primera vez desde que se añadieron los
      portales (se corrigieron los 6 errores de tipos del portal del colaborador y
      del panel de comprobantes).
- [ ] **Rastro que sigue faltando** (revisión del 25 oct): el chat interno, la
      validación de comprobantes recibidos y la orden de compra no dejan rastro
      propio ni exigen permiso. La validación de comprobantes ya exige
      `contabilidad.registrar` (verificado el 13 dic 2026 en `recibidos-acciones.ts`); el chat interno
      (`src/server/chat/`) sigue con solo `requerirUsuario()`.
- [ ] **Probar en pantalla, con sesión:** visibilidad (ocultar y bloquear un
      módulo para un rol y entrar con esa cuenta), actividad, «Mi día» y el
      asistente.
- [ ] **Probar Elly AI en pantalla con una clave real** (`GEMINI_API_KEY`):
      hasta ahora solo se probó el bucle con un proveedor falso y el flujo de
      streaming contra un servidor de Anthropic simulado. Verificar el
      identificador de modelo (`GEMINI_MODEL`) y, si se quiere Haiku para
      estudiante y colaborador, fijarlo en `/configuracion/ia`.
- [ ] **Cargar precios y cuotas** en `/configuracion/ia`: sin precios el costo no
      se calcula y sin cuota no hay tope.
- [ ] **Cargar las normas fiscales** del agente de Contabilidad en
      `/configuracion/conocimiento` (Ley 122-05, 32-23, 30-26, 155-17, Código
      Tributario, DGII). No se sembraron: no se transcriben leyes de memoria.
- [ ] **Embeddings y Drive** para la base de conocimiento (decisión de
      proveedor y app OAuth Internal).
- [ ] **Modo oscuro**: revisar pantalla por pantalla; hay `bg-white`,
      `bg-slate-*` y colores fijos que no se adaptan.
- [ ] **Corregir lo crítico de la revisión del otro agente** (chat sin control de
      acceso, comprobantes sin permiso). Estado al 13 dic 2026: **comprobantes, corregido**
      (`requerirPermiso("contabilidad.registrar")`). **Chat, abierto:** `mensajesDeCanal` y `detalleCanal`
      (`src/server/chat/consultas.ts`) no comprueban que quien lee sea participante, `enviarMensajeChat`
      escribe en cualquier canal e inscribe al remitente, y `reportarGastoDesdeChat` no exige
      `rendicion.enviar`. Arreglo propuesto: un `requerirParticipante(canalId, usuarioId)` en toda lectura y
      escritura. Hoy no hay pantalla de chat interno (no existe la ruta `/chat`), así que no está expuesto
      en la interfaz, pero las acciones de servidor sí son invocables. También quedan de esa revisión: archivos
      del comprobante sin validar tipo, tamaño ni origen (`archivoUrl` libre) y la tasa de depreciación de la
      categoría 3 (20 % en la `0053`; la norma da 15 %, validar con el contador).
      `next build` hoy falla solo por sus errores de tipos en
      `portal/colaborador/page.tsx` y `panel-revision-comprobante.tsx`.
- [x] **Portales por Rol como Software Completo — Fases 1 y 2 (24 oct 2026):**
      - **Migración `0055_servicios_compartidos_base.sql`:**
        - Introducción formal del rol `colaborador` para personal operativo (choferes, mantenimiento, cocina, auxiliares) con permisos mínimos (`rendicion.enviar`, `solicitudes.gestionar`, `ia.usar`).
        - Tabla `public.departamento` con departamentos institucionales (`direccion`, `administracion`, `contabilidad`, `operaciones`, `academico`, `habitudes`) y relación `departamento_colaborador`.
        - Tabla `public.usuario_push_subscription` para notificaciones Web Push PWA (VAPID) y `public.correo_cola` para envíos transaccionales asíncronos.
      - **Migración `0056_chat_interno_y_comprobantes.sql`:**
        - Tablas de mensajería: `public.chat_canal` (directo, grupo, departamento, hilo_caso), `public.chat_participante` y `public.chat_mensaje` (soporte para tarjetas de comprobantes de gasto y adjuntos).
        - Tabla `contabilidad.comprobante_recibido` con folio correlativo, enlace a mensajes de chat, hash SHA-256 inmutable, clasificación presupuestaria (centro de costo, fondo, proyecto, caja) y flujo de validación en tiempo real.
      - **Servicios y UI del Servidor:**
        - `src/server/compartidos/notificaciones.ts`: registro de suscripciones push y encolado de correos.
        - `src/server/chat/{consultas,acciones}.ts`: envío de mensajes, apertura de canales directos y acción `reportarGastoDesdeChat` con notificación automática a contabilidad.
        - `src/server/contabilidad/comprobantes/{recibidos-consultas,recibidos-acciones}.ts`: bandeja contable y validación/rechazo de comprobantes de campo con feedback al hilo de chat.
        - Portal del Colaborador en `/portal/colaborador` (`src/app/[locale]/(portal)/portal/colaborador/page.tsx`).
        - Bandeja de Comprobantes Recibidos en `/contabilidad/comprobantes-recibidos` (`src/components/contabilidad/comprobantes/panel-revision-comprobante.tsx`).
      - **Calidad:** 3,916 claves simétricas validadas (`npm run i18n:check`), 0 colores fuera de marca (`npm run audit:ui`), 95 pruebas pasando (`npm run test:contabilidad`) y migraciones aplicadas limpiamente.

- [x] **Fin de los cursos técnicos (24 oct 2026, migración `0047`).** La
      Fundación dejó de impartirlos y Global Effect 360 ocupa su lugar: docente,
      tareas, entregas y nota final. Todo `regular` pasa a `becado` y el valor
      sale del ENUM, porque un solo tipo de estudiante no necesita distinguirse;
      `curso`, `calificacion` y `tipo_evaluacion` se borran sin copia, como la
      `0030` con Psicología, y las tareas de curso se van con
      `asignacion.curso_id` (una tarea cuelga ahora de una materia universitaria
      o de una de 360, exactamente de una). 360 se abre a todos —el trigger
      `solo_becado_en_360` ya no protegía nada—, todo su catálogo es obligatorio
      (`materia_360.obligatoria` se retira) y cada cuatrimestre tiene dos tandas
      de dos meses con **una materia por tanda**, sostenida por un índice único
      parcial sobre `inscripcion_360(estudiante_id, periodo_id, ronda)` que no
      cuenta las retiradas. `/academico/cursos` pasa a `/academico/clases-360`
      y `/academico/calificaciones` desaparece; `calificaciones.registrar` sirve
      ahora para la nota final de 360. Documentación puesta al día en `docs/`,
      `db/README.md`, `README.md` y la regla 9 de `CLAUDE.md`/`AGENTS.md`.
- [x] **Aplicar la `0047` en la base** (`npm run db:migrate`, 24 oct 2026).
- [x] **Portal de contabilidad preparado para módulos nuevos (24 oct 2026).**
      Los módulos salen de un registro único (`src/lib/contabilidad/modulos.ts`)
      que genera el menú agrupado, el área de Finanzas de administración y el
      lanzador del inicio. El inicio abre con "Para hoy" (lo vencido y lo que
      espera revisión). Rendiciones, inventario, solicitudes y reportes se
      encuentran desde el departamento sin moverse de su área. Los formatos DGII
      se reúnen en `/contabilidad/impuestos` con selector de mes (antes siempre
      el mes en curso). De paso se arreglaron las exportaciones de 607 y del
      libro de banco, que pedían columnas inexistentes, y la ruta de
      exportación pasó a exigir `contabilidad.leer` en vez de mirar el rol.
- [x] **Plan del ERP contable aprobado** (`docs/prompts/plan-contabilidad-erp.md`,
      sección d) y **Fase 1 construida** (migraciones `0048` y `0049`).
      Comprende:
      - La entidad, y los parámetros de ITBIS y retenciones con vigencia:
        retención de ISR del 10 % al 15 % desde el 1 de julio de 2026.
      - `/contabilidad/configuracion` con cuatro pestañas: entidad, nueva
        vigencia de parámetros, cerrar y reabrir períodos con motivo, y
        catálogo de cuentas.
      - `/contabilidad/asientos`: manuales, de ajuste, apertura y cierre,
        reverso con motivo y plantillas recurrentes.
      - `/contabilidad/libros`: diario, mayor con saldo corrido y balanza de
        comprobación, cada uno con su Excel.
      - El punto de extensión `ComprobanteProvider`, sin emisión.
      - 15 pruebas nuevas de cuadre en `test:contabilidad`.

      De paso se corrigieron tres problemas del catálogo y los parámetros:
      - Parámetros repetidos de 4 a 8 veces.
      - El 31 de diciembre sin parámetro vigente.
      - Cuatro cuentas sin padre en el catálogo.
- [ ] **Cuentas de naturaleza contraria:** el signo del saldo sale de `tipo`, así
      que "Depreciación acumulada" (un `activo`) se ve en negativo en el mayor.
      Añadir una `naturaleza` a `cuenta_contable` antes de la Fase 5
      (depreciación).
- [x] **Fase 2 del ERP contable (24 oct 2026, migración `0050`):**
      - Tabla unificada `contabilidad.tercero` con validación de RNC (módulo 11 DGII) y Cédula (Luhn) dominicanos.
      - Debida diligencia de prevención de lavado de activos (Ley 155-17) con origen de fondos, verificación PEP, listas y dictamen de cumplimiento.
      - Donaciones en efectivo y en especie con asiento automático de partida doble y tratamiento fiscal (exento Ley 122-05 vs gravado).
      - Promesas de donación con calendario de cuotas y seguimiento de avance de cobros.
      - Órdenes de compra con flujo de aprobación por perfil (`contabilidad.aprobar`).
      - Comprobantes de retención tributaria automáticos por factura de proveedor con anulación justificada.
- [x] `patrocinador` integrado a `contabilidad.tercero` con RNC, cédula y debida diligencia para formatos 607 y donaciones.
- [x] **Fase 3 del ERP contable (24 oct 2026, migración `0051`):**
      - Formatos oficiales DGII 606, 607, 608 y 609 en archivos TXT reglamentarios, con prevalidación de RNC/NCF y soporte para envíos en cero (`/api/contabilidad/exportar/[tipo]`).
      - Liquidaciones y anexos fiscales para IT-1 (ITBIS y retenciones con exención Ley 122-05), IR-17 (retenciones de servicios y honorarios al 15% bajo Ley 30-26) e ISFL-01 anual.
      - Calendario fiscal institucional con cálculo automático de días restantes, estado de vencimiento y registro de autorizaciones DGII con hash SHA-256.
      - Recargos y mora según Arts. 251 y 252 del Código Tributario Dominicano (10% primer mes o fracción + 4% mensual progresivo + 1.10% interés indemnizatorio mensual).
      - Suite de 6 calculadoras dominicanas en `/contabilidad/calculadoras` (Factura con retenciones, ITBIS directo/inverso, Retenciones físicas/jurídicas, Recargos y mora DGII, Amortización francesa de préstamos y Salarios TSS/ISR asalariados) con conversión a borrador de asiento contable en 1 clic.
      - 81 pruebas unitarias pasando al 100% (`npm run test:contabilidad`), cero arcoíris (`npm run audit:ui`), simetría bilingüe (`npm run i18n:check`) y compilación TypeScript limpia.
- [x] **Fase 4 del ERP contable (24 oct 2026, migración `0052`):**
      - Tabla `contabilidad.centro_costo` con centros de costo por programa misional (becas, formación 360, comedor, administrativo, institucional).
      - Ampliación de `contabilidad.fondo` con contabilidad por fondos ASFL (restringidos temporales y permanentes vs no restringidos) y trazabilidad de donantes.
      - Tabla `contabilidad.fondo_liberacion` para el circuito de liberación de fondos restringidos al ejecutar gastos convenidos, con asiento automático de reclasificación patrimonial.
      - Tablas `contabilidad.presupuesto` y `contabilidad.presupuesto_linea` con planificación anual por centro de costo y cuenta.
      - Matriz de ejecución presupuestaria con cálculo de desviaciones, porcentajes y alertas automáticas de sobregiro (> 100%) y preventivas (≥ 80%).
      - Módulo de Rendición de Cuentas por Donante con trazabilidad Donación → Fondo → Gastos/Becas ejecutadas.
      - Nuevas pantallas en `/contabilidad/centros-costo`, `/contabilidad/fondos`, `/contabilidad/presupuesto` y `/contabilidad/rendicion`.
      - 85 pruebas unitarias pasando al 100% (`npm run test:contabilidad`), sin arcoíris (`npm run audit:ui`), i18n simétrico (`npm run i18n:check`) y TypeScript limpio.
- [x] **Fase 5 del ERP contable: Nómina, Activos Fijos e Inventario (24 oct 2026, migración `0053`):**
      - **Nómina y Seguridad Social Dominicana:**
        - Tabla `contabilidad.empleado` con vinculación a `tercero` (cédula/RNC), `centro_costo` (programa misional de imputación) y `usuario` opcional. Confidencialidad estricta con permiso `contabilidad.nomina` y auditoría en bitácora (`ver_nomina`).
        - Tablas `contabilidad.nomina` y `contabilidad.nomina_linea` para corridas mensuales, quincenales y regalía pascual. Cálculo automático de TSS (AFP 2.87%, SFS 3.04%, aportes patronales AFP 7.10%, SFS 7.09%, SRL 1.10%, INFOTEP 1.00%) con topes legales y retención de ISR de asalariados según escala de DGII.
        - Generación y descarga directa del archivo plano oficial en texto (TXT) de autodeterminación para TSS SUIR Plus.
        - Circuito de aprobación y pago con generación de asientos contables automáticos (Gasto sueldos / cargas patronales a Sueldos por pagar / TSS / ISR, y desembolso bancario).
        - Calculadora interactiva de prestaciones laborales dominicanas conforme al Código de Trabajo (Ley 16-92): Preaviso (Art. 76), Cesantía (Art. 80), Vacaciones (Art. 177) y Regalía Pascual (Art. 219) con factor diario 23.83.
      - **Activos Fijos y Depreciación:**
        - Cuentas contables creadas (`1.2.02` Mobiliario, `1.2.03` Vehículos, `1.2.04` Edificaciones, `1.2.09` Depreciación Acumulada, `5.2.01.09` Gasto Depreciación).
        - Tabla `contabilidad.activo_categoria` sembrada con categorías NIIF / DGII: Cat 1 (Edificaciones 5% / 20 años), Cat 2 (Equipos cómputo, vehículos 25% / 4 años), Cat 3 (Mobiliario, equipos oficina 20% / 5 años).
        - Tabla `contabilidad.activo_fijo` con costo de adquisición, valor residual, depreciación acumulada, valor neto en libros y enlace opcional a `public.inventario_activo` (QR físico).
        - Tablas `contabilidad.depreciacion_mensual` y `contabilidad.depreciacion_linea`: ejecución de corrida mensual de depreciación lineal con asiento contable automático.
      - **Inventario y Kardex (Comedor y Suministros):**
        - Cuentas creadas (`1.1.04.01` Alimentos y Comedor, `1.1.04.02` Suministros y Didáctico, `5.2.01.07` Consumo Comedor, `5.2.01.08` Consumo Suministros).
        - Tabla `contabilidad.articulo` para consumibles con stock actual, stock mínimo, costo promedio ponderado y valor total.
        - Tabla `contabilidad.inventario_movimiento` (kardex) para entradas por compra/donación y salidas de consumo con recálculo automático de costo promedio y asiento contable de gasto.
        - Tablas `contabilidad.conteo_fisico` y `contabilidad.conteo_fisico_linea` para tomas físicas periódicas con cálculo de faltante/sobrante y asiento contable de ajuste.
      - Nuevas páginas en `/contabilidad/nomina`, `/contabilidad/activos-fijos` y `/contabilidad/inventario`.
      - 89 pruebas unitarias pasando al 100% (`npm run test:contabilidad`), 0 errores de TypeScript (`tsc --noEmit`), 0 arcoíris y 0 hex sueltos (`audit:ui`), y 3,768 claves simétricas (`i18n:check`).
- [x] **Fase 6 del ERP contable — Reportes, Estados Financieros y Cierre (24 oct 2026, migración `0054`):**
      - **Migración `0054_contabilidad_fase6_estados_financieros_cierre.sql`:**
        - Tabla `contabilidad.cierre_anual`: ejercicio fiscal, fecha_cierre, asiento_cierre_id, total_ingresos, total_gastos, superavit_deficit, cerrado_por, cerrado_en, notas.
        - Tabla `contabilidad.snapshot_financiero`: congelación inmutable de estados financieros para auditoría externa y DGII (`balance_general`, `estado_actividades`, `flujo_efectivo`, `cambios_patrimonio`, `ejecucion_presupuestaria`).
        - Fortalecimiento de la función `contabilidad.cerrar_periodo(p_periodo)` con verificación estricta contra borradores de recibos, facturas de compras, nóminas y tomas físicas de inventario.
        - Auditoría encadenada automática y RLS activo.
      - **Estados Financieros Oficiales ASFL (Ley 122-05 / NIIF para PYMES):**
        1. **Balance General (Situación Financiera):** Activo Corriente y No Corriente, Pasivo Corriente, Patrimonio Social y Superávit/Déficit del período en curso, con verificación matemática de cuadre $\Delta = \text{Activo} - (\text{Pasivo} + \text{Patrimonio}) = 0$.
        2. **Estado de Actividades (Resultados ASFL):** Ingresos vs Gastos, clasificados por fondos con y sin restricciones de donantes, y determinación del cambio neto en los fondos.
        3. **Estado de Flujos de Efectivo (Método Indirecto):** Flujos operativos (superávit + ajustes no monetarios por depreciación + cambios en capital de trabajo), flujos de inversión (adquisición de activos fijos), flujos de financiamiento y conciliación exacta de saldo inicial a saldo final de efectivo.
        4. **Estado de Cambios en el Patrimonio / Fondos:** Variación de fondos no restringidos, temporalmente restringidos y resultados acumulados con liberaciones de restricciones.
        5. **Mayor General Analítico Filtrable:** Filtros por cuenta, centro de costo, fondo y rango de fechas con saldo anterior, movimientos cronológicos y saldo acumulado progresivo.
        6. **Flujo de Caja Proyectado (3 a 6 meses):** Análisis de liquidez futura mes a mes con entradas por donaciones recurrentes y promesas por cobrar, y salidas por nómina estimada, compras comprometidas aprobadas y gastos operativos fijos.
      - **Cierre Contable Mensual y Anual:**
        - Cuadrícula interactiva de los 12 meses con detección de borradores y botones de Cerrar Mes y Reabrir Mes (con justificación auditada de al menos 10 caracteres).
        - Asistente de Cierre Anual con verificación de meses cerrados, cálculo de cuentas de resultados y generación del asiento automático de ajuste saldando ingresos (debe) y gastos (haber) contra `3.1.01.02 Resultados Acumulados`.
      - **Rutas del Portal y UI:**
        - `/contabilidad/reportes` (`src/components/contabilidad/reportes/vista-reportes.tsx`).
        - `/contabilidad/cierre` (`src/components/contabilidad/cierre/vista-cierre.tsx`).
        - Registro en `src/lib/contabilidad/modulos.ts` (`financialStatements` y `accountingClosing`).
      - **Calidad y Verificación:**
        - 95 pruebas unitarias pasando al 100% (`npm run test:contabilidad`), 0 errores de TypeScript (`tsc --noEmit`), 0 colores fuera de marca y 0 hex sueltos (`audit:ui`), y 3,903 claves simétricas (`i18n:check`).
- [x] **Fase 7 del ERP contable — Auditoría Integral, Semillero y Documentación Final (24 oct 2026):**
      - **Semillero Completo e Idempotente (`npm run db:seed:contabilidad`):**
        - Población automática de datos dominicanos íntegros: catálogo ASFL de 4 niveles, secuencias (`RI`, `CE`, `PG`, `CH`, `AR`, `AS`, `NM`, `FP`, `OC`, `CR`, `CF`, `AF`, `DP`, `PR`), terceros (Induveca S.A. donante, Claro Dominicana suplidor, Lic. Juan Pérez empleado), fondos restringidos misionales (`FND-BECAS`, `FND-COMEDOR`), plantilla de empleados (`EMP-001`, `EMP-002`, `EMP-003`) con salarios y centros de costo, activos fijos capitalizados (cómputo y mobiliario), inventario consumible con costo promedio ponderado y los 12 períodos del ejercicio 2026.
      - **Documentación de Referencia y Arquitectura:**
        - Creación de [`docs/referencia/departamento-contabilidad.md`](../referencia/departamento-contabilidad.md) con el marco legal dominicano (Ley 122-05, DGII, Ley 155-17, Ley 30-26, TSS, Código de Trabajo Ley 16-92), estructura jerárquica del catálogo, subsistemas integrados y guías operativas.
        - Actualización del catálogo de módulos en [`docs/03-modulos-funcionales.md`](../03-modulos-funcionales.md) (Módulo 14: Departamento de Contabilidad).
        - Actualización del cuadro maestro de avance en [`docs/estado/progreso.md`](progreso.md) (Portal 6).
      - **Auditoría de Calidad y Criterios de Aceptación:**
        - 95 pruebas unitarias pasando al 100 % (`npm run test:contabilidad`).
        - 0 errores de tipos en TypeScript (`tsc --noEmit`).
        - 0 incidencias en auditoría visual de marca (`npm run audit:ui`).
        - 3,903 claves simétricas validadas en español e inglés (`npm run i18n:check`).
- [ ] **Validar con la Fundación la nota mínima de aprobación de 360** (hoy
      70/100). Es la que decide si una inscripción queda aprobada o reprobada, y
      una reprobada obliga a repetir la materia en otro período: es una norma
      académica, no un detalle de pantalla.
- [x] (cerrado 22 dic 2026, se borraron) Los dos `.drawio` de `docs/04-modelo-de-datos/` ya no tienen `curso` ni
      `calificacion` (0047), pero **siguen dibujando Psicología**:
      `cita_psicologia`, `nota_psicologica`, `perfil_psicologico`, el actor
      Psicólogo y su proceso. Nadie los limpió tras la `0030`; hay que hacerlo a
      mano en draw.io, que es más seguro que editar el XML.
- [ ] Confirmar si el estado `standby_tecnico` de `estado_estudiante` sigue
      teniendo sentido sin cursos técnicos. La `0047` no lo toca y el nombre
      invita a pensar que era del programa técnico.
- [ ] Cuadrar los recuentos de tablas, enums y claves foráneas: cada documento
      de `docs/diagramas/`, `db/README.md` y
      `docs/estado/inventario-vs-fases.md` cuenta sobre una base distinta y
      ninguno llega a la `0047`. Se restó lo que quitó la `0047` sin recontar.
- [x] **Documentación de Entregables de Grado (UCATECI Entregas 1 a 6):** Actualización
      maestra de [`docs/entregables/contexto-general.md`](../historico/borrador-tesis-nov-2026.md) y
      [`docs/tesis/`](../tesis/README.md) (antes `06-plan-de-entregas.md`) para cubrir los 30 módulos funcionales,
      los 6 portales de rol, el subsistema contable formal homologado a DGII (NCF B01/B02/B14/B15/E31,
      Formatos 606/607, arqueos de caja con desglose de denominaciones y alerta de fraude $\ge$ RD$200),
      el inventario físico de activos con códigos QR imprimibles y escaneo móvil, la Torre de Control
      del colaborador, el aula virtual Moodle Global 360 y la agenda institucional de reuniones.
- [x] **Asistente de IA Flotante (Widget Universal):** Pop-up flotante interactivo
      accesible en todas las pantallas del sistema tras iniciar sesión
      (`WidgetFlotanteIA` en `(portal)/layout.tsx`), selector de modo
      («Consultas» vs «Acciones»), comandos de voz vía Web Speech API, base de
      conocimiento por departamento/rol, restricción estricta para estudiantes
      (solo consultas sobre normativas de la Fundación y vida académica), y
      ejecución de acciones con tarjetas interactivas y navegación automática
      (migración `0038_ia_asistente_global.sql`).
- [x] **Contabilidad, Fase 3:** Proveedores, cuentas por pagar y Gantt de
      vencimientos completados (migración 0037, validación RNC/cédula,
      pantallas /contabilidad/proveedores, /contabilidad/cuentas-por-pagar,
      /contabilidad/cuentas-por-pagar/gantt, /contabilidad/facturas/[id], y
      alertas antifraude correspondientes).
- [x] **Torre de Control del Colaborador ("Lo que me toca hoy"):** Centro operativo
      diario para cada empleado (`/administrativo/tareas/hoy` y `VistaHoy`),
      con tareas para hoy, tareas vencidas y tareas por hacer; estados de avance
      reales (`por_hacer`, `en_progreso`, `en_revision`, `completada`), bitácora diaria
      de actividades con registro de horas y minutos (`colaborador_bitacora_diaria`),
      resumen de indicadores en cabecera y autoasignación de tareas prioritarias
      (migración `0041_torre_control_y_rendicion_gastos.sql`).
- [x] **Gestión de Proyectos Institucionales por Rol (Gobierno Superadmin):**
      Asignación y gobernanza exclusiva de proyectos por el `super_admin`
      (`/administrativo/proyectos/roles` y `MatrizProyectosRoles` con permisos `proyectos.asignar_rol`),
      asociando proyectos a roles institucionales (`admin`, `docente`, `contabilidad`, `habitudes`)
      en `public.proyecto_rol`, visualización contextual de programas en la jornada del colaborador.
- [x] **Rendición de Gastos y Facturas de Empleados hacia Contabilidad:** Flujo
      integrado (`/administrativo/rendiciones`, `FormularioRendicionGasto`, `ListaRendiciones`)
      para que cualquier colaborador institucional con `rendicion.enviar` cargue comprobantes fiscales
      con captura de foto y escaneo inteligente de OCR (NCF dominicano B01/B02/E31, RNC, proveedor, montos e ITBIS),
      imputación a programas sociales (Casa de Herramientas, Becas, etc.) y bandeja de aprobación
      y rechazo con validación fiscal ante DGII para Contabilidad (`rendicion.revisar`).
- [x] **Global 360 y Aula Virtual (Estilo Moodle):** Selección y matrícula cuatrimestral
      obligatoria en 2 rondas por cuatrimestre (Ronda 1: Regular, Ronda 2: Ajustes y Bloque 2;
      **superado por la `0047`**: ahora son dos tandas de dos meses, una materia en cada una, todo obligatorio)
      con horarios, aulas/Zoom, cupo máximo y docentes asignados (`MatriculaCuatrimestral360` en `/portal/estudiante/global-360`);
      módulo de tareas estilo Moodle con restricciones estrictas de formato (`.pdf`, `.docx`, `.zip`),
      límite en MB (`limite_mb`), rúbricas (`instrucciones_entrega`), buzón de entregas estudiantil con notas (`BuzonTareaMoodle` y `BotonBuzonMoodle`),
      calificaciones con feedback docente y plantillas rápidas (`EvaluadorEntregasMoodle`), y
      **Vista de Estudiante** interactiva (`VistaEstudianteModal`) para que el docente simule y verifique la experiencia del alumno sin alterar datos reales
      (migración `0042_aula_virtual_moodle_y_matricula_360.sql` y `scripts/seed-moodle-g360.mjs`).
- [x] **Programa Habitudes — Hub Colaborativo y Evidencias de Liceos:** Repositorio
      compartido de diapositivas (`.pptx`), guías de facilitador (`.pdf`), dinámicas de taller (`.docx`)
      e infografías didácticas con contador de descargas y subida colaborativa (`HubRecursos` en `/habitudes`);
      módulo móvil nativo de registro de visitas a liceos de La Vega con captura de evidencias fotográficas
      vía cámara del smartphone (`<input capture="environment" accept="image/*">`), selector de tanda,
      conteo rápido de estudiantes impactados (+5/+15/+30) y galería visual de evidencias en alta resolución
      con lightbox interactivo (`RegistroVisitaLiceo` y `GaleriaEvidencias`),
      respaldado por la migración `0043_habitudes_hub_y_evidencias_liceos.sql` y `scripts/seed-habitudes.mjs`.
- [x] **Inventario Institucional y Activos Fijos con Códigos QR (Módulo 30):** Catálogo de mobiliario,
      herramientas (Casa de Herramientas), tecnología, electrodomésticos y vehículos (migración `0040_inventario_activos_qr.sql`);
      captura y visualización de fotografías, generación automática e impresión de etiquetas con Códigos QR
      corporativos de alta resolución, y escáner móvil de cámara web in situ (`/administrativo/inventario/escanear`)
      con registro de actas de auditoría física y trazabilidad histórica.
- [x] **Arquitectura Móvil Nativa y Dock de Acceso Rápido:** Manifiesto PWA (`manifest.webmanifest`)
      en `src/app/manifest.ts` para modo standalone en iOS/Android sin barra de URL, barra inferior táctil
      con botón central elevado de acceso rápido táctil (`BarraInferior`) y cajón deslizable nativo
      (`CajonAccionesRapidas`) con atajos a cámara QR, rendición de comprobantes, tareas del día, agenda y Elly AI por voz.
- [x] **Agenda de Reuniones Institucionales para Todo el Personal (Sustitución de Psicología):** Agendamiento
      de reuniones institucionales para todo el personal y estudiantes (coordinación operativa, tutorías académicas,
      seguimiento vocacional, consejos de dirección y reuniones departamentales), respaldado por la migración
      `0044_agenda_institucional_reuniones.sql` y `scripts/seed-reuniones.mjs`; hub interactivo (`/reuniones`),
      soporte para modalidades presencial, virtual e híbrida con sala o enlace de Google Meet/Zoom, registro de
      participantes con roles y confirmación de asistencia, diálogo de redacción de minutas de acuerdos y compromisos,
      integración en tiempo real con el calendario general del personal (`/calendario`) y la agenda del estudiante
      (`/portal/estudiante/calendario`), y atajo táctil nativo en el cajón de acciones rápidas móvil.
- [x] **Gobierno de Permisos de Super Admin por Usuario (`/configuracion/permisos`):** Gestor interactivo
      para que el `super_admin` (`requerirPermiso("usuarios.administrar")`) audite los permisos base de cada usuario
      según su rol y configure excepciones granulares (`usuario_permiso`: conceder o revocar individualmente) con
      motivo justificado y registro en bitácora de auditoría (`audit_log`), filtros por módulo y opción de restablecer
      los permisos por defecto del rol.
- [x] **Rol Director de Habitudes (DH) y Supervisión Pedagógica:** Incorporación del rol institucional `dir_habitudes`
      ("Director de Habitudes (DH)", sigla oficial DH) con permiso `habitudes.supervisar` (`0045_director_habitudes_y_mapa_la_vega.sql`).
      Panel directivo en `/habitudes` (pestaña Supervisión) para monitorear el progreso de los profesores a su cargo,
      auditar evidencias fotográficas y horas impartidas, y gestionar la asignación de profesores y estudiantes a liceos.
- [x] **Mapa Interactivo Acotado a la Provincia de La Vega (Leaflet):** Componente cartográfico institucional
      (`MapaLaVega`) bloqueado estrictamente a los límites geográficos de la provincia de La Vega (`18.7000 <= lat <= 19.4500`,
      `-70.9500 <= lng <= -70.3500`, `maxBoundsViscosity: 1.0`), integrando sus 4 municipios (Concepción de La Vega,
      Jarabacoa, Constanza, Jima Abajo), distritos municipales y sectores.
      - **Uso 1:** Mapa de liceos en La Vega con profesores asignados, tandas y conteo de alumnos de Habitudes.
      - **Uso 2:** Ubicación georreferenciada de la vivienda de cada estudiante activo en su expediente (`perfil_vivienda`).
- [x] **Seguridad y RLS en Supabase (Linter rls_disabled_in_public):** Activación de Row Level Security (RLS) en todas las tablas de los esquemas `public` y `contabilidad` (migración `0046_habilitar_rls_todas_las_tablas.sql`), bloqueando accesos anónimos indebidos vía PostgREST y resolviendo al 100% las alertas de seguridad del Linter de Supabase sin alterar el acceso del backend vía pool superuser `pg`.
- [x] **Contabilidad, Fase 4:** Cajas y cuadre de caja completados (migración `0039_contabilidad_cajas_y_asignacion.sql`, reposición desde banco con `contabilidad.reponer_caja`, pantallas `/contabilidad/cajas`, `/contabilidad/cajas/[id]`, contador interactivo de arqueos por denominación DOP/USD en `/contabilidad/cajas/[id]/arqueo`, alertas automáticas de descuadre `diferencia_caja`, OCR inteligente de facturas de proveedores con asignación doble a solicitante y programa institucional, e importación/exportación a Excel .xlsx con auditoría).
- [ ] **Contabilidad, a validar con el contador:** la tasa de referencia para
      valorar dólares en pesos es la **venta** del BCRD
      (`contabilidad.tasa_referencia`); puede preferir compra o promedio.
- [ ] **Contabilidad:** la vista `public.transaccion` (compatibilidad con el
      panel general, `/reportes` y el asistente) está en dólares; un recibo en
      pesos sin tasa registrada para su fecha **no aparece ahí**. Se resuelve
      en la Fase 7, cuando esas pantallas lean los recibos directamente.
- [ ] **Contabilidad:** no hay pantalla de Configuración contable (§4.13): un
      banco nuevo, una cuenta real o las columnas del estado de cuenta se
      cargan por SQL. Antes de usar el módulo con cuentas reales.
- [ ] **Contabilidad:** los adjuntos se suben y se descargan (con bitácora),
      pero todavía no se pueden archivar desde la pantalla.
- [ ] **Datos de prueba en la base de desarrollo:** el recibo RI-000001
      «PRUEBA E2E» (RD$2,500.75) y una conciliación abierta de Santa Cruz DOP
      del 1 al 4 oct 2026. Se crearon al probar la Fase 2 en el navegador; en
      contabilidad nada se borra, así que se quedan (anular el recibo exigiría
      descartar antes su pareja en la conciliación).
- [ ] **Faltan claves de `landing`** en `messages/*.json`
      (`access_portal_desc`, `role_students`, `heroCarousel`, `searchPill`…):
      `npm run build` avisa `MISSING_MESSAGE` en `/`. Ya faltaban en
      `cca04bf`; `i18n:check` no las ve porque `page.tsx` usa varios
      espacios de nombres.
- [ ] **`npm run audit:ui` falla con 299 hex sueltos** en `.tsx` (sobre todo
      el `SEMAFORO` escrito como `bg-[#1E9E6A]` en solicitudes, patrocinadores,
      operaciones y perfil). Ya fallaba en `cca04bf`, antes de contabilidad (299; 288 tras retirar la pantalla vieja de `/contabilidad`). Lo nuevo de contabilidad no añade ninguno: las insignias del semáforo están en `INSIGNIA_SEMAFORO` de `paleta.ts`.
      Decidir si `scripts/auditar-ui.mjs` admite el `SEMAFORO` (la norma lo
      exige escrito así) o si pasa a un token.
- [ ] **Contabilidad:** `usuario_permiso` no tiene pantalla. Hoy una
      excepción solo se da por SQL; hace falta en `/configuracion` antes de
      que exista un auxiliar contable.
- [x] **DGII Formato 607 (Ventas e Ingresos para ISFLs):** Exportación oficial a Excel (.xlsx)
      conforme a la Norma General 06-2018 de la DGII en `/contabilidad/recibos`,
      procesando donaciones, recibos de ingresos institucionales, RNC/cédula de aportantes,
      NCF formal (B02 Consumidor Final / Donación), tipo de ingreso institucional y exención
      tributaria de ITBIS para fundaciones sin fines de lucro (Ley 122-05).
- [x] **Portal Habitudes y Hub de Recursos (`/habitudes`):** Redirección oficial del rol
      `habitudes` a su hub institucional `/habitudes` en `src/lib/rbac.ts` (en lugar de
      la ruta restringida `/expedientes`), con acceso al repositorio colaborativo
      de diapositivas, guías y dinámicas, registro móvil de visitas a liceos con fotos,
      y solicitudes de alta de candidatos vía `/administrativo/solicitudes`.
- [x] (cerrado 22 dic 2026, se borraron) Los dos `.drawio` de `docs/04-modelo-de-datos/` todavía dibujaban las
      tablas de psicología. Los `.md` y el `.dbml` ya están al día; los
      diagramas hay que rehacerlos en draw.io.
- [ ] En `docs/historico/borrador-tesis-nov-2026.md`, la fila de S8 (ahora «Solicitudes y
      aprobaciones») conserva las fechas planificadas del sprint viejo
      (26 oct–06 nov 2026) y figura como completada. Ajustar las fechas.
- [ ] Los avisos de un paso de solicitud sin comentario llevan en `mensaje` el
      código del estado (`aprobada`, `pendiente_direccion`): la campana
      traduce el `tipo` pero no el mensaje, que es dato. Si molesta, la campana
      puede traducir el mensaje cuando el tipo es `solicitud`.
- [ ] El lector de documento del expediente está construido y **no puede
      responder**: es la misma clave de Anthropic que
      devuelve 401. Las pantallas lo distinguen de un fallo pasajero y dicen
      «avisa al equipo técnico» en vez de invitar a reintentar en bucle.
- [ ] Decidir si los escaneos se guardan. Hoy **no**: el archivo va al modelo y
      se descarta, y lo que queda es el rastro en `extraccion_ocr` (modelo,
      confianza y campos leídos) con `documento_id` en NULL. Guardar documentos
      de identidad de menores es una decisión de política de datos, no un
      detalle técnico; el bucket privado está listo el día que se decida.
- [x] **Parámetros institucionales (25 oct 2026, migración `0061`).**
      `/configuracion/parametros` para `admin` y `super_admin`. Lo que estaba
      escrito en el código pasa a ser editable: horario del comedor (la
      portada, la página de comida, la acción de inscripción y la lista de
      cocina leen el mismo valor), índice, asistencia, horas de servicio y nota
      de 360 (el asistente los repite a estudiantes y personal, y por eso el
      reglamento dejó de ser un texto fijo), plazo de revisión de normas y
      correo de contacto. Solo se guarda lo que se aparta del valor normal.
      Los parámetros fiscales siguen en `/contabilidad/configuracion`, con su
      vigencia y su fuente legal. La Configuración quedó agrupada por tema.

- [x] El componente `EnConstruccion` (`src/components/layout/en-construccion.tsx`) **Ya no existe en el código (26 dic 2026).**
      se quedó **sin un solo uso** al construirse los siete esqueletos, y sus
      dos claves de i18n (`common.buildingTag`, `common.buildingTitle`) siguen
      en los dos diccionarios. Decidir si se borra —con las claves— o si se
      deja como herramienta para la próxima ruta que se abra antes de estar
      construida. No se tocó porque borrarlo arrastra una limpieza de i18n que
      nadie pidió.
- [ ] `academia.participantes` es un número **que se teclea**: no existe tabla
      de inscripción a una academia, así que no hay de dónde contarlo. La
      pantalla lo dice en voz alta. Si hace falta saber quién está en cada
      programa —y para pasar lista hace falta—, es una tabla nueva, no un
      número mejor mantenido.
- [ ] `academias/materiales`: si una transacción falla DESPUÉS de subir el
      archivo, el archivo queda huérfano en el bucket. Se anota su ruta en el
      registro del servidor para poder limpiarlo, pero **no hay barrido** que
      lo haga solo. Con el volumen de una fundación no urge; si algún día
      urge, es un `documento` sin `material` que lo nombre, que se encuentra
      con una consulta.
- [ ] `transaccion.categoria` es TEXT **sin CHECK** (migración 0011). La lista
      de siete categorías vive en `src/lib/finanzas.ts` y la respetan las dos
      pantallas, pero nada impide que un INSERT por SQL cree una octava. Si
      importa que la base lo sostenga, es una migración de una línea.

- [ ] (histórico: con Anthropic) `ANTHROPIC_API_KEY` en `.env.local` devolvía 401 — el chat IA y el OCR de
      expedientes no funcionan hasta tener una clave válida.
- [ ] Decidir el valor real de `envio_correo_patrocinador` (TEXT sin CHECK):
      la migración 0005 comenta `pendiente/enviado/no_aplica`, pero
      `docs/historico/prototipo-base44/prompt-formulario-expediente.md` y las etiquetas traducidas usan `sí/no/pendiente`.
- [ ] Nombres y edades de hermanos/hermanas en Expedientes: `docs/historico/prototipo-base44/prompt-formulario-expediente.md`
      pide campos de texto libre, el esquema solo tiene `hermanos_cantidad`.
      Elegir entre añadir columnas o usar filas de `familiar` (ya admite
      `hermano`/`hermana`).
- [ ] No se puede probar el login en local: la sesión la da Supabase Auth y el
      proyecto de Supabase original ya no existe. Falta un proyecto nuevo (o
      equivalente local) para crear las identidades de los 6 usuarios demo. Por
      esto tampoco se pudo probar visualmente, con sesión real de psicólogo, la
      edición de expedientes de más abajo — quedó verificada por SQL directo y
      `tsc`/`eslint`, no en el navegador.
- [ ] "Usa iconos, animaciones y efectos hover para todo el sitio y portales"
      (pedido en esta sesión): se aplicó con fuerza a lo que se tocó ahora
      (expedientes: salida, previsualización, borrado), pero un repaso de
      **todo** el sitio y los 6 portales es un trabajo grande y transversal —
      no se hizo un barrido general. Si se quiere, conviene tratarlo como
      tarea propia (posiblemente con `/design` o un barrido módulo por
      módulo), no colarlo dentro de otro pedido.

- [x] Los dos períodos que hay en la base están desfasados y la pantalla nueva **Superado: el período vigente sale de sus fechas (26 dic 2026).**
      los señala: `2026-I` sigue marcado `activo` pero terminó el 28 de abril, y
      `2026-II` sigue `planificado` aunque empezó el 5 de mayo. Mientras estén
      así, cada nota que se registre cae en el cuatrimestre equivocado. Son
      datos del seed: hay que poner los períodos reales de la Fundación desde
      `/academico/periodos`, no arreglarlo en código.
- [ ] `admin` (coordinación) **no tiene `calificaciones.registrar`** en
      `rbac.ts`, así que entra a `/academico/clases-360` y lee, pero no
      puede poner ni corregir la nota final de una inscripción (antes pasaba
      lo mismo en `/academico/calificaciones`, retirada en la `0047`). Se implementó respetando la base, que
      es la norma del proyecto. Si coordinación tiene que poder calificar, es
      un cambio en la tabla `rol_permiso` **y** en `rbac.ts`, no en la
      pantalla.
- [ ] **Decidir si la matrícula universitaria tiene tope.** No se implementó
      ninguno porque no existe: `materia` no tiene columna de capacidad y no
      hay máximo de créditos escrito en la base ni en la especificación.
      Inventar un número habría sido inventar una norma académica. La pantalla
      enseña el total de créditos elegidos y dice en voz alta que no hay tope.
      Si lo hay, hacen falta las dos cosas: la columna (o la constante) y la
      comprobación dentro del INSERT.
- [x] ~~`inscripcion` **no tiene el trigger** que sí protege a `inscripcion_360`
      ("solo becados"). La regla vive únicamente en
      `src/server/estudiantes/acciones-matricula.ts`, así que un script que
      escriba directo en la tabla se la salta. Si importa que la base la
      sostenga, es una migración de tres líneas copiando `solo_becado_en_360`.~~
      **Superado por la `0047`:** todo estudiante es becado, así que la regla
      ya no deja fuera a nadie; la propia `0047` borró `solo_becado_en_360`.
      Si `acciones-matricula.ts` aún comprueba el tipo, sobra.
- [ ] **Seis filas tienen la fecha de fin ANTES que la de inicio**, y la línea
      de tiempo las señala: tres asignaciones `[demo]` publicadas el 10 de
      agosto con vencimiento el 25 de julio, el 1 y el 6 de agosto; y tres
      tareas administrativas creadas el 28 de julio con fecha límite del 8, 18
      y 26 de julio. Las asignaciones son un dato mal puesto del seed. Las
      tareas puede que no lo sean —registrar una tarea vencida es legítimo—,
      pero entonces `created_at` no sirve como fecha de inicio y a `tarea` le
      falta una columna propia. Decidir cuál de las dos cosas es.
- [ ] `materia_360` **no guarda ni fechas ni período**. Su barra en la línea de
      tiempo se deduce de los períodos donde tiene inscritos, que es la única
      pista real, y una clase sin inscritos no se puede situar en el tiempo y
      no aparece. Si el programa 360 tiene calendario propio, le falta la
      columna. Desde la `0047` cada inscripción lleva su tanda (1 o 2, dos
      meses cada una), que ya sitúa la barra en la mitad del período que le
      toca; lo que sigue sin existir es la fecha exacta del corte entre tandas.
- [ ] `materia` no tiene fechas propias: hereda las del período, así que en
      el Gantt todas sus barras miden lo mismo (`curso` tenía el mismo
      problema y se fue con la `0047`). Está dicho en
      pantalla, pero si una materia puede empezar más tarde que su
      cuatrimestre, hace falta la columna.

- [x] Las notificaciones **se escriben pero no se leen**: crear una tarea deja **Hay campana desde hace meses: superado (26 dic 2026).**
      un aviso por asignado en `notificacion`, y no hay campana ni bandeja en
      el armazón donde verlos. Mientras no la haya, el aviso existe solo en la
      base. Es pantalla propia, pequeña, y encaja en el armazón (`app-shell`).
- [ ] La guía maestra nombra **cinco permisos que no existen** en `rbac.ts`:
      `estudiantes.leer`, `academias.leer`, `academias.escribir`,
      `reportes.leer` e `ia.consultar`. Los 19 reales están en `PERMISOS`. Al
      construir academias, servicios, reportes y chat IA hay que elegir con
      cuáles se cierran esas puertas (o añadirlos a `rol_permiso` y a
      `rbac.ts`, que es un cambio de base).

## Hechos el 4 de octubre de 2026 — cimientos de contabilidad

- [x] **Fase 2 (0036):** bancos y cuentas (Santa Cruz USD/DOP, DEMO), libro
      de banco, recibos de ingreso y comprobantes de egreso, transferencias
      con diferencia cambiaria y conciliación por CSV; contabilizar, anular y
      transferir son funciones de la base. `transaccion` pasó a recibos y
      quedó como vista. Retirados la pantalla vieja y `finanzas.escribir`; los
      gastos de Solicitudes los revisa ahora `contabilidad.aprobar`.
- [x] Adaptadores de banco (`src/server/contabilidad/bancos/`) sin layout
      inventado y monto en letras propio (es/en, DOP/USD).
- [x] Pruebas: `npm run db:probar:contabilidad` (19) y
      `npm run test:contabilidad` (53).

- [x] Esquema `contabilidad` con secuencias sin huecos, parámetros con
      vigencia, períodos, catálogo, fondos, categorías y asientos con cuadre
      diferido (0032); bitácora (0033); permisos finos y `usuario_permiso`
      (0034).
- [x] **0035:** la cadena de hash de la 0033 no se podía verificar (el
      disparador encadenaba por tabla, el verificador en global, el orden era
      aleatorio dentro de una transacción y el hash no cubría motivo, IP ni
      hora). Ahora es una cadena global con `orden` sin huecos, hash de la fila
      entera y un verificador que dice qué fila y por qué (`hueco`, `enlace` o
      `hash`). Además: nada se borra (DELETE y TRUNCATE prohibidos), los
      períodos cerrados no se tocan y los roles de la API pública no ven el
      esquema.
- [x] `requerirPermiso` resuelve los permisos por persona (rol + excepciones).
- [x] Restaurado `finanzas.escribir` del rol `contabilidad` en `rbac.ts`: se
      había quitado solo ahí (la base lo seguía dando) y la pantalla vieja de
      `/contabilidad` se quedaba sin escritura.
- [x] `npm run db:probar:contabilidad`: 13 pruebas, todas en verde.

## Hechos el 3 de octubre de 2026 — de psicología a ERP

- [x] **Psicología, fuera.** La Fundación cerró el departamento. Migración
      `0030`: las cuentas `psicologo` pasan a `admin`, se borran el rol, los
      permisos `psicologia.*`, las tres tablas clínicas, `estudiante.psicologo_id`
      y los avisos de tipo `cita`. Se borraron las tres rutas, el código del
      módulo, el script `db:asignar:psicologos` y el espacio `psychology` de
      los dos diccionarios. `audit_log` no se tocó: el visor sigue tapando el
      detalle de esas filas viejas.
- [x] **El expediente vuelve a administración, entero.** `admin` y
      `super_admin` leen, escriben y borran cualquier ficha; se acabó el
      aislamiento por fila de la `0025`. Las acciones comprueban el permiso, no
      el rol.
- [x] **Solicitudes y aprobaciones** (migración `0031`). Trámites del
      estudiante (constancia, carta, cita con administración, permiso, otro) y
      aprobaciones internas (alta de expediente, beca, gasto), con flujo por
      pasos, segundo nivel de dirección, separación de funciones, folio, línea
      de tiempo, avisos y auditoría. Pantallas `/portal/estudiante/solicitudes`
      y `/administrativo/solicitudes`. El portal administrativo cuenta lo que
      espera **tu** decisión, y las citas con administración salen en los dos
      calendarios (y se pueden mover desde el del personal).
- [x] **Documentación reescrita como ERP**: los `.md` de la raíz, `docs/` y
      `db/README.md`. `docs/tesis/fuentes/` y el CSV de ClickUp no se tocaron:
      son entregas ya hechas y datos de origen.
- [x] **`0030` y `0031` aplicadas en Supabase** el mismo día, cuando el
      proyecto volvió de la pausa. Sin respaldo, por decisión del usuario: las
      4 citas y 2 notas que se borraron eran las del seed de demostración. La
      cuenta de psicóloga quedó en `admin`, y `db:seed:portales` sembró las 3
      solicitudes de demostración.
- [x] Verificado: `tsc`, ESLint, `i18n:check` (1945 claves, simétricas),
      `next build`, la auditoría de color, y 52 comprobaciones del flujo
      contra PostgreSQL local (crear, duplicar, fechas pasadas, tomar,
      aprobar, dirección, rechazar sin motivo, separación de funciones,
      calendario, agenda y expedientes).

## Hechos el 6 de septiembre de 2026

- [x] **Lo que quedaba de `docs/estado/inventario-vs-fases.md`, construido.** Once cosas, y
      ninguna de ellas era una pantalla nueva de relleno:
      · **Campana de avisos** en la barra superior. `notificacion` se escribía
        desde la 0003 y no había forma de leerla. La lista y el contador salen
        de **una sola consulta** —`count(*) FILTER (WHERE NOT leida) OVER ()`,
        que las funciones de ventana se calculan antes del LIMIT— porque la
        campana se pinta en cada página interna y dos viajes al pooler por
        página, para siempre, por un número que casi siempre es cero, no.
        Pulsar un aviso lo marca leído **y** navega, en el mismo gesto; nada se
        borra, porque un aviso es el rastro de que a alguien se le dijo algo.
      · **#433 · Aviso al psicólogo.** La solicitud de cita y el aviso van en
        una sola transacción: si el aviso fallara aparte, la cita quedaría en
        la bandeja sin que nadie se enterara, que es el fallo que #433 cierra.
        `titulo` y `mensaje` son DATOS (el nombre del estudiante, su fecha
        preferida) y no una frase traducida: la tabla guarda una sola copia y
        quien la lee puede tener la interfaz en otro idioma. Lo que la campana
        traduce al pintar es la etiqueta del tipo.
      · **#423 · Registrar cita** desde el módulo, con las claves de i18n que
        ya estaban escritas. La comprobación de que el estudiante es suyo va
        **dentro del INSERT** (`INSERT ... SELECT ... WHERE e.psicologo_id`), no
        en un `if` previo: un `if` serían dos viajes, una rendija entre ambos y
        una segunda definición de la frontera de confidencialidad.
      · **#372 · Lector de documento en psicología.** Busca con `similarity()`
        de pg_trgm y no con `ILIKE`: el OCR devuelve «MARIA PEREZ» donde el
        expediente dice «María Pérez». **No elige por nadie**, ni con una sola
        coincidencia al 99%.
      · **#428 · Rastro de lectura del expediente.** Abrir una ficha escribe
        `expediente.consultado`. Va en la página y no en la consulta, que
        también la usa `generateMetadata`: ahí serían dos y tres filas por
        visita y el registro dejaría de contar aperturas.
      · **Visor de `audit_log`** (`/configuracion/auditoria`), solo
        `super_admin`. **Lo clínico se tapa en el SELECT**, no en la vista: las
        filas de citas y notas salen sin `datos` y sin `entidad_id`, así que el
        dato no sale de la base. La 0025 le quitó a `super_admin` los permisos
        de psicología y un visor que los devolviera por detrás sería peor que
        no tener visor. Queda dicho en la propia pantalla: desde el sitio **no
        se puede auditar el contenido** de psicología.
      · **Configuración**: cuentas del equipo (se enumeran; gestionarlas sigue
        siendo `/administrativo/personal`, y se enlaza), los siete roles con sus
        permisos **recorriendo la misma función que decide los accesos**, y el
        aviso de que los parámetros institucionales no existen como tabla.
      · **Alta de expediente**: seis tablas en una transacción. Los tres
        perfiles se insertan aunque vengan vacíos, para que no exista el estado
        intermedio de un expediente sin `perfil_vivienda` —cualquier consulta
        futura que los una con `JOIN` en vez de `LEFT JOIN` haría desaparecer al
        estudiante de su propia lista—. Al terminar lleva a la ficha creada.
      · **Lector de documento en el alta**: precarga nombre, cédula y fecha con
        el porcentaje de confianza a la vista. Solo en el alta: en la edición,
        precargar encima de lo escrito no es una ayuda. Y avisa de que
        precargar reemplaza, porque los campos son no controlados y la precarga
        los remonta.
      · **Gráfico de tendencia** en la ficha, con el eje **fijo de 0 a 4** —con
        eje automático, un estudiante entre 3.6 y 3.8 dibujaría una montaña
        dramática— y la línea de prueba académica dibujada siempre. Se agrupa
        en JavaScript a propósito: el índice sale de `notasDelEstudiante`, que
        usa el gpa guardado cuando existe, y agrupar en SQL obligaría a escribir
        la escala de conversión dentro de la consulta.
      · **Calendario del docente**: lo que vence en sus clases, sobre las tres
        vías que puede dar, enlazadas por la clave del docente y nunca por su
        nombre (la 0019 existe por eso). Antes abría el calendario, no veía nada
        suyo y no volvía.

- [x] **Comprobado contra la base local, no solo con `tsc`.** Las doce consultas
      nuevas corridas de verdad, y las escrituras —el alta de expediente en sus
      seis tablas, el registro de cita, el aviso, el marcado de la campana, el
      rastro del OCR y el del expediente— dentro de una transacción con
      `ROLLBACK`. Se comprobó además que el INSERT del registro **no casa
      ninguna fila** con un psicólogo ajeno, y que el visor devuelve la fila
      clínica con `datos` y `entidad_id` en NULL y `reservado` en cierto. La
      base quedó como estaba. `npm run build`, `tsc`, `lint`, `i18n:check`
      (1998 claves, es/en simétricos) y el grep de color, en verde. **Lo que no
      se pudo probar sigue siendo el navegador con sesión real**: no hay
      proyecto de Supabase.

- [x] **El PostgreSQL local estaba migrado solo hasta la 0024.** Le faltaban las
      cinco últimas, así que `asignacion.curso_id` (0028) y `materia_360`
      (0027) no existían y media docena de consultas del repo no se podían
      probar contra él. Aplicadas con `npm run db:migrate`, que es idempotente.

- [x] **Los siete esqueletos que quedaban, construidos.** No queda ninguna
      pantalla que avise de que no está hecha. Uno por uno:
      · **`/contabilidad`** — movimientos con alta, corrección y borrado,
        filtros en la URL (concepto/referencia, tipo, categoría y mes) y
        reparto por categoría. **Las sumas se hacen en SQL**: `monto` es
        NUMERIC y `pg` lo entrega como texto para no perder precisión, así que
        el `::float8` va siempre DESPUÉS del `sum()`. Las cifras salen del
        conjunto filtrado entero, no de las 200 filas que se pintan. El
        selector de mes sale de **los meses que tienen algo**, no de los
        últimos doce: un mes vacío en el desplegable invita a elegirlo y
        encontrarse la pantalla en blanco. Ni verde ni rojo: azul entra, negro
        sale, con el signo escrito delante.
      · **`/portal/contabilidad`** — las cuatro cifras del mes en curso y los
        seis últimos movimientos. **El mes lo decide la base**, no el reloj de
        nadie: `date_trunc('month', CURRENT_DATE)`.
      · **`/academias/programas`** — catálogo con filtros en la URL. Borrar
        exige vaciar el programa primero, porque `material.academia_id` es ON
        DELETE CASCADE y el borrado se llevaría sus guías en silencio: el
        diálogo dice cuántas hay y propone `inactiva`.
      · **`/academias/materiales`** — repositorio agrupado por programa, con
        archivo (bucket privado), enlace, o los dos. **La descarga es un botón,
        no un enlace pintado**: firmar 300 enlaces por visita para los que
        nadie va a pulsar sale carísimo, y un enlace firmado al pintar sigue
        valiendo diez minutos después de retirarle el acceso a esa cuenta.
      · **`/reportes`** — tres pestañas con las gráficas del panel, reutilizadas
        tal cual. **El permiso cierra pestañas, no la puerta.**
      · **`/chat-ia`** — el asistente interno, en la misma pantalla que el del
        estudiante. **Psicología no entra nunca**, ni el recuento; el resto del
        contexto se recorta con los permisos de quien pregunta.
      · **`/sitemap`** — recorre `menuDe(rol)` para los siete roles. Ni una
        lista escrita a mano.

- [x] **Cuatro cosas que se quitaron de en medio por el camino**, todas por el
      mismo motivo: había dos copias de algo que tiene que ser una.
      · `balanceDelMes()` del panel y el balance del portal de contabilidad
        eran la misma consulta escrita dos veces; ahora el panel delega en
        `resumenDelMesEnCurso()` de finanzas. Lo mismo con `flujoFinanciero()`
        y `flujoMensual()`.
      · El POST a Supabase Storage estaba escrito tres veces, con su cabecera y
        su manejo de error. Ahora es uno, con el `upsert` como parámetro: la
        foto y la entrega SUSTITUYEN, un material de academia no debe poder
        pisar a otro.
      · `enlaceDeEntrega()` firma cualquier objeto del bucket privado, no solo
        una entrega: se llama `enlaceDeDocumento()`.
      · El componente del chat del estudiante ahora recibe su Server Action por
        prop y lo comparten los dos asistentes. Duplicarlo habría duplicado el
        desplazamiento al último mensaje, el "pensando" y once mensajes de
        error, y el segundo se habría quedado atrás en el primer arreglo.

- [x] **Comprobado contra la base de datos local**, no solo con `tsc`: las 21
      consultas nuevas se corrieron contra el PostgreSQL local, y las
      escrituras (INSERT, UPDATE, DELETE de transacción, academia, documento y
      material) dentro de una transacción con `ROLLBACK`. Se verificaron de
      paso las dos sutilezas: una fecha vacía conserva la que había, y un
      material que se edita sin archivo nuevo conserva su documento. `npm run
      build`, `npx tsc --noEmit`, `npm run lint`, `npm run i18n:check` (1930
      claves, es/en simétricos) y el grep de color, todos en verde. **Lo que no
      se pudo probar es en el navegador con sesión real**: sigue sin haber
      proyecto de Supabase, así que no se puede entrar (ver más abajo).

- [x] **[`docs/estado/inventario-vs-fases.md`](../historico/estado/inventario-vs-fases.md)**: los dos documentos
      que describen el sitio módulo a módulo —«Módulos por portal» (8 de agosto,
      que ya estaba en el repo como `docs/referencia/modulos-por-portal.md`) e «Inventario de
      módulos y submódulos» (31 de julio, que **no estaba en ninguna parte**)—
      refundidos en una sola lista, con cada línea cruzada contra su sprint y
      contra el código que existe hoy.
      · **Se añadió la columna que a los dos les faltaba: el estado.** Un
        inventario que no dice qué está construido se lee como una promesa.
      · Los dos describen el prototipo Base44 en JSX, así que los desfases que
        se repetían en cada página (roles `profesor`/`administrativo`/`psicologia`,
        el correo que no existe, los colores por matiz, `RoleContext.jsx`) se
        anotan **una vez** en §1 y no en cada fila.
      · §6 recoge lo que el inventario pide y **no se va a construir**, con el
        motivo: el selector `/portal/cursos-tecnicos`, `/portal/estudiante-ct`,
        el correo y los emojis por tipo.

- [x] **Servicios mensuales** (`/servicios-mensuales`) y **Lista de comida**
      (`/inscripcion-comida`), las dos entradas que faltaban de la guía.
      · **La planilla se guarda al marcar, sin botón.** Es una lista de
        asistencia de decenas de filas: obligar a pulsar "guardar" al final
        significa que un despiste pierde media hora de trabajo, y un botón por
        fila llenaría la pantalla de botones. Una casilla = una escritura, con
        `ON CONFLICT DO UPDATE` sobre el `UNIQUE (estudiante_id, mes)`: sin
        preguntar antes si la fila existe, que serían dos viajes y una rendija
        entre ambos.
      · **La casilla vuelve a su sitio si la escritura falla.** Una casilla que
        se queda marcada tras un error es peor que una que no se deja marcar:
        dice que el dato está guardado cuando no lo está.
      · **La fila se crea al marcar, no antes.** No se rellena la tabla con un
        registro en blanco por estudiante y mes: "no marcado" y "marcado que
        no" significan lo mismo aquí, y las filas vacías serían datos que no
        dicen nada. La planilla une por LEFT JOIN.
      · **La hora de corte del comedor no se repite.** Sale del mismo SQL que
        ya usaban `/comida` y la acción de inscripción; si mañana cierra a las
        9:00, el cambio es en un sitio. Igual con "hoy" y con "el mes actual":
        los decide la base, porque un servidor en otro huso abriría el día o el
        mes equivocado justo a primera hora, que es cuando se usan.
      · **La hoja impresa se compone con clases `print:`** sobre la misma
        pantalla, no con un CSS aparte: lo que sobra al imprimir se marca donde
        está y no hay una segunda versión que mantener. El único JavaScript de
        las dos pantallas es el botón de imprimir, porque `window.print()` no
        se puede llamar desde el servidor.
      Probado contra la base: la planilla crea y actualiza sin duplicar (el
      UNIQUE aguanta), un id inventado escribe 0 filas, y los doce meses se
      generan con `generate_series` desde `CURRENT_DATE`.

- [x] Corregido sobre la marcha un comentario que mentía: escribí que el
      selector de mes "se envía al cambiar", y la pantalla es de servidor —no
      hay dónde colgar un `onChange`—. Lleva su botón, como las demás barras de
      filtro del sistema.

- [x] **Portal administrativo** (`/portal/administrativo`), con el modelo
      corregido. Yo lo había cuestionado por redundante con `/dashboard` y me
      equivoqué: «administrativo» **es el rol `admin`**, y ese portal es donde
      converge todo el sistema, absorbiendo lo de los otros cinco portales.
      Cuatro bloques, y el orden es el argumento:
      1. **Lo que espera una decisión**, primero, porque es lo único con
         alguien al otro lado. Siete avisos —tareas urgentes y vencidas,
         entregas por calificar, becados sin patrocinador, períodos
         incoherentes, citas sin confirmar, materias sin período— y **cada uno
         enlaza a la pantalla donde se resuelve**: un aviso que no se puede
         accionar es decoración. Los que están en cero no se dibujan, para que
         no escondan al que sí tiene número.
      2. **Doce cifras** de todos los módulos, en una sola consulta con
         subconsultas: doce viajes al pooler para pintar una pantalla de
         entrada es justo lo que la hace sentir lenta.
      3. **Todos los módulos**, derivados de `menuDe(rol)` —el MISMO menú que
         la barra lateral— en vez de una lista escrita a mano. Una rejilla
         copiada se desfasa la primera vez que alguien añade una pantalla;
         esta no puede, y hereda el filtrado por permiso.
      4. **La actividad reciente**: primera pantalla del sitio que lee
         `audit_log`. No muestra la columna `datos` —ahí va el detalle de cada
         cambio, incluida la nota de una calificación— porque una tira de
         actividad en la entrada no es sitio para eso.
      `/dashboard` se queda como la pantalla de gráficas, con su propia entrada
      en el menú debajo del portal. Comprobado contra la base: 7 tareas
      vencidas, 4 urgentes, 1 entrega por revisar, 1 becado sin patrocinador y
      los 2 períodos incoherentes salen todos.

- [x] **Becas** (`/patrocinadores/becas`). Decisión tomada por el usuario:
      **manda `asignacion_beca`**, no `estudiante.patrocinador_id`.
      · La tabla tiene monto, fechas y estado propios, así que aguanta el
        histórico: un becado puede haber pasado por tres patrocinadores y las
        tres etapas quedan. La columna suelta no puede guardar eso.
      · `estudiante.patrocinador_id` se conserva como **espejo**, sincronizado
        en la misma transacción. No se deja en NULL porque es una clave ajena
        real del esquema, y una columna que existe y no dice nada es una trampa
        para el siguiente que consulte por SQL. El recuento de becados del
        directorio pasó a contar por `asignacion_beca`: contar por el espejo es
        cómo empiezan a divergir dos cifras que deberían ser una.
      · Cambiar de patrocinador **cierra** la beca anterior (`finalizado`, con
        la fecha de hoy) y la conserva. Desvincular hace lo mismo: no borra.

- [x] **Un fallo de ORDEN dentro de una transacción, encontrado probando contra
      la base.** La primera versión de `asignarBeca` cerraba la beca activa
      ANTES de abrir la nueva. Con un patrocinador inactivo, el INSERT no casa
      ninguna fila —que es lo correcto— pero el cierre ya se había ejecutado:
      **un intento fallido dejaba al becado sin patrocinador**. Y la transacción
      no protege de esto, porque para PostgreSQL las tres sentencias fueron
      bien; simplemente una afectó a cero filas. `tsc` y `eslint` tampoco lo
      ven. Corregido invirtiendo el orden —abrir primero, y solo si hay fila,
      cerrar las anteriores con `id <> $nueva`— y reverificado: ahora un intento
      fallido conserva el patrocinador que hubiera.

- [x] **Patrocinadores** (`/patrocinadores`): directorio con alta, edición,
      filtros en la URL (nombre o país, tipo, estado) y cifras de cabecera.
      · **El aporte mensual suma solo los activos.** Un patrocinador inactivo
        conserva su `monto_mensual` como histórico, pero ya no aporta: meterlo
        en el total daría una cifra de ingresos que no entra por la puerta.
        Comprobado con datos de prueba: 250 + 150,50 = **400,50**, dejando
        fuera un inactivo de 999,99.
      · **Las cifras salen de una consulta agregada aparte**, no de contar las
        filas visibles: la lista está topada en 200.
      · **No hay borrado**, y no es un olvido: `estudiante.patrocinador_id` es
        ON DELETE SET NULL y `asignacion_beca.patrocinador_id` es CASCADE, así
        que borrar dejaría a los becados sin origen de fondos y se llevaría el
        historial de aportes. Para retirar a alguien está `inactivo`.
      · El dinero va en el **azul de la marca**, nunca en verde, siguiendo lo
        que `MOVIMIENTO` ya fija para lo que entra. Y se formatea con
        `Intl.NumberFormat('en-US')` fijo y no con el idioma de la interfaz:
        son dólares, y "US$ 250,00" en español frente a "$250.00" en inglés
        sería la misma cifra escrita de dos formas.
      · Este módulo **no traía la copia escrita** (a diferencia de académico y
        operaciones): el espacio `sponsors` se redactó entero, 26 claves en
        los dos idiomas.

- [x] **Proyectos** (`/administrativo/proyectos`). Con esto el Sprint 2 queda
      hecho salvo el portal que se cuestiona más arriba.
      · **El avance se cuenta, no se escribe.** `proyecto.progreso` existe desde
        la 0009 y esta pantalla ni lo enseña ni deja tocarlo: es un número
        puesto a mano que se queda viejo en cuanto alguien cierra una tarea. En
        la base dice **0%** en los tres proyectos, mientras el avance real es
        33% y 25%. Se cuentan tareas completadas sobre tareas vivas, que es lo
        que `newProject.progressHint` ya prometía antes de que la pantalla
        existiera.
      · **Las canceladas salen del denominador.** Si contaran, cancelar una
        tarea haría BAJAR el avance, que es lo contrario de lo que significa
        cancelarla. Comprobado: cancelar una tarea de un proyecto lo lleva de
        33% a 50%.
      · **Un proyecto sin tareas dice "Sin tareas", no 0%.** No es lo mismo: el
        0% afirma que se empezó y no se ha avanzado, y una lista de proyectos
        recién creados con barras vacías hace parecer que el equipo está
        parado.
      · **No hay botón de borrar, a propósito**: `tarea.proyecto_id` es
        ON DELETE SET NULL, así que borrar un proyecto deja sus tareas sueltas y
        sin rastro de a qué pertenecían. Para retirar una iniciativa están
        `pausado` y `completado`.

- [x] **Tablero de tareas** (`/administrativo/tareas`), primer trozo del
      Sprint 2.
      · **Arrastrar no es la única forma de mover.** Con solo arrastre, quien
        navega con teclado o con lector de pantalla no puede cambiar una tarea
        de columna. Cada tarjeta lleva además un botón que la empuja a la
        siguiente, y las dos formas llaman a la misma acción. El arrastre es
        HTML nativo, el mismo que ya usa el calendario: sin librería nueva.
      · **Crear una tarea es UNA cosa que toca cuatro tablas**, así que va en
        `enTransaccion()`: `tarea`, `tarea_asignado`, `evento` (solo si hay
        fecha límite: `evento.fecha` es NOT NULL) y `notificacion`. Si la tarea
        entrara y el aviso no, alguien tendría trabajo asignado sin enterarse.
      · **Primera pantalla que usa `tarea.visibilidad`.** La columna existe
        desde la 0009 y no la miraba nadie: el calendario filtra por asignación
        y punto. Aquí `todos` la ve cualquiera con `operaciones.leer`,
        `asignados` solo quien la lleva, y con `operaciones.escribir` se ven
        todas. La condición va en el WHERE, no en el navegador.
      · **Se corrigió una promesa que el sistema no puede cumplir.** La copia ya
        escrita decía "se avisa por correo a cada asignado" y este proyecto
        **no tiene ninguna infraestructura de correo** (ni nodemailer, ni
        Resend, ni SMTP). Prometer un correo que nunca sale es peor que no
        prometer nada: alguien deja de avisar por su cuenta creyendo que el
        sistema ya lo hizo. Ahora dice "un aviso en el sistema", que es lo que
        de verdad ocurre.
      Comprobado contra la base: el tablero reparte 5/3/2 en las tres columnas
      y ordena por prioridad; el alta deja 2 asignados, 2 notificaciones y 1
      evento; mover a completada cierra el evento; y asignar a un id inventado
      crea 0 filas. La regla de visibilidad se probó forzándola —las 10 tareas
      del seed son `todos`—: marcando dos como `asignados`, el docente pasa de
      ver 10 a ver 9 (pierde la ajena, conserva la suya) y coordinación sigue
      viendo 10.

- [x] **Un fallo que ni `tsc` ni `eslint` ven, y que conviene no repetir**: el
      tablero es cliente e importaba `COLUMNAS` —un **valor**— desde
      `@/server/operaciones/consultas`. Eso arrastra `@/lib/db` y con él el
      driver `pg` entero al navegador, que pide `fs` y `net` y devuelve **500**
      en la página. Los tipos se borran al compilar, así que `import type` de
      un archivo de consultas es seguro; un valor, no. Se movió a
      `src/lib/operaciones.ts`, que es donde el proyecto ya guarda el
      vocabulario compartido (`expedientes.ts`, `psicologia.ts`, `notas.ts`).
      Revisado que **ningún otro componente cliente** importe valores de un
      archivo de consultas: era el único.
      Es el mismo tipo de fallo que el del icono de `lucide-react` cruzando la
      frontera servidor→cliente: solo aparece con la página cargada de verdad.

- [x] Los dos errores de ESLint de `portal/psicologia` (las comillas rectas
      alrededor de `motivo_estudiante`, que `react/no-unescaped-entities`
      rechaza en JSX). Se cambiaron por comillas tipográficas y no por las
      españolas «»: esa misma línea se pinta en los dos idiomas, y «» sería
      incorrecto en inglés. También se quitó el `eslint-disable no-var` que
      sobraba en `src/lib/db.ts`: esa regla no está activa, así que ESLint
      avisaba de la directiva inútil. El `var` se queda —una declaración
      global solo se engancha a `globalThis` con `var`— y ahora lleva escrito
      el porqué. **`npx eslint .` sobre el repo entero está completamente
      limpio: 0 errores y 0 avisos.**

- [x] **Línea de tiempo (Gantt)** en `/calendario/gantt`, con las cuatro
      familias acordadas: períodos y materias, tareas y entregas, proyectos y
      tareas administrativas, y cursos técnicos con clases de 360.
      · **Va aparte del calendario**, no como quinta vista de `EventManager`:
        ese componente es cliente, arrastra para mover y gira alrededor de un
        mes; esto es de servidor, no escribe nada y gira alrededor de un tramo
        largo. Meterlo dentro habría cargado el componente más grande y
        delicado del proyecto con cuatro consultas que no son suyas.
      · **Sin JavaScript de cliente**: filtros con `form method="get"`,
        casillas nativas para elegir familias, y barras posicionadas con
        porcentajes calculados en el servidor.
      · **Dos tramos, y ninguno inventado.** Por período (la unidad con la que
        ya piensa la institución) o **autoajustado a los datos**, del primero
        que empieza al último que acaba. Hizo falta porque los períodos de la
        base (ene–ago) no cubren dónde vive todo lo demás (jun–oct), así que el
        tramo por período salía casi vacío; la alternativa habría sido inventar
        "los próximos 90 días", y ese número no sale de ningún sitio.
      · **Lo que el esquema no da se dice con palabras**, en vez de dejar que
        alguien deduzca que no existe: materias y cursos no tienen fechas
        propias, `materia_360` no tiene ni fechas ni período, y las filas sin
        fechas se cuentan y se anuncian en vez de desaparecer sin más.
      · Quién entra: `operaciones.leer`, `academico.escribir` o
        `calificaciones.registrar`. **`academico.leer` a secas no vale** —lo
        tiene el rol `estudiante`— y cada familia se dibuja solo si su permiso
        está, así que psicología ve los proyectos y no lo académico.
      Comprobado contra la base: 24 barras (18 dibujables), tramo autoajustado
      2026-01-07 → 2026-10-26, la marca de hoy al 82.5% del eje y **ninguna
      barra se sale**. De paso destapó las seis filas con fechas invertidas del
      pendiente de arriba.

- [x] **Selección de materia del estudiante** (`/portal/estudiante/prematricula`):
      la pantalla deja de ser solo lectura. Dentro de la ventana de
      prematrícula, el becado se inscribe y se quita él mismo; fuera de ella
      vuelve a ser exactamente lo que era.
      · **La ventana es la MISMA que la de Global Effect 360**, no una nueva:
        `ventana_prematricula` cuelga de `periodo`, no de un programa. Un
        cuatrimestre tiene una prematrícula, se anuncia una vez y vale para
        todo lo que se matricula en él. Duplicarla por programa habría
        permitido que el mismo período estuviera abierto para 360 y cerrado
        para la carrera.
      · **La ventana se comprueba dentro del INSERT**, no antes con un `if`:
        entre leer la hora y escribir la fila pasa un rato, y el borde de la
        ventana es justo cuando media promoción está pulsando el botón. Mismo
        molde que `@/server/global360/acciones`, a propósito — si una de las
        dos comprobara la ventana de otra manera, tarde o temprano una la
        comprobaría mal.
      · **La ventana tiene que ser la del período de la materia** (`v.periodo_id
        = m.periodo_id`). Es la diferencia con 360, donde la materia no tiene
        período propio y hereda el de la ventana. Sin ese JOIN, una ventana
        abierta para el cuatrimestre que viene dejaría matricularse en materias
        del anterior.
      · **Quitarse borra la fila en vez de marcarla `retirada`**: mientras la
        ventana está abierta nadie ha cursado nada, así que corregir una
        elección no es un abandono que registrar. Retirarse con el período ya
        empezado es otra cosa y no pasa por aquí.
      Probado contra la base en una transacción que se deshace, los ocho casos:
      sin ventana → 0 filas; ventana de otro período → 0; ventana anunciada
      pero no abierta → 0; ventana abierta → 1; repetida → 0 y detectada como
      repetida; quitarse con ventana abierta → 1; quitarse una ya aprobada → 0;
      quitarse con la ventana cerrada → 0.

- [x] **Portal del profesor** (`/portal/profesor`): cerrado, y con él el
      Sprint 1 entero.
      · Los **KPIs ya llevan cifras**. Iban vacíos a propósito mientras no eran
        de verdad —un banner con cuatro ceros informa menos que uno sin
        cifras—, y ahora salen de `cifrasDocente`: cursos activos, estudiantes,
        notas registradas y entregas por revisar.
      · **El portal no edita nada, a propósito.** Registrar una nota, publicar
        una tarea o revisar una entrega se hacen en `/academico/calificaciones`
        y `/academico/cursos`, donde vive cada formulario con sus
        comprobaciones. Duplicar el formulario de revisión aquí serían dos
        sitios que mantener y dos donde equivocarse al cambiar las reglas.
      · **Tres listas separadas** —cursos técnicos, materias universitarias y
        clases de Global Effect 360— y no una sola: son tres programas
        distintos, y juntarlos obligaría a leer una etiqueta en cada fila para
        saber de qué se habla. (Desde la `0047` son dos: los cursos técnicos
        se retiraron y las clases de 360 se gestionan en `/academico/clases-360`.)
      · El bloque de entregas por revisar solo se dibuja **cuando hay alguna**:
        es lo único de la pantalla con alguien esperando al otro lado, y con
        cero el KPI ya lo dice.
      Hizo falta una consulta nueva, `materiasDelDocente`, que filtra por
      `profesor_usuario_id` y nunca por el nombre: para eso añadió la 0019 la
      clave ajena. Comprobado contra la base con el docente real (Roberto
      Gómez: 1 curso técnico con 3 notas y promedio 80.33, 1 materia
      universitaria con 1 inscrito y 2 tareas, 0 clases de 360).
      También se corrigió una etiqueta: `teacherPortal.stats.students` decía
      "Inscritos" y la cifra cuenta a quien tiene **alguna nota** en el curso,
      no a los matriculados (`curso.inscritos` es un contador a mano que se
      queda viejo). Ahora dice "Estudiantes".

- [x] **Historial académico** (`/academico/historial`): una fila por estudiante
      con su índice acumulado sobre 4.00, cómo cerró (aprobadas, en prueba,
      reprobadas) y el detalle de sus materias cerradas.
      Tres cosas que decidieron el diseño:
      · **El índice no se recalcula nunca.** Se lee tal como está guardado en
        `historial_calificacion.gpa`, siguiendo el aviso de la 0006: la escala
        de conversión puede cambiar de un año a otro, y un 3.70 guardado que se
        recalcula desde la nota sale 4.00. Es el mismo `avg(gpa)` que ya usaba
        expedientes, no una fórmula nueva.
      · **Dos ámbitos en la misma fila, a propósito**: el índice es SIEMPRE de
        todo el historial aunque haya un cuatrimestre elegido —es acumulado y
        decide la beca; verlo cambiar al filtrar daría a entender que la
        Fundación lo calcula por período—, mientras que lo contable (materias,
        promedio, aprobadas) sí respeta el filtro. Se resuelve con `FILTER`
        sobre los agregados, no metiendo el cuatrimestre en el WHERE.
        **Fallo propio corregido sobre la marcha**: la primera versión del
        resumen de cabecera sí lo metía en el WHERE, así que al filtrar la
        cabecera decía 2.67 y cada fila 2.83 — dos números para lo mismo en la
        misma pantalla, y el de arriba era el que no significaba nada.
        Comprobado contra la base antes y después.
      · **Ni una línea de JavaScript de cliente.** La pantalla no escribe nada,
        así que buscar, filtrar y abrir el detalle de alguien son un
        `form method="get"` y dos enlaces: funciona sin JS, el enlace del
        detalle se puede compartir, y no viaja ningún componente al navegador.
        El detalle se consulta solo del estudiante que se abre.

- [x] **Calificaciones** (`/academico/calificaciones`, retirada en la `0047`): registro, corrección y
      borrado de las notas por evaluación de los cursos técnicos, con búsqueda
      por estudiante o curso y filtro de período, otra vez en la URL.
      Tres decisiones que valen la pena anotar:
      · **La puerta no es `academico.leer`**, que es lo primero que uno
        escribiría: ese permiso lo tiene también el rol `estudiante`, así que
        habría abierto a cada estudiante las notas de todos los demás. Entran
        tres permisos alternativos —`calificaciones.registrar` (quien califica),
        `academico.escribir` (coordinación) y `expedientes.leer` (psicología)—
        y **escribir lo decide solo el primero**.
      · **Las cifras de cabecera y la distribución salen de una consulta
        agregada aparte**, no de contar las filas que se pintan: la lista está
        topada en 500 y un promedio de las 500 notas más recientes disfrazado
        de promedio general es peor que no dar promedio.
      · **Las bandas no traen umbrales propios.** Los cuatro tramos
        (`gradeBand.*`) se derivan de `TRAMOS` en `src/lib/notas.ts`, y el
        `count(*) FILTER` del SQL recibe esos umbrales **como parámetros**
        (`UMBRAL_BANDA`) en vez de llevar 90/70/60 escritos dentro. Con los
        números en la consulta habría dos escalas esperando a divergir.
      La frontera del docente se probó contra la base de verdad, dentro de una
      transacción que se deshace: con el id de un curso ajeno, el INSERT y el
      UPDATE devuelven **0 filas** y no escriben nada. Y la suma de las cuatro
      bandas cuadra con el total.

- [x] **Períodos** (`/academico/periodos`): la pantalla existe. Era un
      `EnConstruccion` y es la raíz de todo el módulo —una materia, un curso y
      una matrícula cuelgan de un período—, así que sin ella no había forma de
      abrir un cuatrimestre sin entrar por SQL.
      Alta, edición y baja con sus cifras (materias, cursos e inscripciones que
      cuelgan de cada uno), y **avisos de incoherencia**, que es lo que esta
      pantalla hace y ninguna otra: un período marcado `activo` cuyas fechas ya
      pasaron sigue recibiendo notas como si fuera el cuatrimestre en curso, y
      uno `planificado` que ya empezó las manda al anterior. Los dos casos son
      invisibles leyendo una lista de fechas y los dos ensucian el historial de
      forma que cuesta deshacer. Se comparan contra `CURRENT_DATE` **en la
      base** y no con `new Date()` en el navegador: el reloj del dispositivo de
      quien mira no puede decidir qué cuatrimestre está en curso.
      Al probarlo contra la base real saltaron los dos avisos a la vez — ver el
      pendiente de arriba.
- [x] **Materias** (`/academico/materias`): catálogo completo de las materias
      universitarias, con búsqueda por nombre/código/profesor y filtro por
      período. Los dos van en la URL (`?q=` y `?periodo=`) y no en estado de
      cliente, como ya hacían las calificaciones del estudiante: el enlace se
      puede compartir y recargar, y la lista se recorta en SQL en vez de traer
      el catálogo entero para esconder la mayoría. El `periodo` de la URL se
      valida como UUID antes del SQL, porque `$1::uuid` con una cadena que no
      lo es revienta la consulta y un enlace viejo no debe tumbar la pantalla.
      El profesor se elige en **un solo campo** con tres formas —nadie, un
      usuario del sistema, o alguien externo con el nombre a mano—. Van juntas
      y no en dos campos porque son excluyentes: con dos, un formulario
      manipulado podría dejar la fila diciendo que la materia es de un usuario
      y de otra persona a la vez. El nombre del usuario elegido se copia **en
      el servidor** desde `usuario`, no del formulario, para que la columna de
      texto siga sirviendo de registro histórico (que es para lo que la 0019 la
      conservó).
- [x] Borrar en el catálogo no borra a ciegas. Las dos tablas cuelgan de claves
      ajenas en cascada —borrar un período se lleva sus inscripciones; borrar
      una materia, su matrícula y sus tareas con las entregas dentro—, así que
      la acción cuenta las dependencias primero y devuelve `tiene_datos` **con
      el detalle**. El diálogo cambia de cara y enumera qué cuelga y cuánto: no
      es un "no se puede", es la lista de lo que se perdería, que es con lo que
      se decide si lo que toca es archivar (`completado` / `inactiva`) en vez
      de borrar. El componente (`acciones-fila.tsx`) es uno solo para las dos
      pantallas a propósito: si en una se pregunta antes y en la otra no, la
      que no pregunta acaba borrando matrícula por un clic de más.
- [x] Los textos ya estaban escritos. `messages/es.json` y `en.json` traían
      completo y simétrico todo el espacio `academic` —`terms`, `subjects`,
      `rowActions`, `teacherPicker`, `editTerm`, `editSubject`— de una sesión
      anterior que redactó el copy sin construir las pantallas. Se usó tal cual
      y solo hizo falta añadir una clave, `rowActions.deps.tasks`, para poder
      decir cuántas tareas se perderían al borrar una materia.
- [x] Verificado: `tsc --noEmit` limpio, `eslint` 0 errores sobre lo nuevo,
      `npm run i18n:check` en verde (1466 claves, es/en simétricos), los greps
      de color a cero, y las rutas responden en el servidor de desarrollo.
      Como el login sigue sin poder probarse en local (falta el proyecto de
      Supabase — pendiente de arriba), **el SQL de las dos pantallas se ejecutó
      directamente contra la base**: los conteos, la búsqueda, el filtro por
      período, la lista de docentes asignables y las dos consultas de
      dependencias devuelven lo que la interfaz espera. Lo que no se ha podido
      ver es la pantalla renderizada con una sesión real.

## Hechos en sesiones anteriores

- [x] Repaso de responsive (móvil y tablet), **medido con navegador de verdad**
      a 360/390/768/1024px, no revisado a ojo. Lo encontrado y arreglado:
      - **La barra de la landing se salía 196px justo a 768px** (iPad en
        vertical, la tablet más común). A `md` aparecía el menú central pero el
        logo, los cinco enlaces y los dos botones no caben en `max-w-6xl` menos
        el padding. El menú de escritorio pasa a empezar en `lg`, donde sí cabe.
        A 360, 390 y 1024 nunca falló: se rompía solo en tablet.
      - **Zoom de iOS en todos los formularios**: `input`, `textarea` y `select`
        iban a 14px, y Safari amplía al enfocar cualquier campo de menos de
        16px y no deshace el zoom al salir. Ahora 16px en móvil y los 14px del
        diseño desde `sm`.
      - **Las seis pestañas del formulario de expediente se recortaban**:
        `TabsList` trae `h-9` fija y en móvil las seis caen en dos filas de
        tres, así que la segunda fila quedaba cortada dentro de 36px — la mitad
        de la navegación del formulario más largo del sistema no se veía.
      - El mismo diálogo usaba `max-h-[92vh]`, que pisaba el
        `max-h-[calc(100dvh-4rem)]` del primitivo. En iOS `vh` incluye la barra
        de direcciones, así que el pie de botones caía fuera de pantalla.
      - Dianas de dedo: los puntos del hero medían 8×8px (ahora 32 con la
        bolita dentro), la X de quitar filtro del calendario no tenía ninguna
        clase (12×12), y las flechas de paginación y los enlaces de pie estaban
        por debajo de 32px.
      - Correo del perfil sin `truncate` y rejilla del diálogo de vista previa
        a dos columnas fijas incluso a 360px (fallo mío de la sesión anterior).

      Queda como script reutilizable: mide desbordamiento y zonas pulsables en
      las rutas públicas. Las rutas con sesión siguen sin poder medirse (falta
      Supabase), así que el armazón y los portales están revisados por lectura,
      no medidos.

- [x] Ficha de expediente: el estado ahora se ve. Vivía solo como desplegable
      dentro de una de las seis pestañas, así que para saber si alguien estaba
      activo o suspendido había que ir a buscarlo — el dato que más condiciona
      cómo se lee la ficha era el más escondido. Va como insignia junto al
      nombre, con su color e icono, y al lado la de tipo (becado/regular).
- [x] Ficha de expediente: la navegación entre secciones sube arriba de los
      campos. Abajo obligaba a recorrer la sección entera para descubrir que
      había otra. Guardar y cancelar se quedan al pie —eso no es navegar, es
      cerrar el trabajo— y ahora ese pie solo aparece en modo edición: en modo
      vista era una barra vacía con un borde.

- [x] Estados de expediente: se ven distintos. Los ocho estados se distinguían
      solo por peso del azul y ya no daba de sí: `reclutado`, `postulado` e
      `inactivo` eran casi el mismo gris, y `academia_liderazgo` con
      `standby_tecnico` casi el mismo azul claro.
      Decisión del usuario entre tres opciones: **mixto**. Se añade `SEMAFORO`
      a `paleta.ts` con exactamente dos matices —verde #1E9E6A "dentro" y rojo
      #B4342B "requiere acción"— reservados a estados y nada más; los otros
      seis siguen en azul y gris, y los ocho ganan icono propio, que es lo que
      separa los grises y lo único que sobrevive en escala de grises.
      `COLOR_ESTADO` pasa a ser `ESTADO_VISUAL`: insignia, franja e icono en
      una sola entrada, porque estaban en dos sitios que había que acordarse de
      mover a la vez. La franja lleva su propio color sólido: con las clases de
      la insignia, un estado claro dejaba la franja casi invisible.
      Actualizados `docs/09-sistema-visual.md` y `.claude/rules/design-system.md` para que la
      excepción esté escrita y nadie la "corrija". Los dos matices van como hex
      arbitrario (`bg-[#1E9E6A]`), nunca como `green-*`/`red-*`, así que el
      grep de auditoría sigue dando cero.
      Corregido sobre la marcha un fallo propio: el icono se pasaba por props
      desde la pantalla (servidor) al diálogo (`"use client"`), y un componente
      de `lucide-react` no cruza esa frontera —React solo serializa objetos
      planos—. Reventaba en el navegador con "Only plain objects can be passed
      to Client Components". Ni `tsc` ni el 200 de la ruta lo ven: solo se nota
      con la página cargada de verdad. Ahora el cliente resuelve el icono desde
      `fila.estado`, que ya viajaba en la fila y es una cadena. Revisado que
      ningún otro componente `"use client"` reciba un icono por props (los
      cuatro que lo declaran son ayudantes internos de su propio módulo).

- [x] Expedientes: el acceso a editar en la tarjeta ahora lleva su palabra, no
      solo el lápiz. Un icono suelto obliga a pasar el ratón para saber si
      edita o abre, y en pantalla táctil no hay ese "encima". Es además la
      misma etiqueta que ya usaba la vista de lista.

- [x] Expedientes: espacio de las tarjetas y del diálogo de vista previa.
      La tarjeta cuadrada intentaba sostener cinco capas —retrato, nombre,
      línea de cédula·programa·universidad, dos insignias y el pie— todas al
      mismo `gap-1.5`, y a cinco columnas en pantalla ancha el lado bajaba de
      180px. Ahora son cuatro columnas, `p-4`, tres bloques agrupados con aire
      entre ellos, y la línea de metadatos muestra solo el programa: las tres
      cosas juntas no cabían enteras en ese ancho, así que no se leía ninguna
      (siguen completas en el diálogo). Las insignias vuelven a `text-[10px]`
      —a `[9px]` con `py-0` dejaban de leerse— y el icono del pie tiene ahora
      un cuadro de 32px en vez de ser un `size-4` suelto contra el borde.
      El diálogo pasa a `max-w-lg`: a 448px el correo y el programa salían
      partidos. Los datos van en un panel propio (antes flotaban sueltos entre
      cabecera y botones), los valores usan `break-words` en vez de `truncate`
      —un correo con puntos suspensivos no sirve—, y el pie baja de tres
      botones a dos: el diálogo ya trae su aspa de cerrar, así que el botón
      "Cerrar" repetía la salida y apretaba las dos acciones útiles.

- [x] Etapa 0 del plan cerrada. `docs/09-sistema-visual.md` se contradecía a sí mismo: la
      cabecera fija la regla dura de marca y luego 14 líneas más abajo seguían
      describiendo los banners de portal en esmeralda, naranja, rosa y violeta,
      con alertas ámbar y puntos rojos de prioridad — el diseño anterior al
      cambio de marca. Todo reescrito al azul. También se quitó un
      `text-cyan-200` en `formulario-perfil.tsx`, la única violación real que
      quedaba en código servido.
      `paleta.ts` ganó `MOVIMIENTO` (clases y signo de ingreso/egreso) y una
      sección MOVIMIENTO en `docs/09-sistema-visual.md` fija `tw-animate-css` como el único
      vocabulario de animación. Ni la rampa de notas ni los keyframes hicieron
      falta: la primera ya vivía en `src/lib/notas.ts` y los segundos los da la
      librería que ya estaba importada.

- [x] `docs/estado/plan-etapas.md`: plan por etapas (0–11) para terminar el sistema, con el
      orden, las dependencias entre etapas y los bloqueos transversales. La
      etapa 0 existe porque el plan que llegó de Antigravity está escrito contra
      APIs que no existen en este repo (`requirePermission`, `db.query`,
      `PRIORIDAD[x].clase`, componentes `portales/` que ya viven en
      `layout/banner-portal`): aplicarlo tal cual no compila.


- [x] Expedientes: la vista de tarjetas ahora es cuadrada (`aspect-square`,
      `rounded-2xl`), con foto/nombre/tipo/estado centrados y una franja de
      color arriba que repite el color del estado — dos señales del mismo
      dato para verlo de un vistazo. La vista de lista no cambió. El color
      por estado ya existía (`COLOR_ESTADO`); ahora se ve también en la
      franja, no solo en la etiqueta.

- [x] Expedientes: vistas de tarjetas y lista, con un interruptor arriba
      (`views.cards`/`views.list`). El contenido de cada fila (previsualizar,
      GPA, editar/ver) se comparte entre ambas — solo cambia el envoltorio.
- [x] Expedientes: paginación real, arriba de los resultados (antes era solo
      un tope fijo de 100 filas con un aviso al final, sin poder pasar de
      página). 20 por página; nueva `contarExpedientes()` para el total y
      `listaExpedientes()` ahora pagina con `OFFSET`/`LIMIT` en vez de un
      límite plano. Cambiar de filtro o de vista vuelve a la página 1.

- [x] Limpieza del proyecto: la lentitud real era `.next/dev` (caché de
      Turbopack) creciendo a 1.9 GB durante la sesión larga de `npm run dev`.
      Se detuvo el servidor, se borró `.next`, `tsconfig.tsbuildinfo` y
      `.DS_Store` (todo regenerable/gitignored), y se reinició: las peticiones
      ya compiladas pasaron de varios segundos a ~150ms.
      También se borraron (confirmado con el usuario) `.agents/`, `.codex/`,
      `AGENTS.md` y `GEMINI.md` (config. duplicada para Codex/Gemini CLI, sin
      usar) y `.env.local.bak` (credenciales de Supabase más viejas que las
      actuales, del proyecto que ya no existe).

- [x] Verificada la conexión a Postgres desde `.env.local` (Supavisor pooler) —
      responde correctamente (`current_database: postgres`).
- [x] Levantado `npm run dev` en local (`http://localhost:3000`), Turbopack listo
      en <1s, sin errores en consola.
- [x] Confirmado que `/` y `/login` responden 200 y traen datos reales de la
      base (noticias, eventos, comedor).
- [x] Expedientes: edición real (antes el formulario no guardaba nada).
      Migración `0029_foto_estudiante.sql` (columna `estudiante.foto_url`),
      Server Action `actualizarExpediente` (`server/expedientes/acciones.ts`,
      transacción sobre las seis tablas), consulta `obtenerExpediente` y
      pantalla nueva `/expedientes/[id]` con el formulario precargado. Solo
      escribe `psicologo` y solo sobre sus propios estudiantes asignados (o uno
      sin asignar, que queda asignado al guardar) — igual que el resto del
      módulo de psicología.
- [x] Expedientes: foto del estudiante. Se sube y se ve en la ficha de edición
      (mismo patrón que la foto de perfil, bucket `avatares`) y ahora también
      en la tarjeta de la lista — la "previsualización" pedida.
- [x] Expedientes: filtros. Ya existían (nombre/cédula, tipo, estado); se
      corrigió que la búsqueda no cubría `programa` pese a prometerlo el
      placeholder, y se añadió el enlace "Quitar filtros" (la clave de idioma
      ya existía sin usar).
- [x] Expedientes: salida más visible desde la ficha (botón real con icono, no
      un enlace de texto pequeño).
- [x] Expedientes: previsualización sin editar. La ficha abre siempre en modo
      vista (todo deshabilitado); entrar a editar es un botón aparte, y
      "Cancelar" descarta los cambios sin guardar.
- [x] Expedientes: borrado con doble confirmación. Antes de borrar se cuentan
      inscripciones/calificaciones/historial/citas/notas/servicio; si hay
      algo, no se borra y se explica qué (con la sugerencia de cambiar el
      estado en vez de borrar). `expedientes.eliminar` quedó asignado a
      `psicologo` en `rbac.ts` y en `db/seed.sql` (antes no lo tenía nadie).
- [x] Expedientes: el borrado deja rastro en `audit_log` (`registrar()`), con
      quién y cuándo. Ver el pendiente de arriba sobre la pantalla para leerlo.
- [x] Expedientes: vista rápida desde la lista (`previsualizar-expediente.tsx`).
      Clic en el nombre/foto de la tarjeta abre un diálogo con lo que la fila
      ya trae —sin otra consulta a la base—, y desde ahí "Ver ficha completa" o
      "Editar" (este último abre la ficha ya en modo edición vía
      `?editar=1`). Es distinto de la ficha completa: no tiene familia,
      vivienda, salud ni situación, solo lo que cabe en la tarjeta.

- [x] Bandeja (`/bandeja`) sustituye al "Portal administrativo" y al "Panel"
      como inicio de `admin`/`super_admin`: avisos que esperan decisión, tareas
      por vencimiento, proyectos con avance, reuniones próximas,
      notificaciones (leer/marcar) y gráficas con tokens de marca. Cada bloque
      se consulta solo con su permiso (`src/server/bandeja/consultas.ts`).
      `/dashboard` y `/portal/administrativo` quedan como redirecciones.
      Se borraron las cifras de la Fundación, el listado de módulos y la
      actividad de `audit_log` del portal viejo; si se quiere recuperar la
      lectura de `audit_log`, hay que construirle su propia pantalla.

- [x] Transporte: historial de posiciones GPS (migración `0089`,
      `transporte_posicion`). `actualizarPosicionViaje` guarda un punto por
      viaje cada ≥ 5 s (tope en el servidor) con la precisión del GPS;
      `recorridoDelViaje` lo lee.
- [x] Transporte: el mapa dibuja el recorrido real (línea punteada de tinta,
      últimos 1500 puntos) en vivo y en viajes terminados.
- [ ] Transporte: el GPS web se suspende
      con el teléfono bloqueado: para fiabilidad total haría falta app móvil.

- [x] Expediente académico, fase 1: `estudiante_etapa` (migración `0090`)
      registra cada alta y cada cambio de estado. Plan completo en
      `docs/estado/plan-expediente-academico.md`.
- [ ] Expediente académico, fases 2-7 (catálogo universidad/carrera/pénsum,
      notas por período, importaciones OCR, servicio mensual, reunión mensual,
      sanciones). La 4 espera el pénsum, el récord de notas y el listado de
      notas de la universidad.
- [~] Documentación maestra (13 dic 2026): el diccionario se regeneró como
      [`docs/tesis/anexo-diccionario-de-datos.md`](../tesis/anexo-diccionario-de-datos.md) (125 tablas);
      el `diccionario-de-datos.md` viejo y `docs/06-plan-de-entregas.md` se borraron, y lo de
      `entregables-expediente.md` se fusionó en [`por-entregar.md`](por-entregar.md). Los
      `.drawio` y el `esquema.dbml` viejos se borraron el 22 dic 2026 (ver `docs/diagramas/`).

- [x] IA: base de conocimiento editable por `admin` (permiso nuevo
      `ia.conocimiento`, migración `0091`, solo agente de estudiantes) y capas
      de seguridad comunes a las cuatro rutas del modelo (`src/lib/ia-seguridad.ts`):
      rechazo de código/JSON/órdenes en preguntas y documentos, datos como no
      confiables con etiquetas desarmadas, y bloque fijo de alcance al final del
      prompt. Pruebas: `node --test scripts/probar-ia-seguridad.mjs`.
- [ ] IA: la salida del modelo no se filtra (se pinta como texto plano y el
      prompt prohíbe código); si se quiere bloquearla, añadir revisión de salida.
      Las instrucciones editables del agente (`ai_agente.instrucciones`) se
      neutralizan pero no se rechazan: decidir si también deben pasar el filtro.
- [ ] IA: probar con la API real (los filtros solo se probaron sin red) y con
      un documento cargado de verdad; no hay documentos en la base todavía.

- [x] Cartas mensuales a patrocinadores con Elly AI (migración `0092`, parámetros
      `correos.*`): webhook `/api/correo/entrante`, cola de salida real
      (`correo_cola` por fin se vacía, con Resend por `fetch`), bandeja
      `/patrocinadores/correos`, columnas «Carta» y «Cumplió» en la planilla.
      Prueba: `npx tsx scripts/probar-correos-entrada.ts` y
      `node --test scripts/probar-correos-patrocinador.mjs`.
- [ ] Cartas: conectar un buzón real al webhook y poner `RESEND_API_KEY`,
      `CORREO_ENTRANTE_SECRET` y `CRON_SECRET` (hoy ninguna carta puede entrar ni
      salir). Probar con la API real de IA y con cartas de verdad.
- [x] Cartas: el campo manual `envio_correo_patrocinador` se retiró del formulario (la columna queda en la base sin uso; borrarla en una migración cuando convenga). El «no aplica» de la carta del expediente ahora depende de si tenía patrocinador ese mes (fechas de la asignación), no de si alguna vez lo tuvo.
- [ ] Cartas: no se muestra todavía el estado de la carta en el portal del
      estudiante ni en el detalle del expediente.

- [x] Elly AI pasa de Anthropic a **Gemini** (capa gratuita por ahora): cliente
      REST propio (`src/lib/gemini.ts` puro y `gemini-cliente.ts`), sin SDK; se
      desinstaló `@anthropic-ai/sdk`. Chat con herramientas, OCR y revisión de
      cartas usan lo mismo. Pruebas: `node --test scripts/probar-gemini.mjs`.
- [x] `GEMINI_API_KEY` ya está en `.env.local` (pendiente: ponerla en Vercel).
- [ ] **Datos y capa gratuita:** en la capa gratuita de Gemini, Google marca lo
      enviado como «usado para mejorar sus productos». Antes de pasar por Elly
      cédulas (OCR), cartas de estudiantes o notas reales, activar facturación o
      decidir qué flujos esperan. El límite gratuito (pocas peticiones por
      minuto) dará 429 con varios usuarios a la vez: el chat avisa y las cartas
      quedan retenidas hasta «Volver a revisar».
- [x] Cliente de Gemini probado en vivo con la clave real (`scripts/probar-gemini-vivo.ts`,
      solo texto inventado): chat, llamada forzada (cartas) y flujo funcionan con
      `gemini-3.1-flash-lite`. Los Flash grandes daban 503 por demanda ese día.
- [ ] Falta probar en vivo el bucle de herramientas con aprobación y el OCR con
      un documento real; y confirmar en AI Studio que el proyecto de la clave
      está en el nivel de **pago** (entonces Google no usa lo enviado para mejorar
      sus productos; en el gratuito sí).
- [ ] Poner `GEMINI_API_KEY` y `GEMINI_MODEL` en las variables de entorno de
      Vercel (cuenta personal) y redesplegar.

- [x] Elly AI admite **OpenAI** además de Gemini (`src/lib/openai*.ts`,
      `modelo-ia.ts`, variable `IA_PROVEEDOR`). Probado con respuestas simuladas
      (`node --test scripts/probar-openai.mjs`). **En vivo no funcionó:** la cuenta
      de OpenAI respondió `credit_balance_exhausted` (la API de OpenAI no es
      gratis; hay que cargar saldo). Mientras tanto queda activo Gemini.
- [x] (22 dic 2026: descartado, solo Claude) Para usar OpenAI: cargar saldo en la cuenta, poner `IA_PROVEEDOR=openai` y
      correr `npx tsx scripts/probar-modelo-vivo.ts`. Para cambiar de proveedor
      en Vercel basta cambiar esa variable y redesplegar.

- [x] Elly AI admite **Groq** (plan gratuito) como tercera opción: reutiliza el
      adaptador de Chat Completions (`src/lib/openai-cliente.ts` ahora es una
      fábrica) con otra dirección, clave (`GROQ_API_KEY`) y modelo
      (`llama-3.3-70b-versatile`). Selección probada en los cinco casos de
      configuración.
- [x] Groq probado en vivo (19 nov): chat, llamada forzada y flujo funcionan con
      `openai/gpt-oss-120b` (`llama-3.3-70b-versatile` ya no existe en la cuenta:
      404). Falta comprobar los límites del plan gratuito y cómo trata Groq los
      datos enviados.
- [ ] Groq no lee PDF y para imágenes necesita `GROQ_MODEL_VISION`; sin eso el OCR
      responde «ilegible» y se captura a mano.

- [x] **Respaldo entre proveedores:** `IA_PROVEEDOR` es una lista ordenada
      (`groq,openai`); si el primero falla, se prueba el siguiente
      (`src/lib/respaldo.ts`, probado con proveedores falsos y en vivo). En un
      flujo, si ya salió texto no se cambia a mitad. El modelo que respondió se
      guarda en el medidor de uso.
- [x] (22 dic 2026: descartado, solo Claude) OpenAI sigue sin saldo: en la cadena `groq,openai` solo actúa como respaldo
      cuando Groq falla, y fallará con `sin_clave` hasta cargar crédito.
- [ ] Poner en Vercel las variables de `.env.vercel` (IA, secretos de cartas y las
      de Supabase), borrar ese archivo y redesplegar.

- [x] Mapa del sitio rehecho como buscador «¿Dónde está…?» con «cómo llegar»,
      ajustes de Configuración incluidos y menús por rol plegables; las cartas a
      patrocinadores entran al menú de Patrocinadores (`src/server/mapa-sitio/`,
      `src/components/sitemap/`). Probado con los menús reales; falta verlo en
      pantalla.
- [x] Voz de Elly AI: dictar (micrófono), conversación por voz y leer respuestas
      (`src/lib/voz.ts` probado con `node --test scripts/probar-voz.mjs`;
      `use-voz.ts` y `controles-voz.tsx` en el widget y en `ChatIA`).
- [ ] **Voz sin probar en un navegador real:** hay que probar el micrófono (permiso,
      es-DO), la lectura (voces del equipo, trozos largos) y el modo conversación
      en Chrome/Edge/Safari. Firefox no dicta. El audio dictado lo procesa el
      servicio de voz del navegador (en Chrome, Google): decidir si es aceptable
      con estudiantes. Alternativa para Firefox y privacidad: transcribir en el
      servidor con Whisper de Groq (la cuenta ya lo tiene).
- [ ] Contabilidad puede abrir `/configuracion/conocimiento` para su agente, pero no
      hay entrada en su menú que lo muestre.

- [x] Detalle del expediente reorganizado en pestañas por tipo de información, con
      **grupo** (migración `0094`), **tiempo en la Fundación** (`src/lib/antiguedad.ts`,
      probado con `node --test scripts/probar-antiguedad.mjs`), récord de notas por
      período, pénsum/graduación, seguimiento mensual, historial de etapas y
      patrocinio. Datos probados contra la base real.
- [x] Patrocinadores, becas y expedientes enlazados: ficha del patrocinador
      (`/patrocinadores/[id]`) con sus estudiantes, y enlaces lista → ficha, becas →
      expediente/patrocinador y expediente → patrocinador.
- [ ] **Pénsum y fecha de graduación siguen a medias** hasta construir la fase 2 (catálogo
      universidad → carrera → pénsum, no necesita documentos) y la 4 (OCR). La
      graduación se deduce del historial de etapas: los egresados anteriores al
      registro de etapas salen «sin fecha registrada».
- [x] El **grupo** es el ciclo de la Academia de Liderazgo (usuario, 23 dic 2026; va el 10, `becas.grupo_actual`).
- [ ] Administración: asignarlo a los expedientes existentes; mostrarlo y filtrarlo en la lista.
- [ ] El detalle del expediente no se ha visto en pantalla (solo `tsc`, `build` y las
      consultas contra la base): revisar pestañas, espaciados y móvil.

## Catálogo de cuentas editable (24 nov 2026)

- Cerrado: en Configuración contable → Catálogo, «Editar» cambia nombre, código (renumera la rama), tipo (solo cuentas principales; las hijas lo heredan) y si recibe asientos; «Nueva cuenta principal» crea rubros de primer nivel. Código/tipo/movimiento solo en cuentas sin asientos y sin nada que las use (`editarCuenta`, `crearCuentaRaiz`).
- Abierto: reportes, nómina y cierre buscan cuentas por código fijo (p. ej. `3.1.01.02`, `5.2.01.09`). Cambiar el código de una cuenta sin asientos que ellos esperan los rompería; falta una marca `de_sistema` que bloquee esas cuentas.
- Abierto: los botones solo salen con `contabilidad.configurar` (rol `contabilidad`); `super_admin` queda en lectura por separación de funciones.

## Gantt unificado con SVAR (24 nov 2026)

- Cerrado: `LineaTiempo` propia reemplazada por `GanttBase` (`src/components/ui/gantt-base.tsx`); estándar en `docs/referencia/estandar-gantt.md`.
- Abierto: no se ha visto en pantalla (solo `tsc`/`eslint`/`audit:ui`/`i18n:check`): revisar tema claro/oscuro, acento negro, arrastre con permiso, tooltip y móvil. El tooltip de SVAR podría salir fuera del tema si la librería lo monta en un portal del `body`.

## Estándar de gráficos, calendarios y Gantt (24 nov 2026)

- Cerrado: capa común de gráficos, FullCalendar y SVAR Gantt en lugar de las tres implementaciones propias (`event-manager` y `linea-tiempo` eliminados). Pasan tsc, lint, build, i18n y audit:ui.
- Abierto, sin ver en navegador: arrastre y alta en calendario, tooltip y tema del Gantt, vista móvil, contraste del acento negro en modo oscuro, alturas de gráficos.
- Abierto: barra apilada de solicitudes del estudiante sigue a mano; estados vacíos de gráficos muestran el título (faltan claves propias).
- Abierto: auditoría por rol en `docs/estado/auditoria-roles.md` (recorte de menús y formularios, funciones faltantes). El diagrama de comunicación entre módulos y roles va después de ese recorte.

- Rediseño de gráficos (24 nov 2026): barras en píldora con pista y cifra, anillo redondeado, área suave; `Progress` más grueso, barra apilada de solicitudes con segmentos separados y contador de biografía sobre `Progress`. Sin ver en navegador con sesión.

## Informes 01–03 de coherencia, UX y funcionamiento (24 nov 2026)

Fuente: `01-coherencia-roles-permisos.md`, `02-ux-ui-por-rol.md`, `03-funcionamiento-animaciones-coherencia.md`. Auditaron el sitio desplegado; cada hallazgo se contrastó con el código antes de aplicarlo.

- [x] **Hoy en UTC (03 §1.1):** `claveDia()`/`claveMes()` sin argumento y todo `CURRENT_DATE` de `src/` usan la hora de la Fundación (`America/Santo_Domingo`). Helpers `diaEnRD`/`horaEnRD` en `src/lib/fechas.ts`. En la base `now()::date` ya era el 25 cuando en La Vega era el 24.
- [x] **Eventos internos al estudiante (03 §1.2):** migración `0108` agrega `evento.audiencia` (`todos`/`estudiantes`/`personal`); lo nacido de una tarea o administrativo pasa a `personal` y las consultas del estudiante y de la landing filtran. `0108` aplicada en la base (24 nov 2026).
- [x] **Rendir gastos sin enlace (01 §2.10):** Rendiciones en el menú de docente, facilitador y director de Habitudes, con `rendicion.enviar`.
- [x] **Asignación de materias en el menú del docente (01 §2.4):** ya apunta a sus clases (P0 del informe QA).
- [ ] Contrastado y NO aplicado, por decisión pendiente: Admin y Clases 360/Subir calificaciones (01 §2.1–2.2; hoy admin las coordina), super_admin sin Mi día/Cierre/Rendiciones (01 §2.11, es la separación de funciones), segregación contable (01 §3.1–3.3), rol `psicologia` (01 §3.4: **prohibido por CLAUDE.md regla 8**), «Ver como persona» (01 §5), chofer con `rendicion.enviar` (01 §2.8).
- [ ] Sin tocar: nombres de roles únicos y `ROLE_LABELS` (01 §4), rutas sin convención y redirects (01 §6), UX transversal y por rol (02 completo), mapas Leaflet sin teselas, contadores contradictorios de Bandeja, enlace de «Entregas esperando nota», datos de prueba «xvc bc», rendimiento y miniaturas, tokens de movimiento y microinteracciones, `PageHeader`/`ExportMenu` (03 §1.3–§4).

- [x] **Mapas Leaflet sin teselas (03 §1.3):** `ResizeObserver` que llama a `invalidateSize()` en `mapa-la-vega-cliente.tsx` (el de transporte ya lo tenía).
- [x] **Recursos de Habitudes (03 §1.5):** el título pide al menos 5 caracteres. El recurso «xvc bc» no era basura (PDF real del equipo, con categoría): solo falta renombrarlo desde la galería.
- [x] **Bandeja de entregas por calificar del docente (24 nov 2026):** `/portal/profesor/entregas` junta las entregas pendientes de todas sus clases (universitarias y 360), agrupadas por tarea, con nota y comentario en línea (reusa `calificarEntregaMoodleAction`); entrada «Entregas por calificar» en su menú. Falta probarla con sesión de docente. La tarjeta «Entregas esperando nota» de la Bandeja de `admin` sigue enlazando a Clases 360 y no aplica a quien no califica (01 §2.2).
- [ ] **Contadores de Bandeja (03 §1.4):** no se pudo confirmar sin datos reales; comparar la consulta de «Mis tareas por estado» con la de «Tareas por hacer».

- [x] **Semáforo de beca del estudiante (informe QA P1, 25 nov 2026):** tarjeta «Mi beca» en su inicio (`semaforo-beca.tsx`): índice contra el mínimo, servicio del mes y reunión del mes, con veredicto (al día / pendiente / en riesgo) y icono por nivel. El mes en curso sin servicio es «pendiente», no «en alerta». Usa el mínimo global `becas.indice_minimo`; falta usar el de la universidad (`umbralesDeUniversidad`) y mostrar horas de servicio si se llegan a registrar (hoy solo hay hizo/no hizo).

- [ ] **Explicar cómo se calcula el índice (pendiente del usuario, 25 nov 2026):** (1) el índice en cada universidad y (2) el índice del récord de notas del liceo para los candidatos reclutados. Hasta entonces, el semáforo de beca usa el mínimo global y no se toca `indice_estudiante()`.

## Auditoría de coherencia roles-módulos (25 nov 2026)

Fuente: `auditoria-coherencia-roles-modulos.md`. Contrastada con el código.

- [x] **Chofer:** `rendicion.enviar` (migración `0109`, aplicada), menú con Rendiciones y Reuniones, sin Torre de control ni Calendario corporativo.
- [x] **`admin` ya no elimina expedientes** (0109): solo `super_admin`.
- [x] **Torre de control fuera del menú** de docente, facilitador, director de Habitudes, contabilidad y chofer (la ruta sigue abierta por permiso). Riesgo conocido: el comentario viejo del chofer decía que era por donde le llegaban las tareas asignadas; si hace falta, mostrar las asignadas en la campana o en su panel.
- [x] **Director de Habitudes** con su propio menú (`MENU_DIR_HABITUDES`, «Supervisión de Habitudes»). Es solo el nombre: aún no hay pantallas propias de métricas por liceo.
- [x] Ya estaban: compra fuera del estudiante, icono, Materias del docente, bandeja de entregas, semáforo de beca, comida en el menú. «Marcar todos presentes» ya existía (`asistencia-clase-360.tsx`, también en materias): el hallazgo estaba desactualizado.
- [ ] Sin tocar, requiere decisión: `reuniones.agendar` del estudiante; invitados en el bus sin aprobación; facilitador sin `expedientes.leer` (no ve el estado de sus candidatos); `/academias/*` exige `academico.leer`, que Habitudes no tiene; embudo de talento con visto bueno del director; descuento del comedor por falta en la guagua; rendición ligada a solicitud aprobada; imputación de gasto por estudiante; tablero ejecutivo del `super_admin`; admin con área Finanzas en solo lectura (el `super_admin` y `admin` ven los mismos módulos contables).

## Pendientes: bandeja, tareas y torre de control fusionadas (25 nov 2026)

- Un solo módulo «Pendientes» en `/bandeja` con `?tab=decidir|tareas|equipo` (`&vista=tablero` en tareas, `&usuario=<id>` en equipo). Código en `src/components/bandeja/pestana-*.tsx`.
- `/administrativo/tareas`, `/tareas/hoy`, `/torre-control` y `/torre-control/equipo` redirigen a la pestaña correspondiente.
- Menú de administración: una entrada «Pendientes»; fuera Tareas, Mi torre de control y Torre del equipo.
- Cerrado: la torre propia (estadísticas y proyectos de uno mismo) ya no existe aparte; «Mi día» la cubre.
- Por limpiar: `tareas-bandeja*.tsx` ya no se usan en la bandeja (las tareas viven en «Mis tareas»).

## Decisiones de Dirección sobre la auditoría de coherencia (25 nov 2026)

- [x] Estudiante sin `reuniones.agendar` (0110, aplicada). Lo demás de esa lista quedó **como está por decisión**: invitados en el bus, candidatos del facilitador sin estado, páginas de Academia de Liderazgo.
- [x] Comedor y transporte NO se acoplan: solo Rincón, Jima, Ranchito, Saba Rey y Rancho Viejo usan la guagua a UCATECI.
- [x] Rendición ligada a solicitud aprobada y a estudiante opcional (0111, aplicada). Las anteriores quedan con solicitud NULL.
- [x] Costo por estudiante, fases 1, 4 y 5 (0112, aplicada): pestaña «Costos» y reporte con Excel. Falta la fase 3 (pantalla para materiales y transporte; prorrateo del transporte solo entre los inscritos de esas cinco zonas).
- [x] Tablero ejecutivo `/ejecutivo` (super_admin) y fusión de Bandeja, Tareas y Torre de control en «Pendientes» (`/bandeja`).
- [ ] Sin definir: embudo de talento de Habitudes con visto bueno del director.

- [x] **Mínimo del promedio del liceo configurable (25 nov 2026):** parámetro `becas.promedio_liceo_minimo` = 89 (escala 100) en `src/lib/parametros.ts`, editable en Parámetros y citado en el reglamento del asistente. Aún no hay campo del promedio del liceo en el expediente del candidato ni validación: se construye cuando se sepan las cuatro materias principales.
- [ ] **Por entregar (usuario):** las cuatro materias principales del récord del liceo y los años que cuentan; los «otros factores» para recomendar carrera; y cómo se calcula el índice en cada universidad (sin responder todavía). Ver `docs/estado/por-entregar.md`.

## Códigos de transacción en todos los módulos (25 nov 2026, migraciones 0115–0120)

- [x] Todos los procesos que generan asientos usan códigos y tienen la opción «Asiento»; el selector del catálogo es un buscador. Guía en [`docs/referencia/codigos-de-transaccion.md`](../referencia/codigos-de-transaccion.md).
- [ ] **La contadora debe crear cuentas de detalle en el catálogo y asignarles códigos** (sin esto los procesos se detienen con «código sin cuenta» y «Asiento» lo muestra): cuentas por pagar de proveedores (`PROV_CXP_FACTURA`, `PROV_PAGO_CXP`), ISR e ITBIS retenidos por pagar (`PROV_*_RETENIDO_X_PAGAR`, `NOM_ISR_X_PAGAR`, `CALC_FACTURA_*`), existencias y consumo de inventario (`INV_*`), depreciación gasto y acumulada (`AF_*`), sobrante de caja (`CAJ_ARQUEO_SOBRANTE`) y donaciones en especie (`DON_ESPECIE_*`). Hay que decidir si `CALC_FACTURA_*` y `PROV_*` van a las mismas cuentas.
- [x] `registrarDonacion` solo exige sesión (la regla 4 pide permiso). **Ya pide `contabilidad.registrar`: comprobado en el código (26 dic 2026).**
- [x] `revertir_asiento` usa `CURRENT_DATE` (regla 12): corregir en una migración aparte. **Ninguna función de la base usa ya `CURRENT_DATE`: comprobado (26 dic 2026).**
- [ ] Decidir si compras, donaciones y ajustes de inventario y el alta y baja de activos fijos generan asiento (hoy no). Falta el botón para aplicar una toma física (`aplicarConteoFisico`).
- [ ] Decidir si el cierre anual debe pasar por «resultado del ejercicio» (3.1.1) antes de acumulados. Comisiones e intereses bancarios no generan asiento hoy.
- [ ] Columnas sin uso que se pueden retirar: `articulo.cuenta_inventario_id`/`cuenta_gasto_id` y `activo_categoria.cuenta_*_depreciacion_*`.
- [ ] Textos fijos en español sin i18n en los diálogos de inventario, activos, fondos, donaciones y cierre.
- [ ] Probar en el navegador con sesión de contabilidad los botones «Asiento» (incluida la vista móvil) y aprobar y pagar una nómina, factura o recibo reales.
