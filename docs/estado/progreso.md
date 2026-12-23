# Progreso — Portal GlobalEffect

Estado real del sistema al **13 de diciembre de 2026**, leído del código (rutas, `src/server`,
migraciones y `git log`), no de los planes. Lo abierto, con su detalle, vive en
[`pendientes.md`](pendientes.md); lo que tiene que entregar o decidir la Fundación, en
[`por-entregar.md`](por-entregar.md). El cronograma original está en
[`../05-plan-de-trabajo.md`](../historico/05-plan-de-trabajo.md) y la descripción de cada módulo en
[`../03-modulos-funcionales.md`](../03-modulos-funcionales.md).

## Cifras

| Indicador | Valor |
|---|---|
| Migraciones (`db/migrations`) | 206 archivos `.sql`; la última, `0201_entrevista_ingreso.sql` |
| Tablas en el esquema `public` | 125 (la contabilidad vive aparte, en el esquema `contabilidad`) |
| Páginas (`find src/app -name page.tsx`) | 176, incluidas las de acceso, legales, `/ui-kit` y las que solo redirigen |
| Dominios de servidor (`src/server/*`) | 50 carpetas de dominio |
| Idiomas | español e inglés (`messages/es.json` y `messages/en.json`, `npm run i18n:check`) |
| Stack | Next.js 16 · React 19 · Tailwind 4 · Supabase (Auth + Postgres vía `pg`) · ECharts vía `ui/grafico` |

Estados de la tabla: **Hecho** (consulta, escribe, controla el permiso y su pantalla es la definitiva),
**Parcial** (funciona, pero le falta una pieza conocida) y **Pendiente** (sin construir).

Fuera del alcance desde octubre de 2026: Psicología (migración `0030`) y los cursos técnicos (`0047`).
No se reintroducen.

## Acceso, roles y armazón

| Módulo | Qué hay (rutas y piezas clave) | Estado | Qué falta |
|---|---|---|---|
| Acceso | `/login`, `/recuperar`, `/establecer-clave`; Supabase Auth; «Confiar en este dispositivo» | Hecho | — |
| Roles | owner, developer, admin, docente, estudiante, contabilidad, habitudes, dir_habitudes y chofer (`0065`, `0138`); permisos técnicos solo del developer (`0144`); `src/lib/rbac.ts`, `src/lib/roles.ts`, `rol_permiso` en la base | Hecho | — |
| Verificación en dos pasos | `/verificacion`, `/verificacion/configurar`; MFA de Supabase o código por correo para owner, developer y contabilidad (`0176`), voluntaria desde Mi perfil | Hecho | — |
| Inicio único | `/inicio` con el motor `src/server/prioridades`; `/dashboard`, `/ejecutivo`, `/bandeja` y los inicios por rol redirigen (308, `next.config`) | Parcial | Faltan proveedores del motor (p. ej. `conciliacion_pendiente`, `reunion_mensual_pendiente`, `caja_chica_baja`) y conteos en el menú |
| Rediseño UX (ronda 4) | [`../ux-rules.md`](../ux-rules.md); `src/components/app/` (`PageHeader`, `StatusBadge`, `SidePanelForm`, `FilterBar`, `EmptyState`…); iconos de `ui/icon`; Plus Jakarta Sans | Parcial | Quedan pantallas por migrar del `FormularioGuiado` y de `EncabezadoPagina`; modo oscuro por revisar |
| Selector de fecha y hora | `src/components/ui/campo-fecha.tsx`: `Input` de fecha/hora/mes abre un popover propio (calendario, meses, años y hora) | Hecho | — |
| PWA y móvil | `src/app/manifest.ts`, `public/sw.js`, avisos push (`src/server/push`, `0178`), pestañas abajo y hojas en el móvil | Hecho | — |
| Perfil y configuración | `/perfil` (foto, apariencia, verificación); `/configuracion` (usuarios, permisos, parámetros, auditoría, actividad, anuncios, conocimiento, IA, herramientas técnicas) | Hecho | — |
| Correos y campana | `src/server/correos` (`0156`–`0158`), `src/server/notificaciones`, `src/components/layout/campana.tsx` | Hecho | — |

## Académico y estudiantes

| Módulo | Qué hay (rutas y piezas clave) | Estado | Qué falta |
|---|---|---|---|
| Expedientes | `/estudiantes/expedientes`, `/estudiantes/expedientes/[id]`; OCR de expedientes en papel (`src/server/ia/ocr-expediente.ts`); pestaña de costos | Hecho | — |
| Entrevista de ingreso con Elly | En el expediente del reclutado/postulado y en el reclutamiento de Habitudes: Elly escucha, transcribe y propone la ficha (`src/server/ia/entrevista.ts`, `0201`) | Hecho | — |
| Reclutamiento (kanban) | `/estudiantes/reclutamiento` (`tablero-reclutamiento.tsx`): reclutado → postulado → academia_liderazgo → activo, y retirado (con motivo); aviso al reclutador | Hecho | — |
| Becas y riesgo | `/estudiantes/becas`, `/estudiantes/en-riesgo`; una beca activa por estudiante (`0192`); semáforo con el mínimo de cada universidad (`src/server/academico/riesgo.ts`) | Parcial | Cómo calcula el índice cada universidad (pendiente de Dirección) |
| Universidades y reglamento | `/academico/universidades/[id]`, carreras; reglamento por universidad: tope de créditos, requisitos de graduación y PDF (`0200`), que Elly lee (`src/server/ia/reglamento.ts`) | Hecho | — |
| Períodos, materias y notas | `/academico/periodos`, `/academico/calificaciones`, `/academico/historial`; inscribir/retirar becados en materias; récord del liceo (`0133`) | Parcial | Las cuatro materias principales del récord del liceo (decisión de Dirección) |
| Global Effect 360 | `/academico/global-effect-360` (materias, prematrícula); portal `/portal/estudiante/global-360` y `/portal/estudiante/prematricula` | Hecho | — |
| Aula virtual y docencia | `/portal/profesor/clases/[clave]`, `/portal/profesor/por-calificar`, `/portal/estudiante/aula-virtual`; tareas, entregas, pasar lista por día; exámenes (`src/server/examenes`, `0188`–`0189`); clases por enlace (`0199`) | Hecho | — |
| Portal del estudiante | `/portal/estudiante/*`: clases, tareas, calificaciones, calendario, solicitudes, comida, transporte, servicio mensual, chat con Elly | Hecho | — |
| Habitudes | `/habitudes` (hoy, visitas, reclutamiento, liceos, materiales, evidencias, reportes); horario de clases (`0179`); reclutamiento desde la visita (`0180`) | Hecho | — |
| Servicio y reunión mensual | `/operaciones/servicios-mensuales`, `/portal/estudiante/servicio-mensual`; planilla del mes en `src/server/bienestar` (`0173`) | Parcial | Asistencia a la reunión mensual por QR o tablet, lista fotografiada que lee Elly, y sanciones (sin construir) |
| Patrocinio | `/patrocinadores`, `/patrocinadores/lista`, `/patrocinadores/cartas`; la beca la da la Fundación, el patrocinador es opcional | Hecho | — |

## Operaciones

| Módulo | Qué hay (rutas y piezas clave) | Estado | Qué falta |
|---|---|---|---|
| Transporte | `/operaciones/transporte`, `/transporte`, `/portal/estudiante/transporte`, `/portal/chofer`; solo cinco zonas (Rincón, Jima, Ranchito, Saba Rey y Rancho Viejo) | Parcial | Combustible y odómetro del chofer (hoy solo `/portal/chofer/gastos`) |
| Comida | `/operaciones/comida`, `/comida`, `/portal/estudiante/comida`; servido (`0137`) y lista de espera (`0174`); no se acopla al transporte | Hecho | — |
| Inventario | `/operaciones/inventario` (alta, edición, escáner) y `/contabilidad/inventario` | Hecho | — |
| Solicitudes y aprobaciones | `/solicitudes`, `/portal/estudiante/solicitudes`; etapas, cuentas por pagar y pasaje (`0144`–`0146`, `0152`) | Hecho | — |
| Proyectos y tareas | `/proyectos/tablero`, `/proyectos/mis-tareas`, `/proyectos/linea-de-tiempo` (Gantt vía `ui/gantt-base.tsx`); programas como proyectos (`0177`) | Hecho | — |
| Calendario y reuniones | `/calendario`, `/calendario/reuniones` (vía `ui/calendario-base.tsx`); reuniones virtuales por enlace https | Hecho | — |
| Personal | `/administrativo/personal`, `/administrativo/personal/[id]` | Hecho | — |
| Chat interno | Tablas y acciones en `src/server/chat`; sin pantalla | Pendiente | Las acciones no comprueban que quien lee o escribe sea participante del canal (falta un `requerirParticipante`) |

## Contabilidad (esquema `contabilidad`)

| Módulo | Qué hay (rutas y piezas clave) | Estado | Qué falta |
|---|---|---|---|
| Catálogo y asientos | `/contabilidad/asientos`, `/contabilidad/libros`, `/contabilidad/cierre`; catálogo de 137 cuentas (`0154`, `0155`); nada se borra, se anula con motivo | Hecho | — |
| Códigos de transacción | `src/lib/contabilidad/codigos-transaccion.ts`, [`../referencia/codigos-de-transaccion.md`](../referencia/codigos-de-transaccion.md); nómina con los suyos (`0171`) | Hecho | — |
| Cajas | `/contabilidad/cajas`, `/contabilidad/cajas/[id]/arqueo`; caja chica y Caja General con faltante/sobrante (`0147`, `0155`) | Hecho | — |
| Bancos y conciliación | `/contabilidad/bancos`, `/contabilidad/bancos/[cuenta]`; estado de cuenta en CSV; conciliación automática por referencia y monto exactos y conciliación n a m (`0181`) | Parcial | Solo CSV y solo coincidencia exacta; lo demás se concilia a mano |
| Nómina | `/contabilidad/nomina` (configuración, formularios, histórico); vacaciones, tardanzas y permisos (`0183`, `0184`) | Hecho | — |
| Presupuesto | `/contabilidad/presupuesto/[generalId]/[categoria]/[tipoId]` (`0153`) | Hecho | — |
| Compras y pagos | proveedores, facturas (NCF opcional, `0182`), órdenes de compra, cuentas por pagar (con Gantt), retenciones (`0175`), comprobantes recibidos | Hecho | — |
| Impuestos | `/contabilidad/impuestos`; formatos DGII 606, 607, 608 y 609 en TXT (`src/server/contabilidad/dgii/formatos-txt.ts`, `/api/contabilidad/exportar/[tipo]`) | Hecho | — |
| Estados financieros y fondos | `/contabilidad/estados-financieros`, `fondos`, `donaciones`, `activos-fijos`, `centros-costo`, `rendicion`, `pasaje` | Parcial | La proyección de flujo usa `ingresosDonaciones = 50000` fijo (`src/server/contabilidad/reportes/consultas.ts`, líneas 16 y 1000); tasa de depreciación de la categoría 3 (20 % en la `0053`, la norma da 15 %) por validar con el contador |
| Costo por estudiante | Pestaña «Costos» del expediente, `/reportes/costo-por-estudiante`; registro de materiales y transporte a mano (`src/server/costos`) | Parcial | Prorrateo automático del transporte entre quienes usan la guagua (fórmula sin decidir) |

## Reportes y Elly AI

| Módulo | Qué hay (rutas y piezas clave) | Estado | Qué falta |
|---|---|---|---|
| Reportes | `/reportes/*`: resumen, académico, materias, becas, estudiantes, 360, Habitudes, transporte, operaciones, servicios, clases y servicios, patrocinadores, equipo, personal, costo por estudiante, uso de IA | Hecho | — |
| Tablas exportables | `src/components/reportes/tabla-reporte.tsx` y `exportar-tabla.tsx`, `/api/exportar-tabla`: Excel, PDF, Word y CSV de lo que se ve | Hecho | — |
| Gráficos | Solo de apoyo y de barras horizontales, con ECharts vía `src/components/ui/grafico` ([`estandar-graficos.md`](../referencia/estandar-graficos.md)) | Hecho | — |
| Elly AI | `/chat-ia`, widget en todo el portal; acciones con aprobación, límites de tokens (`0160`, `0161`), conocimiento, OCR | Hecho | — |
| Voz de Elly | ElevenLabs con medidor por carácter (`src/server/ia/voz.ts`, `0193`–`0198`); conversación por voz con orbe y subtítulos | Parcial | Oírla dentro del portal con sesión real en distintos dispositivos |

## Deudas cerradas que cita el código

- **Lectura de avisos desde el sitio.** `notificacion` se escribía desde la migración `0003` y no había
  forma de leerla; estaba anotado como deuda en este documento. Lo cerró la campana
  (`src/components/layout/campana.tsx`), que lo cita.

## Lo que falta, en corto

1. Prorrateo automático del transporte en el costo por estudiante (fórmula pendiente de Dirección).
2. Proyección de flujo con donaciones reales en vez de los 50000 fijos.
3. Combustible y odómetro del chofer.
4. Lista fotografiada de la reunión mensual leída por Elly, y escala de sanciones (el QR, la tableta y las sanciones ya están, 23 dic 2026).
5. Chat interno: control de participante en `src/server/chat` antes de darle pantalla.
6. Motor de prioridades: proveedores que faltan y conteos en el menú.
7. Conciliación bancaria más allá de la coincidencia exacta y del CSV.
8. Cálculo del índice por universidad y materias principales del récord del liceo (decisiones de Dirección).
9. Terminar la migración de pantallas al rediseño UX (ronda 4) y revisar el modo oscuro.
10. Validar con el contador la depreciación de la categoría 3, validar tipo, tamaño y origen de los archivos
    de comprobantes (`archivoUrl` libre) y oír la voz de Elly dentro del portal con sesión.

## Histórico

El detalle por pantalla de versiones anteriores de este documento (cuadro por portal y deuda encontrada
hasta octubre de 2026) está en el historial de git de este archivo y en
[`bitacora-tesis.md`](bitacora-tesis.md). Los planes viejos están en `docs/historico/`.
