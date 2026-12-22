# Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

**Primera Entrega** — ISC 109 Proyecto Integrador de Conocimientos (UCATECI)

**Fuentes en el repositorio:** `docs/tesis/fuentes/guia-entregas.pdf`, `docs/tesis/fuentes/primera-entrega.docx`, `docs/historico/borrador-tesis-nov-2026.md`, `docs/historico/01-vision-y-alcance.md`, `docs/03-modulos-funcionales.md`, `docs/historico/05-plan-de-trabajo.md`, `docs/estado/bitacora-tesis.md`, `docs/estado/progreso.md`, `docs/estado/pendientes.md`, `docs/estado/por-entregar.md`, `docs/estado/servicios-externos.md`, `CLAUDE.md`, `src/lib/nav.ts`, `src/lib/rbac.ts`, `src/lib/roles.ts`, `src/lib/modelo-ia.ts`, `src/server/ia/conocimiento.ts`, `db/migrations/` e historial de `git`.

> Nota de vigencia. Este documento reescribe la primera entrega presentada (`primera-entrega.docx`) con el estado real del sistema al 12 de diciembre de 2026. Desde aquella versión cambiaron el nombre del producto, el alcance (la Fundación cerró su departamento de Psicología y dejó de impartir cursos técnicos) y la arquitectura de inteligencia artificial. Donde el texto anterior y el código no coinciden, manda el código.

---

## 1. Descripción general del proyecto

El proyecto consiste en el análisis, el diseño y el desarrollo de un sistema web institucional para la Fundación Global Effect, organización sin fines de lucro con sede en La Vega, República Dominicana, dedicada a la formación de jóvenes mediante becas universitarias y programas propios de liderazgo y acompañamiento. El producto resultante se presenta a sus usuarios como **Portal GlobalEffect** y, en términos de clasificación, es un sistema de planificación de recursos institucionales (ERP) de inquilino único con portales por rol integrados: la parte administrativa que usa el personal de la Fundación y los portales del estudiante y del docente para las clases.

**Tipo y clase.** Se trata de un sistema de información transaccional en web, con componentes de inteligencia artificial aplicados a tareas concretas (asistente conversacional, lectura de documentos y voz). No es un producto comercial ni un sistema genérico adaptado: se construye a la medida de los procesos de una sola organización.

**Ámbito que abarca.** El sistema cubre los procesos que la Fundación ejecuta de forma recurrente:

| Área | Qué gestiona el sistema |
|---|---|
| Reclutamiento y expedientes | El programa **Habitudes**, que trabaja en liceos públicos, identifica y postula candidatos; el sistema lleva el embudo del reclutado hasta becado activo (tablero por etapas), la **Academia de Liderazgo** como filtro previo, la entrevista de ingreso y el expediente administrativo y socioeducativo de cada estudiante. |
| Becas universitarias | Catálogo de universidades, carreras y planes de estudio (pénsum); matrícula; notas por período; índice académico según las reglas de cada universidad; alertas de estudiantes en riesgo. |
| Global Effect 360 | La única formación propia de la Fundación: períodos cuatrimestrales, prematrícula, clases con docente, tareas, entregas, asistencia y nota final, con un aula virtual al estilo de Moodle. |
| Patrocinio | Patrocinadores, asignación de becas y las cartas mensuales que cada becado envía a su patrocinador (recepción, traducción y revisión asistidas). |
| Contabilidad | Catálogo de cuentas, asientos, libros, bancos en pesos y dólares, conciliación, cajas chicas con arqueo, proveedores, cuentas por pagar y formatos de la Dirección General de Impuestos Internos (DGII), con una bitácora que no permite borrar sino anular con motivo. |
| Operaciones | Comedor, transporte (solo para los estudiantes de Rincón, Jima, Ranchito, Saba Rey y Rancho Viejo), inventario de activos con códigos QR, rendiciones, servicio mensual, proyectos y tareas, calendario y reuniones. |
| Solicitudes y aprobaciones | Trámites de estudiantes y aprobaciones internas por pasos, con separación de funciones. |
| Asistente **Elly AI** | Asistente conversacional con herramientas limitadas por rol, base de conocimiento editable, lectura de documentos (OCR) y voz. |

**Contexto organizacional.** El sistema se ubica en el centro de la operación de la Fundación: lo usan la dirección (rol `owner`), el personal administrativo, el departamento de contabilidad, los docentes de Global Effect 360, los facilitadores y el director de Habitudes, los choferes del transporte y los propios estudiantes becados. Existen nueve roles: `owner`, `developer`, `admin`, `docente`, `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes` y `chofer`. Los permisos efectivos de cada persona se guardan en la base de datos y pueden ajustarse por persona, no solo por rol. Toda la interfaz está disponible en español y en inglés, porque parte de los patrocinadores y del equipo contable no son hispanohablantes.

**Base tecnológica.** Next.js 16 (App Router) con React 19 y TypeScript; Tailwind CSS 4; Supabase como proveedor de autenticación, almacenamiento de archivos y base de datos PostgreSQL, a la que el servidor accede con el controlador `pg` mediante SQL parametrizado y sin ORM; `next-intl` para los dos idiomas; ECharts para las gráficas; y Vercel como plataforma de despliegue. A la fecha de este documento el repositorio contiene 206 archivos de migración SQL, unas 176 páginas, cerca de 1 300 archivos de código fuente y unas 10 800 cadenas de texto traducidas por idioma.

---

## 2. Planteamiento del problema

### 2.1 Contexto general

Las organizaciones sin fines de lucro que financian estudios universitarios trabajan con información de naturaleza muy distinta: datos personales y familiares de menores y jóvenes, resultados académicos que emiten instituciones externas, fondos de donantes que deben rendirse con exactitud y obligaciones fiscales ante el Estado. En organizaciones pequeñas y medianas es frecuente que cada una de estas áreas se lleve con una herramienta distinta (hojas de cálculo, carpetas físicas, mensajería, correo), lo que funciona mientras el volumen es bajo y una sola persona conoce cada proceso, pero se vuelve frágil cuando el programa crece o cambia el personal.

Las soluciones disponibles en el mercado suelen cubrir solo una parte del problema: los sistemas de gestión académica (LMS) atienden las clases pero no el expediente socioeconómico ni el patrocinio; los sistemas contables atienden la contabilidad pero no el seguimiento del becado; y los ERP comerciales no contemplan procesos propios de una fundación educativa, como el embudo de reclutamiento en liceos o el cálculo del índice académico con reglas distintas para cada universidad.

### 2.2 Situación particular de la Fundación Global Effect

La Fundación Global Effect administra becas universitarias, un programa de reclutamiento en liceos (Habitudes), una formación propia (Global Effect 360), la Academia de Liderazgo, un comedor, una ruta de transporte y relaciones con patrocinadores, además de su contabilidad institucional. Antes del proyecto, estos procesos se llevaban principalmente con documentos físicos y hojas de cálculo desvinculadas entre sí, según el diagnóstico presentado en la primera versión de esta entrega. [Dato a completar por el autor: número actual de becados activos, de postulados por año y de personal que usaría el sistema.]

Durante el levantamiento y el desarrollo se documentaron manifestaciones concretas de esa fragmentación:

1. **La misma cifra se calculaba de varias maneras.** El índice académico de los becados y el umbral de riesgo se calculaban de tres formas distintas en distintos puntos; al unificarlos se comprobó, con un récord real de UCATECI, que solo una de las reglas reproducía el índice oficial (bitácora, fase 2 del expediente).
2. **Datos maestros escritos a mano.** La universidad del estudiante se registraba como texto libre, de modo que «UCATECI», «UCteci» y variantes convivían y no podían cruzarse con un catálogo de carreras ni de planes de estudio.
3. **Contabilidad con requisitos que una hoja de cálculo no asegura.** El catálogo contable vivía en un archivo de Excel (`Catalogo Contable.xlsx`, 137 cuentas). Al revisar la primera versión del sistema, el departamento de contabilidad dejó once observaciones (12 de noviembre de 2026) sobre periodos ambiguos, estados de procesamiento de asientos, presentación de libros y conciliación bancaria, que muestran el nivel de rigor que el área necesita.
4. **Procesos que dependían de una persona externa.** Las cartas mensuales de los becados a sus patrocinadores las traducía y filtraba manualmente una persona fuera de la Fundación.
5. **Seguimiento académico sin alerta temprana.** No existía un mecanismo que avisara al personal cuando un becado caía por debajo del índice mínimo de su beca.
6. **Información sensible sin control de acceso granular.** Expedientes con datos de menores, cédulas y situación socioeconómica circulaban en documentos sin un registro de quién los consultó.

[Dato a completar por el autor: tiempo que hoy toma preparar un reporte para dirección o para un patrocinador, y cualquier incidente concreto de pérdida o inconsistencia de información que la Fundación pueda documentar.]

### 2.3 Delimitación del problema

El problema que aborda el proyecto no es la ausencia de una herramienta, sino la **ausencia de una fuente única y confiable** para los procesos académicos y administrativos de la Fundación, con control de acceso adecuado a la sensibilidad de los datos y con apoyo automatizado en las tareas repetitivas (lectura de documentos, traducción, consultas frecuentes).

### 2.4 Pregunta de investigación

> ¿De qué manera la implementación de un sistema web de gestión institucional centralizado e inteligente puede optimizar la administración de la información, reducir los tiempos operativos y mejorar el seguimiento integral de los beneficiarios en la Fundación Global Effect?

De esta pregunta general se desprenden preguntas particulares que orientan el desarrollo:

- ¿Qué procesos de la Fundación deben compartir una misma base de datos para que sus cifras coincidan (expediente, notas, becas, contabilidad)?
- ¿Qué nivel de control de acceso exige la información de estudiantes, menores y fondos, y cómo se hace cumplir en el servidor y no solo en la interfaz?
- ¿En qué tareas aporta valor la inteligencia artificial sin poner en riesgo la exactitud de los datos (por ejemplo, proponiendo datos que una persona confirma)?

---

## 3. Alcance del proyecto

### 3.1 Objetivo del proyecto en conjunto (SMART)

| Criterio | Definición aplicada al proyecto |
|---|---|
| **Específico** | Desarrollar y poner en producción el Portal GlobalEffect: un sistema web único que integre el reclutamiento y expediente de estudiantes, la gestión académica de becas y de Global Effect 360, el patrocinio, la contabilidad institucional, las operaciones (comedor, transporte, inventario, proyectos y tareas), las solicitudes y aprobaciones, y el asistente Elly AI, con control de acceso por rol y por persona para los nueve roles de la Fundación. |
| **Medible** | (a) Los nueve roles operan con permisos guardados en `rol_permiso` y cada pantalla y acción del servidor exige permiso, lo que verifica automáticamente `npm run audit:seguridad`; (b) toda ruta del menú (`src/lib/nav.ts`) tiene una página funcional; (c) el índice académico calculado coincide con el oficial en los récords de prueba (verificado con UCATECI: 3,56); (d) 100 % de los textos en español e inglés (`npm run i18n:check`); (e) migración de al menos el 30 % de los registros actuales de la Fundación durante la fase de validación, meta fijada en la primera versión de esta entrega; (f) [Dato a completar por el autor: indicador de reducción de tiempo operativo que se medirá con la Fundación, con su línea base.] |
| **Alcanzable** | Se emplean tecnologías conocidas por los sustentantes y servicios administrados (Supabase, Vercel) que eliminan la operación de servidores propios. La inteligencia artificial se consume como servicio de terceros, sin entrenar modelos. |
| **Realista** | El sistema se limita a los procesos internos de una sola organización. Quedan fuera las aplicaciones móviles nativas, los pagos en línea y el envío telemático directo a la DGII (ver la Segunda Entrega, sección de limitaciones). |
| **Temporal** | El desarrollo del repositorio actual se registra desde el 3 de octubre de 2026; el cierre del desarrollo, la validación con usuarios y el despliegue final se prevén para enero de 2027, dentro del ciclo académico del Proyecto Integrador. [Dato a completar por el autor: fecha oficial de entrega final y de sustentación.] |

### 3.2 Objetivos por fase

El proyecto se organizó en fases sucesivas. Cada una tiene su propio objetivo medible y su criterio de finalización.

| Fase | Objetivo de la fase | Indicador de cumplimiento | Estado al 12 dic 2026 |
|---|---|---|---|
| 1. Fundamentos | Diseñar el modelo de datos y montar autenticación, control de acceso, internacionalización y la capa de acceso a datos parametrizada. | Migraciones base aplicadas; inicio de sesión con Supabase Auth; `requerirUsuario`, `requerirRol` y `requerirPermiso` en uso. | Cumplida (base importada al repositorio actual el 3 oct 2026 con 31 migraciones). |
| 2. Módulos institucionales | Construir expedientes, académico, Global Effect 360, patrocinio, contabilidad, solicitudes, operaciones y portales por rol. | Cada ruta del menú con página funcional y permiso declarado. | Cumplida en lo funcional; ajustes de uso en curso. |
| 3. Inteligencia | Integrar Elly AI con herramientas por rol, base de conocimiento, OCR de expedientes y documentos, entrevista de ingreso asistida y voz. | Asistente operativo con al menos un proveedor activo y respaldo automático; propuestas que requieren aprobación humana. | Cumplida; pendientes pruebas con documentos reales de cada universidad. |
| 4. Estabilización y despliegue | Endurecer la seguridad (verificación en dos pasos, auditoría), migrar datos reales, validar con usuarios y desplegar. | Auditorías automáticas en verde; migración ≥ 30 % de registros; aceptación de la Fundación. | En curso (enero 2027). |

---

## 4. Justificación

### 4.1 Naturaleza y urgencia del problema

La Fundación maneja tres clases de información cuyo descuido tiene consecuencias graves: **datos personales de estudiantes y menores** (identidad, salud, vivienda, situación socioeconómica), **resultados académicos** de los que depende la continuidad de una beca, y **fondos de donantes** que deben rendirse con exactitud y declararse ante la DGII. Llevar estas tres clases de información en herramientas separadas produce los efectos descritos en el planteamiento: cifras que no coinciden, datos maestros inconsistentes, dependencia de personas concretas y ausencia de alertas.

La urgencia procede de dos hechos. Primero, cada cuatrimestre sin seguimiento automatizado es un período en el que un becado puede perder su beca sin que nadie lo advierta a tiempo. Segundo, la contabilidad de una asociación sin fines de lucro debe ser verificable: un asiento modificado sin rastro o un período cerrado que se reabre en silencio comprometen la credibilidad ante patrocinadores y autoridades.

### 4.2 Prioridad que se concede al problema

**Razones técnicas.** Las necesidades se expresan en problemas medibles:

- *Una sola fuente de verdad.* Una base de datos relacional con restricciones (claves foráneas, verificaciones, índices únicos, disparadores) impide en el propio motor errores que una hoja de cálculo admite, como dos becas activas para el mismo estudiante o un asiento descuadrado.
- *Seguridad por diseño.* El SQL parametrizado elimina la inyección SQL; el control de acceso por permiso se verifica en el servidor en cada pantalla y cada acción; y una auditoría automática del repositorio (`audit:seguridad`) falla si aparece una acción sin control.
- *Trazabilidad.* La contabilidad no borra: anula con motivo. Las aperturas de expedientes y las acciones sensibles quedan registradas.
- *Automatización con control humano.* La inteligencia artificial propone (datos leídos de un documento, traducción de una carta, ficha de una entrevista) y una persona confirma antes de guardar.

**Razones políticas e institucionales.** El proyecto concreta orientaciones de política de dos órdenes:

- *Políticas de la Fundación.* La Fundación decidió en octubre de 2026 cerrar su departamento de Psicología y dejar de impartir cursos técnicos, concentrándose en las becas universitarias y en Global Effect 360. El sistema materializa esa reorganización: los expedientes pasan a ser administrativos y la formación propia se gestiona como un aula virtual. [Dato a completar por el autor: referencia al plan estratégico, acta o declaración de la Fundación que respalda estas decisiones, si existe.]
- *Marco normativo dominicano.* El módulo contable se diseñó para el régimen de las asociaciones sin fines de lucro (Ley 122-05) y para los formatos de envío de información de la DGII (606, 607, 608 y 609), que el sistema genera como archivos de texto. La gestión de datos personales de estudiantes y menores exige además un control de acceso estricto. [Dato a completar por el autor: normas de protección de datos personales aplicables que se citarán en el marco teórico.]

**Pertinencia académica.** El proyecto integra las áreas centrales de la carrera de Ingeniería en Sistemas y Computación: ingeniería de requisitos con usuarios reales, modelado y normalización de bases de datos, arquitectura web, seguridad de la información, interfaces de usuario accesibles e integración de servicios de inteligencia artificial.

### 4.3 Naturaleza de la estrategia para la acción

La estrategia elegida fue **construir a la medida, por módulos, sobre una base común**, y no adquirir varios productos y conectarlos. Las decisiones que la sostienen son:

1. *Un módulo a la vez sobre el mismo esquema.* Cada módulo se entrega como migración SQL, consultas parametrizadas, acciones con su permiso, pantalla y textos en dos idiomas. Las migraciones son idempotentes y se aplican con un solo comando, lo que permite reconstruir la base desde cero.
2. *La base de datos decide.* Las reglas críticas (una beca activa por estudiante, una inscripción por tanda de Global Effect 360, cuadre de asientos, períodos cerrados) se imponen en PostgreSQL, no solo en la interfaz.
3. *Revisión con los usuarios.* Cada área revisa su módulo y sus observaciones se registran y resuelven por escrito (por ejemplo, las once observaciones de contabilidad).
4. *Inteligencia artificial intercambiable.* El asistente se conecta a los modelos a través de una única puerta (`src/lib/modelo-ia.ts`) que admite varios proveedores en cadena con respaldo automático, de modo que cambiar de proveedor es una variable de entorno y no un cambio de código.
5. *Registro de decisiones.* Cada decisión relevante se documenta con su motivo, las alternativas descartadas y su verificación (`docs/estado/bitacora-tesis.md`), lo que sirve tanto al mantenimiento como a esta tesis.

### 4.4 Recursos internos y externos asignados

| Tipo | Recurso | Situación |
|---|---|---|
| Interno (humano) | Sustentantes a cargo del análisis, diseño y desarrollo, con reparto de módulos por área. | Disponible. |
| Interno (humano) | Personal de la Fundación que aporta requisitos y valida: dirección, contabilidad, coordinación académica, Habitudes. | Disponible según agenda de la Fundación. |
| Interno (información) | Catálogo contable, récords de notas, planes de estudio, reglamentos de universidades. | Parcial: varios documentos siguen pendientes (ver `docs/estado/por-entregar.md`). |
| Externo (infraestructura) | Supabase (base de datos, autenticación, archivos) y Vercel (hospedaje y tareas programadas). | Configurados. |
| Externo (IA) | Groq (proveedor principal del asistente), Google Gemini (respaldo y lectura de PDF e imágenes), OpenAI (configurado, sin saldo), ElevenLabs (voz). | Configurados; costos en la Segunda Entrega. |
| Externo (otros) | Resend (correo), notificaciones web push, consulta de tasa de cambio. | Configurados o en configuración. |
| Financiero | Presupuesto para servicios de pago (IA, voz, planes de hospedaje). | [Dato a completar por el autor: quién financia los servicios de pago (los sustentantes o la Fundación) y con qué monto mensual.] |

La disponibilidad de estos recursos condiciona la viabilidad: la parte de infraestructura cabe en planes gratuitos o de bajo costo, mientras que los servicios de inteligencia artificial y de voz son los únicos con costo variable, y por eso el sistema mide su consumo y les fija un presupuesto mensual configurable.

---

## 5. Posicionamiento del proyecto

El Portal GlobalEffect se posiciona como **el lugar donde la Fundación sabe, en todo momento, cómo está cada uno de sus estudiantes y cada uno de sus fondos**. La emoción que se quiere asociar al proyecto es la **tranquilidad**: la de la dirección, que puede confiar en una cifra; la del contador, que sabe que nada se borra sin rastro; la del becado, que ve su progreso sin tener que preguntarlo; y la del patrocinador, que recibe cada mes la carta de su estudiante.

**Mensaje central:** *Menos tiempo administrando papeles, más tiempo acompañando a cada estudiante.*

**Atributos que sostienen el posicionamiento:**

- *Confiable:* una sola fuente de datos, reglas impuestas en la base y contabilidad que anula en lugar de borrar.
- *Cercano:* un inicio único (`/inicio`) que muestra a cada persona lo que le toca hoy, en su idioma, en el teléfono o en la computadora.
- *Inteligente, pero bajo control humano:* Elly AI responde, lee documentos y propone datos, y una persona decide.
- *Propio:* hecho para los procesos de la Fundación (Habitudes, Academia de Liderazgo, Global Effect 360, reglas de índice por universidad), con su identidad visual.

**Propuesta de valor por actor:**

| Actor | Qué gana |
|---|---|
| Dirección (`owner`) | Un resumen ejecutivo en Reportes, permisos por persona y la posibilidad de ver el sistema como cualquier rol para comprobar qué ve cada usuario. |
| Personal administrativo | Expedientes completos en un solo lugar, alertas de estudiantes en riesgo, solicitudes con flujo por pasos y lectura asistida de documentos. |
| Contabilidad | Libros, bancos, conciliación, cajas y formatos DGII en un mismo sistema, con verificación en dos pasos y bitácora de cambios. |
| Docentes de Global Effect 360 | Aula virtual con tareas, entregas, asistencia y nota final propuesta a partir de las tareas. |
| Habitudes | Registro de visitas a liceos, evidencias, materiales compartidos y el tablero de reclutamiento hasta becado activo. |
| Estudiantes | Su portal con clases, tareas, calificaciones, prematrícula, comedor, transporte, solicitudes y un asistente que responde sobre la Fundación. |
| Patrocinadores | Cartas mensuales de su becado, traducidas y revisadas. Los patrocinadores no tienen cuenta en el sistema: reciben la información por correo. |

En términos de imagen institucional, el proyecto presenta a la Fundación Global Effect como una organización que administra con rigor lo que recibe y que usa la tecnología para dedicar más tiempo a las personas.
