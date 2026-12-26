# App de escritorio · Fase 0: auditoría

Fecha: 26 dic 2026. Responde a la Fase 0 de [`PLAN.md`](PLAN.md). Es solo lectura: no se escribió código de la app ni
se tocó la base. Los datos salen del código, de la base compartida y de las páginas oficiales citadas al final.

## Decisión del usuario (26 dic 2026)

- **Matriz aprobada**, con los dos cambios de abajo. Donde choquen con el resto del documento, mandan estos.
- **La versión de Windows se construye** (26 dic 2026; ese mismo día había quedado en pausa y el usuario la retomó): siempre sincronizada y, si falla el internet, la contabilidad no se detiene. Código y alcance en [`desktop/README.md`](../../desktop/README.md).

**1. Contabilidad debe servir sin internet.** Pasa de «solo en línea» a «se registra sin conexión». Propuesta:

| Sin internet | Al volver la conexión |
|---|---|
| Consultar el catálogo, los proveedores y los movimientos del período abierto | Se actualizan |
| Registrar recibos, gastos, facturas recibidas y movimientos de caja, como **borrador con número provisional** | El servidor los valida, les da el número definitivo y hace el asiento, una sola vez |
| Preparar solicitudes de pago | Otra persona las aprueba, en línea |

Siguen pidiendo internet: aprobar, pagar, transferir, conciliar, cerrar el período, los comprobantes fiscales y todo lo de la DGII.
La numeración, el cuadre, el cierre y la bitácora los controla la base; una copia local no puede garantizarlos. Si al volver
el período ya está cerrado, el borrador queda en «Requiere atención» y no se pierde. La nómina no se guarda en la PC.
Roy confirma qué registros entran.

**2. Comedor: la administración inscribe o quita estudiantes de la lista de cada día, también sin internet.**
**Hecho en la web el 26 dic 2026**; falta solo la parte sin internet. Antes, el estudiante se apuntaba o se quitaba solo, y la administración únicamente decidía la lista de
espera y marcaba «servido». Propuesta:

- Elegir al estudiante de una lista, no escribir su nombre, y guardar quién lo hizo y a qué hora.
- Si se quita, sale tachado y no se borra, como ahora.
- Sin internet se guarda con su hora. Al volver, un estudiante ya apuntado no se duplica y, si no queda plato, pasa a la espera y se avisa.

Decidido: después del cierre, quien inscribe la administración también pasa a la espera.

## 0. Lo que hay que decidir

El plan es viable. Siete cosas del portal no son como el plan supone:

| # | El plan dice | Lo que hay | Recomendación |
|---|---|---|---|
| 1 | El servidor «verifica RLS» al sincronizar | Las 139 tablas de `public` tienen RLS activado y **ninguna política**; los roles públicos de Supabase no tienen permiso sobre ellas. El servidor entra con una cuenta que se salta RLS. Los permisos los decide el código (`requerirPermiso`, `usuarioTienePermiso`) | Que push y pull usen esas mismas puertas. La app **nunca** lee tablas directamente con la clave pública. No crear políticas: serían un segundo juego de reglas que mantener |
| 2 | Probar «creo, edito y elimino» tareas | El portal crea tareas, las mueve de estado, cambia su fecha y las pasa a otra persona. **No hay pantalla para editar el título o la descripción ni para eliminar** | Piloto con lo que existe. Editar textos y eliminar se harían primero en la web, si los quieres |
| 3 | «Notas de trabajo» editables | No hay ninguna pantalla que las escriba. Quedan la tabla `colaborador_bitacora_diaria` y una acción que nadie llama; `tarea_comentario` tampoco se escribe | Fuera de la primera versión |
| 4 | «Registros diarios del comedor» editables | Inscribirse depende de la hora y del cupo, que decide el servidor | Sin conexión solo «servido»; inscribirse queda en línea |
| 5 | Proteger «Apoyo psicológico» | Psicología ya no existe (migración `0030`) | Aplicar la prohibición a salud, vivienda, sanciones, amonestaciones, notas internas, entrevistas y al historial antiguo de auditoría |
| 6 | Tabla `dispositivos_confianza`, desmarcado por defecto | Ya existe `dispositivo_confiable`, pero es del segundo paso y dura hasta cerrar sesión. La casilla del portal viene **marcada** | Tabla nueva `dispositivo_escritorio`, para no mezclar significados. En la app, desmarcada |
| 7 | Rama `feat/desktop` | La regla del proyecto es subir todo a `main`, sin ramas | Trabajar en `main`, en una carpeta `desktop/` que la web no compila |

## 1. Versiones y hosting

| Pieza | Versión |
|---|---|
| Next.js · React · TypeScript | 16.5.3 · 19.2.7 · 6.0.3 |
| Tailwind · next-intl | 4.3.2 · 4.13.1 |
| `@supabase/supabase-js` · `@supabase/ssr` · `pg` | 2.109.0 · 0.7.0 · 8.22.0 |
| PostgreSQL (Supabase) | 17.6 |
| Node local · gestor | 24.21.0 · npm |
| Playwright | 1.65.1 |
| Zod | 4.6.7 instalada, pero **no declarada** en `package.json`: hay que declararla |

**Hosting: Vercel** (`vercel.json`, región `sfo1`). Cloudflare presta servicios (IA, voz, video), no aloja el portal.
Todavía no hay dominio definitivo: la dirección del servidor debe ser configurable en la app.

El repositorio de GitHub es **público**. GitHub Releases sirve tal cual para el instalador, sin un segundo repositorio.
En su historia no aparece ningún archivo `.env` con claves, solo `.env.example`; no es una revisión completa de secretos.

Versiones publicadas hoy en npm: Electron 45.8.2 (la 46 está en beta), electron-builder 26.18.0, electron-updater 6.8.11,
better-sqlite3-multiple-ciphers 13.2.0, Vite 8.4.6.

## 2. Login y cookies

- **Correo y contraseña**, por una acción de servidor (`src/server/auth/acciones.ts`), y **Google** con OAuth y regreso
  por `/auth/callback`. Las cuentas las crea la administración; `usuario.auth_user_id` une la cuenta con la persona.
- La sesión vive en **cookies** de `@supabase/ssr`, que `src/proxy.ts` renueva. En cada petición se comprueba la firma del
  token y se leen de la base el estado activo, el rol y los permisos: un cambio de permiso se nota enseguida.
- `ge-recordar` decide si las cookies duran al cerrar el navegador.
- **Segundo paso voluntario** para owner, developer y contabilidad (`ge_2p`, 12 horas; `ge_disp`, dispositivo confiable).
- «Ver como» usa `ge_ver_como` y `ge_ver_como_usuario`. **La app no debe sincronizar en ese modo**: guardaría datos de otra persona.

Consecuencias para la app:

1. El login actual responde con cookies. La app necesita su propio punto de entrada, que devuelva la sesión al proceso principal y también exija el segundo paso.
2. Google necesita autorizar `globaleffect://` en Supabase. Es un cambio de configuración que se hará con tu permiso.
3. El portal prohíbe incrustarse (`frame-ancestors 'none'`). No hay que relajarlo: la app lo abre como vista propia de Electron, no como `iframe`.
4. Revocar una sesión no invalida el token ya emitido, que puede durar hasta una hora. Push y pull deben comprobar el dispositivo en cada petición.

## 3. Matriz de módulos

Generada desde el código: 175 páginas. Las tablas son las cinco que más usa cada módulo.

\* Roles que hoy tienen el permiso de entrada en la base. Owner y developer entran en todo, y una persona puede tener
permisos propios. «Según la persona» significa que la puerta no es un permiso de entrada fijo.

| Ruta (páginas) | Roles con entrada* | Tablas principales | Acciones (`src/server/…`) | Servicio externo | Clasificación |
|---|---|---|---|---|---|
| `/academico/calificaciones` (2) | admin | `carga_calificaciones`, `universidad`, `estudiante`, `pensum_materia`, `carga_calificaciones_fila` | `universidades/carga-acciones` | — | Solo en línea |
| `/academico/global-effect-360` (3) | admin, docente, estudiante | `inscripcion_360`, `estudiante`, `inscripcion`, `materia_360`, `periodo` | `academico/acciones`, `global360/acciones`, `global360/acciones-recordatorio`, `profesor/acciones` | almacén | Solo lectura |
| `/academico/periodos` (2) | admin, docente, estudiante | `estudiante`, `usuario`, `historial_calificacion`, `inscripcion`, `periodo` | `academico/acciones` | almacén | Solo lectura |
| `/academico/universidades` (3) | admin | `pensum`, `universidad`, `carrera`, `archivo_academico`, `resultado_materia` | `universidades/acciones`, `universidades/archivos` | almacén | Solo en línea |
| `/calendario` (1) | según la persona | `solicitud`, `reunion`, `usuario`, `evento`, `rol` | `calendario/acciones` | — | Solo lectura |
| `/calendario/reuniones` (4) | admin, chofer, contabilidad, dir_habitudes, docente, estudiante, habitudes | `reunion`, `reunion_participante`, `estudiante`, `usuario`, `notificacion` | `reuniones/acciones`, `reuniones/sala-acciones` | almacén, video, correo | Solo en línea |
| `/chat-ia` (1) | según la persona | — | — | IA, voz | Solo en línea |
| `/configuracion` (17) | admin | `usuario`, `estudiante`, `parametro_institucional`, `rol`, `audit_log` | `auth/acciones-segundo-paso`, `configuracion/acciones-permisos`, `landing/acciones`, `parametros/acciones`, `parametros/acciones-tecnicas`, `parametros/catalogos-acciones`, `perfil/acciones`, `personal/acciones`, `personal/becado-acciones`, `prioridades/acciones` | DGII, almacén, correo | Solo en línea |
| `/estudiantes/becas` (1) | admin, contabilidad | `estudiante`, `asignacion_beca`, `patrocinador`, `carrera` | `patrocinadores/acciones` | — | Solo lectura (sin montos) |
| `/estudiantes/en-riesgo` (1) | admin | `universidad`, `estudiante`, `carrera`, `historial_calificacion`, `usuario` | `sanciones/acciones`, `vista-rapida/acciones` | almacén | Solo en línea |
| `/estudiantes/expedientes` (2) | admin | `usuario`, `estudiante`, `historial_calificacion`, `universidad`, `inscripcion` | `expedientes/acciones`, `habitudes/reclutamiento-acciones`, `vista-rapida/acciones` | almacén | Solo lectura (lista corta de campos) |
| `/estudiantes/sanciones` (1) | admin | `sancion`, `estudiante`, `usuario` | `sanciones/acciones` | — | Nunca en la PC |
| `/habitudes/evidencias` (1) | dir_habitudes, habitudes | `habitudes_liceo`, `habitudes_liceo_profesor`, `habitudes_visita_evidencia`, `habitudes_horario`, `habitudes_recurso` | `habitudes/acciones`, `habitudes/horario-acciones` | almacén | Solo en línea |
| `/habitudes/hoy` (1) | dir_habitudes | `habitudes_horario`, `habitudes_liceo`, `habitudes_visita_evidencia`, `habitudes_liceo_profesor`, `habitudes_periodo_sin_clases` | `habitudes/horario-acciones` | almacén | Solo lectura (segunda versión) |
| `/habitudes/liceos` (1) | dir_habitudes | `habitudes_horario`, `habitudes_liceo`, `habitudes_liceo_profesor`, `rol_permiso`, `habitudes_visita_evidencia` | `habitudes/liceos-acciones` | almacén | Solo en línea |
| `/habitudes/materiales` (1) | dir_habitudes, habitudes | `habitudes_liceo`, `habitudes_liceo_profesor`, `habitudes_visita_evidencia`, `habitudes_recurso`, `habitudes_liceo_estudiante` | `academias/acciones`, `habitudes/acciones` | almacén | Solo en línea |
| `/habitudes/reportes` (1) | dir_habitudes | `estudiante`, `tarea_asignado`, `universidad`, `asignacion_beca`, `proyecto` | `reportes/desglose` | almacén | Solo en línea |
| `/habitudes/visitas` (5) | dir_habitudes, habitudes | `usuario`, `estudiante_etapa`, `habitudes_liceo`, `estudiante`, `habitudes_liceo_profesor` | `habitudes/acciones`, `habitudes/reclutamiento-acciones` | almacén | Solo en línea; entrevistas, nunca en la PC |
| `/inicio` (1) | según la persona | `usuario`, `inscripcion_360`, `estudiante`, `inscripcion`, `periodo` | `prioridades/acciones` | almacén | Solo en línea |
| `/operaciones/comida` (1) | admin, dir_habitudes, docente | `inscripcion_comida`, `usuario`, `parametro_institucional` | `comida/acciones`, `comida/acciones-lista` | — | **Editable**: «servido»; inscribirse, en línea |
| `/operaciones/inventario` (5) | admin, contabilidad | `inventario_activo`, `usuario`, `inventario_historial`, `tarea_asignado`, `rol` | `inventario/acciones`, `vista-rapida/acciones` | almacén | Solo en línea |
| `/operaciones/rendiciones` (1) | según la persona | `estudiante`, `usuario`, `rendicion_gasto`, `tarea_asignado`, `solicitud` | `colaborador/acciones` | almacén | Solo en línea |
| `/operaciones/servicios-mensuales` (2) | admin, dir_habitudes, docente | `estudiante`, `registro_servicio`, `evidencia_servicio`, `servicio_mensual_fecha`, `asignacion_beca` | `bienestar/acciones`, `bienestar/asistencia-acciones`, `bienestar/evidencias-acciones`, `bienestar/excusas-acciones` | almacén | Solo en línea |
| `/operaciones/transporte` (1) | admin | `transporte_posicion`, `transporte_parada`, `estudiante`, `transporte_inscripcion_diaria`, `transporte_incidencia` | `transporte/acciones` | — | Solo en línea |
| `/patrocinadores` (4) | admin, contabilidad | `estudiante`, `asignacion_beca`, `correo_patrocinador`, `patrocinador`, `carrera` | `correos/acciones`, `patrocinadores/acciones`, `vista-rapida/acciones` | almacén, correo | Solo en línea |
| `/portal/chofer` (1) | admin, chofer | `notificacion`, `transporte_parada`, `estudiante`, `transporte_inscripcion_diaria`, `transporte_pasajero_dia` | `transporte/acciones`, `transporte/acciones-espera` | — | Solo en línea |
| `/portal/chofer/gastos` (1) | según la persona | `rendicion_gasto`, `tarea_asignado`, `solicitud`, `colaborador_bitacora_diaria`, `proyecto` | — | almacén | Solo en línea |
| `/portal/estudiante/calendario` (1) | estudiante | `inscripcion_360`, `inscripcion`, `entrega_estudiante`, `periodo`, `estudiante` | — | almacén | Solo lectura |
| `/portal/estudiante/calificaciones` (1) | estudiante | `usuario`, `inscripcion_360`, `inscripcion`, `periodo`, `materia_360` | — | almacén | Solo lectura |
| `/portal/estudiante/chat` (1) | estudiante | — | — | IA, voz | Solo en línea |
| `/portal/estudiante/clases` (2) | estudiante | `usuario`, `materia_360`, `periodo`, `inscripcion_360`, `materia` | `reuniones/sala-acciones` | almacén | Solo lectura |
| `/portal/estudiante/comida` (1) | según la persona | `inscripcion_comida`, `usuario`, `perfil_vivienda`, `transporte_inscripcion_recurrente`, `inscripcion` | `comida/acciones` | — | Solo en línea |
| `/portal/estudiante/examenes` (2) | estudiante | `examen_config`, `estudiante`, `materia`, `materia_360`, `inscripcion_360` | `examenes/acciones` | almacén | Solo en línea |
| `/portal/estudiante/prematricula` (1) | estudiante | `periodo`, `inscripcion_360`, `ventana_prematricula`, `inscripcion`, `materia` | `estudiantes/acciones-matricula`, `global360/acciones` | — | Solo en línea |
| `/portal/estudiante/sanciones` (1) | según la persona | `sancion`, `estudiante`, `usuario`, `inscripcion`, `periodo` | `sanciones/acciones` | — | Nunca en la PC |
| `/portal/estudiante/servicio-mensual` (1) | según la persona | `estudiante`, `usuario`, `evidencia_servicio`, `servicio_mensual_fecha`, `asignacion_beca` | `bienestar/evidencias-acciones`, `bienestar/excusas-acciones` | almacén, correo | Solo en línea |
| `/portal/estudiante/solicitudes` (1) | estudiante | `usuario`, `estudiante`, `tipo_material`, `lugar_pasaje`, `rol_permiso` | `solicitudes/acciones` | almacén | Solo en línea |
| `/portal/estudiante/tareas` (1) | estudiante | `inscripcion`, `usuario`, `inscripcion_360`, `materia_360`, `materia` | — | almacén | Solo lectura |
| `/portal/estudiante/transporte` (1) | admin, estudiante | `estudiante`, `notificacion`, `transporte_parada`, `transporte_inscripcion_diaria`, `usuario` | `transporte/acciones` | — | Solo en línea |
| `/portal/profesor/clases` (4) | según la persona | `estudiante`, `materia_360`, `asignacion`, `materia`, `inscripcion_360` | `examenes/acciones`, `profesor/acciones`, `reuniones/sala-acciones` | almacén | **Editable**: asistencia; el resto, en línea |
| `/portal/profesor/por-calificar` (1) | según la persona | `entrega_estudiante`, `asignacion`, `estudiante`, `materia`, `materia_360` | `moodle/acciones` | almacén | Solo en línea |
| `/proyectos` (6) | admin, dir_habitudes, docente | `usuario`, `proyecto`, `tarea`, `tarea_asignado`, `actividad` | `calendario/acciones`, `calendario/acciones-gantt`, `colaborador/acciones`, `operaciones/acciones`, `operaciones/torre-acciones`, `vista-rapida/acciones` | almacén | **Editable** (piloto: tareas); proyectos y Gantt, solo lectura |
| `/reportes` (24) | admin, contabilidad, dir_habitudes, docente, estudiante | `estudiante`, `carrera`, `universidad`, `asignacion_beca`, `usuario` | `reportes/desglose`, `reportes/envios-acciones` | almacén | Solo en línea |
| `/sitemap` (1) | admin | `rol_permiso`, `rol`, `permiso`, `usuario_permiso`, `usuario` | — | — | Solo en línea |
| `/solicitudes` (1) | según la persona | `usuario`, `estudiante`, `tipo_material`, `lugar_pasaje`, `rol_permiso` | — | almacén | Solo en línea |
| `/contabilidad/*` (46 páginas, 28 secciones) | contabilidad, admin según permiso | esquema `contabilidad` (82 tablas) | 30+ archivos en `contabilidad/` | DGII, almacén | Solo en línea |

Solo redirigen a otra pantalla: `/academico/historial`, `/administrativo`, `/dashboard`, `/estudiantes/reclutamiento`, `/habitudes`, `/perfil`, `/portal/administrativo`, `/portal/estudiante/aula-virtual`, `/portal/estudiante/global-360`, `/portal/profesor/materias`.

Resumen de la propuesta:

| Clasificación | Módulos |
|---|---|
| **Editable sin conexión** | Tareas (piloto) · asistencia de 360 y de materias, sobre clases ya creadas · «servido» del comedor |
| **Solo lectura sin conexión** | Proyectos y su línea de tiempo · calendario · clases y horarios · períodos · expediente básico · becas sin montos · calificaciones y tareas del propio estudiante |
| **Solo en línea** | Todo lo demás: contabilidad, configuración, usuarios y permisos, Elly, reuniones, reportes, correos, solicitudes, exámenes, transporte, inventario, patrocinadores, evidencias y archivos |
| **Nunca en la PC** | Salud, vivienda, sanciones, amonestaciones, notas internas, entrevistas de Habitudes, costo por estudiante y auditoría |

- **Expediente básico**, lista cerrada: nombre, foto, matrícula, universidad, carrera, programa, estado y grupo. Sin cédula, teléfono, religión, salud, vivienda ni notas.
- **Directorio:** no es un módulo del portal. Basta con nombre, foto y rol de las personas asignables a tareas.
- **Exámenes y prematrícula** quedan en línea: tienen tiempo límite y cupos.

## 4. Tablas candidatas

Todas tienen RLS activado y cero políticas. **Ninguna tiene `version` ni `deleted_at`.** Las filas son un conteo real de hoy.

| Tabla | Filas | Clave | Fecha de cambio | Disparadores | Borrado hoy |
|---|---|---|---|---|---|
| `tarea` | 62 | `id` uuid | `updated_at` | fecha | Definitivo (solo al deshacer lo que creó Elly) |
| `tarea_asignado` | 66 | tarea + usuario | **ninguna** | — | Definitivo |
| `proyecto` | 17 | `id` uuid | `updated_at` | fecha | Definitivo |
| `proyecto_fase` | 12 | `id` uuid | `updated_at`, **sin disparador** | — | — |
| `proyecto_hito` | 16 | `id` uuid | solo creación | — | — |
| `proyecto_miembro` | 46 | proyecto + usuario | solo creación | — | — |
| `actividad` | 1 | `id` uuid | `updated_at` | fecha | No se borra |
| `sesion_360` | 23 | `id` uuid | solo creación | — | Definitivo |
| `asistencia_360` | 12 | sesión + inscripción | `marcado_en` | integridad | No se borra |
| `sesion_materia` | 1 | `id` uuid | solo creación | — | Definitivo |
| `asistencia_materia` | 0 | sesión + inscripción | `marcado_en` | integridad | No se borra |
| `inscripcion_comida` | 11 | `id` uuid | solo creación | — | No: cambia de estado |
| `evento` | 25 | `id` uuid | `updated_at` | fecha | Definitivo |
| `estudiante` | 16 | `id` uuid | `updated_at` | fecha y 3 de catálogo | — |
| `materia` · `materia_360` | 4 · 6 | `id` uuid | `updated_at` | fecha | — |
| `inscripcion` | 24 | `id` uuid | `updated_at`, **sin disparador** | — | — |
| `inscripcion_360` | 21 | `id` uuid | `updated_at` | fecha | — |
| `periodo` | 5 | `id` uuid | `updated_at` | fecha | — |
| `asignacion_beca` | 17 | `id` uuid | solo creación | — | — |
| `usuario` | 14 | `id` uuid | `updated_at` | fecha y último owner | — |

«—» en la última columna: no se revisó, porque sería solo lectura. El volumen es muy pequeño: no hay problema de tamaño,
y la prueba de 5,000 registros necesitará datos inventados.

**Migración que haría falta para el piloto** (no aplicada, se pedirá permiso): `version` y `deleted_at` en `tarea`, índice por
`(updated_at, id)`, y las tablas `sync_operaciones` y `dispositivo_escritorio`. Además, cambiar los responsables debe
actualizar también la tarea: hoy `tarea_asignado` no tiene fecha y la app no se enteraría. Con `deleted_at`, **todas** las
consultas que leen tareas tendrían que ignorar las borradas.

## 5. Qué se puede compartir

| | Componentes de cliente | Llaman a acciones del servidor | Sin acciones ni navegación de Next |
|---|---|---|---|
| Todos | 431 | 231 | el resto depende de la zona |
| `ui/` | 27 | 0 | 24 |
| `app/` | 11 | 1 | 5 |
| `operaciones/` | 8 | 5 | 2 |

**Se comparten casi sin cambios:** `components/ui/`, `StatusBadge`, `KanbanBase`, `AvatarPersona`, los tokens de `globals.css`,
`messages/es.json` y `en.json`, y las reglas puras de `src/lib/` (`estados-trabajo`, `status-map`, `paleta`, `fechas`, `operaciones`).

**Atados al servidor:**

- `tablero-tareas.tsx` y `gestion-proyectos.tsx` importan sus acciones. Hay que pasárselas como propiedades, sin cambiar lo que se ve.
- `tareas-por-actividad.tsx` se dibuja en el servidor; la app necesita su versión de cliente.
- `Link` y la navegación de `@/i18n/navigation` necesitan un reemplazo en la app.
- `src/server/operaciones/acciones.ts` mezcla permisos, reglas, SQL y refresco de página. Las reglas pasan a un servicio común que usen la web y la sincronización.

**Dónde vive la app:** carpeta `desktop/`, con su propio `package.json`. `tsconfig.json` y ESLint revisan hoy todo el
repositorio: habrá que excluirla para que nunca afecte a la compilación web. No hace falta convertir el proyecto en monorepo.

## 6. Riesgos

| Riesgo | Gravedad | Qué hacer |
|---|---|---|
| Datos de estudiantes en una PC robada o compartida | Alta | Lista cerrada de campos, cifrado, 14 días y nada de lo prohibido |
| La base de desarrollo es la misma que la de uso | Alta | Las pruebas de sincronización necesitan una base aparte. Esta Mac no tiene Docker, así que Supabase local iría en GitHub Actions |
| Dos juegos de reglas, web y app | Alta | Un solo servicio por acción antes de escribir el push |
| Hay dos caminos para mover una tarea con permisos distintos: `moverTarea` exige tenerla asignada, y el de Elly también acepta tareas visibles para todos | Media | Unificarlos al extraer el servicio. Decidir cuál manda; recomiendo el más estricto |
| Cambios que llegan tarde: marcar una tarea mueve también su evento del calendario | Media | Todo efecto ocurre en el servidor al sincronizar, una sola vez y con la hora en que se hizo |
| Asistencia: dos personas marcan la misma lista, y la sala de video marca sola | Media | Tratarla como conflicto; después del piloto |
| `better-sqlite3-multiple-ciphers`: sus tres últimas versiones no traen binarios ya hechos en GitHub | Media | Compilarlo en GitHub Actions, como dice el plan. Probarlo al inicio de la Fase 1 |
| El cifrado síncrono de Electron se retira en la 46 | Baja | Usar solo el asíncrono desde el primer día; el plan ya lo pide |
| Azure Artifact Signing no incluye a la República Dominicana | Media | La primera versión va sin firmar. Comparar certificado OV y Microsoft Store en la Fase 4 |
| No hay Windows ni CI en el proyecto | Media | Crear el flujo en GitHub. Hará falta un Windows 10 u 11 real para la prueba final |

## 7. Módulo piloto: tareas

Es el mejor primer caso: su clave es uuid, ya tiene `updated_at`, casi no guarda datos personales y casi todas sus reglas están en `src/server/operaciones/acciones.ts`.

**Entra:** ver mis tareas y las que mi permiso deja ver, crear, mover de estado y cambiar la fecha.
**No entra todavía:** editar textos, eliminar, pasar a otra persona, adjuntos ni comentarios.

La prueba de aceptación quedaría así: creo una tarea, la muevo y le cambio la fecha sin internet; cierro la app, la abro,
reconecto y todo llega una sola vez.

## Fuentes

[Electron: cambios que rompen compatibilidad](https://www.electronjs.org/docs/latest/breaking-changes) ·
[Azure Artifact Signing: requisitos](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) ·
[better-sqlite3-multiple-ciphers](https://github.com/m4heshd/better-sqlite3-multiple-ciphers/releases)
