# Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

**Segunda Entrega** — ISC 109 Proyecto Integrador de Conocimientos (UCATECI)

**Fuentes en el repositorio:** `docs/tesis/fuentes/guia-entregas.pdf`, `docs/historico/borrador-tesis-nov-2026.md`, `docs/historico/05-plan-de-trabajo.md`, `docs/historico/sprints-clickup.csv`, `docs/estado/bitacora-tesis.md`, `docs/estado/progreso.md`, `docs/estado/pendientes.md`, `docs/estado/por-entregar.md`, `docs/estado/servicios-externos.md`, `CLAUDE.md`, `.env.example`, `src/lib/nav.ts`, `src/lib/modelo-ia.ts`, `src/server/ia/conocimiento.ts`, `src/server/contabilidad/dgii/formatos-txt.ts`, `db/migrations/`, `videos/portal-proximamente/` e historial de `git` (447 commits entre el 3 de octubre y el 12 de diciembre de 2026).

> Nota de vigencia. Los borradores anteriores de esta entrega (el borrador de noviembre, hoy en `docs/historico/borrador-tesis-nov-2026.md`, y el antiguo plan de entregas, retirado) describen roles, portales y tecnologías que ya no existen o que nunca se usaron (por ejemplo, Auth.js, Zod, búsqueda vectorial y un portal para patrocinadores). Este documento los sustituye y se ajusta al código del 12 de diciembre de 2026.

---

## 1. Limitaciones del proyecto

Las limitaciones que siguen no son dificultades encontradas durante el trabajo, sino las **fronteras** del alcance: lo que el proyecto, por decisión y en relación con su objetivo, no cubre.

### 1.1 Limitaciones de cobertura organizacional

1. **Una sola organización.** El sistema es de inquilino único: está configurado para la Fundación Global Effect y sus procesos. No se diseñó para ofrecerse a otras fundaciones ni para separar datos de varias organizaciones.
2. **Procesos vigentes, no históricos.** Los departamentos y programas que la Fundación cerró quedan fuera: no hay módulo de psicología (retirado en la migración `0030`) ni de cursos técnicos (retirados en la `0047`). La única formación propia que se gestiona es Global Effect 360.
3. **Transporte acotado.** El módulo de transporte atiende solo a los estudiantes de Rincón, Jima, Ranchito, Saba Rey y Rancho Viejo. Comedor y transporte se gestionan por separado y no se cobran juntos.
4. **Patrocinadores sin acceso al sistema.** Los patrocinadores no tienen rol ni portal; se relacionan con la Fundación por correo (cartas mensuales de sus becados).

### 1.2 Limitaciones funcionales

1. **Sin conexión con sistemas de las universidades.** Las notas y los planes de estudio se cargan a partir de documentos (récord o «gradua», listados, PDF del pénsum). Solo el formato de UCATECI se lee de forma determinista; los de UNPHU, UTESA y UASD dependen de muestras que aún no se han entregado.
2. **Sin envío telemático a la DGII.** El sistema genera los formatos 606, 607, 608 y 609 como archivos de texto, pero su presentación ante la DGII la hace el departamento de contabilidad por los canales oficiales.
3. **Sin pagos en línea.** No hay pasarela de cobro ni de pago con tarjeta; la contabilidad registra y concilia depósitos, transferencias, cheques y efectivo.
4. **Sin aplicaciones nativas.** No se publican aplicaciones en tiendas móviles. El portal es una aplicación web instalable (PWA) que se adapta al teléfono y a la tableta.
5. **Dos idiomas.** La interfaz está en español e inglés; no se contemplan otros idiomas.

### 1.3 Limitaciones de la inteligencia artificial

1. **Modelos de terceros.** Elly AI usa modelos de proveedores externos (Groq como principal, Google Gemini como respaldo y lector de PDF e imágenes, OpenAI configurado como respaldo adicional). El proyecto no entrena ni ajusta modelos propios.
2. **Recuperación léxica, no semántica.** La base de conocimiento del asistente se consulta por búsqueda de texto completo de PostgreSQL y similitud de palabras; la columna de vectores existe en el esquema, pero no se usa mientras no se elija un proveedor de *embeddings*.
3. **La IA propone, no decide.** Los datos leídos por OCR, la ficha generada en una entrevista y las traducciones de cartas se muestran para revisión; ninguna escritura sensible ocurre sin aprobación humana.
4. **Alcance temático cerrado.** Elly responde solo sobre la Fundación y sobre el propio estudiante; rechaza preguntas fuera de ese alcance y textos con código o instrucciones incrustadas.
5. **Voz dependiente del entorno.** La voz de Elly usa ElevenLabs con presupuesto mensual y, en su defecto, la voz del navegador; el dictado depende del reconocimiento de voz del navegador, que no está disponible en todos.

### 1.4 Limitaciones técnicas asumidas

1. **Seguimiento GPS desde el navegador.** La posición de la guagua la envía el teléfono del chofer desde la web; los navegadores suspenden la geolocalización con la pantalla bloqueada, por lo que un seguimiento continuo garantizado requeriría una aplicación nativa, fuera del alcance.
2. **Pruebas automatizadas parciales.** Se prueban con `node --test` las funciones puras críticas (cálculo de índice y nota final, seguridad de la IA, proveedores de IA, fechas), pero el proyecto no incluye un marco de pruebas de extremo a extremo.

---

## 2. Planificación del proyecto

### 2.1 Plan original y ejecución real

El plan inicial dividió el trabajo en **14 sprints quincenales** (del 6 de julio de 2026 al 15 de enero de 2027), con 527 subtareas registradas en ClickUp (`docs/historico/sprints-clickup.csv`):

| Fase planificada | Sprints | Fechas planificadas |
|---|---|---|
| Planeamiento y base de datos | S0–S3 | 6 jul – 28 ago 2026 |
| Backend núcleo y módulos | S4–S11 | 31 ago – 18 dic 2026 |
| Migración, QA, seguridad, despliegue y tesis | S12–S13 | 21 dic 2026 – 15 ene 2027 |

La ejecución real se apartó de ese plan en orden y en ritmo. El historial del repositorio actual comienza el 3 de octubre de 2026 con una base importada de trabajo previo (31 migraciones y unos 234 archivos de código fuente). [Dato a completar por el autor: evidencia del trabajo de julio a septiembre de 2026 (repositorio o prototipo anterior, tablero de ClickUp) que respalda los sprints S0–S6.] A partir de ahí, la actividad se distribuyó así:

| Semana ISO (2026) | Commits | Trabajo dominante |
|---|---|---|
| W40–W46 (28 sep – 15 nov) | 72 | Cambios de alcance (fin de Psicología y de cursos técnicos), contabilidad, roles definitivos, Global Effect 360, transporte. |
| W47 (16 – 22 nov) | 81 | Expediente académico, catálogo de universidades y pénsum, seguridad y proveedores de Elly AI, cartas a patrocinadores. |
| W48 (23 – 29 nov) | 120 | Contabilidad (bancos, cajas, catálogo), récord de secundaria, rediseño de la experiencia de usuario. |
| W49 (30 nov – 6 dic) | 103 | Verificación en dos pasos (migración `0176`), estados de cuenta, reportes. |
| W50 (7 – 12 dic) | 71 | Revisión en producción, móvil, entrevista de ingreso con Elly, reclutamiento por tablero. |

Por mes: 36 commits en octubre, 238 en noviembre y 173 en los primeros doce días de diciembre. Más del 80 % del historial (375 de 447 commits) se concentra en las últimas cuatro semanas, lo que refleja un ciclo de construcción intensiva seguido de revisión con los usuarios.

### 2.2 Actividades críticas (camino crítico)

El camino crítico es la secuencia de actividades cuyo retraso retrasa el proyecto completo. En este sistema es:

1. **Modelo de datos e identidad** (tablas `usuario`, `rol`, `permiso`, `rol_permiso`; enlace con Supabase Auth).
2. **Control de acceso** (`requerirUsuario`, `requerirRol`, `requerirPermiso`; permisos en la base).
3. **Expediente del estudiante** (todo lo académico, el patrocinio, el comedor y el transporte cuelgan de él).
4. **Catálogo académico y reglas de índice por universidad** (requisito de las alertas de riesgo y del portal del estudiante).
5. **Contabilidad y su catálogo de cuentas** (requisito de rendiciones, cajas, bancos y costo por estudiante).
6. **Migración de datos reales y validación con usuarios** (requisito del despliegue final).
7. **Despliegue y entrega de la tesis.**

Las actividades 4 y 6 son hoy las más sensibles, porque dependen de documentos externos (reglamentos y récords de universidades, datos de la Fundación) que no controlan los sustentantes.

### 2.3 Dependencias entre actividades

| Actividad | Depende de | Tipo |
|---|---|---|
| Portales por rol | Identidad y control de acceso | Fin a inicio |
| Expediente | Identidad; almacenamiento de archivos | Fin a inicio |
| Índice académico y alertas | Catálogo universidad–carrera–pénsum; reglamento de cada universidad | Fin a inicio (externa) |
| Global Effect 360 | Períodos cuatrimestrales; expediente; permiso `docencia.impartir` | Fin a inicio |
| Contabilidad (asientos automáticos) | Catálogo de cuentas; códigos de transacción | Fin a inicio |
| Costo por estudiante | Contabilidad; expediente; transporte y comedor | Fin a inicio |
| OCR y entrevista con Elly | Puerta única de IA; expediente | Fin a inicio |
| Cartas a patrocinadores | Asignación de becas; correo entrante (Resend); IA | Fin a inicio |
| Verificación en dos pasos | Autenticación; correo saliente | Fin a inicio |
| Migración de datos reales | Todos los módulos con datos; datos entregados por la Fundación | Fin a inicio (externa) |

### 2.4 Recursos necesarios y disponibles

| Recurso | Necesario | Disponible |
|---|---|---|
| Desarrollo | Análisis, diseño, desarrollo y pruebas | Dos sustentantes con reparto de módulos (ver 2.7) y asistentes de programación con IA regidos por las reglas del repositorio (`CLAUDE.md` y `AGENTS.md`). |
| Usuarios clave | Requisitos, validación y datos | Personal de la Fundación por área. [Dato a completar por el autor: personas o cargos de la Fundación que actuaron como contraparte por área.] |
| Base de datos y archivos | PostgreSQL administrado, autenticación y almacenamiento | Supabase. |
| Hospedaje | Servidor web, tareas programadas | Vercel (región `sfo1`, tarea diaria de correos). |
| IA | Modelo de lenguaje, lectura de documentos, voz | Groq, Gemini, OpenAI (sin saldo), ElevenLabs. |
| Correo | Invitaciones, códigos de verificación, cartas | Resend. |
| Documentación de la Fundación | Reglamentos, récords, catálogo contable | Parcial (`docs/estado/por-entregar.md`). |

### 2.5 Consumo equilibrado de recursos

El consumo no fue uniforme: la mayor parte del trabajo se concentró en noviembre y diciembre (sección 2.1). Para evitar que la sobrecarga de un período comprometiera la calidad, se tomaron tres medidas:

- **Reparto por dominios disjuntos** entre los sustentantes y entre los agentes de programación, de modo que dos personas no editaran los mismos archivos al mismo tiempo.
- **Verificaciones automáticas antes de cada entrega** (`lint`, `build`, `i18n:check`, `audit:ui`, `audit:seguridad`), que sustituyen parte de la revisión manual que la carga de trabajo no permitía.
- **Presupuestos en los servicios de costo variable**: el consumo de IA se mide por tokens (`ai_uso`) y el de voz por caracteres (`ai_uso_voz`), cada uno con un tope mensual configurable que, al alcanzarse, degrada el servicio en lugar de seguir cobrando.

### 2.6 Costes planificados y gastos reales

Los costes del proyecto son de dos clases: el **trabajo** de los sustentantes, que no se factura por tratarse de un proyecto de grado, y los **servicios externos**. La tabla resume lo planificado según el inventario de servicios del 9 de diciembre de 2026; los montos reales deben tomarse de las facturas de cada proveedor.

| Servicio | Uso | Plan previsto | Coste planificado (mensual) | Gasto real |
|---|---|---|---|---|
| Supabase | Base de datos, autenticación, archivos | Gratuito mientras alcance; de pago al crecer | [Dato a completar por el autor: plan de Supabase contratado y su precio] | [Dato a completar por el autor: gasto real en Supabase] |
| Vercel | Hospedaje y tarea diaria | Hobby (gratuito) | 0 USD | [Dato a completar por el autor: gasto real en Vercel] |
| Groq | Modelo principal de Elly | Plan gratuito con límites | 0 USD | [Dato a completar por el autor: gasto real en Groq] |
| Google Gemini | Respaldo y lectura de PDF/imágenes | Capa gratuita (Google puede usar los datos) | 0 USD | [Dato a completar por el autor: gasto real en Gemini] |
| OpenAI | Respaldo adicional | De pago, hoy sin saldo | [Dato a completar por el autor: recarga prevista para OpenAI, si se mantiene] | 0 USD (sin saldo) |
| ElevenLabs | Voz de Elly | Plan Creator | 22 USD (presupuesto por defecto del sistema) | [Dato a completar por el autor: gasto real en ElevenLabs] |
| Resend | Correo | Por verificar | [Dato a completar por el autor: plan de Resend y su precio] | [Dato a completar por el autor: gasto real en Resend] |
| Dominio | Subdominio del portal | Dominio de la Fundación | [Dato a completar por el autor: costo del dominio, si lo asume el proyecto] | — |

Dos desviaciones respecto de lo previsto quedaron documentadas: la cuenta de OpenAI resultó no tener capa gratuita (respondió «sin saldo»), lo que llevó a priorizar Groq y Gemini; y la capa gratuita de Gemini permite al proveedor usar los datos enviados, lo que convierte un ahorro en un riesgo de privacidad (ver 2.9).

### 2.7 Plazos fijos

| Hito | Fecha |
|---|---|
| Inicio del historial del repositorio actual | 3 oct 2026 |
| Cambio de alcance: fin de cursos técnicos (migración `0047`) | 24 oct 2026 |
| Roles definitivos y permisos por persona (migración `0065`) | 1 nov 2026 |
| Observaciones del departamento de contabilidad | 12 nov 2026 |
| Verificación en dos pasos (migración `0176`) | 3 dic 2026 |
| Estado de este documento | 12 dic 2026 |
| Cierre planificado de S12 (migración de datos, QA y seguridad) | 1 ene 2027 |
| Cierre planificado de S13 (despliegue y tesis) | 15 ene 2027 |
| Entregas académicas de la asignatura | [Dato a completar por el autor: calendario oficial de entregas de ISC 109 y fecha de sustentación] |

### 2.8 Trabajo en equipo

El proyecto lo desarrollan dos sustentantes. A partir del 18 de noviembre de 2026 el trabajo se repartió por dominios para evitar conflictos: un sustentante asumió el portal del estudiante, el portal docente, Global Effect 360, los parámetros académicos, la línea de tiempo (Gantt) y la cabina del chofer; el autor de este documento conservó Habitudes, Contabilidad, OCR y Expedientes (bitácora, 18 nov 2026). El historial de `git` registra aportes de varias cuentas de autor. [Dato a completar por el autor: correspondencia entre las cuentas de Git y los integrantes del equipo, y si participaron colaboradores fuera de los sustentantes.]

La coordinación se apoyó en reglas escritas y compartidas (`CLAUDE.md` y `AGENTS.md`, que dicen lo mismo para los dos asistentes de programación usados), en la publicación directa a la rama principal con `git pull --rebase` previo, y en la bitácora de decisiones. El trabajo en paralelo tuvo un efecto visible: ocho números de migración aparecen duplicados (`0087`, `0126`, `0133`, `0135`, `0136`, `0138`, `0144` y `0184`) porque dos personas crearon el mismo número el mismo día. Como el sistema de migraciones registra cada archivo por su nombre completo, ambos se aplican, pero el orden entre ellos queda implícito.

### 2.9 Incertidumbre, riesgos y simulaciones

**Matriz de riesgos.** Probabilidad: rara, baja, media, alta, casi cierta. Impacto: leve, medio, grave, gravísimo.

| # | Riesgo | Probabilidad | Impacto | Respuesta |
|---|---|---|---|---|
| R1 | Fuga o acceso indebido a expedientes (datos de menores) | Baja | Gravísimo | Permiso verificado en servidor en cada pantalla y acción; auditoría automática del repositorio; registro de cada apertura de expediente; verificación en dos pasos para owner, developer y contabilidad. |
| R2 | Envío de datos personales a proveedores de IA que pueden usarlos (capa gratuita de Gemini) | Alta | Grave | Advertencia documentada; recomendación de activar facturación antes de usar datos reales; proveedor principal intercambiable. |
| R3 | Caída o límite de un proveedor de IA (errores 429/503) | Casi cierta | Medio | Cadena de proveedores con respaldo automático; respuestas de respaldo sin modelo; las cartas quedan retenidas en lugar de enviarse sin revisar. |
| R4 | Coste de IA o de voz fuera de control | Media | Medio | Medición por tokens y caracteres; presupuesto mensual con degradación automática. |
| R5 | Migración aplicada sobre la base compartida sin respaldo ni entorno de pruebas | Media | Grave | Migraciones idempotentes y transaccionales (si una falla, se revierte); verificación del esquema tras aplicar. Pendiente: entorno de pruebas separado. |
| R6 | Choque de trabajo concurrente (archivos o números de migración) | Alta | Medio | Reparto por dominios; `pull --rebase` antes de publicar; nombres completos de migración como clave. |
| R7 | Documentos de universidades no entregados a tiempo | Alta | Medio | Reglas de índice editables desde el sistema por la Fundación; valores «por confirmar» visibles. |
| R8 | Validación insuficiente en navegador y con datos reales | Media | Grave | Revisión en producción por rol con «Ver como»; datos de demostración en todos los estados; lista de pruebas manuales pendientes. |
| R9 | Baja adopción por parte del personal | Media | Grave | Inicio único con lo que le toca a cada persona; diseño móvil; textos en dos idiomas; [Dato a completar por el autor: plan de capacitación acordado con la Fundación]. |
| R10 | Pérdida de conocimiento si un integrante se ausenta | Baja | Grave | Bitácora de decisiones, reglas del repositorio y documentación de estado actualizadas en cada sesión. |

**Simulaciones.** En lugar de simulaciones estadísticas de calendario, el proyecto aplicó simulaciones de fallo sobre los componentes de mayor incertidumbre: se probó la cadena de IA rompiendo a propósito el modelo del proveedor principal para comprobar el paso al respaldo; se ejecutaron las cartas a patrocinadores sin clave de IA para comprobar que ninguna se envía; se comprobaron borrados bloqueados y duplicados contra la base real; y se sembraron datos de demostración que cubren todos los estados de cada entidad para recorrer cada rol.

### 2.10 Contratiempos y actividades comodín

| Contratiempo | Efecto | Actividad comodín aplicada |
|---|---|---|
| Cierre del departamento de Psicología (oct 2026) | Se retiraron rol, tablas y pantallas planificadas en S8 | El sprint se ocupó con Solicitudes y aprobaciones. |
| Fin de los cursos técnicos (24 oct 2026) | Se retiraron cursos y calificaciones técnicas | Global Effect 360 pasó a ser la formación propia con aula virtual. |
| OpenAI sin capa gratuita; modelos de Gemini saturados; un modelo de Groq retirado | El asistente quedó sin proveedor estable en momentos | Puerta única con varios proveedores y respaldo. |
| Observaciones de contabilidad (12 nov 2026) | Rediseño de libros, estados de asientos y conciliación | Se atendieron las once observaciones y se ocultaron del menú los módulos que el área no usa. |
| Documentos de universidades pendientes | Reglas de índice sin confirmar | Reglas editables por la Fundación y validación con el récord real de UCATECI. |
| Numeración de migraciones duplicada | Orden implícito entre migraciones | Convención de verificar el número libre antes de crear una migración. |

### 2.11 Relaciones con las personas que participan en el proyecto

| Interesado | Interés | Forma de relación |
|---|---|---|
| Dirección de la Fundación (owner) | Control, cifras confiables, costos | Decisiones de alcance (p. ej. retiro del rol `colaborador`, módulos ocultos), lista de documentos y decisiones pendientes (`por-entregar.md`). |
| Departamento de contabilidad | Rigor contable y fiscal | Revisión del portal con capturas y observaciones numeradas, atendidas una por una. |
| Coordinación académica y docentes de 360 | Tareas, notas y asistencia | Auditoría de requisitos del aula virtual (diez requisitos verificados). |
| Habitudes | Reclutamiento en liceos | Tablero de reclutamiento y registro de visitas. |
| Estudiantes | Consultar su situación y hacer trámites | Portal del estudiante y asistente. |
| Patrocinadores | Saber de su becado | Cartas mensuales traducidas. |
| UCATECI (asesor y jurado) | Rigor metodológico | Entregas de la asignatura y bitácora de decisiones. [Dato a completar por el autor: nombre del asesor y observaciones recibidas en la primera entrega.] |

### 2.12 Lecciones aprendidas y procesos guardados

1. **Una compilación correcta no prueba que una pantalla funcione.** Se encontraron componentes que compilaban y habrían fallado en ejecución por no recibir sus textos; desde entonces se revisa sistemáticamente quién entrega los mensajes a cada componente.
2. **Dos caminos para lo mismo esconden el malo.** En la entrega de tareas existía una ruta segura sin usar y otra insegura en uso; se unificaron.
3. **La base de datos manda.** Los permisos pasaron de una constante en el código a la tabla `rol_permiso`, y las reglas críticas se imponen con restricciones e índices únicos.
4. **La hora importa.** El servidor corre en UTC y la Fundación en `America/Santo_Domingo`; usar la fecha del servidor movía registros de la noche al día siguiente. Se centralizó el cálculo de «hoy».
5. **Rechazar es mejor que reescribir.** Ante un texto sospechoso, el asistente lo rechaza en lugar de alterarlo en silencio.
6. **Gratis no siempre es gratis.** La capa gratuita de un proveedor de IA puede pagarse con los datos de los usuarios.
7. **Validar contra un dato oficial.** El cálculo del índice solo se consideró correcto cuando reprodujo el índice oficial de un récord real.

**Procesos guardados:** la bitácora de decisiones (`docs/estado/bitacora-tesis.md`), la lista de pendientes, la lista de lo que debe entregar o decidir la Fundación, las reglas del repositorio y los scripts de auditoría (`audit:ui`, `audit:seguridad`, `i18n:check`) y de prueba (`scripts/probar-*`), que convierten cada lección en una comprobación repetible.

### 2.13 Herramientas fáciles de usar por todo el equipo

| Herramienta | Uso | Por qué |
|---|---|---|
| ClickUp | Plan de sprints y subtareas | Tablero visual con fechas y estados; exportable a CSV. |
| Git y GitHub | Control de versiones | Historial completo y trabajo simultáneo. |
| Documentos Markdown en el repositorio | Estado, pendientes y decisiones | Viven junto al código y se actualizan en cada sesión. |
| Supabase (panel) | Base de datos, usuarios y archivos | Interfaz web sin administración de servidores. |
| Vercel | Despliegue | Publicación del portal sin administrar servidores. |
| Claude Code y Antigravity | Asistentes de programación | Siguen las mismas reglas escritas (`CLAUDE.md` / `AGENTS.md`). |
| Scripts `npm run …` | Verificaciones, migraciones y datos de prueba | Un comando por tarea, igual para todos. |

---

## 3. Visualización o plan de marketing

El Portal GlobalEffect no se vende en un mercado: se adopta dentro de una organización. Por eso el plan de marketing se entiende como un **plan de visualización y adopción**: posicionar el sistema ante cada grupo de usuarios para que lo usen y confíen en él, y proyectar la imagen de la Fundación ante patrocinadores y comunidad.

### 3.1 Objetivos

1. Lograr que el personal de cada área use el portal como herramienta principal de su trabajo. [Dato a completar por el autor: meta de usuarios activos por rol y fecha.]
2. Lograr que los becados consulten su portal y hagan sus trámites por él. [Dato a completar por el autor: meta de estudiantes con cuenta activa.]
3. Reforzar la confianza de los patrocinadores mediante las cartas mensuales y la información rendida con exactitud.
4. Presentar el proyecto ante UCATECI como solución real en producción.

### 3.2 Segmentos y mensaje

| Segmento | Mensaje | Prueba que lo sostiene |
|---|---|---|
| Dirección | «Una cifra en la que se puede confiar.» | Resumen en Reportes; «Ver como» para comprobar qué ve cada rol. |
| Contabilidad | «Nada se borra sin rastro.» | Anulación con motivo; verificación en dos pasos; formatos DGII. |
| Personal administrativo y Habitudes | «Lo que te toca hoy, en un solo lugar.» | Inicio único; tablero de reclutamiento; solicitudes. |
| Docentes | «Tu clase, tus tareas, tus notas.» | Aula virtual con nota propuesta. |
| Estudiantes | «Tu beca, clara y en tu teléfono.» | Portal móvil instalable; Elly AI. |
| Patrocinadores | «Cada mes, noticias de tu estudiante, en tu idioma.» | Cartas traducidas y revisadas. |

### 3.3 Canales y piezas

- **Página pública** del portal, con la identidad visual de la Fundación (turquesa `#2096BA` y tinta), en español e inglés.
- **Aplicación instalable (PWA)** en teléfonos y tabletas, con animación de arranque del logotipo.
- **Video de presentación** «Portal GlobalEffect — disponible próximamente» (24,5 segundos), que muestra los roles y a Elly AI (`videos/portal-proximamente/`).
- **Elly AI como cara del sistema:** un nombre y una voz propios hacen del asistente el elemento más reconocible del portal.
- **Invitación personal por correo** a cada usuario, en lugar de registro abierto.
- **Sesiones de inducción por rol**, usando «Ver como» para mostrar a cada área exactamente su pantalla. [Dato a completar por el autor: calendario de inducciones acordado con la Fundación.]
- **Defensa ante UCATECI**, con demostración en vivo.

### 3.4 Estrategia de lanzamiento

1. **Piloto** con contabilidad y administración, las áreas que ya revisaron el sistema.
2. **Ampliación** a docentes, Habitudes y chofer.
3. **Apertura a estudiantes** por invitación, cuando sus expedientes estén migrados.
4. **Comunicación a patrocinadores** cuando el flujo de cartas salga del modo de aprobación manual.

### 3.5 Presupuesto y medición

El plan no requiere inversión publicitaria; su costo es el de los servicios ya descritos en 2.6 y el tiempo de las inducciones. [Dato a completar por el autor: presupuesto, si lo hubiera, para materiales de difusión.] La adopción se medirá con datos que el propio sistema registra: inicios de sesión por rol, uso de Elly (registro `ai_uso`), solicitudes tramitadas por el portal y cartas mensuales recibidas por estudiante.

---

## 4. Objetivo general

### 4.1 Para qué y qué se busca

El proyecto busca que la Fundación Global Effect cuente con una fuente única, segura y asistida por inteligencia artificial para gestionar a sus estudiantes y sus recursos, de modo que su personal dedique menos tiempo a administrar información y más tiempo a acompañar a los becados.

### 4.2 Pregunta de investigación que responde

> ¿De qué manera la implementación de un sistema web de gestión institucional centralizado e inteligente puede optimizar la administración de la información, reducir los tiempos operativos y mejorar el seguimiento integral de los beneficiarios en la Fundación Global Effect?

### 4.3 Enunciado

> **Desarrollar** un sistema web inteligente para la gestión académica y administrativa de la Fundación Global Effect, que integre en una sola base de datos el reclutamiento y expediente de los estudiantes, la gestión académica de las becas universitarias y de Global Effect 360, el patrocinio, la contabilidad institucional y las operaciones, con control de acceso por rol y por persona y un asistente de inteligencia artificial (Elly AI) bajo supervisión humana, para optimizar la administración de la información, reducir los tiempos operativos y mejorar el seguimiento integral de los beneficiarios, con su puesta en producción y validación con la Fundación a más tardar en enero de 2027.

### 4.4 Justificación del verbo

El verbo **desarrollar** corresponde al nivel más alto de la taxonomía de Bloom revisada (Anderson y Krathwohl, 2001), el nivel **crear**: producir un resultado nuevo y coherente a partir de elementos conocidos. El objetivo no se limita a analizar o evaluar los procesos de la Fundación (niveles inferiores), sino que exige diseñar, construir y poner en funcionamiento un sistema original.

### 4.5 Relación entre el objetivo y la pregunta

Cada parte del objetivo responde a una parte de la pregunta:

| Parte de la pregunta | Parte del objetivo que la responde |
|---|---|
| «sistema web de gestión institucional centralizado» | Una sola base de datos para todos los procesos. |
| «e inteligente» | Elly AI con herramientas por rol, OCR y voz, bajo supervisión humana. |
| «optimizar la administración de la información» | Reglas impuestas en la base y control de acceso por persona. |
| «reducir los tiempos operativos» | Automatización de lectura de documentos, traducción de cartas, asientos automáticos y alertas. |
| «mejorar el seguimiento integral de los beneficiarios» | Expediente único desde el reclutamiento hasta la beca, con índice calculado según cada universidad y alertas de riesgo. |

Los objetivos específicos que descomponen este objetivo general corresponden a la Tercera Entrega.
