# Por entregar y por decidir

Lista de lo que **tú tienes que conseguir o decidir** para que el sistema siga. Se
marca cuando se entrega. Lo que ya se decidió está al final, para que no se pierda.

## Documentos que hay que conseguir

- [ ] **Reglamento académico de cada universidad** (UCATECI, UNPHU, UTESA, UASD). Desde el 12 dic 2026 **se carga directo en el sistema**, sin pasar por el desarrollador: Académico › Universidades › (universidad) › Editar, secciones «Reglas del índice» y «Reglamento», y el PDF en «Reglamento oficial». Cuando cambie, se edita ahí. De cada uno hace falta:
  - [ ] Cómo se divide el año (cuatrimestres, semestres…) y cuántas rondas hay.
  - [x] Letras, retiradas, repetidas, decimales y redondeo: cargados del reglamento oficial de las cuatro (23 dic 2026).
  - [ ] Máximo de créditos por cuatrimestre: UCATECI, UNPHU y UTESA no dan una cifra, depende del pénsum de cada carrera. Confirmar si los topes puestos (24, 22 y 24) sirven.
  - [x] Requisitos de graduación e índice mínimo del período y acumulado (23 dic 2026).
  - [ ] Calendario académico (inicio, fin, fecha para retirar materias, entrega de notas).
- [ ] **Récord de notas del liceo** de los postulados: una muestra real (foto o PDF) para saber cómo viene.
  - Ya definido (25 nov 2026): es un promedio de las notas de bachillerato en **escala de 100**; **no se convierte** a la escala universitaria; con ese récord y otros factores la Fundación decide qué carrera puede tomar el estudiante. Mínimo para aceptar a un candidato: **89**, configurable (`Parámetros → becas.promedio_liceo_minimo`).
  - [ ] **Por entregar:** cuáles son **las cuatro materias principales** con las que se calcula el promedio, y qué años o períodos del bachillerato cuentan. Se calcula sobre esas cuatro; el usuario lo averigua y lo pasa.
  - [ ] **Por entregar:** qué «otros factores» pesan junto al récord para recomendar una carrera.
- [ ] **Parámetros del promedio del liceo por carrera**: qué promedio se pide y cuál se considera bueno para cada carrera (con eso el sistema dirá a quién le conviene una u otra).
- [ ] **Listados reales de notas** de cada universidad (PDF o foto), para afinar la lectura con IA.
- [ ] **Gradua de UNPHU, UTESA y UASD** (una muestra de cada una; hoy solo se lee el de UCATECI).
- [ ] **Plan de estudios (pénsum) en PDF** de UTESA y UASD.
- [ ] **UNPHU Medicina Veterinaria**: confirmar qué significan «/» y «,» en los prerrequisitos (¿«y» o «o»?) o pasar el plan ya transcrito.
- [ ] **UNPHU Ingeniería Agronómica**: aclarar el «Semestre 10» que aparece dos veces en el PDF.
- [ ] **UNPHU Ingeniería en Sistemas Computacionales**: un PDF de menos de 10 MB (el actual pesa 23 MB y no se pudo subir a la base).
- [ ] **Constancia o carta de récord**: texto oficial, quién firma, sellos y logo.

## Decisiones que faltan

- [ ] **Quien no pasa la entrevista** (2 ene 2027): ¿queda como «No calificado» (hoy, con motivo) o pasa a «Retirado»?
- [ ] **Búsqueda de Elly con embeddings** (2 ene 2027): desde el 31 dic manda la pregunta a OpenAI o Gemini; lo decidido para el uso final es solo Claude. Decidir si se apaga al salir en vivo.
- [ ] **Contactos de soporte** (2 ene 2027): faltan el segundo y el tercero, en Configuración › Parámetros › Soporte del portal.

- [ ] **Liceos escritos a mano** (27 dic 2026): de 16 expedientes, 6 tienen el liceo solo en texto y 6 un texto distinto del liceo elegido. Se revisan uno a uno desde el aviso que sale en Expedientes.
- [ ] **Lo que los docentes guardaron en materias de la carrera** (27 dic 2026): 4 materias de 2 docentes («Introducción al Liderazgo», «Ética y Responsabilidad Social», «Inglés» básico e intermedio), 22 publicaciones
  (14 tareas, 5 exámenes, 2 materiales y 1 anuncio), 59 entregas (25 calificadas, 24 por calificar, 10 pendientes), 1 sesión sin asistencia y 2 clases en línea; ninguna nota final. Decidir si se quedan como historial, se
  pasan a Global Effect 360 o se cierran. Mientras tanto los estudiantes las siguen viendo y Administración puede calificarlas.
- [ ] **Evidencias de Habitudes** (27 dic 2026): si Administración también puede auditarlas (hoy solo las ve), si el director puede auditar las suyas propias (hoy puede) y si se quiere un aviso por cada evidencia nueva (hoy se ven en Evidencias y en el reporte, sin aviso).
- [ ] **Patrocinios por decidir** (28 dic 2026): un dueño entra a Patrocinadores › Por decidir y elige si se mantiene o se cierra cada uno. Ahí está el que quedó abierto de antes.
- [x] **Transcripción palabra por palabra (Nova-3 de Cloudflare)** (27 dic 2026): por ahora no se activa.
- [ ] **Niveles V1, V2 y V3 de la entrevista:** el V1 es el más crítico (padres con RD$14,000 o menos, casa de zinc o madera, vive con sus abuelos). Los elige el profesor de Habitudes; el portal no propone ninguno. Falta, si se quiere, un ejemplo para V2 y V3 (27 dic 2026).
- [x] **Promedio por debajo del mínimo en la precalificación** (27 dic 2026): solo avisa; aprueba el profesor.
- [x] **Qué preguntas de la entrevista son obligatorias** (27 dic 2026): las básicas. Son 7: aviso, nombre, teléfono, contacto de emergencia, nacimiento, procedencia y con quién vive. Ingreso, trabajo, vivienda y «por qué tú» pasan a importantes (25) y siguen 17 opcionales.
- [x] **Administración y las pantallas de Habitudes** (27 dic 2026): ve Precalificación, Reclutamiento, Liceos y Profesores hoy, sin cambiar nada.
- [x] **Rangos de ingreso de los padres** (27 dic 2026): se quedan como están.
- [x] **Quién aprueba la precalificación** (27 dic 2026): el mismo profesor; el director de Habitudes ve y puede decidir todas. El promedio es el mismo del récord del expediente.

- [ ] **Roy, arqueo n.º 6 de Caja General:** faltante de RD$ 100 sin asiento. Cómo se registra (26 dic 2026).
- [ ] **Roy, apertura de Caja General:** si al abrirla se puede declarar un monto distinto al del último cierre o tiene que pasar por el cuadre, con su asiento (26 dic 2026).
- [x] **Administración y los aportes** (27 dic 2026): ya no ve el aporte ni el monto de beca, tampoco por Elly. Solo los ven el contable y los dueños. El monto lo ponen los dueños: el contable lo ve, pero no tiene permiso para editar patrocinadores.
- [x] **Dueños y la verificación en dos pasos** (27 dic 2026): obligatoria. Al entrar, el portal lleva a activarla.
- [x] **Elly y las aprobaciones** (27 dic 2026): un dueño puede aprobar gastos por chat, con su confirmación.
- [x] **Clave de ElevenLabs para la voz de Elly** (12 dic 2026): puesta en Vercel y en `.env.local`, con la voz «Fernanda» y Flash v2.5.
- [x] **Número del Banco Santa Cruz** (23 dic 2026): vale el que esté en Configuración; se confirma ahí.
- [x] **Sobrante de arqueo de caja chica** (23 dic 2026): va a la 4.3.3 «Sobrantes de Caja Chica».
- [x] **Quién edita la portada** (23 dic 2026): owner, developer y Administración; Contabilidad no.
- [x] **Cómo se calcula el índice** (23 dic 2026): con las reglas de cada universidad, todas editables en su ficha.

- [x] **Filtros por los que pasa un postulado** antes de la Academia de Liderazgo: resuelto (12 dic 2026). Los requisitos se miden en persona; en el sistema solo se mueve de estado en el tablero de Estudiantes › Reclutamiento.
- [x] **Promedio de secundaria** (23 dic 2026): se corta a dos decimales, igual que el papel (85,666 → 85,66). El récord de ejemplo da 89,29 general y 88,92 por año.
- [x] **Reglas del índice de UNPHU y UTESA** (23 dic 2026): leídas en sus reglamentos oficiales y confirmadas (0232).
- [x] **Mínimo para la beca** (23 dic 2026): vale el de la universidad. UCATECI, UNPHU y UTESA piden 2.00 y la UASD, 60 de 100; el general (3.00) queda solo para quien no tiene universidad.
- [x] **Pantallas contables** (23 dic 2026): vuelven al menú impuestos, retenciones, activos fijos, órdenes de compra, terceros y donaciones; el resto sigue oculto.
- [x] **Mariela Vargas y Yaritza Polanco**, con «PUCMM»: son estudiantes de ejemplo de los scripts de prueba; no hay nada que decidir (27 dic 2026).
- [ ] **Invitación por correo — hay que configurarlo para que funcione:**
  - [ ] En Supabase → Authentication → URL Configuration, agregar a «Redirect URLs» la dirección `https://TU-DOMINIO/establecer-clave` (y `http://localhost:3000/establecer-clave` para probar).
  - [ ] Definir `NEXT_PUBLIC_SITE_URL` con el dominio real (si no, se toma del servidor).
  - [ ] Confirmar que el envío de correos (`/api/cron/correos`, cola `correo_cola`) está activo y con el remitente correcto.
  - [ ] Revisar el texto del correo que recibe el estudiante (está en `crearCuentaEInvitar`, `src/server/expedientes/acciones.ts`).
- [x] **OpenAI sin saldo**: ya no importa. En el uso final Elly usa solo Claude (decidido el 22 dic 2026).
- [ ] **Claude por Cloudflare**: la puerta, el tope y el pase ya están, también en Vercel; **solo falta cargar el saldo** (mínimo US$10 más 5 %; pasos en `docs/referencia/cloudflare.md`). No hace falta cuenta de Anthropic. Pasos:
  1. dash.cloudflare.com › AI › AI Gateway › Create Gateway, con el nombre `elly`.
  2. Credits Available › Manage › Top-up credits: un monto pequeño, con tarjeta de crédito o débito (no prepago ni PayPal), sin recarga automática.
  3. En `elly` › Policies › Add policy: Everyone, todos los modelos, «Allow until capped» y mensual; después Stage policy y Publish changes.
  4. En `elly` › Settings › Create token for this gateway (se muestra una sola vez). «Require provider credentials» queda apagado.
  5. Pegar la dirección (`https://gateway.ai.cloudflare.com/v1/[ID_DE_CUENTA]/elly/anthropic`) y el pase en las dos variables, aquí y en Vercel (Production y Preview).
  6. Avisar para hacer la pregunta de prueba; si sale bien, se cambian el proveedor y el modelo en Vercel.

### Para aguantar miles de usuarios (27 dic 2026)

1. **Topes por conexión.** Hecho. La posición de la guagua se guarda 3 segundos para todos y el tope sube a 600 por minuto.
   Comida y transporte públicos aceptan 60 por conexión cada 10 minutos cuando Turnstile comprueba que es una persona; sin
   él siguen en 6 y 12.
   - [ ] **Crear Turnstile** (gratis, Cloudflare) y poner sus dos claves en Vercel: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`.
2. **Muchos entrando a la vez.** El portal entra por su servidor, y Supabase admite 150 entradas y renovaciones cada 5
   minutos por IP, con ráfagas de 30. El código ya sabe mandar la dirección real; está apagado hasta que hagas esto:
   - [ ] En Supabase › Authentication › Rate Limits, subir el tope de inicios de sesión y activar «Enable IP address forwarding».
   - [ ] En Vercel, poner `SUPABASE_IP_REAL` en `1`. No hace falta una clave nueva si `SUPABASE_SECRET_KEY` empieza por `sb_secret_`.
   La dirección real solo va al entrar con contraseña; las renovaciones de sesión siguen saliendo del servidor.
   En la misma WiFi seguiría contando como una sola IP: por eso hacen falta las dos cosas.
   Fuentes: supabase.com/docs/guides/auth/rate-limits y …/rate-limits/ip-forwarding.
3. **Al pasar a Pro.** Supabase Pro (desde US$25 al mes) incluye el tamaño Micro: 60 conexiones directas y 200 por el
   repartidor; Small (~US$15 de cómputo, US$10 los cubre el crédito) da 90 y 400; Medium (~US$60), 120 y 600. Con 6 por
   proceso (`src/lib/db.ts`), 200 alcanzan para unos 33 procesos a la vez. Propuesta: empezar en Small, dejar el 6 y medir;
   subir a Medium en días de mucha entrada. Vercel Pro: US$20 al mes con US$20 de uso incluido.

## Para cerrar el expediente académico

Antes vivía aparte en `entregables-expediente.md` (fusionado aquí el 13 dic 2026). Son las entradas de las fases
de [`plan-expediente-academico.md`](plan-expediente-academico.md) que todavía esperan algo de ti. Lo que ya cubre la
sección «Documentos que hay que conseguir» (reglamento, escala, régimen, pénsum, listados de notas, récord del
liceo) no se repite. Los archivos con datos personales se dejan **fuera del repositorio** y se pasa la ruta.

### Reglas que decides tú (sin ellas el sistema usa valores por defecto configurables)

- Certificado raíz de Supabase (panel › Database › SSL): ponerlo en `DATABASE_CA` en Vercel.
- [x] **Promedio de la Academia de Liderazgo** (27 dic 2026): no hay. La Academia no pone notas: mira las cualidades del estudiante y el índice del liceo.
- [x] **Dos índices del liceo** (27 dic 2026): el que manda el profesor de Habitudes (el estudiante aún no termina 6.º) y el final, ya terminado 6.º y antes de acabar la Academia. Se guardan por separado (migración `0249`): el de entrada se fija al pasar a la Academia y no cambia después.
- [x] **Qué cuenta como sanción** (22 dic 2026): calificaciones, incumplir el servicio o romper el contrato.
- [x] **Escala de las sanciones** (23 dic 2026): no hay escala; las decide la Fundación, caso por caso.
- [x] **Quién decide la sanción** (23 dic 2026): la Fundación. El sistema no sanciona solo.
- [x] **Foto del servicio rechazada** (23 dic 2026): el estudiante puede subir otra y la revisa Administración.
- [x] **Fecha de la reunión mensual** (23 dic 2026): el último domingo del mes, pero puede variar; Administración la publica.
- [x] **Índice mínimo de la beca** (23 dic 2026): el de cada universidad y, si no tiene, el general.
- [x] **Servicio mensual** (23 dic 2026): no se cuentan horas; se cumple al hacer la tarea del mes.
- [x] **Transporte** (23 dic 2026): los viajes no se cobran ni se reparten entre estudiantes. Solo se repone el combustible y lo registra contabilidad (Contabilidad › Pasaje › Combustible); el chofer no hace trámites en el portal.
- [x] **Dinero del combustible** (23 dic 2026): contabilidad elige en cada carga de qué caja o banco sale; se descuenta y crea su asiento.
- [x] **Pantalla del chofer** (23 dic 2026): un solo botón, Iniciar o Terminar viaje; lo demás en «Más opciones».
- [x] **Quién aprueba en contabilidad** (23 dic 2026): una persona registra y otra aprueba. Hay un perfil de «Asistente del contable» en Configuración › Permisos › Por persona.
- [x] **Reunión mensual** (27 dic 2026): presencial y obligatoria para los estudiantes, salvo excusa; el equipo escanea el pase QR de cada uno.
- [x] **Quién edita en cada etapa** (27 dic 2026): el profesor de Habitudes y su director editan la ficha y el nivel hasta que el estudiante entra a la Academia; después solo leen.

### Decisiones por confirmar

- [ ] **Universidades del programa** (27 dic 2026): UCATECI, UNPHU, UTESA, UASD y dos nuevas, **UAPA e INTEC**. Ya están en Académico › Universidades con las reglas de su reglamento (migración `0248`), marcadas «sin confirmar». La cuarta ronda del año ya se acepta en las que van por trimestres (`0249`). Falta confirmar cómo pesa una materia repetida y, en la UAPA, los decimales y el redondeo; también sus carreras y pénsums.
- [x] **Descartados:** pasan a «retirado» con motivo y fecha (decidido el 22 nov 2026, ver abajo).
- [x] **Correos automáticos:** solo la carta mensual del estudiante con patrocinador (decidido el 22 nov 2026).

### Datos reales para cargar y probar

- [ ] Listado de estudiantes actuales con **universidad, carrera y matrícula** (Excel o CSV) para vincularlos al catálogo.
- [ ] Una **foto de ejemplo de servicio mensual** y una **lista de reunión** real, para ver el formato.
- [ ] Un **correo de ejemplo** de los que se envían hoy a patrocinadores.

### Cartas a patrocinadores (fase 7a)

El sistema ya recibe cartas por webhook (`/api/correo/resend` con Resend, o la puerta genérica `/api/correo/entrante`). La
configuración paso a paso está en [`correo-y-acceso-resend.md` §10](../referencia/correo-y-acceso-resend.md).

- [x] **Qué buzón recibe las cartas:** configurable en Patrocinadores › Cartas (23 dic 2026). Falta conectarlo cuando haya DNS (recepción de Resend en un subdominio, n8n con Gmail/IMAP o reenvío de Google Workspace).
- [ ] Que cada estudiante tenga en su expediente el **correo desde el que escribirá**: es lo que identifica al remitente.
- [ ] Idioma de cada patrocinador (por defecto inglés), en `/patrocinadores`.
- [x] **Carta tardía** (27 dic 2026): cuenta como cumplida y queda marcada como tardía. El 20 entra en el plazo, hasta las 23:59.
- [x] **Cartas** (23 dic 2026): siguen saliendo solo con la aprobación de Administración.
- [x] **Qué recibe el patrocinador** (27 dic 2026): solo la traducción aprobada, con el nombre del estudiante. El envío automático se quitó.
- [x] **Patrocinador en copia y fotos** (27 dic 2026): poder elegir entre enviarle la carta o ponerlo en copia, y que las fotos salgan si Administración las aprueba. Hecho (migración `0249`); se decide al aprobar cada carta.

## Ya decidido (22 nov 2026)

- Cuando un estudiante cae en riesgo académico se **avisa al administrativo**.
- La cuenta nueva del estudiante **se invita por correo**.
- Se agrega el estado **«retirado»** (con motivo y fecha).
- Solo los **activos** son parte de la Fundación. Un **postulado** todavía no lo es: debe pasar los filtros y la Academia de Liderazgo, y para pasar a activo se llena la universidad, la carrera, el plan y la matrícula.
- La **pre-matrícula del estudiante es solo para las clases de la Fundación**, no para las de la universidad.
- Los correos son **mensuales** y solo los envía el estudiante que **tiene patrocinador**: la carta llega al sistema, que la distribuye, traduce, revisa y la manda al patrocinador correspondiente. No hay correos semanales ni correos de alerta académica.
