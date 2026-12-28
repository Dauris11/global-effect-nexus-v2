# Módulos Funcionales — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

> Catálogo funcional de los módulos y portales del sistema (qué hace cada parte de la plataforma). Rutas verificadas contra `src/app/[locale]/(portal)/` el 13 dic 2026; las direcciones antiguas que se citan como «antes» redirigen (308) a la nueva desde `next.config`.

VISIÓN GENERAL
─────────────────────────────────────────────────────────────────
Portal GlobalEffect es el ERP institucional de la Fundación Global
Effect, con el portal del estudiante integrado. Centraliza en un solo
sistema la gestión académica, los expedientes, el patrocinio, las
operaciones, las finanzas y las solicitudes y aprobaciones, además de
las tareas y la comunicación institucional.

Historia del alcance: Psicología se retiró en la migración `0030`
(oct 2026; en su lugar entró Solicitudes y aprobaciones, módulos 15 y
22) y los cursos técnicos en la `0047`. Ninguno de los dos existe hoy.

El sistema se construye desde cero con un frontend en Next.js
(App Router) + React + Tailwind CSS + Radix UI, y un backend propio
sobre PostgreSQL (acceso a datos con pg / node-postgres y consultas
SQL parametrizadas). Incorpora autenticación con control de acceso
por roles (RBAC), almacenamiento de archivos, asistentes de IA,
envío de correos e internacionalización (español / inglés).

TECNOLOGÍAS PRINCIPALES
─────────────────────────────────────────────────────────────────
- Frontend: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 + Radix UI
- Enrutamiento: App Router de Next.js (rutas por archivos)
- Estado/Datos: Server Components y Server Actions con `revalidatePath`
- Base de datos: PostgreSQL 17 (Supabase) con pg (node-postgres) y SQL parametrizado
- Autenticación: Supabase Auth (email + contraseña o Google) con RBAC propio sobre la tabla `usuario` y verificación en dos pasos para owner, developer y contabilidad (obligatoria para contabilidad)
- Internacionalización: next-intl (español / inglés)
- Validación: a mano en cada Server Action (sin Zod ni React Hook Form)
- Iconos: Lucide React vía `@/components/ui/icon`
- Gráficos: ECharts, solo vía `src/components/ui/grafico/` (barras, línea/área, anillo, medidor)
- Calendario y Gantt: FullCalendar y SVAR Gantt, solo vía `ui/calendario-base.tsx` y `ui/gantt-base.tsx`
- Fechas: date-fns con localización en español
- IA: Elly AI con Claude (Anthropic) en su uso final (OCR, chat con herramientas, entrevista de ingreso) y voz con ElevenLabs
- Archivos: almacenamiento de archivos (fotos, documentos escaneados)
- Email: Resend (notificaciones automáticas y buzón entrante)

ARQUITECTURA Y ROLES
─────────────────────────────────────────────────────────────────
La plataforma implementa control de acceso basado en roles (RBAC).
Cada usuario ve un menú lateral derivado de sus permisos, y todos
entran por `/inicio` (la lista de lo que a cada persona le toca):

  owner          → Dueños de la Fundación: todos los permisos y «Ver como»
                   (antes `super_admin`, renombrado en la `0138`)
  developer      → Equipo de desarrollo: mismos permisos que owner más lo
                   técnico (`tecnico.*`); no es dueño de nada
  admin          → Administración: expedientes, académico, operaciones,
                   patrocinadores, revisión de solicitudes
  estudiante     → Portal estudiantil: materias, notas, solicitudes
  docente        → Portal docente: clases de Global 360, tareas y nota final
  contabilidad   → Transacciones, reportes financieros, gastos
  habitudes      → Postulación de candidatos al expediente
  dir_habitudes  → Dirección del programa Habitudes
  chofer         → Un solo botón: iniciar o terminar el viaje que toca

Las funciones fuera del rol (por ejemplo dar clases de 360) se controlan
por permiso, no por rol. La autenticación la gestiona Supabase Auth; los
usuarios se invitan, no se registran directamente.

## MÓDULO 1: PÁGINA DE INICIO (Landing Pública)
*Ruta: /*

Página pública de presentación de la fundación. No requiere login.

Funcionalidades:
- Hero con fondo de video o foto (configurable; por defecto, el video original) y, por encima, diapositivas
  que avanzan solas cada 7 segundos y se pasan con el dedo, flechas o puntos, con anuncios **configurables por el
  administrador** (tabla `landing_slide`, gestión en `/configuracion/anuncios`):
  título, texto, imagen o video, botón (CTA), orden y activo/oculto; un afiche se enseña entero.
  La primera diapositiva es siempre la portada; sin anuncios activos se ve solo ella. *(Implementado, 0229)*
- Barra de estadísticas: estudiantes activos, materias, patrocinadores.
- Selector de portales: tarjetas con accesos directos (la de Cursos
  Técnicos se retiró con el programa, migración `0047`):
  - Administración Global
  - Contabilidad y Finanzas
  - Portal Administrativo
  - Portal del Estudiante
  - Portal del Profesor
- Sección de próximos eventos (traídos de la entidad Evento).
- Botón de inscripción de comida (acceso público directo).
- Footer con enlaces institucionales y redes sociales.

## MÓDULO 2: INICIO Y RESUMEN EJECUTIVO
*Rutas: /inicio (todos los roles) · /reportes/resumen (resumen ejecutivo, solo owner)*

`/dashboard`, `/ejecutivo`, `/bandeja`, `/administrativo`,
`/contabilidad/mi-dia` y `/portal/{estudiante,profesor,contabilidad,administrativo}`
ya no son pantallas: redirigen a `/inicio`. El inicio no muestra cifras
sino lo que cada persona tiene que hacer, por urgencia (motor
`src/server/prioridades`). Las métricas de abajo viven en el resumen
ejecutivo de Reportes.

Funcionalidades:
- Banner con resumen: estudiantes activos, becados, patrocinadores.
- Tarjetas de estadísticas (StatCard):
  - Estudiantes activos
  - Clases de Global 360 en marcha
  - Tareas pendientes
  - Balance del mes
- Accesos rápidos a Expedientes, Patrocinadores, Solicitudes, Chat IA.
- Gráfico de barras: flujo financiero mensual (ingresos vs egresos).
- Gráfico circular: estudiantes por estado (desde la `0047` todos son
  becados universitarios, así que ya no se reparte por tipo).
- Lista de próximos eventos programados.
- Lista de tareas prioritarias no completadas.

## MÓDULO 3: EXPEDIENTES ESTUDIANTILES
*Rutas: /estudiantes/expedientes (antes /expedientes) · /estudiantes/en-riesgo · /estudiantes/becas · /estudiantes/reclutamiento*

El módulo más completo del sistema. Gestiona el perfil integral del
estudiante (datos personales, familiares, vivienda, salud, historia
y seguimiento), normalizado en tablas relacionadas.

Funcionalidades:
- CRUD completo: crear, ver, editar y eliminar expedientes.
- Tarjetas con foto, estado (activo/inactivo/graduado/suspendido),
  carrera universitaria y badges. Hay un solo tipo de estudiante, el
  becado universitario: el `regular` de curso técnico se retiró en la `0047`.
- Buscador inteligente con dropdown en tiempo real (BuscadorEstudiantes).
- Filtros por estado y por carrera.
- **Detalle del expediente por pestañas** (`/estudiantes/expedientes/[id]`): la portada
  (foto, estado, **grupo** y **tiempo en la Fundación** desde la fecha de ingreso)
  y debajo, por tipo de información: Información, Perfil, Familia y vivienda,
  Salud, Universidad, Récord de notas, Pénsum y graduación, Global 360,
  Seguimiento (servicio, reunión y carta al patrocinador mes a mes, e historial de
  etapas), Patrocinio y Editar. La ficha se abre en *Información*. Todo se pide
  una vez y las pestañas son del cliente, para que una apertura cuente como una
  sola consulta en el registro de lecturas.
- **Grupo:** número de la cohorte a la que pertenece el estudiante (hoy van por el
  10); sin tope, nullable y editable en el alta y en la edición. Los expedientes
  existentes quedan «sin grupo» hasta asignarlos.
- **Catálogo (fase 2):** `/academico/universidades` (admin y owner escriben;
  `academico.leer` consulta): universidad con régimen (cuatrimestre/trimestre/
  semestre) → carreras → pénsums por versión → materias con créditos, período
  sugerido y prerrequisitos, cargadas pegando una lista. En la pestaña
  Universidad del expediente se elige universidad, carrera, pénsum y matrícula;
  la pestaña Pénsum muestra el avance (créditos aprobados / total) cruzando el
  pénsum con las inscripciones y el historial. Una materia solo cuenta como
  aprobada si el sistema la vio aprobada. Cada universidad lleva su logo (subida
  validada, bucket público `avatares/universidades/`), que se ve también en el
  expediente de sus estudiantes.
- **Pénsum y graduación:** el récord de notas muestra las notas reales por período
  con su índice; el pénsum y la fecha de graduación dependen del catálogo de
  universidades (fase 2) y de los documentos con OCR (fase 4) y se dicen
  pendientes, sin inventar totales.
- Etapas: Habitudes llena el expediente del postulante (`reclutado` →
  `postulado`), con la entrevista de ingreso que Elly convierte en ficha
  (migración `0201`), y el tablero kanban `/estudiantes/reclutamiento` lo
  lleva hasta becado activo; en la academia de liderazgo (último filtro) y de ahí en
  adelante lo lleva administración. Cada alta y cada cambio de estado queda en
  `estudiante_etapa` (quién, cuándo, desde qué estado; migración `0090`).
- En desarrollo por fases (ver `docs/estado/plan-expediente-academico.md`):
  catálogo universidad → carrera → pénsum, notas por período con promedio e
  índice acumulado, importación con OCR de récord de notas y listados
  universitarios, servicio y reunión mensual por expediente, y sanciones.

OCR CON INTELIGENCIA ARTIFICIAL:
- Permite subir imagen o PDF del expediente físico del estudiante.
- El servicio de IA analiza el documento y extrae automáticamente:
  datos personales, familiares, historia de vida, situación económica,
  metas académicas, enfermedades, alergias, y más.
- Si se escanea sobre un estudiante existente, guarda los datos
  directamente en su perfil.
- Si es nuevo, llena el formulario para revisión antes de guardar.

FORMULARIO POR PESTAÑAS (6 secciones):
1. Personal: nombre, cédula, contacto, dirección, nacionalidad, etc.
2. Académico: tipo de estudiante, programa, universidad, patrocinador.
3. Habitudes: facilitador, centro educativo, historia de habitudes.
4. Familia: padre, madre, tutor, madrastra/padrastro, hermanos,
   condiciones de vivienda (casa propia, baño, habitaciones, camas).
5. Historia: historia de vida, situación familiar/económica, motivo beca.
6. Seguimiento: amonestaciones, solicitudes pendientes, envío correo
   patrocinador, asistencia a reuniones, enfermedades, alergias.

VISTA DE DETALLE (ExpedienteDetalle):
- Modal con pestañas que muestra toda la información del estudiante.
- Calcula GPA, promedio de notas y tendencias académicas con gráficos.
- Botón de edición que abre el formulario precargado.

PROPIEDAD Y ACCESO:
- El expediente es de administración: admin y owner tienen
  expedientes.leer, expedientes.escribir y expedientes.eliminar sobre
  todos los estudiantes. Habitudes solo postula candidatos del embudo
  (expedientes.postular).
- Pasar un candidato a estudiante activo se pide como solicitud de
  tipo alta_expediente (módulo 15).

## MÓDULO 4: MATERIAS
*Ruta: /academico/global-effect-360/materias (antes /academico/materias)*

Gestión de materias académicas por cuatrimestre.

Funcionalidades:
- CRUD completo: crear, editar y eliminar materias.
- Vista responsive: tarjetas en mobile, tabla en desktop.
- **Idioma de las cartas:** cada patrocinador tiene un idioma (`es`/`en`) al que
  se traducen las cartas de sus becados. Un patrocinador puede tener varios
  estudiantes (`asignacion_beca`).
- **Cartas a patrocinadores** (`/patrocinadores/cartas`): ver el módulo 24.
- **Ficha del patrocinador** (`/patrocinadores/lista/[id]`): sus datos, su aporte y los
  **estudiantes que patrocina**, con enlace a cada expediente, el aporte asignado,
  desde cuándo y el estado de su carta de este mes. Desde la lista de
  patrocinadores y desde Becas se llega a ella, y desde el expediente de cada
  estudiante (pestaña Patrocinio) se vuelve al patrocinador: antes estas
  pantallas no se llevaban entre sí.
- Campos: nombre, código, cuatrimestre, créditos, profesor, horario,
  aula, estado (activa/inactiva), descripción.
- Búsqueda en tiempo real por nombre, código o profesor.

## MÓDULO 5: CLASES DE GLOBAL EFFECT 360
*Ruta: /academico/global-effect-360 (antes /academico/clases-360)*

Hasta octubre de 2026 este módulo era el de Cursos Técnicos
(`/academico/cursos`). La Fundación dejó de impartirlos y Global Effect
360 ocupa su lugar: es la formación propia que queda, y sus clases
tienen lo que tenían los cursos —docente, tareas, entregas y nota final—.

Funcionalidades:
- Clases de 360 por período y tanda, con su docente, horario, aula y
  cupo. El docente ve solo las suyas; administración las ve todas.
- Inscritos de cada clase con su cumplimiento de tareas.
- Publicar tarea o examen y revisar entregas con nota y devolución
  (ver Módulo 28).
- **Nota final de cada inscripción** (0–100): la pone el docente con
  `calificaciones.registrar` y decide el estado, aprobada o reprobada
  (hoy con 70 como mínimo). Una reprobada sigue faltándole al
  estudiante y la repite en otro período.

## MÓDULO 6: CALIFICACIONES (de cursos técnicos: retirado)

Registraba notas por evaluación (examen, tarea, proyecto…) de los
cursos técnicos sobre la tabla `calificacion`. Se retiró con ellos en la
migración `0047`: la tabla se borró sin copia. Hoy la dirección
`/academico/calificaciones` es otra cosa: la carga de calificaciones
universitarias al récord de cada expediente. La nota de 360 se pone en
`/academico/global-effect-360`. Se conserva el número
del módulo para no descolocar las referencias de los demás documentos.

## MÓDULO 7: HISTORIAL ACADÉMICO (retirado como pantalla)
*`/academico/historial` redirige a /estudiantes/expedientes*

La pantalla repetía el récord de notas que cada expediente ya muestra
por cuatrimestre con las reglas de su universidad, así que se retiró: el
historial vive en la pestaña «Récord de notas» del expediente.

Lo que hacía:
- Estadísticas: total evaluaciones, promedio general, aprobados.
- Agrupación por estudiante con promedio individual.
- Filtro por período académico.
- Búsqueda por estudiante o materia.
- Badge de promedio con color (verde ≥70, rojo <70).

## MÓDULO 8: PREMATRÍCULA
*Ruta: /academico/global-effect-360/prematricula (antes /academico/prematricula)*

Gestión de inscripciones y asignación de materias por período.

Funcionalidades:
- Catálogo de Global Effect 360 (todas sus materias son obligatorias) y
  ventanas de prematrícula por tanda: dos por cuatrimestre.
- Inscribir estudiantes en materias seleccionando de dropdowns.
- Estadísticas: total inscritos, pendientes (nota=0), activos (nota>0).
- Lista de todas las inscripciones registradas con su estado.
- Becados que no llegan a sus 2 clases de 360 del cuatrimestre. Son clases de
  la Fundación: las materias de la universidad no cuentan aquí.

## MÓDULO 9: PERÍODOS / CUATRIMESTRES
*Ruta: /academico/periodos*

Gestión de períodos académicos institucionales.

Funcionalidades:
- Crear períodos con: nombre (ej: 2026-I), fechas de inicio/fin,
  estado (planificado/activo/completado), cantidad de materias.
- Tarjetas con badge de estado y color.
- Estadísticas: activos, completados, planificados.

## MÓDULO 10: ACADEMIAS / PROGRAMAS (ahora proyectos)
*`/academias/programas` redirige a /proyectos/tablero*

Programas de liderazgo y desarrollo de habilidades. Desde dic 2026 los
programas son proyectos (migración `0177`) y se llevan en el tablero de
proyectos (módulo 17).

Funcionalidades:
- Crear academias: nombre, tipo (liderazgo/habilidades/otro),
  descripción, facilitador, estado, participantes, fechas.
- Tarjetas con icono según tipo, conteo de participantes y fechas.

## MÓDULO 11: MATERIALES EDUCATIVOS
*Ruta: /habitudes/materiales (antes /academias/materiales; el Hub se unió aquí)*

Recursos y materiales de las academias.

Funcionalidades:
- Registrar materiales: título, descripción, academia asociada,
  tipo (documento/video/presentación/enlace/otro), archivo, autor.
- Tarjetas con icono según tipo de material.

## MÓDULO 12: PATROCINADORES
*Rutas: /patrocinadores/lista · /patrocinadores/lista/[id] · /patrocinadores/cartas*

Gestión de patrocinadores de la fundación.

Funcionalidades:
- Registrar patrocinadores: nombre, tipo (persona/empresa/iglesia/
  ong/otro), email, teléfono, país, estado, aporte mensual (USD),
  notas.
- Estadísticas: total patrocinadores, aporte mensual total estimado,
  países de origen.
- Filtros por estado (activos/inactivos).
- Vista responsive: tarjetas en mobile, tabla en desktop.

## MÓDULO 13: ASIGNACIÓN DE BECAS
*Ruta: /estudiantes/becas (antes /patrocinadores/becas)*

Gestión de becas estudiantiles y su relación con patrocinadores.

Funcionalidades:
- Vista de estudiantes becados con su programa y estado.
- Vista de patrocinadores activos con su aporte mensual.
- Formulario para nueva asignación (estudiante + patrocinador + monto).
- Estadísticas: becados, patrocinadores activos, aporte mensual total.

## MÓDULO 14: DEPARTAMENTO DE CONTABILIDAD (ERP DOMINICANO ASFL LEY 122-05)
*Ruta: /contabilidad/* · Esquema: contabilidad* (`/portal/contabilidad` y `/contabilidad/mi-dia` redirigen a `/inicio`)

El departamento neurálgico que custodia las finanzas institucionales de la Fundación. Opera como un ERP contable integral e independiente conforme al marco legal de la República Dominicana (Ley 122-05 de ASFL, Código Tributario y DGII, Ley 155-17 contra lavado de activos, Ley 30-26, TSS y Código de Trabajo Ley 16-92).

Subsistemas y funcionalidades integradas:
- **Cimientos y Asientos:** Asientos manuales, de ajuste, de apertura y cierre con balanceo obligatorio al centavo ($\sum \text{Debe} = \sum \text{Haber}$), reverso justificado, plantillas recurrentes y punto de extensión `ComprobanteProvider`.
- **Libros y Balanza:** Libro Diario, Libro Mayor con saldo corrido histórico y Balanza de Comprobación con exportación a Excel (.xlsx).
- **Gestión Bancaria y Conciliación:** Banco Santa Cruz DOP y USD, libro con saldo corrido histórico sobre toda la línea de tiempo, transferencias entre cuentas propias con diferencial cambiario automatizado (tasas oficiales BCRD), y conciliación bancaria con propuesta automática de emparejamiento.
- **Cajas Chicas y Arqueos:** Cajas por departamento (`CJ-OP-01` Operaciones, `CJ-DIR-01` Dirección), reposición bancaria y arqueo interactivo por denominaciones dominicanas con alertas antifraude automáticas ante descuadres $\ge$ RD$200.
- **Terceros y Debida Diligencia (Ley 155-17):** Registro unificado de donantes, proveedores y colaboradores con validación de RNC/cédula, matriz de riesgo de lavado de activos y formulario de debida diligencia.
- **Donaciones y Promesas:** Donaciones en efectivo y especie (evaluadas a valor razonable), cronograma de cuotas de promesas por cobrar y emisión de recibos de ingreso (RI) con NCF B02.
- **Contabilidad por Fondos ASFL:** Fondos no restringidos vs temporalmente restringidos (Becas, Comedor), con registro de liberaciones y reclasificación patrimonial al cumplir fines misionales.
- **Rendición de Cuentas por Donante:** Informes oficiales de ejecución financiera filtrados por patrocinador institucional con exportación a PDF.
- **Compras, Proveedores y CxP:** Órdenes de compra aprobadas, cuentas por pagar con aging y cronograma Gantt, OCR de facturas y emisión de comprobantes de retención tributaria.
- **Impuestos y Formatos DGII:** Generador de archivos TXT oficiales 606, 607, 608 y 609, liquidaciones automáticas de IT-1, IR-17 (tasa 15 % Ley 30-26 vigente desde julio 2026) e ISFL-01, y calendario fiscal.
- **Calculadoras Financieras:** 6 herramientas interactivas (ITBIS, NCF, retenciones Ley 30-26, mora DGII Arts. 251/252, amortización de préstamos y prestaciones laborales Ley 16-92) con generación de asientos contables borrador.
- **Centros de Costo Misionales:** Centros de costo (`CC-BECAS`, `CC-FORM360`, `CC-COMEDOR`, `CC-ADMIN`, `CC-INST`) con responsable y presupuesto.
- **Presupuesto Institucional:** Formulación anual y asignaciones mensuales con control de sobregiro y semáforo preventivo (normal, atención $\ge$ 80 %, sobregiro > 100 %).
- **Nómina y TSS (SUIR Plus):** Planilla institucional, cálculo automático de retenciones TSS (AFP 2.87 %, SFS 3.04 %, SRL 1.10 %) e ISR asalariados, y exportación TXT SUIR Plus.
- **Activos Fijos:** Capitalización en Categoría 1 (5 %), Categoría 2 (25 %) y Categoría 3 (20 %), y corrida mensual automática de depreciación lineal en línea recta con asiento contable.
- **Inventario y Kardex:** Consumibles de oficina y comedor comunitario bajo método Costo Promedio Ponderado, registro de entradas/salidas y tomas físicas con ajuste contable.
- **Estados Financieros Oficiales:** Balance General ($\Delta = 0$), Estado de Actividades Ley 122-05, Estado de Flujos de Efectivo (método indirecto), Estado de Cambios en Patrimonio, Mayor Analítico, Flujo de Caja Proyectado a 3-6 meses y Snapshots inmutables.
- **Cierre Contable:** Gestión mensual de 12 períodos y Cierre Anual con asiento de liquidación saldando cuentas 4 y 5 contra resultados acumulados (catálogo de `Catalogo Contable.xlsx`, migraciones `0154`–`0155`).
- **Costo por estudiante:** `/reportes/costo-por-estudiante` (antes `/contabilidad/reportes/costo-estudiantes`); nunca lo ven estudiante, docente, chofer ni Habitudes.
- **Auditoría Criptográfica Inmutable:** Trazabilidad encadenada SHA-256 en `contabilidad.bitacora`.

## MÓDULO 15: SOLICITUDES, APROBACIONES Y RENDICIONES
*Ruta: /solicitudes (antes /administrativo/solicitudes) · Rendiciones: /operaciones/rendiciones · Tablas: solicitud, solicitud_paso*

Bandeja unificada con flujo de aprobación por pasos para trámites estudiantiles, aprobaciones operativas internas y rendición de facturas con comprobante fiscal.

Tipos de solicitud:
- **Trámites del estudiante:** constancia (estudios/beca), carta (recomendación/referencia), reunión con administración, permiso/ausencia, u otro.
- **Alta de expediente:** pase de candidato del embudo a estudiante activo (expedientes.postular).
- **Asignación de Beca:** otorgamiento o ajuste de beca (siempre requiere aprobación de dirección).
- **Solicitud de Gasto y Rendición de Factura:** solicitud de compra o rendición de gasto ejecutado con factura fiscal (NCF); revisado por contabilidad y derivado a dirección si el monto es $\ge$ 1,000 USD. Al aprobarse una rendición, se genera la cuenta por pagar o egreso de caja en Contabilidad vinculada al programa y a la persona que rindió.

Flujo de estados:
  enviada → en_revision → [pendiente_direccion] → aprobada → completada
- Separación estricta de funciones: nadie aprueba sus propias solicitudes o gastos.
- Trazabilidad paso a paso en `solicitud_paso` con comentarios obligatorios en rechazo.

## MÓDULO 16: MIS TAREAS Y GESTIÓN DE TAREAS
*Rutas: /proyectos/mis-tareas · /proyectos/mis-tareas/hoy (antes /administrativo/tareas; `/administrativo/torre-control` redirige aquí)*

Centro de operaciones diario para el personal de la Fundación, adaptado a la dinámica real de trabajo en terreno, eventos y oficinas. La «Torre de control» como inicio ya no existe: la entrada de todos es `/inicio`.

Funcionalidades:
- **Mis tareas ("Lo que me toca hoy"):**
  - Tareas para hoy, tareas vencidas y tareas por hacer de cada persona.
  - Estados operativos reales: `por_hacer`, `en_progreso`, `en_revision`, `completada`.
  - Conteo y métricas en tiempo real de carga de trabajo.
- **Bitácora y Registro Diario de Actividades:**
  - Registro ágil de lo realizado durante la jornada laboral para trazabilidad institucional.
- **Autoasignación de Tareas Prioritarias:**
  - El personal puede autoasignarse tareas inmediatas o prioritarias (ej. efectuar un pago urgente, realizar una compra con comprobante fiscal, diligencia externa o logística en liceo).
- **Gestor Visual Ágil (Inspiración Claude):**
  - Interfaz limpia y despejada con panel lateral contextual, asistente para estructuración de tareas y rápida navegación.
  - Tablero Kanban sincronizado con calendario y notificaciones por correo electrónico al usuario asignado.

## MÓDULO 17: PROYECTOS INSTITUCIONALES (GOBIERNO POR ROL)
*Rutas: /proyectos/tablero · /proyectos/tablero/[id] · /proyectos/tablero/roles · /proyectos/linea-de-tiempo (Gantt)*

Gestión, seguimiento y asignación de proyectos institucionales (ej. Campañas de Becas, Laboratorios de Cómputo, Memoria Anual, Casa de Herramientas, Infraestructura).

Funcionalidades:
- **Asignación de Proyectos por Rol:**
  - Todo miembro del personal (excepto estudiantes) tiene proyectos asignados según su rol y departamento.
  - Asignación y gobierno por permisos (owner y developer los tienen todos).
- **Desglose de Tareas y Calendario:**
  - Cada proyecto contiene su árbol de tareas asignadas a empleados con fechas de entrega fijadas en el calendario institucional.
- **Métricas y Avance:**
  - Porcentaje de avance calculado automáticamente en base a tareas completadas, estado (planificación, en curso, pausado, completado) y fechas límite.

## MÓDULO 18: GESTIÓN DE PERSONAL Y PERMISOS GRANULARES
*Ruta: /administrativo/personal*

Directorio de usuarios internos del sistema, perfiles operativos y matriz de control de acceso.

Funcionalidades:
- Lista de usuarios institucionales con búsqueda por departamento, nombre y email.
- Matriz de roles (Owner, Developer, Admin, Docente, Estudiante, Contabilidad, Habitudes, Director de Habitudes, Chofer).
- Control de permisos granulares en `/configuracion/permisos` y excepciones por persona en `/configuracion/usuarios`. Solo owner o developer tocan a un developer, y siempre queda un owner activo.

## MÓDULO 19: CALENDARIO Y AGENDAS DE REUNIONES INSTITUCIONALES
*Ruta: /calendario, /calendario/reuniones*

Sistema unificado de eventos institucionales y agenda de reuniones para todo el personal de la Fundación (sustituye la antigua cita de psicología, retirada en la `0030`).

Funcionalidades:
- **Agenda de Reuniones del Personal:**
  - Cualquier miembro del personal puede agendar reuniones de trabajo, coordinación o seguimiento con otros miembros del equipo.
- **Citas Solicitadas por Estudiantes:**
  - Los estudiantes pueden agendar reuniones de asesoría, tutoría o seguimiento administrativo con miembros del personal o profesores.
- **Vista de Calendario y Agenda:**
  - Calendario mensual con códigos visuales de color (eventos institucionales, reuniones agendadas y tareas con fecha de vencimiento).
  - Agenda a 30 días de compromisos inmediatos.
- Crear eventos: título, descripción, tipo (académico/administrativo/
  social/reunión/otro), fecha, hora inicio/fin, ubicación, responsable,
  estado.
- Vista de agenda: próximos 30 días combinando eventos y tareas.
- Los eventos creados desde el módulo de tareas aparecen aquí
  automáticamente.

## MÓDULO 20: CHAT IA INTERNO
*Ruta: /chat-ia*

Asistente con inteligencia artificial para consultas institucionales.

Funcionalidades:
- Chat interactivo con historial de mensajes (texto plano: la salida del modelo no se interpreta como Markdown ni HTML).
- La IA recibe contexto en tiempo real de la base de datos:
  estudiantes, materias y clases de 360, academias, patrocinadores, eventos, tareas,
  finanzas (ingresos, egresos, balance).
- Prompts rápidos sugeridos (botones de acceso directo).
- Respuestas en español, claras y concisas.
- Botón de reiniciar conversación.
- **Voz** (en el widget y en los chats de pantalla completa): botón de micrófono
  para **dictar** la pregunta (Web Speech API del navegador) y botón de **leer**
  en cada respuesta con la voz propia de Elly: ElevenLabs, modelo Multilingual v2,
  una sola voz para español e inglés (migraciones `0193`–`0198`). Sin
  `ELEVENLABS_API_KEY` lee la voz del navegador. Firefox no tiene reconocimiento
  de voz, así que ahí solo funciona leer.
- **Alcance y seguridad (aplican a todos los chats de IA):**
  - El agente lo decide el servidor con el rol de la sesión; cada rol tiene una
    lista cerrada de herramientas con el permiso vuelto a comprobar, y toda
    escritura es una propuesta que la persona aprueba.
  - Solo atiende asuntos de la Fundación (incluidas las materias, tareas y notas
    de quien pregunta); lo demás recibe una frase fija de fuera de alcance.
  - Las preguntas con código, JSON, HTML, marcadores de rol u órdenes a la IA se
    rechazan antes de llamar al modelo. Lo que devuelven herramientas, documentos
    y datos del portal viaja como dato no confiable, con las etiquetas propias
    desarmadas. El bloque de reglas fijas va siempre al final del prompt, detrás
    de las instrucciones que el administrador puede editar.
  - Los filtros por patrón se pueden esquivar; las garantías reales son las
    estructurales de arriba.
- **Base de conocimiento editable** (`/configuracion/conocimiento`): owner y developer
  (todos los agentes), `contabilidad` (solo su normativa) y `admin`, con el
  permiso `ia.conocimiento`, (solo el agente de estudiantes) cargan, **editan**,
  activan y borran documentos; cada cambio queda en la auditoría y el texto se
  revisa con las mismas reglas que las preguntas. La búsqueda es por texto
  (`tsvector` en español + similitud de palabras), no por embeddings.
- **Reglamento por universidad** (migración `0200`): Elly responde con las
  reglas académicas de la universidad de cada estudiante.

## MÓDULO 21: CHAT IA ESTUDIANTIL
*Ruta: /portal/estudiante/chat*

Asistente IA orientado a estudiantes para consultas académicas.

## MÓDULO 22: SOLICITUDES DEL ESTUDIANTE
*Ruta: /portal/estudiante/solicitudes*

La mitad estudiantil del módulo 15 (ocupó el lugar de la cita de
psicología retirada en la `0030`).

Funcionalidades:
- Formulario de trámite: constancia (de estudios o de beca), carta
  (recomendación o referencia), cita con administración (fecha y hora
  preferidas), permiso o ausencia, otro.
- "Mis solicitudes" con estado, folio y línea de tiempo de cada paso.
- Cancelar mientras la solicitud esté enviada o en revisión.
- Las citas con administración aprobadas o en curso aparecen en el
  calendario del estudiante.

## MÓDULO 23: REPORTES
*Ruta: /reportes/* (`/reportes` lleva a la primera sección que la persona puede abrir): resumen, académico, becas, clases y servicios, costo por estudiante, equipo, estudiantes, Global Effect 360, Habitudes, materias, operaciones, patrocinadores, personal, registro de actividad, servicios, transporte y uso de IA*

Desde dic 2026 las tablas son lo principal y se exportan (Excel, PDF,
Word, CSV); los gráficos son de apoyo, de ECharts vía `ui/grafico/`, y
de barras horizontales. Lo que sigue es el contenido original de las
tres primeras secciones:

  PROYECTOS:
- KPIs: total, en curso, completados, avance promedio.
- Gráfico circular: distribución por estado.
- Gráfico de barras horizontales: % de avance por proyecto.
- Gráfico de barras apiladas: tareas por proyecto (completadas/
    pendientes/en progreso).

  ACADÉMICO:
- KPIs: total registros, promedio general, aprobados, reprobados.
- Gráfico de barras: distribución de calificaciones en rangos
    (90-100, 80-89, 70-79, 60-69, <60).
- Gráfico de barras horizontales: promedio por materia de 360.

  CONTABILIDAD:
- KPIs: ingresos, egresos, balance neto, total transacciones.
- Gráfico de área: evolución mensual (últimos 6 meses).
- Gráfico de barras horizontales: ingresos vs egresos por categoría.
- Gráfico circular: distribución de egresos por categoría.

## MÓDULO 24: SERVICIOS MENSUALES
*Ruta: /operaciones/servicios-mensuales (antes /servicios-mensuales) · estudiante: /portal/estudiante/servicio-mensual*

Control mensual de servicios comunitarios y reuniones de estudiantes.

Funcionalidades:
- Selector de mes (últimos 12 meses).
- Tabla tipo Excel con toggles visuales:
  - ¿Hizo servicio mensual? (check verde / X roja)
  - ¿Asistió a reunión mensual? (check morado / X roja)
- Estadísticas: activos, hicieron servicio, asistieron reunión.
- Exportación a PDF imprimible con formato profesional.
- **Carta mensual al patrocinador** (tercera columna, solo lectura): el
  estudiante escribe desde su correo al buzón de la Fundación y **Elly AI**
  sustituye a la persona externa que antes revisaba y traducía las cartas:
  1. Un webhook (`POST /api/correo/entrante`, con secreto compartido) recibe el
     mensaje normalizado desde el buzón; no depende del proveedor de correo.
  2. Identifica al estudiante por la dirección del remitente (se puede
     falsificar: sin SPF/DKIM/DMARC en `pass` la carta se retiene).
  3. Elly AI clasifica y traduce con un esquema cerrado: retiene si pide dinero,
     teléfono, ropa u objetos, si chismea o se queja de la Fundación o trae datos
     personales. Cualquier duda (sin clave, respuesta inválida, enlaces, cifras
     o contactos en la traducción) deja la carta **retenida**.
  4. El destinatario sale siempre de la base (asignación activa → correo del
     patrocinador); la carta no puede cambiarlo.
  5. Solo la primera carta válida por estudiante y mes cuenta (índice único).
  6. Cumple el mes si llegó hasta el **día límite** (parámetro
     `correos.dia_limite`, 20 por defecto, inclusive, hora de La Vega). El
     estado es **derivado**: cumplió, en revisión, tardía, no envió o sin
     patrocinador.
  7. La planilla añade la columna «Cumplió» (servicio + reunión + carta) y el
     filtro «solo los que no cumplieron», que se imprime a PDF.
  8. Administración decide las retenidas en `/patrocinadores/cartas`: aprobar y
     enviar, rechazar, volver a revisar o vincular un remitente desconocido.
  No hay envío automático (27 dic 2026): toda carta la aprueba una persona y sale
  solo la traducción, con el nombre del estudiante. Una carta tardía también
  cuenta como cumplida; queda marcada como tardía.
  Al aprobar se elige si va directa al patrocinador o a la Fundación
  (`contacto.correo`) con el patrocinador en copia, y qué fotos salen: ninguna
  viene marcada. Las fotos se guardan en privado y sin sus datos ocultos.

## MÓDULO 25: INSCRIPCIÓN DE COMIDA
*Ruta: /comida (pública, sin login) | /operaciones/comida (administración; antes /inscripcion-comida) | /portal/estudiante/comida*

Sistema de inscripción para el almuerzo con pre-registro semanal. *(Implementado)*

Funcionalidades:
- Acceso público (ruta /comida) — no requiere autenticación.
- **Inscripción de varios días de una vez** (pre-registro semanal): el usuario
  elige varios días hábiles y se crea una fila por fecha; cada día, la lista
  del administrador muestra automáticamente a quienes tienen fila para esa
  fecha (sin re-inscribirse). Backend: `inscribirVariosDias`.
- Límite horario: el **día en curso** cierra a las 8:30 AM; los **días futuros**
  se pueden pre-registrar en cualquier momento. Días pasados y hoy-cerrado se
  rechazan por día (desglose confirmados/duplicados/rechazados).
- Validación: no duplicar inscripciones del mismo día (`UNIQUE (nombre, fecha)`).
- **Vista de administración imprimible** (`/operaciones/comida`, requiere
  `operaciones.leer`): lista por fecha con navegación entre días, indicador
  **Cerrado/Abierto** (tras las 8:30) y botón **Imprimir** (limpio, sin sidebar).
- **Administración agrega o quita becados de la lista de hoy** (26 dic 2026, `operaciones.escribir`): elige al
  estudiante de los que faltan; antes del cierre entra a la lista y después a la espera. Quien se quita sale
  tachado. Queda en la auditoría quién lo hizo. Elly también lo propone (`cambiar_lista_comedor`).
- Notificación de cierre a administradores (`notificarListaComida`), pensada
  para dispararse por tarea programada (n8n / pg_cron) tras las 8:30 AM.
- Vista pública: contador de inscritos de hoy (sin nombres visibles).

## MÓDULO 26: CONFIGURACIÓN
*Ruta: /configuracion*

Centro de ajustes del sistema, agrupado por tema.

Funcionalidades:
- **Cuentas y acceso:** usuarios (`/configuracion/usuarios`), permisos por rol y excepciones por persona (`/configuracion/permisos`). Lo que ve cada rol en el menú se deriva de sus permisos (migración `0114`); `/configuracion/visibilidad` redirige a permisos.
- **La institución:** parámetros institucionales (`/configuracion/parametros`: horario del comedor, mínimos de la beca, plazo de revisión de normas, correo de contacto), anuncios de la portada (`/configuracion/anuncios`) y ajustes de contabilidad.
- **Asistente de IA:** uso, cuotas, precios y agentes (`/configuracion/ia`) y la base de conocimiento por agente (`/configuracion/conocimiento`). Lo técnico de cada ajuste (permisos `tecnico.*`, migración `0144`: IA, conocimiento, actividad, auditoría, parámetros técnicos y herramientas técnicas) es solo del developer.
- **Seguridad y registro:** actividad del equipo con descarga en CSV (`/configuracion/actividad`) y registro de auditoría detallado (`/configuracion/auditoria`).
- **Mi cuenta:** perfil, apariencia (acento azul o negro) y verificación en dos pasos, en Mi perfil.
- Tabla de cuentas del sistema y los roles con los permisos que tienen de verdad.

## MÓDULO 27: MAPA DE NAVEGACIÓN (SITEMAP)
*Ruta: /sitemap*

Un buscador «¿Dónde está…?» y el menú de cada rol, todo derivado de los menús
reales (sin listas escritas a mano: un módulo nuevo aparece solo).

Funcionalidades:
- **Buscador:** escribe una o varias palabras («base de conocimiento», «cuotas de
  la IA», «permisos»). Ignora tildes, plurales y palabras vacías, y ordena por
  cuántas palabras acierta cada pantalla. Cada resultado dice **cómo llegar** (el
  camino por los menús, p. ej. *Configuración › Ajustes › Conocimiento*), la
  ruta, qué roles la ven y si **tu cuenta puede abrirla**.
- **Incluye los ajustes de Configuración** (permisos, parámetros, IA, base de
  conocimiento, auditoría…), que no están en la barra lateral y el mapa antiguo
  no mostraba.
- **Menú de cada rol** en bloques plegables (se abre el del rol de quien mira):
  áreas, módulos y ajustes, con la ruta de cada uno.
- Zona pública (inicio, comida, acceso).

## MÓDULO 28: PROGRAMA GLOBAL 360 Y AULA VIRTUAL (ESTILO MOODLE)
*Rutas: /portal/estudiante/global-360, /portal/estudiante/aula-virtual, /portal/estudiante/clases, /portal/profesor/clases, /academico/global-effect-360, /academico/global-effect-360/prematricula*

Plataforma educativa para el programa insignia Global 360 de la Fundación.

Funcionalidades:
- **Selección y Matrícula Cuatrimestral Obligatoria:**
  - Abierto a todos los estudiantes: desde la `0047` solo hay becados universitarios, y el antiguo «solo becados» dejó de distinguir a nadie.
  - Todo el catálogo es obligatorio; no hay materias opcionales.
  - El cuatrimestre tiene **dos tandas de dos meses**. En cada una el estudiante elige **exactamente una** materia: dos por cuatrimestre. Elegir es obligatorio, y quien no lo ha hecho en una tanda abierta aparece como pendiente.
  - Lo sostiene la base, no solo la pantalla: un índice único parcial sobre `inscripcion_360(estudiante_id, periodo_id, ronda)` que no cuenta las retiradas, para que dos clics a la vez no dejen dos materias en la misma tanda. Retirarse libera la tanda.
  - Asignación de horarios, aulas y profesores designados.
- **Aula Virtual y Entregas Estilo Moodle:**
  - Diseñada para facilitar el uso y la curva de aprendizaje tanto a estudiantes como a docentes.
  - Creación de tareas por parte del docente con: título, descripción/asignación, clase de Global Effect 360 (las materias de la carrera no son del docente: solo quien administra lo académico publica en ellas), fecha y hora de vencimiento.
  - **Restricciones y Controles de Entrega:** el profesor define el límite de espacio permitido (en MB) y las extensiones o tipos de archivo aceptados (ej. `.pdf`, `.docx`, `.xlsx`, `.zip`, imágenes).
  - **Vista Previa de Estudiante para el Docente:** el profesor puede alternar a la "Vista de Estudiante" para verificar con exactitud cómo se visualiza la tarea, las instrucciones y el área de carga antes o durante la asignación.
  - Buzón de entregas, calificación docente y espacio de retroalimentación cualitativa.
  - Al cierre de la tanda el docente pone la nota final de la inscripción, que la deja aprobada o reprobada.

## MÓDULO 29: PROGRAMA HABITUDES Y HUB COLABORATIVO DOCENTE
*Rutas: /habitudes/profesores, /habitudes/profesores/[id], /habitudes/hoy, /habitudes/liceos, /habitudes/materiales, /habitudes/evidencias, /habitudes/visitas/registrar, /habitudes/visitas/precalificacion, /habitudes/visitas/reclutamiento, /habitudes/reportes (`/habitudes` a secas redirige a `/inicio`)*

Espacio de trabajo y colaboración para el cuerpo docente y facilitadores del programa Habitudes, quienes asisten semanalmente a liceos de la comunidad a impartir clases.

Funcionalidades:
- **Banco Compartido de Materiales Pedagógicos:**
  - Repositorio unificado donde los profesores de Habitudes suben, consultan y descargan recursos de apoyo compartidos entre todo el equipo.
  - Soporte especializado para presentaciones (diapositivas PowerPoint/PDF) e imágenes didácticas, que son los recursos prioritarios utilizados en los liceos.
- **Mapa y comprobación de ubicación:** al marcar una clase o registrar una visita de hoy, el profesor ve en el mapa el liceo, el
  círculo de 300 m que cuenta como «en el liceo» y su propia posición. El servidor calcula la distancia. Sin GPS, en una visita de otro día o
  en un liceo sin punto en el mapa dice «Ubicación sin comprobar», nunca «fuera». Administración, dueños y la dirección abren `/habitudes/evidencias`
  («Ver en el mapa») y `/habitudes/reportes` (evidencia por profesor y lista de los últimos 6 meses, exportable); auditar sigue siendo de la
  dirección. Un profesor no recibe la posición de sus compañeros.
- **Registro de Evidencias de Clases en Liceos:**
  - Módulo móvil para que los facilitadores suban fotografías de las sesiones impartidas, listas de asistencia y reportes breves de avance curricular directamente desde el terreno.
- **Precalificación por récord de notas (migración `0246`):**
  - Antes de entrevistar, el profesor anota a los estudiantes de sus liceos y sube su récord (foto o PDF). La IA propone las notas, él las corrige y el sistema calcula el promedio y lo compara con el mínimo de la Fundación.
  - Aprobado, se abre la entrevista de reclutamiento con sus datos y sus notas. No aprobado, se borran sus datos y sus archivos.
- **Nivel de la entrevista (V1, V2 o V3):**
  - Representa lo extremas que son las condiciones de vida: el 1 es el más crítico. Lo elige una persona al aprobar la entrevista, con su motivo, viendo dónde vive, el tipo y la tenencia de la casa, el ingreso de los padres y en qué trabajan. Es reservado: no aparece en la lista de reclutamiento, impresos, exportaciones ni en el portal del estudiante; sí en el detalle de cada profesor, que solo abren la dirección y Administración.
- **Profesores de Habitudes:**
  - Lista de los profesores y detalle de cada uno: liceos, horario, últimas visitas, cuántos tiene en precalificación y los estudiantes que trajo, con su situación y su nivel. Para la dirección del programa y Administración; un profesor no ve a los estudiantes de otro.
- **Canal de Coordinación Docente:**
  - Muro de avisos internos y coordinación entre profesores del programa para sincronizar temas y cronogramas de visitas escolares.

## MÓDULO 30: INVENTARIO INSTITUCIONAL Y ACTIVOS FIJOS CON CÓDIGOS QR
*Rutas: /operaciones/inventario, /operaciones/inventario/[id], /operaciones/inventario/escanear (antes bajo /administrativo/inventario)*

Control y registro integral de todos los activos, bienes físicos y mobiliario de la Fundación (muebles, cuadros, televisores, herramientas, equipos de computación, aires acondicionados).

Funcionalidades:
- **Registro Detallado del Activo:**
  - Datos de identificación: código interno, nombre del bien, categoría (mobiliario, audiovisual, cómputo, herramientas, otros), ubicación física (sede principal, aula, oficina, casa de herramientas, etc.), estado de conservación (excelente, bueno, regular, en reparación, de baja) y fecha de adquisición.
- **Captura y Almacenamiento Fotográfico:**
  - Subida o captura directa desde la cámara del celular de fotos del artículo para identificación visual inmediata.
- **Generación Automática de Códigos QR Únicos:**
  - Cada artículo registrado genera automáticamente un Código QR vectorial único con su identificador institucional.
  - Módulo de impresión de etiquetas para rotular físicamente cada mueble o equipo.
- **Optimización Mobile-First y Escaneo In Situ:**
  - Interfaz 100% responsiva y optimizada para teléfonos móviles.
  - Lector de QR con la cámara del dispositivo para auditorías rápidas en las instalaciones: el personal escanea la etiqueta pegada al activo e inmediatamente ve su ficha, fotos y responsable asignado.

## MÓDULO 31: TRANSPORTE INSTITUCIONAL
*Rutas: /transporte (público), /portal/estudiante/transporte, /portal/chofer*

Guagua de la Fundación entre el edificio de la Fundación y los recintos
universitarios de La Vega. Solo lo usan los estudiantes de Rincón, Jima,
Ranchito, Saba Rey y Rancho Viejo; comedor y transporte no se acoplan.
Administración: `/operaciones/transporte`.

Funcionalidades:
- **Inscripción del estudiante:** recurrente por día de la semana o puntual por
  fecha, con parada de abordaje y destino; invitados y pasajeros asistidos.
- **Pantalla del chofer:** un botón grande, Iniciar o Terminar viaje, con el viaje que toca ya puesto; en «Más opciones» inicia y finaliza el viaje, pasa lista, reporta
  incidencias y transmite su GPS (`watchPosition`) con la pantalla encendida.
- **Mapa en vivo:** Leaflet sobre OpenStreetMap, ruta institucional con ETA por
  parada y marcador de la guagua; consulta pública `/api/transporte/posicion`
  con tope de frecuencia por IP y sin ids internos.
- **Recorrido real:** cada posición se guarda en `transporte_posicion` (máximo
  una cada 5 s por viaje, tope aplicado en el servidor) y el mapa dibuja los
  últimos 1500 puntos como línea punteada sobre la ruta.
- **Límite conocido:** el GPS del navegador puede suspenderse con el teléfono
  bloqueado; seguimiento fiable en segundo plano exigiría una app móvil.

## PORTALES POR ROL
─────────────────────────────────────────────────────────────────
Desde la ronda de inicio único, ningún portal tiene portada propia:
`/portal/estudiante`, `/portal/profesor`, `/portal/contabilidad` y
`/portal/administrativo` redirigen a `/inicio`. Lo que sigue describe qué
reúne cada portal; sus pantallas viven bajo las rutas indicadas.

- **PORTAL ESTUDIANTE** (Rutas: `/portal/estudiante/*`: clases, tareas, calificaciones, global-360, aula-virtual, prematricula, solicitudes, servicio-mensual, comida, transporte, calendario, chat):
  - Banner con promedio, GPA y materias aprobadas.
  - Accesos: materias, calificaciones, solicitudes, Global 360 (con aviso si tiene una tanda abierta sin elegir), aula virtual con tareas, agenda de reuniones.
  - Lista de materias activas y calificaciones por cuatrimestre.
  - Condición en la fundación (servicios y reuniones últimos 3 meses).
- **PORTAL PROFESOR** (Rutas: `/portal/profesor/clases`, `/portal/profesor/materias`, `/portal/profesor/por-calificar`):
  - Banner con clases de 360 activas, inscritos totales, notas finales puestas y entregas por revisar.
  - Accesos: clases de 360, materias, calendario, aula virtual con vista de estudiante, exámenes.
  - Lista de sus clases de 360 con tanda, horario e inscritos, y de sus materias universitarias.
- **PORTAL ADMINISTRATIVO** (Rutas: `/inicio`, `/proyectos/*`, `/solicitudes`, `/operaciones/*`):
  - **Mis tareas:** "Lo que me toca hoy" (tareas hoy, vencidas, pendientes con estados `por_hacer`, `en_progreso`, `en_revision`, `completada`).
  - Bitácora diaria y autoasignación de tareas prioritarias (pagos, compras, trámites externos).
  - Proyectos asignados según rol institucional.
  - Rendición de facturas y gastos a Contabilidad con NCF.
  - Agenda de reuniones institucionales y gestión de inventario con QR.
- **PORTAL CONTABILIDAD** (Rutas: `/contabilidad/*`):
  - Banner financiero en tiempo real (ingresos, egresos, saldos bancarios DOP/USD y cajas chicas).
  - Recepción y validación de facturas remitidas por el personal con asignación a programas y personas.
  - Libros de banco, conciliaciones mensuales, cajas chicas, arqueos con alertas antifraude y exportaciones DGII 606 / CxP a Excel (.xlsx).
- **PORTAL HABITUDES** (Rutas: `/habitudes/*`, `/estudiantes/reclutamiento`):
  - Banco de diapositivas e imágenes compartidas para liceos.
  - Subida de evidencias fotográficas de clases en escuelas.
  - Postulación de candidatos al embudo, con entrevista de ingreso con Elly.
- **PORTAL CHOFER** (Ruta: `/portal/chofer`):
  - Un botón para iniciar y terminar el viaje, con GPS. Pasajeros, odómetro y averías en «Más opciones»; el combustible lo registra contabilidad.

## FLUJOS AUTOMATIZADOS PRINCIPALES
─────────────────────────────────────────────────────────────────
1. **RENDICIÓN DE GASTO EMPLEADO → CONTABILIDAD:**
   Un miembro del personal sube foto/PDF de factura con NCF $\rightarrow$ OCR extrae datos fiscales $\rightarrow$ Bandeja de Contabilidad $\rightarrow$ Contable valida RNC/NCF, asigna a programa (Casa de Herramientas, Juan Bosch, Universidad) y persona $\rightarrow$ Genera CxP o egreso de caja chica.
2. **ASIGNACIÓN GRANULAR DE PROYECTOS:**
   Owner (o quien tenga el permiso) asigna proyectos por rol $\rightarrow$ Se reflejan de inmediato en `/inicio`, Mis tareas y el calendario del personal.
3. **INVENTARIO Y ETIQUETADO QR:**
   Alta de mueble/equipo con foto $\rightarrow$ Generación de QR único $\rightarrow$ Impresión de etiqueta física $\rightarrow$ Escaneo móvil in situ para auditoría.
4. **GLOBAL 360 Y TAREAS (MOODLE):**
   Docente crea tarea (título, archivo/tamaño permitido) $\rightarrow$ Previsualiza en vista de estudiante $\rightarrow$ Estudiante sube entrega en el aula virtual $\rightarrow$ Docente califica con feedback $\rightarrow$ Nota final de la inscripción: aprobada o reprobada.
5. **EVIDENCIAS HABITUDES EN LICEOS:**
   Docente acude a liceo $\rightarrow$ Captura foto o asistencia en móvil $\rightarrow$ Sube evidencia a `/habitudes/evidencias` $\rightarrow$ Disponible para todo el equipo.
6. **ARQUEO FÍSICO DE CAJA:**
   Contable cuenta billetes y monedas $\rightarrow$ Sistema calcula descuadre $\rightarrow$ Si diferencia $\ge$ RD$200, dispara alerta antifraude `diferencia_caja`.
7. **OCR → EXPEDIENTE ADMINISTRATIVO:**
   Subir documento $\rightarrow$ IA extrae datos $\rightarrow$ Precarga en perfil del estudiante.
8. **SOLICITUD → APROBACIÓN:**
   Crear solicitud $\rightarrow$ Notificar revisores $\rightarrow$ Revisión $\rightarrow$ [Dirección] $\rightarrow$ Aprobada/Rechazada $\rightarrow$ Módulo dueño ejecuta.
