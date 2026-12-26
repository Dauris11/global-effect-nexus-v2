# Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

## Anexo de la cuarta entrega: diccionario de datos completo del esquema `public`

Universidad Católica del Cibao (UCATECI) · ISC 109 Proyecto Integrador de Conocimientos

**Fuentes en el repositorio:** catálogo de la base de datos real (PostgreSQL 17.6 en Supabase), leído con consultas de solo lectura a `pg_catalog` (`pg_class`, `pg_attribute`, `pg_constraint`, `pg_attrdef`) el 12 de diciembre de 2026; `db/migrations/` (comentarios de la migración que crea cada tabla y cada columna); `src/lib/rbac.ts`; `CLAUDE.md`.

---

### Cómo leer este anexo

El esquema `public` tiene **125 tablas**, **1256 atributos** y **243 llaves foráneas**. Las tablas se agrupan por dominio funcional. Para cada tabla se da su descripción y una tabla de atributos con estas columnas:

- **Atributo:** nombre de la columna en la base.
- **Descripción:** significado del dato. Se toma, en este orden, del comentario de la columna en la base, del comentario que la acompaña en la migración que la crea o de una regla de nombre (por ejemplo, `*_id` es una referencia). Cuando el atributo tiene valores restringidos (restricción `CHECK` o tipo enumerado), se listan los **valores permitidos**; también se indican las columnas **únicas** y el **valor por defecto** cuando es un literal corto.
- **Tipo:** tipo de dato de PostgreSQL, con su longitud o precisión cuando la tiene (por ejemplo `numeric(14,2)`).
- **PK:** «Sí» si el atributo forma parte de la llave primaria (en las llaves compuestas se marcan todas sus columnas).
- **Nulo:** «Sí» si admite valores nulos.
- **FK:** tabla y columna referenciadas; las de otros esquemas llevan prefijo (`auth.users`, `contabilidad.proveedor`).

Convenciones comunes: los identificadores son `uuid` generados con `gen_random_uuid()`; las fechas con hora son `timestamptz`; los estados y tipos se guardan como código en minúsculas y se traducen solo en la interfaz. Este anexo no contiene datos de personas ni conteos de filas: solo la estructura.

El esquema `contabilidad` (82 tablas) se describe aparte al final y no se detalla atributo por atributo en este anexo.

### Índice por dominio

| Dominio | Tablas |
|---|---|
| Usuarios, roles y seguridad | [`usuario`](#usuario), [`rol`](#rol), [`permiso`](#permiso), [`rol_permiso`](#rol_permiso), [`usuario_permiso`](#usuario_permiso), [`segundo_factor`](#segundo_factor), [`codigo_verificacion`](#codigo_verificacion), [`dispositivo_confiable`](#dispositivo_confiable), [`audit_log`](#audit_log), [`parametro_institucional`](#parametro_institucional), [`departamento`](#departamento), [`departamento_colaborador`](#departamento_colaborador), [`_migracion`](#_migracion) |
| Estudiantes y expedientes | [`estudiante`](#estudiante), [`familiar`](#familiar), [`perfil_vivienda`](#perfil_vivienda), [`perfil_salud`](#perfil_salud), [`perfil_socioeconomico`](#perfil_socioeconomico), [`estudiante_etapa`](#estudiante_etapa), [`estudiante_cambio_plan`](#estudiante_cambio_plan), [`entrevista_ingreso`](#entrevista_ingreso), [`registro_servicio`](#registro_servicio), [`servicio_mensual_fecha`](#servicio_mensual_fecha), [`evidencia_servicio`](#evidencia_servicio), [`estudiante_material_costo`](#estudiante_material_costo), [`estudiante_transporte_costo`](#estudiante_transporte_costo) |
| Académico universitario | [`universidad`](#universidad), [`carrera`](#carrera), [`pensum`](#pensum), [`pensum_materia`](#pensum_materia), [`periodo`](#periodo), [`materia`](#materia), [`inscripcion`](#inscripcion), [`historial_calificacion`](#historial_calificacion), [`resultado_materia`](#resultado_materia), [`archivo_academico`](#archivo_academico), [`carga_calificaciones`](#carga_calificaciones), [`carga_calificaciones_fila`](#carga_calificaciones_fila), [`record_liceo`](#record_liceo), [`record_liceo_grado`](#record_liceo_grado), [`record_liceo_nota`](#record_liceo_nota), [`sesion_materia`](#sesion_materia), [`asistencia_materia`](#asistencia_materia), [`academia`](#academia), [`material`](#material) |
| Global Effect 360 y aula virtual | [`materia_360`](#materia_360), [`inscripcion_360`](#inscripcion_360), [`ventana_prematricula`](#ventana_prematricula), [`sesion_360`](#sesion_360), [`asistencia_360`](#asistencia_360), [`asignacion`](#asignacion), [`entrega_estudiante`](#entrega_estudiante), [`examen_config`](#examen_config), [`examen_pregunta`](#examen_pregunta), [`examen_intento`](#examen_intento), [`examen_respuesta`](#examen_respuesta), [`examen_plantilla`](#examen_plantilla), [`examen_origen`](#examen_origen), [`tarea_plantilla`](#tarea_plantilla) |
| Habitudes | [`habitudes_liceo`](#habitudes_liceo), [`habitudes_liceo_profesor`](#habitudes_liceo_profesor), [`habitudes_liceo_estudiante`](#habitudes_liceo_estudiante), [`habitudes_horario`](#habitudes_horario), [`habitudes_periodo_sin_clases`](#habitudes_periodo_sin_clases), [`habitudes_recurso`](#habitudes_recurso), [`habitudes_visita_evidencia`](#habitudes_visita_evidencia) |
| Patrocinio | [`patrocinador`](#patrocinador), [`asignacion_beca`](#asignacion_beca), [`correo_patrocinador`](#correo_patrocinador) |
| Solicitudes, rendiciones y enlace con contabilidad | [`solicitud`](#solicitud), [`solicitud_paso`](#solicitud_paso), [`solicitud_adjunto`](#solicitud_adjunto), [`lugar_pasaje`](#lugar_pasaje), [`tipo_material`](#tipo_material), [`rendicion_gasto`](#rendicion_gasto) |
| Operaciones: proyectos, tareas, agenda e inventario | [`proyecto`](#proyecto), [`proyecto_fase`](#proyecto_fase), [`proyecto_hito`](#proyecto_hito), [`proyecto_miembro`](#proyecto_miembro), [`proyecto_rol`](#proyecto_rol), [`actividad`](#actividad), [`tarea`](#tarea), [`tarea_asignado`](#tarea_asignado), [`tarea_comentario`](#tarea_comentario), [`tarea_dependencia`](#tarea_dependencia), [`colaborador_bitacora_diaria`](#colaborador_bitacora_diaria), [`evento`](#evento), [`reunion`](#reunion), [`reunion_participante`](#reunion_participante), [`prioridad_pospuesta`](#prioridad_pospuesta), [`responsabilidades_personal`](#responsabilidades_personal), [`inventario_activo`](#inventario_activo), [`inventario_historial`](#inventario_historial) |
| Transporte y comedor | [`transporte_ruta`](#transporte_ruta), [`transporte_parada`](#transporte_parada), [`transporte_horario`](#transporte_horario), [`transporte_inscripcion_recurrente`](#transporte_inscripcion_recurrente), [`transporte_inscripcion_diaria`](#transporte_inscripcion_diaria), [`transporte_viaje`](#transporte_viaje), [`transporte_posicion`](#transporte_posicion), [`transporte_aviso`](#transporte_aviso), [`transporte_incidencia`](#transporte_incidencia), [`inscripcion_comida`](#inscripcion_comida) |
| Elly AI (inteligencia artificial) | [`ai_agente`](#ai_agente), [`conversacion_ia`](#conversacion_ia), [`mensaje_ia`](#mensaje_ia), [`ai_accion`](#ai_accion), [`ai_uso`](#ai_uso), [`ai_uso_voz`](#ai_uso_voz), [`ai_cuota`](#ai_cuota), [`ai_precio_modelo`](#ai_precio_modelo), [`ia_adjunto`](#ia_adjunto), [`fragmento_conocimiento`](#fragmento_conocimiento), [`extraccion_ocr`](#extraccion_ocr) |
| Comunicación, archivos y sitio público | [`notificacion`](#notificacion), [`correo_cola`](#correo_cola), [`usuario_push_subscription`](#usuario_push_subscription), [`push_despacho`](#push_despacho), [`push_recordatorio`](#push_recordatorio), [`chat_canal`](#chat_canal), [`chat_participante`](#chat_participante), [`chat_mensaje`](#chat_mensaje), [`documento`](#documento), [`noticia`](#noticia), [`landing_slide`](#landing_slide) |

---

## Usuarios, roles y seguridad

Identidad de las personas con cuenta, roles y permisos (RBAC), excepciones por persona, verificación en dos pasos, bitácora general y parámetros de la institución.

### `usuario`

Persona con cuenta en el portal. Enlaza con la credencial de Supabase Auth (`auth.users`) y guarda el perfil y el rol.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `email` | Único sin distinguir mayúsculas. | `citext` |  | No |  |
| `password_hash` | Obsoleto tras Supabase Auth. Se conserva por compatibilidad/migración; las credenciales viven en auth.users. | `text` |  | Sí |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `idioma` | Idioma preferido (es o en). Valores permitidos: `es`, `en`. Por defecto: `'es'`. | `text` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `rol_id` | Referencia a `rol`. | `uuid` |  | No | `rol(id)` |
| `ultimo_acceso` | Último acceso. | `timestamptz` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `auth_user_id` | Referencia a `auth.users`. Único. | `uuid` |  | Sí | `auth.users(id)` |
| `descripcion` | Presentación breve que escribe la propia persona sobre sí misma. Máximo 280 caracteres, lo impone el servidor. | `text` |  | Sí |  |
| `foto_url` | Ruta dentro del bucket público `avatares`, no una URL completa: el host de Supabase cambia si el proyecto se recrea, y una URL guardada quedaría muerta. | `text` |  | Sí |  |
| `suspendido_motivo` | Por qué se suspendió la cuenta (activo = false). Se vacía al reactivarla. | `text` |  | Sí |  |
| `suspendido_por` | Suspendido por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `suspendido_en` | Fecha y hora: suspendido. | `timestamptz` |  | Sí |  |

### `rol`

Catálogo de los nueve roles del sistema (owner, developer, admin, docente, estudiante, contabilidad, habitudes, dir_habitudes, chofer).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. Único. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `permiso`

Catálogo de permisos con forma `modulo.accion` que el servidor exige en pantallas y acciones.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `codigo` | Ej: 'expedientes.leer', 'calificaciones.registrar'. Único. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `rol_permiso`

Reparto de permisos por rol (relación N:M entre `rol` y `permiso`). Es la fuente real de los permisos de cada rol.

Llave primaria compuesta: (`rol_id`, `permiso_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `rol_id` | Referencia a `rol`. | `uuid` | Sí | No | `rol(id)` |
| `permiso_id` | Referencia a `permiso`. | `uuid` | Sí | No | `permiso(id)` |

### `usuario_permiso`

Excepciones individuales al reparto de permisos por rol. concedido=true suma, false resta. Excepciones a título personal sobre el reparto del rol: conceder o retirar un permiso a una persona concreta.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `permiso_id` | Referencia a `permiso`. | `uuid` |  | No | `permiso(id)` |
| `concedido` | True = conceder (suma al rol), false = revocar (resta al rol) Por defecto: `true`. | `boolean` |  | No |  |
| `motivo` | Motivo o justificación. | `text` |  | Sí |  |
| `otorgado_por` | Otorgado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (usuario_id, permiso_id).

### `segundo_factor`

Método de verificación en dos pasos elegido por cada cuenta (app de autenticación TOTP o código por correo).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `usuario_id` | Referencia a `usuario`. | `uuid` | Sí | No | `usuario(id)` |
| `metodo` | Metodo. Valores permitidos: `totp`, `correo`. | `text` |  | No |  |
| `activado_en` | Fecha y hora: activado. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `codigo_verificacion`

Códigos de verificación enviados por correo, guardados solo como hash, con caducidad e intentos contados.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `codigo_hash` | Código de hash. | `text` |  | No |  |
| `expira_en` | Fecha y hora: expira. | `timestamptz` |  | No |  |
| `intentos` | Intentos. Por defecto: `0`. | `integer` |  | No |  |
| `usado_en` | Fecha y hora: usado. | `timestamptz` |  | Sí |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `dispositivo_confiable`

Dispositivos marcados como de confianza para el segundo paso; se guarda solo el hash del token.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `token_hash` | Token hash. Único. | `text` |  | No |  |
| `nombre` | Nombre. | `text` |  | Sí |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `ultimo_uso` | Último uso. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `revocado_en` | Fecha y hora: revocado. | `timestamptz` |  | Sí |  |

### `audit_log`

Bitácora general de acciones sensibles: quién hizo qué, sobre qué entidad y cuándo.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `accion` | INSERT, UPDATE, DELETE, LOGIN, EXPORT, etc. | `text` |  | No |  |
| `entidad` | Nombre de la tabla/recurso afectado. | `text` |  | No |  |
| `entidad_id` | Identificador de la entidad a la que se refiere el registro (referencia polimórfica, sin FK). | `uuid` |  | Sí |  |
| `datos` | { "antes": {...}, "despues": {...} }. | `jsonb` |  | Sí |  |
| `ip` | Ip. | `inet` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `parametro_institucional`

Parámetros de la institución que se apartan del valor por defecto definido en el código (`src/lib/parametros.ts`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `clave` | Clave única de identificación. | `text` | Sí | No |  |
| `valor` | Valor asignado. | `text` |  | No |  |
| `actualizado_por` | Actualizado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `actualizado_en` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `departamento`

Departamentos institucionales de la Fundación.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `codigo` | 'direccion', 'administracion', 'contabilidad', 'operaciones', 'academico', 'habitudes', 'flota'. Único. | `text` |  | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `departamento_colaborador`

Pertenencia de las personas a los departamentos (relación N:M).

Llave primaria compuesta: (`departamento_id`, `usuario_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `departamento_id` | Referencia a `departamento`. | `uuid` | Sí | No | `departamento(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` | Sí | No | `usuario(id)` |
| `cargo` | Cargo. | `text` |  | Sí |  |
| `es_responsable` | Indica si es responsable. Por defecto: `false`. | `boolean` |  | No |  |

### `_migracion`

Tabla de control del ejecutor de migraciones (`npm run db:migrate`): registra qué archivos de `db/migrations` ya se aplicaron.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `nombre` | Nombre. | `text` | Sí | No |  |
| `aplicada_en` | Fecha y hora: aplicada. Por defecto: `now()`. | `timestamptz` |  | Sí |  |

## Estudiantes y expedientes

Expediente administrativo del becado: datos personales, familia, vivienda, salud, situación socioeconómica, etapas del expediente, entrevista de ingreso, servicio mensual y costo por estudiante.

### `estudiante`

Ficha principal del expediente del estudiante becado: datos personales, de contacto, académicos, de beca y de procedencia.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `cedula` | Cédula de identidad. Único. | `text` |  | Sí |  |
| `email` | Correo electrónico. | `citext` |  | Sí |  |
| `telefono` | Número de teléfono. | `text` |  | Sí |  |
| `fecha_nacimiento` | Fecha de nacimiento. | `date` |  | Sí |  |
| `lugar_nacimiento` | Lugar nacimiento. | `text` |  | Sí |  |
| `nacionalidad` | Nacionalidad. Por defecto: `'Dominicana'`. | `text` |  | Sí |  |
| `genero` | Género. Valores del tipo enumerado `genero`: `masculino`, `femenino`, `otro`. | `genero` |  | Sí |  |
| `sexo_documento` | Sexo biológico oficial. | `text` |  | Sí |  |
| `religion` | Religion. | `text` |  | Sí |  |
| `foto_id` | Referencia a `documento`. | `uuid` |  | Sí | `documento(id)` |
| `tipo` | Situación académica / institucional. Valores del tipo enumerado `tipo_estudiante`: `becado`, `externo`. Por defecto: `'becado'`. | `tipo_estudiante` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores del tipo enumerado `estado_estudiante`: `reclutado`, `postulado`, `academia_liderazgo`, `activo`, `inactivo`, `graduado`, `suspendido`, `retirado` (el tipo conserva además el valor heredado `standby_tecnico`, sin uso desde la migración 0086). Por defecto: `'activo'`. | `estado_estudiante` |  | No |  |
| `programa` | Carrera universitaria del becado. | `text` |  | Sí |  |
| `donde_estudia` | Institución donde estudia. | `text` |  | Sí |  |
| `universidad` | Universidad física (becados) | `text` |  | Sí |  |
| `fecha_ingreso` | Fecha de ingreso. | `date` |  | Sí |  |
| `patrocinador_id` | Referencia a `patrocinador`. | `uuid` |  | Sí | `patrocinador(id)` |
| `facilitador_habitudes` | Programa de liderazgo (Habitudes) | `text` |  | Sí |  |
| `centro_educativo` | Escuela secundaria de procedencia. | `text` |  | Sí |  |
| `director_centro` | Director centro. | `text` |  | Sí |  |
| `imagen_habitudes_id` | Referencia a `documento`. | `uuid` |  | Sí | `documento(id)` |
| `breve_historia_habitudes` | Breve historia habitudes. | `text` |  | Sí |  |
| `amonestaciones` | Seguimiento administrativo. | `text` |  | Sí |  |
| `solicitudes_pendientes` | Solicitudes pendientes. | `text` |  | Sí |  |
| `envio_correo_patrocinador` | Pendiente, enviado, no_aplica. Por defecto: `'pendiente'`. | `text` |  | Sí |  |
| `asistio_reunion_mensual` | Si, no, justificado. Por defecto: `'no'`. | `text` |  | Sí |  |
| `expediente_id` | Referencia a `documento`. | `uuid` |  | Sí | `documento(id)` |
| `notas_adicionales` | Notas adicionales. | `text` |  | Sí |  |
| `usuario_id` | Referencia a `usuario`. Único. | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `foto_url` | Ruta dentro del bucket avatares (no la URL completa). NULL si el estudiante no tiene foto: la pantalla dibuja la inicial del nombre. | `text` |  | Sí |  |
| `grupo` | Número del grupo (cohorte) de la Fundación al que pertenece. NULL = sin asignar. Regla: `(((grupo IS NULL) OR (grupo > 0)))`. | `smallint` |  | Sí |  |
| `universidad_id` | Referencia a `universidad`. | `uuid` |  | Sí | `universidad(id)` |
| `carrera_id` | Referencia a `carrera`. | `uuid` |  | Sí | `carrera(id)` |
| `pensum_id` | Referencia a `pensum`. | `uuid` |  | Sí | `pensum(id)` |
| `matricula` | Matrícula. | `text` |  | Sí |  |
| `promedio_secundaria` | Promedio secundaria. | `numeric(5,2)` |  | Sí |  |
| `promedio_secundaria_anual` | Promedio secundaria anual. | `numeric(5,2)` |  | Sí |  |
| `reclutado_por` | Reclutado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `liceo_id` | Referencia a `habitudes_liceo`. | `uuid` |  | Sí | `habitudes_liceo(id)` |
| `filtro_habitudes_por` | Filtro habitudes por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `filtro_habitudes_en` | Fecha y hora: filtro habitudes. | `timestamptz` |  | Sí |  |
| `validado_admin_por` | Validado admin por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `validado_admin_en` | Fecha y hora: validado admin. | `timestamptz` |  | Sí |  |
| `academia_id` | Referencia a `academia`. | `uuid` |  | Sí | `academia(id)` |
| `visita_reclutamiento_id` | Visita de Habitudes (habitudes_visita_evidencia) en la que el profesor reclutó al estudiante. NULL si se reclutó sin visita registrada. | `uuid` |  | Sí | `habitudes_visita_evidencia(id)` |

### `familiar`

Familiares o tutores del estudiante.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `parentesco` | Parentesco. Valores del tipo enumerado `parentesco`: `padre`, `madre`, `tutor`, `madrastra`, `padrastro`, `hermano`, `hermana`, `otro`. | `parentesco` |  | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `edad` | Edad. Regla: `((edad >= 0))`. | `integer` |  | Sí |  |
| `telefono` | Número de teléfono. | `text` |  | Sí |  |
| `profesion` | Profesion. | `text` |  | Sí |  |

### `perfil_vivienda`

Condiciones de la vivienda del estudiante (relación 1:1 con `estudiante`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `estudiante_id` | Referencia a `estudiante`. | `uuid` | Sí | No | `estudiante(id)` |
| `con_quien_vive` | Con quien vive. | `text` |  | Sí |  |
| `por_que_vive_con_esa_persona` | Por que vive con esa persona. | `text` |  | Sí |  |
| `hermanos_cantidad` | Hermanos cantidad. Regla: `((hermanos_cantidad >= 0))`. Por defecto: `0`. | `integer` |  | Sí |  |
| `casa_propia` | Si, no, alquilada, prestada. | `text` |  | Sí |  |
| `tipo_casa` | Tipo de casa. | `text` |  | Sí |  |
| `bano_dentro` | Dentro, fuera. | `text` |  | Sí |  |
| `habitaciones` | Habitaciones. Regla: `((habitaciones >= 0))`. Por defecto: `0`. | `integer` |  | Sí |  |
| `camas` | Camas. Regla: `((camas >= 0))`. Por defecto: `0`. | `integer` |  | Sí |  |
| `quienes_duermen_cama` | Quienes duermen cama. | `text` |  | Sí |  |
| `direccion` | Dirección. | `text` |  | Sí |  |
| `comunidad` | Comunidad. | `text` |  | Sí |  |
| `ciudad_residencia` | Ciudad residencia. | `text` |  | Sí |  |
| `pais_residencia` | País residencia. Por defecto: `'República Dominicana'`. | `text` |  | Sí |  |
| `municipio` | Municipio. Por defecto: `'Concepción de La Vega'`. | `text` |  | No |  |
| `distrito_municipal` | Distrito municipal. | `text` |  | Sí |  |
| `sector` | Sector o barrio. | `text` |  | Sí |  |
| `calle` | Calle. | `text` |  | Sí |  |
| `numero_casa` | Número de casa. | `text` |  | Sí |  |
| `referencia_ubicacion` | Referencia ubicación. | `text` |  | Sí |  |
| `latitud` | Latitud geográfica. | `numeric(10,7)` |  | Sí |  |
| `longitud` | Longitud geográfica. | `numeric(10,7)` |  | Sí |  |

### `perfil_salud`

Datos de salud de carácter administrativo del estudiante (relación 1:1). No contiene notas clínicas.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `estudiante_id` | Referencia a `estudiante`. | `uuid` | Sí | No | `estudiante(id)` |
| `enfermedades` | Enfermedades. | `text` |  | Sí |  |
| `alergias` | Alergias. | `text` |  | Sí |  |
| `contacto_emergencia_nombre` | Contacto emergencia nombre. | `text` |  | Sí |  |
| `contacto_emergencia_telefono` | Contacto emergencia teléfono. | `text` |  | Sí |  |

### `perfil_socioeconomico`

Situación socioeconómica del hogar del estudiante (relación 1:1).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `estudiante_id` | Referencia a `estudiante`. | `uuid` | Sí | No | `estudiante(id)` |
| `historia_de_vida` | Historia de vida. | `text` |  | Sí |  |
| `situacion_familiar` | Situación familiar. | `text` |  | Sí |  |
| `situacion_economica` | Situación economica. | `text` |  | Sí |  |
| `motivo_beca` | Motivo beca. | `text` |  | Sí |  |
| `metas_academicas` | Metas academicas. | `text` |  | Sí |  |

### `estudiante_etapa`

Cada cambio de estado del expediente. estado_anterior es NULL en el alta. Historial de cambios de estado del expediente (alta, activo, retiro, etc.).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. | `bigint` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `estado_anterior` | Estado de anterior. Valores del tipo enumerado `estado_estudiante`: `reclutado`, `postulado`, `academia_liderazgo`, `activo`, `inactivo`, `graduado`, `suspendido`, `retirado` (el tipo conserva además el valor heredado `standby_tecnico`, sin uso desde la migración 0086). | `estado_estudiante` |  | Sí |  |
| `estado_nuevo` | Estado de nuevo. Valores del tipo enumerado `estado_estudiante`: `reclutado`, `postulado`, `academia_liderazgo`, `activo`, `inactivo`, `graduado`, `suspendido`, `retirado` (el tipo conserva además el valor heredado `standby_tecnico`, sin uso desde la migración 0086). | `estado_estudiante` |  | No |  |
| `motivo` | Motivo o justificación. | `text` |  | Sí |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `fecha_efectiva` | Fecha de efectiva. | `date` |  | Sí |  |

### `estudiante_cambio_plan`

Historial de cambios de universidad, carrera o plan de estudios de un estudiante; guarda los nombres anteriores y nuevos.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `de_universidad` | De universidad. | `text` |  | Sí |  |
| `de_carrera` | De carrera. | `text` |  | Sí |  |
| `de_plan` | De plan. | `text` |  | Sí |  |
| `a_universidad` | A universidad. | `text` |  | Sí |  |
| `a_carrera` | A carrera. | `text` |  | Sí |  |
| `a_plan` | A plan. | `text` |  | Sí |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `entrevista_ingreso`

Entrevista de ingreso transcrita con Elly AI y los datos de la ficha propuestos a partir de ella.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `transcripcion` | Transcripción. Regla: `(((length(transcripcion) >= 1) AND (length(transcripcion) <= 60000)))`. | `text` |  | No |  |
| `datos` | Lo que la IA propuso (ExpedienteLeido), para saber de dónde salió cada dato. | `jsonb` |  | Sí |  |
| `realizada_por` | Realizada por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `registro_servicio`

Registro mensual del servicio comunitario de cada becado.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `mes` | Formato YYYY-MM. | `text` |  | No |  |
| `hizo_servicio` | Hizo servicio. Por defecto: `false`. | `boolean` |  | No |  |
| `asistio_reunion` | Asistio reunion. Por defecto: `false`. | `boolean` |  | No |  |
| `notas` | Notas en texto libre. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (estudiante_id, mes).

### `servicio_mensual_fecha`

Fechas que fija administración para cada mes: reunión mensual de becados y día límite del servicio.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `mes` | Mes al que corresponde (AAAA-MM). | `text` | Sí | No |  |
| `reunion_fecha` | Reunion fecha. | `date` |  | Sí |  |
| `reunion_hora` | Reunion hora. | `time` |  | Sí |  |
| `reunion_lugar` | Reunion lugar. | `text` |  | Sí |  |
| `servicio_limite` | Servicio limite. | `date` |  | Sí |  |
| `actualizado_por` | Actualizado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `actualizado_en` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `evidencia_servicio`

Evidencias (archivos) del servicio mensual subidas por el estudiante.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `mes` | Mes al que corresponde (AAAA-MM). | `text` |  | No |  |
| `archivo_ruta` | Archivo ruta. | `text` |  | No |  |
| `archivo_tipo` | Archivo tipo. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `pendiente`, `aprobada`, `rechazada`. Por defecto: `'pendiente'`. | `text` |  | No |  |
| `motivo` | Motivo o justificación. | `text` |  | Sí |  |
| `revisado_por` | Revisado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `revisado_en` | Fecha y hora: revisado. | `timestamptz` |  | Sí |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `estudiante_material_costo`

Materiales entregados a un becado y su costo, para el costo integral por estudiante.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `articulo_id` | Referencia a `contabilidad.articulo`. | `uuid` |  | Sí | `contabilidad.articulo(id)` |
| `concepto` | Concepto. | `varchar(150)` |  | No |  |
| `cantidad` | Cantidad. Regla: `((cantidad > 0))`. Por defecto: `1`. | `integer` |  | No |  |
| `costo_unitario_dop` | Costo de unitario dop. Regla: `((costo_unitario_dop >= (0)::numeric))`. | `numeric(12,2)` |  | No |  |
| `costo_total_dop` | Costo de total dop. | `numeric(12,2)` |  | Sí |  |
| `fecha` | Fecha. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `anulado_en` | Fecha y hora: anulado. | `timestamptz` |  | Sí |  |
| `anulado_por` | Anulado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `motivo_anulacion` | Motivo anulacion. | `text` |  | Sí |  |

### `estudiante_transporte_costo`

Costo de transporte imputado a un becado por período, para el costo integral por estudiante.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | No | `periodo(id)` |
| `dias_asignados` | Días asignados. Regla: `((dias_asignados >= 0))`. Por defecto: `0`. | `smallint` |  | No |  |
| `costo_asignado_dop` | Costo de asignado dop. Regla: `((costo_asignado_dop >= (0)::numeric))`. | `numeric(10,2)` |  | No |  |
| `observaciones` | Observaciones en texto libre. | `text` |  | Sí |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `anulado_en` | Fecha y hora: anulado. | `timestamptz` |  | Sí |  |
| `anulado_por` | Anulado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `motivo_anulacion` | Motivo anulacion. | `text` |  | Sí |  |

## Académico universitario

Catálogo de universidades, carreras y pénsum; períodos, materias e inscripciones; historial y resultados por materia; carga de calificaciones, récord del liceo y asistencia a las materias.

### `universidad`

Catálogo de universidades donde estudian los becados, con su escala y reglamento.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `siglas` | Siglas. Único. | `text` |  | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `regimen` | Cómo parte el año cada universidad; las notas por período (fase 3) se agrupan según esto. Valores permitidos: `cuatrimestre`, `trimestre`, `semestre`. Por defecto: `'cuatrimestre'`. | `text` |  | No |  |
| `activa` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `puntos_por_letra` | Puntos por letra. | `jsonb` |  | No |  |
| `letra_minima_aprobar` | Letra minima aprobar. Por defecto: `'D'`. | `text` |  | No |  |
| `retirada_cuenta_en_divisor` | Si los créditos de una materia retirada (R) se suman al divisor del índice. En UCATECI se dedujo así del reporte de validación: 746 puntos / 209 créditos (206 + 3 de una R) = 3,569 → 3,56. Por defecto: `true`. | `boolean` |  | No |  |
| `redondeo_indice` | Redondeo índice. Valores permitidos: `truncar`, `redondear`. Por defecto: `'truncar'`. | `text` |  | No |  |
| `reglas_confirmadas` | Reglas confirmadas. Por defecto: `false`. | `boolean` |  | No |  |
| `logo_ruta` | Logo ruta. | `text` |  | Sí |  |
| `indice_maximo` | Índice máximo. Regla: `(((indice_maximo IS NULL) OR (indice_maximo > (0)::numeric)))`. | `numeric(3,2)` |  | Sí |  |
| `indice_minimo_periodo` | Índice mínimo período. Regla: `(((indice_minimo_periodo IS NULL) OR (indice_minimo_periodo >= (0)::numeric)))`. | `numeric(3,2)` |  | Sí |  |
| `indice_minimo_acumulado` | Índice mínimo acumulado. Regla: `(((indice_minimo_acumulado IS NULL) OR (indice_minimo_acumulado >= (0)::numeric)))`. | `numeric(3,2)` |  | Sí |  |
| `creditos_maximos_periodo` | Créditos maximos período. | `smallint` |  | Sí |  |
| `requisitos_graduacion` | Requisitos graduación. Regla: `(((requisitos_graduacion IS NULL) OR (length(requisitos_graduacion) <= 4000)))`. | `text` |  | Sí |  |
| `reglamento_resumen` | Reglamento resumen. Regla: `(((reglamento_resumen IS NULL) OR (length(reglamento_resumen) <= 8000)))`. | `text` |  | Sí |  |
| `reglamento_actualizado` | Reglamento actualizado. | `date` |  | Sí |  |

### `carrera`

Carreras ofrecidas por cada universidad.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `universidad_id` | Referencia a `universidad`. | `uuid` |  | No | `universidad(id)` |
| `nombre` | Nombre. | `text` |  | No |  |
| `activa` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (universidad_id, nombre).

### `pensum`

Planes de estudio (pénsum) de cada carrera.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `carrera_id` | Referencia a `carrera`. | `uuid` |  | No | `carrera(id)` |
| `version` | Versión. | `text` |  | No |  |
| `vigente` | Vigente. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (carrera_id, version).

### `pensum_materia`

Materias de cada pénsum, con su código, créditos y ubicación en el plan.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `pensum_id` | Referencia a `pensum`. | `uuid` |  | No | `pensum(id)` |
| `codigo` | Código. | `text` |  | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `creditos` | Créditos. Regla: `((creditos >= 0))`. Por defecto: `3`. | `smallint` |  | No |  |
| `periodo_sugerido` | Período del plan en que se recomienda cursarla (1 = primero). Regla: `(((periodo_sugerido IS NULL) OR (periodo_sugerido > 0)))`. | `smallint` |  | Sí |  |
| `prerrequisitos` | Códigos de otras materias del mismo pénsum; no es FK a propósito: el pénsum se carga por listas y un prerrequisito puede llegar antes que su fila. Por defecto: `'{}'`. | `text[]` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (pensum_id, codigo).

### `periodo`

Períodos académicos (cuatrimestres) en los que se organizan materias e inscripciones.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | '2026-I', '2026-II'. Único. | `text` |  | No |  |
| `fecha_inicio` | Fecha de inicio. | `date` |  | No |  |
| `fecha_fin` | Fecha de fin. | `date` |  | No |  |
| `estado` | Planificado, activo, completado. Por defecto: `'planificado'`. | `text` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `tipo` | Si el período es un semestre o un cuatrimestre. Va aquí y no en `materia` porque todas las materias de un período comparten su duración; en la materia, dos podrían decir cosas distintas del mismo período. Valores permitidos: `semestre`, `cuatrimestre`. Por defecto: `'cuatrimestre'`. | `text` |  | No |  |

### `materia`

Materias universitarias impartidas o seguidas en un período.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `codigo` | Código. | `text` |  | Sí |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | Sí | `periodo(id)` |
| `creditos` | Créditos. Regla: `((creditos >= 0))`. Por defecto: `3`. | `integer` |  | Sí |  |
| `profesor_nombre` | Profesor nombre. | `text` |  | Sí |  |
| `estado` | Activa, inactiva. Por defecto: `'activa'`. | `text` |  | No |  |
| `horario` | Horario. | `text` |  | Sí |  |
| `aula` | Aula. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `profesor_usuario_id` | Profesor como usuario del sistema. NULL si es externo o no está enlazado; el nombre visible sigue en materia.profesor_nombre. | `uuid` |  | Sí | `usuario(id)` |
| `portada_url` | Portada url. | `text` |  | Sí |  |
| `enlace_virtual` | Enlace virtual. | `text` |  | Sí |  |

### `inscripcion`

Inscripción de un estudiante en una materia de un período, con su nota.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `materia_id` | Referencia a `materia`. | `uuid` |  | No | `materia(id)` |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | No | `periodo(id)` |
| `estado` | Activa, retirada, aprobada, reprobada. Por defecto: `'activa'`. | `text` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `nota_final` | Nota final (0–100) registrada por el docente de la materia asignada. | `numeric(5,2)` |  | Sí |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (estudiante_id, materia_id, periodo_id).

### `historial_calificacion`

Historial de calificaciones del estudiante por materia y cuatrimestre (nota numérica, letra, índice y estado).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `cuatrimestre` | '2025-I'. | `text` |  | No |  |
| `materia` | Materia. | `text` |  | No |  |
| `nota_numerica` | Nota de numerica. Regla: `(((nota_numerica >= 0.00) AND (nota_numerica <= 100.00)))`. | `numeric(5,2)` |  | No |  |
| `nota_letra` | A, B, C, D, F. | `text` |  | No |  |
| `gpa` | Gpa. Regla: `(((gpa >= 0.00) AND (gpa <= 4.00)))`. | `numeric(3,2)` |  | No |  |
| `estado` | Aprobada, prueba_academica, reprobada. Por defecto: `'aprobada'`. | `text` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `resultado_materia`

Resultado de cada intento de una materia del pénsum por parte del estudiante; base del índice y de las alertas académicas.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `codigo` | Código de la materia del pénsum; en una electiva, el del cupo (ELE015). | `text` |  | No |  |
| `detalle` | Detalle. | `text` |  | Sí |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `creditos` | Créditos. Regla: `((creditos >= 0))`. | `smallint` |  | No |  |
| `anio` | Anio. Regla: `(((anio >= 2000) AND (anio <= 2100)))`. | `smallint` |  | No |  |
| `ronda` | Ronda. Regla: `(((ronda >= 1) AND (ronda <= 3)))`. | `smallint` |  | No |  |
| `letra` | A, B, C, D, F, P (seminario) o R (retirada), según la universidad. | `text` |  | No |  |
| `puntos` | Puntos. Regla: `(((puntos IS NULL) OR (puntos >= 0)))`. | `smallint` |  | Sí |  |
| `nota_numerica` | Nota de numerica. | `numeric(5,2)` |  | Sí |  |
| `fuente` | Fuente. Valores permitidos: `gradua`, `calificaciones`, `manual`, `carga`. | `text` |  | No |  |
| `archivo_id` | Referencia a `archivo_academico`. | `uuid` |  | Sí | `archivo_academico(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (estudiante_id, codigo, anio, ronda).

### `archivo_academico`

Archivos académicos (récord de notas, validación de asignaturas, pénsum oficial) guardados en el almacenamiento privado; aquí solo la ruta y el autor.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |
| `pensum_id` | Referencia a `pensum`. | `uuid` |  | Sí | `pensum(id)` |
| `tipo` | Tipo o clase del registro. Valores permitidos: `gradua`, `record_notas`, `pensum_pdf`, `reglamento_pdf`. | `text` |  | No |  |
| `ruta` | Ruta del archivo dentro de Supabase Storage. | `text` |  | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `tamano` | Tamano. Regla: `((tamano > 0))`. | `integer` |  | No |  |
| `subido_por` | Subido por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `leido_en` | Fecha y hora: leido. | `timestamptz` |  | Sí |  |
| `resumen` | Resumen. | `jsonb` |  | Sí |  |
| `mime` | Mime. Por defecto: `'application/pdf'`. | `text` |  | No |  |
| `record_liceo_id` | Referencia a `record_liceo`. | `uuid` |  | Sí | `record_liceo(id)` |
| `pendiente` | Pendiente. Por defecto: `false`. | `boolean` |  | No |  |
| `universidad_id` | Referencia a `universidad`. | `uuid` |  | Sí | `universidad(id)` |

### `carga_calificaciones`

Borrador de una carga de calificaciones de una universidad (leída por el sistema o la IA) pendiente de revisión humana.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `universidad_id` | Referencia a `universidad`. | `uuid` |  | No | `universidad(id)` |
| `anio` | Anio. Regla: `(((anio >= 2000) AND (anio <= 2100)))`. | `smallint` |  | No |  |
| `ronda` | Ronda. Regla: `(((ronda >= 1) AND (ronda <= 3)))`. | `smallint` |  | No |  |
| `medio` | Medio. Valores permitidos: `pdf`, `imagen`, `lista`. | `text` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `borrador`, `confirmada`, `descartada`. Por defecto: `'borrador'`. | `text` |  | No |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `confirmada_por` | Confirmada por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `confirmada_at` | Confirmada at. | `timestamptz` |  | Sí |  |
| `escritas` | Cuántas notas se escribieron al confirmar, para la bitácora y la pantalla. | `integer` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `carga_calificaciones_fila`

Filas leídas en una carga de calificaciones, emparejadas con estudiante y materia antes de confirmarse.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `carga_id` | Referencia a `carga_calificaciones`. | `uuid` |  | No | `carga_calificaciones(id)` |
| `orden` | Posición para ordenar la presentación. | `integer` |  | No |  |
| `matricula` | Lo que se leyó, tal cual. | `text` |  | Sí |  |
| `nombre_leido` | Nombre de leido. | `text` |  | Sí |  |
| `codigo_leido` | Código de leido. | `text` |  | Sí |  |
| `materia_leida` | Materia leida. | `text` |  | Sí |  |
| `letra` | Letra. | `text` |  | Sí |  |
| `nota` | Nota. Regla: `(((nota IS NULL) OR ((nota >= (0)::numeric) AND (nota <= (100)::numeric))))`. | `numeric(5,2)` |  | Sí |  |
| `confianza` | Confianza. Regla: `(((confianza IS NULL) OR ((confianza >= 0) AND (confianza <= 100))))`. | `smallint` |  | Sí |  |
| `estudiante_id` | Lo que el programa resolvió. `estudiante_id` NULL = sin emparejar (se elige a mano). | `uuid` |  | Sí | `estudiante(id)` |
| `codigo` | Código. | `text` |  | Sí |  |
| `emparejado_por` | Cómo se emparejó al estudiante: por matrícula, por nombre único o a mano. | `text` |  | Sí |  |
| `problemas` | Problemas. Por defecto: `'{}'`. | `text[]` |  | No |  |

Combinaciones únicas: (carga_id, orden).

### `record_liceo`

Récord de notas del liceo (secundaria) del estudiante.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. Único. | `uuid` |  | No | `estudiante(id)` |
| `borrador` | Lo que se leyó o se escribió y aún no se confirmó. NULL = no hay borrador. | `jsonb` |  | Sí |  |
| `confirmado_por` | Confirmado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `confirmado_at` | Confirmado at. | `timestamptz` |  | Sí |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `record_liceo_grado`

Grados del récord del liceo.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `record_id` | Referencia a `record_liceo`. | `uuid` |  | No | `record_liceo(id)` |
| `grado` | Grado. Regla: `(((grado >= 1) AND (grado <= 6)))`. | `smallint` |  | No |  |
| `anio_inicio` | Anio inicio. Regla: `(((anio_inicio >= 1990) AND (anio_inicio <= 2100)))`. | `smallint` |  | No |  |
| `anio_fin` | Anio fin. | `smallint` |  | No |  |
| `centro` | Centro. Regla: `((length(btrim(centro)) > 0))`. | `text` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `record_liceo_nota`

Notas por asignatura de cada grado del récord del liceo.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `grado_id` | Referencia a `record_liceo_grado`. | `uuid` |  | No | `record_liceo_grado(id)` |
| `orden` | Posición para ordenar la presentación. Regla: `((orden > 0))`. | `smallint` |  | No |  |
| `materia` | Materia. Regla: `((length(btrim(materia)) > 0))`. | `text` |  | No |  |
| `es_modulo` | Indica si es modulo. Por defecto: `false`. | `boolean` |  | No |  |
| `nota` | Nota. Regla: `(((nota >= (0)::numeric) AND (nota <= (100)::numeric)))`. | `numeric(5,2)` |  | No |  |

Combinaciones únicas: (grado_id, orden).

### `sesion_materia`

Fechas de clase de una materia asignada a docente en un período. Ahí el profesor pasa lista. Fechas de clase de una materia en un período, donde el docente registra la asistencia.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `materia_id` | Referencia a `materia`. | `uuid` |  | No | `materia(id)` |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | No | `periodo(id)` |
| `fecha` | Fecha. | `date` |  | No |  |
| `hora_inicio` | Hora de inicio. | `time` |  | Sí |  |
| `hora_fin` | Hora de fin. | `time` |  | Sí |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (materia_id, periodo_id, fecha).

### `asistencia_materia`

Presente o ausente de una inscripción universitaria en una sesión de materia. Asistencia de una inscripción universitaria en una sesión de materia.

Llave primaria compuesta: (`sesion_id`, `inscripcion_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `sesion_id` | Referencia a `sesion_materia`. | `uuid` | Sí | No | `sesion_materia(id)` |
| `inscripcion_id` | Referencia a `inscripcion`. | `uuid` | Sí | No | `inscripcion(id)` |
| `presente` | Presente. | `boolean` |  | No |  |
| `marcado_por` | Marcado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `marcado_en` | Fecha y hora: marcado. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `tarde` | Llegó tarde. Implica presente = true; la marca de ausente nunca es tarde. Por defecto: `false`. | `boolean` |  | No |  |

### `academia`

Programas extracurriculares de la Fundación (liderazgo, habilidades).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `tipo` | Liderazgo, habilidades, otro. Por defecto: `'liderazgo'`. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `facilitador` | Facilitador. | `text` |  | Sí |  |
| `estado` | Activa, inactiva, planificada. Por defecto: `'activa'`. | `text` |  | No |  |
| `participantes` | Participantes. Regla: `((participantes >= 0))`. Por defecto: `0`. | `integer` |  | Sí |  |
| `fecha_inicio` | Fecha de inicio. | `date` |  | Sí |  |
| `fecha_fin` | Fecha de fin. | `date` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |

### `material`

Materiales educativos de cada academia.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `titulo` | Título. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `academia_id` | Referencia a `academia`. | `uuid` |  | No | `academia(id)` |
| `tipo` | Documento, video, presentacion, enlace, otro. Por defecto: `'documento'`. | `text` |  | No |  |
| `documento_id` | Referencia a `documento`. | `uuid` |  | Sí | `documento(id)` |
| `enlace_url` | Para materiales tipo 'enlace'. | `text` |  | Sí |  |
| `autor` | Autor. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |

## Global Effect 360 y aula virtual

Programa formativo propio de la Fundación (Global Effect 360) y aula virtual: materias, prematrícula, sesiones, asistencia, tareas, entregas, exámenes y plantillas.

### `materia_360`

Catálogo de Global Effect 360: materias de la Fundación, todas obligatorias. El estudiante cursa una por tanda, dos por cuatrimestre. Catálogo de materias del programa Global Effect 360.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `codigo` | Código. Único. | `text` |  | Sí |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `creditos` | Créditos. Regla: `((creditos >= 0))`. Por defecto: `0`. | `integer` |  | No |  |
| `horas` | Horas. Regla: `(((horas IS NULL) OR (horas > 0)))`. | `integer` |  | Sí |  |
| `activa` | Una materia retirada del programa deja de ofrecerse, pero no se borra: las inscripciones pasadas siguen apuntando a ella. Por defecto: `true`. | `boolean` |  | No |  |
| `orden` | Posición para ordenar la presentación. Por defecto: `0`. | `integer` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `docente_id` | Quién da esta clase. El CATÁLOGO de 360 lo administran admin y super admin y eso no cambia: esta columna solo permite que el profesor vea sus clases, sus inscritos y sus tareas desde su portal. | `uuid` |  | Sí | `usuario(id)` |
| `horario` | Horario. | `text` |  | Sí |  |
| `aula` | Aula. | `text` |  | Sí |  |
| `cupo_maximo` | Cupo máximo. Regla: `((cupo_maximo > 0))`. Por defecto: `30`. | `integer` |  | Sí |  |
| `portada_url` | Portada url. | `text` |  | Sí |  |
| `enlace_virtual` | Enlace virtual. | `text` |  | Sí |  |

### `inscripcion_360`

Qué materias de 360 lleva cada becado y en qué estado. `aprobada` es lo que cuenta como "materia dada". Materias de Global Effect 360 que lleva cada estudiante, con su estado y nota final.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `materia_id` | Referencia a `materia_360`. | `uuid` |  | No | `materia_360(id)` |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | No | `periodo(id)` |
| `estado` | Prematriculada → la eligió en la ventana cursando → el período empezó aprobada → cuenta como "materia dada" reprobada → la dio y no la pasó; sigue faltándole retirada → se dio de baja. Valores permitidos: `prematriculada`, `cursando`, `aprobada`, `reprobada`, `retirada`. Por defecto: `'prematriculada'`. | `text` |  | No |  |
| `nota` | Nota. Regla: `(((nota IS NULL) OR ((nota >= (0)::numeric) AND (nota <= (100)::numeric))))`. | `numeric(5,2)` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `ronda` | Tanda del cuatrimestre: 1 (primeros dos meses) o 2 (últimos dos). Una materia por tanda y estudiante. Regla: `((ronda = ANY (ARRAY[1, 2])))`. Por defecto: `1`. | `integer` |  | No |  |
| `decidida_por` | Decidida por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `decidida_en` | Fecha y hora: decidida. | `timestamptz` |  | Sí |  |

Combinaciones únicas: (estudiante_id, materia_id, periodo_id).

### `ventana_prematricula`

Cuándo se puede prematricular, con hora. Lo configura administración y el anuncio sale en los portales y en la cabecera. Ventanas de tiempo en que se permite la prematrícula de Global Effect 360 en un período.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | No | `periodo(id)` |
| `abre` | Abre. | `timestamptz` |  | No |  |
| `cierra` | Cierra. | `timestamptz` |  | No |  |
| `mensaje` | Nota opcional para el anuncio, por si hay algo que aclarar. | `text` |  | Sí |  |
| `activa` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `ronda` | Tanda que abre la ventana: 1 o 2. Cada cuatrimestre tiene las dos. Regla: `((ronda = ANY (ARRAY[1, 2])))`. Por defecto: `1`. | `integer` |  | No |  |

### `sesion_360`

Fechas de clase de una materia de 360 en un período, programadas por administración. Ahí el profesor marca asistencia. Fechas de clase programadas de una materia de Global Effect 360 en un período.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `materia_360_id` | Referencia a `materia_360`. | `uuid` |  | No | `materia_360(id)` |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | No | `periodo(id)` |
| `fecha` | Fecha. | `date` |  | No |  |
| `hora_inicio` | Hora de inicio. | `time` |  | Sí |  |
| `hora_fin` | Hora de fin. | `time` |  | Sí |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (materia_360_id, periodo_id, fecha).

### `asistencia_360`

Presente o ausente de una inscripción en una sesión. Una sesión sin fila para un inscrito es "sin marcar", distinto de ausente. Asistencia de una inscripción de Global Effect 360 en una sesión.

Llave primaria compuesta: (`sesion_id`, `inscripcion_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `sesion_id` | Referencia a `sesion_360`. | `uuid` | Sí | No | `sesion_360(id)` |
| `inscripcion_id` | Referencia a `inscripcion_360`. | `uuid` | Sí | No | `inscripcion_360(id)` |
| `presente` | Presente. | `boolean` |  | No |  |
| `marcado_por` | Marcado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `marcado_en` | Fecha y hora: marcado. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `tarde` | Llegó tarde. Implica presente = true; la marca de ausente nunca es tarde. Por defecto: `false`. | `boolean` |  | No |  |

### `asignacion`

Elemento del aula virtual publicado por el docente (tarea, material, anuncio o examen) en una materia o materia 360.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `materia_id` | Referencia a `materia`. | `uuid` |  | Sí | `materia(id)` |
| `titulo` | Título. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `tipo` | Tipo o clase del registro. Valores del tipo enumerado `tipo_asignacion`: `tarea`, `examen`, `material`, `anuncio`. Por defecto: `'tarea'`. | `tipo_asignacion` |  | No |  |
| `archivo_url` | URL o path en storage. | `text` |  | Sí |  |
| `fecha_publicacion` | Fecha de publicación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `fecha_vencimiento` | Nulo si es material o anuncio sin fecha. | `timestamptz` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `materia_360_id` | Referencia a `materia_360`. | `uuid` |  | Sí | `materia_360(id)` |
| `creada_por_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `limite_mb` | Limite mb. Regla: `(((limite_mb > 0) AND (limite_mb <= 100)))`. Por defecto: `10`. | `integer` |  | No |  |
| `formatos_permitidos` | Formatos permitidos. | `text[]` |  | No |  |
| `puntaje_maximo` | Puntaje máximo. Regla: `((puntaje_maximo > (0)::numeric))`. Por defecto: `100.00`. | `numeric(6,2)` |  | No |  |
| `permite_entregas_tardias` | Indica si permite entregas tardias. Por defecto: `true`. | `boolean` |  | No |  |
| `instrucciones_entrega` | Instrucciones entrega. | `text` |  | Sí |  |
| `periodo_id` | Referencia a `periodo`. | `uuid` |  | Sí | `periodo(id)` |
| `peso` | Peso. Regla: `((peso > (0)::numeric))`. Por defecto: `1`. | `numeric(5,2)` |  | No |  |
| `modo_entrega` | Modo entrega. Valores permitidos: `texto`, `archivo`, `ambos`. Por defecto: `'ambos'`. | `text` |  | No |  |

### `entrega_estudiante`

Entrega de un estudiante a una asignación del aula virtual (archivo o texto), con su calificación.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `asignacion_id` | Referencia a `asignacion`. | `uuid` |  | No | `asignacion(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores del tipo enumerado `estado_entrega`: `pendiente`, `entregado`, `calificado`, `tarde`. Por defecto: `'pendiente'`. | `estado_entrega` |  | No |  |
| `archivo_url` | Archivo url. | `text` |  | Sí |  |
| `fecha_entrega` | Fecha de entrega. | `timestamptz` |  | Sí |  |
| `calificacion` | Calificación. Regla: `(((calificacion >= 0.00) AND (calificacion <= 1000.00)))`. | `numeric(6,2)` |  | Sí |  |
| `comentario_profesor` | Comentario profesor. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `revisada_por_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `revisada_en` | Fecha y hora: revisada. | `timestamptz` |  | Sí |  |
| `archivo_nombre` | Archivo nombre. | `text` |  | Sí |  |
| `archivo_tamano_mb` | Archivo tamano mb. | `numeric(5,2)` |  | Sí |  |
| `archivo_formato` | Archivo formato. | `text` |  | Sí |  |
| `comentario_estudiante` | Comentario estudiante. | `text` |  | Sí |  |
| `texto_respuesta` | Texto respuesta. Regla: `(((texto_respuesta IS NULL) OR (length(texto_respuesta) <= 20000)))`. | `text` |  | Sí |  |

Combinaciones únicas: (asignacion_id, estudiante_id).

### `examen_config`

Configuración de un examen (apertura, duración, intentos, navegación, presentación y revisión).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `asignacion_id` | Referencia a `asignacion`. | `uuid` | Sí | No | `asignacion(id)` |
| `abre_en` | Fecha y hora: abre. | `timestamptz` |  | Sí |  |
| `duracion_min` | Duración min. Regla: `(((duracion_min IS NULL) OR ((duracion_min >= 1) AND (duracion_min <= 600))))`. | `integer` |  | Sí |  |
| `intentos_max` | Intentos max. Regla: `(((intentos_max >= 1) AND (intentos_max <= 10)))`. Por defecto: `1`. | `integer` |  | No |  |
| `cuenta_intento` | Cuenta intento. Valores permitidos: `mejor`, `ultimo`. Por defecto: `'mejor'`. | `text` |  | No |  |
| `navegacion` | Navegacion. Valores permitidos: `libre`, `secuencial`. Por defecto: `'libre'`. | `text` |  | No |  |
| `revision` | Revisión. Valores permitidos: `nunca`, `al_entregar`, `al_cerrar`. Por defecto: `'al_entregar'`. | `text` |  | No |  |
| `mostrar_respuestas` | Mostrar respuestas. Por defecto: `true`. | `boolean` |  | No |  |
| `mostrar_nota` | Mostrar nota. Por defecto: `true`. | `boolean` |  | No |  |
| `barajar_preguntas` | Barajar preguntas. Por defecto: `false`. | `boolean` |  | No |  |
| `barajar_opciones` | Barajar opciones. Por defecto: `false`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `presentacion` | Una, varias o todas las preguntas por pantalla. Por defecto: `'una'`. | `text` |  | No |  |
| `por_pagina` | Preguntas por pantalla (2 a 20) cuando la presentación es «varias». | `integer` |  | Sí |  |

### `examen_pregunta`

Preguntas de un examen; la clave de respuesta se guarda separada de lo que ve el estudiante.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `asignacion_id` | Referencia a `asignacion`. | `uuid` |  | No | `asignacion(id)` |
| `orden` | Posición para ordenar la presentación. Por defecto: `0`. | `integer` |  | No |  |
| `tipo` | Tipo o clase del registro. Valores permitidos: `verdadero_falso`, `seleccion_unica`, `seleccion_multiple`, `respuesta_escrita`, `completar`, `llenar_frase`, `ejercicio`, `archivo`. | `text` |  | No |  |
| `enunciado` | Enunciado. Regla: `(((length(enunciado) >= 1) AND (length(enunciado) <= 5000)))`. | `text` |  | No |  |
| `puntos` | Puntos. Regla: `(((puntos > (0)::numeric) AND (puntos <= (1000)::numeric)))`. Por defecto: `1`. | `numeric(6,2)` |  | No |  |
| `datos` | Datos estructurados en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `clave` | Clave única de identificación. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `explicacion` | Explicacion. Regla: `(((explicacion IS NULL) OR (length(explicacion) <= 2000)))`. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `examen_intento`

Cada intento de un estudiante en un examen, con su vencimiento y puntuación.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `asignacion_id` | Referencia a `asignacion`. | `uuid` |  | No | `asignacion(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `numero` | Número. Regla: `((numero >= 1))`. | `integer` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `en_curso`, `entregado`, `calificado`. Por defecto: `'en_curso'`. | `text` |  | No |  |
| `orden_preguntas` | Orden preguntas. Por defecto: `'{}'`. | `uuid[]` |  | No |  |
| `iniciado_en` | Fecha y hora: iniciado. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `vence_en` | Fecha y hora: vence. | `timestamptz` |  | Sí |  |
| `entregado_en` | Fecha y hora: entregado. | `timestamptz` |  | Sí |  |
| `puntos` | Puntos. | `numeric(8,2)` |  | Sí |  |
| `puntos_posibles` | Puntos posibles. | `numeric(8,2)` |  | Sí |  |
| `pendientes` | Pendientes. Por defecto: `0`. | `integer` |  | No |  |

Combinaciones únicas: (asignacion_id, estudiante_id, numero).

### `examen_respuesta`

Respuesta del estudiante a cada pregunta de un intento y su puntuación.

Llave primaria compuesta: (`intento_id`, `pregunta_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `intento_id` | Referencia a `examen_intento`. | `uuid` | Sí | No | `examen_intento(id)` |
| `pregunta_id` | Referencia a `examen_pregunta`. | `uuid` | Sí | No | `examen_pregunta(id)` |
| `respuesta` | Respuesta. | `jsonb` |  | Sí |  |
| `archivo_url` | Archivo url. | `text` |  | Sí |  |
| `archivo_nombre` | Archivo nombre. | `text` |  | Sí |  |
| `puntos` | Puntos. | `numeric(6,2)` |  | Sí |  |
| `correcta` | Correcta. | `boolean` |  | Sí |  |
| `comentario` | Comentario en texto libre. Regla: `(((comentario IS NULL) OR (length(comentario) <= 2000)))`. | `text` |  | Sí |  |
| `revisada_por_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `examen_plantilla`

Plantilla reutilizable de examen (copia de preguntas y ajustes) guardada por un docente.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `titulo` | Título. Regla: `(((length(titulo) >= 1) AND (length(titulo) <= 160)))`. | `text` |  | No |  |
| `config` | Duracion_min, intentos_max, cuenta_intento, navegacion, presentacion, revision, mostrar_*, barajar_*. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `preguntas` | [{ tipo, enunciado, puntos, datos, clave, explicacion }] en orden. | `jsonb` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `examen_origen`

Relación entre un examen y la plantilla de la que se creó.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `asignacion_id` | Referencia a `asignacion`. | `uuid` | Sí | No | `asignacion(id)` |
| `plantilla_id` | Referencia a `examen_plantilla`. | `uuid` |  | Sí | `examen_plantilla(id)` |
| `config` | Config. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `tarea_plantilla`

Plantilla reutilizable de tarea del aula virtual guardada por un docente.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `titulo` | Título. Regla: `(((length(titulo) >= 1) AND (length(titulo) <= 160)))`. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `puntaje_maximo` | Puntaje máximo. Regla: `(((puntaje_maximo > (0)::numeric) AND (puntaje_maximo <= (1000)::numeric)))`. Por defecto: `100`. | `numeric(7,2)` |  | No |  |
| `modo_entrega` | Modo entrega. Valores permitidos: `texto`, `archivo`, `ambos`. Por defecto: `'ambos'`. | `text` |  | No |  |
| `formatos` | Formatos. Por defecto: `'{}'`. | `text[]` |  | No |  |
| `archivo_ruta` | Archivo ruta. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

## Habitudes

Programa Habitudes en liceos públicos: liceos, profesores y estudiantes asignados, horario de clases, períodos sin clases, recursos compartidos y evidencias de las visitas.

### `habitudes_liceo`

Liceos públicos atendidos por el programa Habitudes, con su ubicación.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `codigo` | Código. Único. | `text` |  | Sí |  |
| `distrito_educativo` | Distrito educativo. Por defecto: `'Distrito 06-04 La Vega Oeste'`. | `text` |  | No |  |
| `director_nombre` | Director nombre. | `text` |  | Sí |  |
| `telefono` | Número de teléfono. | `text` |  | Sí |  |
| `direccion` | Dirección. | `text` |  | Sí |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `municipio` | Municipio. Por defecto: `'Concepción de La Vega'`. | `text` |  | No |  |
| `distrito_municipal` | Distrito municipal. | `text` |  | Sí |  |
| `sector` | Sector o barrio. | `text` |  | Sí |  |
| `calle` | Calle. | `text` |  | Sí |  |
| `latitud` | Latitud geográfica. | `numeric(10,7)` |  | Sí |  |
| `longitud` | Longitud geográfica. | `numeric(10,7)` |  | Sí |  |

### `habitudes_liceo_profesor`

Profesores de Habitudes asignados a cada liceo.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `liceo_id` | Referencia a `habitudes_liceo`. | `uuid` |  | No | `habitudes_liceo(id)` |
| `profesor_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `tanda` | Tanda. Valores permitidos: `matutina`, `vespertina`, `nocturna`, `jornada_extendida`. Por defecto: `'matutina'`. | `text` |  | No |  |
| `materia_taller` | Materia taller. Por defecto: `'Liderazgo Habitudes'`. | `text` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `asignado_en` | Fecha y hora: asignado. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `asignado_por` | Asignado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |

Combinaciones únicas: (liceo_id, profesor_id, tanda).

### `habitudes_liceo_estudiante`

Estudiantes reclutados o vinculados en cada liceo.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `liceo_id` | Referencia a `habitudes_liceo`. | `uuid` |  | No | `habitudes_liceo(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `grado` | Grado. Por defecto: `'5to Secundaria'`. | `text` |  | Sí |  |
| `seccion` | Sección. Por defecto: `'A'`. | `text` |  | Sí |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `registrado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `registrado_por` | Registrado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |

Combinaciones únicas: (liceo_id, estudiante_id).

### `habitudes_horario`

Horario de clases de Habitudes en cada liceo.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `profesor_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `liceo_id` | Referencia a `habitudes_liceo`. | `uuid` |  | No | `habitudes_liceo(id)` |
| `dia_semana` | Día semana. Regla: `(((dia_semana >= 1) AND (dia_semana <= 7)))`. | `smallint` |  | No |  |
| `hora_inicio` | Hora de inicio. | `time` |  | No |  |
| `hora_fin` | Hora de fin. | `time` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `habitudes_periodo_sin_clases`

Períodos sin clases (vacaciones, feriados) que suspenden el horario de Habitudes.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `profesor_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `desde` | Desde. | `date` |  | No |  |
| `hasta` | Hasta. | `date` |  | No |  |
| `motivo` | Motivo o justificación. | `text` |  | Sí |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `habitudes_recurso`

Repositorio de recursos (presentaciones y materiales) compartido por los profesores de Habitudes.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `titulo` | Título. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `categoria` | Categoría. Valores permitidos: `diapositiva`, `guia_facilitador`, `infografia_didactica`, `dinamica_taller`, `evaluacion`. | `text` |  | No |  |
| `formato` | Formato. | `text` |  | No |  |
| `archivo_url` | Archivo url. | `text` |  | No |  |
| `archivo_nombre` | Archivo nombre. | `text` |  | No |  |
| `tamano_mb` | Tamano mb. Por defecto: `0.00`. | `numeric(6,2)` |  | No |  |
| `subido_por_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `descargas_conteo` | Descargas conteo. Por defecto: `0`. | `integer` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `portada_ruta` | Portada ruta. | `text` |  | Sí |  |
| `vistazo` | Vistazo. | `jsonb` |  | Sí |  |

### `habitudes_visita_evidencia`

Evidencias fotográficas de las visitas y clases en los liceos, con su auditoría.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `liceo_id` | Referencia a `habitudes_liceo`. | `uuid` |  | No | `habitudes_liceo(id)` |
| `facilitador_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `fecha_visita` | Fecha de visita. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `tema_impartido` | Tema impartido. | `text` |  | No |  |
| `tanda` | Tanda. Valores permitidos: `matutina`, `vespertina`, `nocturna`, `jornada_extendida`. Por defecto: `'matutina'`. | `text` |  | No |  |
| `estudiantes_impactados` | Estudiantes impactados. Por defecto: `0`. | `integer` |  | No |  |
| `observaciones` | Observaciones en texto libre. | `text` |  | Sí |  |
| `fotos_urls` | Fotos urls. Por defecto: `ARRAY[]`. | `text[]` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `borrador`, `completada`, `auditada`. Por defecto: `'completada'`. | `text` |  | No |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `latitud` | Latitud geográfica. | `numeric(10,7)` |  | Sí |  |
| `longitud` | Longitud geográfica. | `numeric(10,7)` |  | Sí |  |
| `horario_id` | Referencia a `habitudes_horario`. | `uuid` |  | Sí | `habitudes_horario(id)` |
| `hora_registro` | Hora de registro. | `timestamptz` |  | Sí |  |
| `distancia_m` | Distancia m. | `integer` |  | Sí |  |
| `en_liceo` | En liceo. | `boolean` |  | Sí |  |

## Patrocinio

Patrocinadores, asignación de becas a estudiantes y cartas mensuales de los becados a sus patrocinadores.

### `patrocinador`

Personas u organizaciones que patrocinan becas; su aporte entra a la Fundación.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `tipo` | Tipo o clase del registro. Valores del tipo enumerado `tipo_patrocinador`: `empresa`, `persona`, `iglesia`, `ong`, `otro`. Por defecto: `'persona'`. | `tipo_patrocinador` |  | No |  |
| `email` | Correo electrónico. | `citext` |  | Sí |  |
| `telefono` | Número de teléfono. | `text` |  | Sí |  |
| `pais` | País. | `text` |  | Sí |  |
| `estado` | Activo, inactivo. Por defecto: `'activo'`. | `text` |  | No |  |
| `monto_mensual` | USD. Regla: `((monto_mensual >= 0.00))`. Por defecto: `0.00`. | `numeric(10,2)` |  | Sí |  |
| `notas` | Notas en texto libre. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `idioma` | Idioma al que se traducen las cartas de sus becados. Valores permitidos: `es`, `en`. Por defecto: `'en'`. | `text` |  | No |  |

### `asignacion_beca`

Asignación de un patrocinador a un estudiante (beca patrocinada).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `patrocinador_id` | Referencia a `patrocinador`. | `uuid` |  | No | `patrocinador(id)` |
| `monto` | Monto. Regla: `((monto >= 0.00))`. | `numeric(10,2)` |  | No |  |
| `fecha_inicio` | Fecha de inicio. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `fecha_fin` | Fecha de fin. | `date` |  | Sí |  |
| `estado` | Activo, finalizado. Por defecto: `'activo'`. | `text` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `correo_patrocinador`

Cartas mensuales de los becados a sus patrocinadores: recepción, revisión por el agente, decisión y envío.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `message_id` | Los proveedores reintentan. Único. | `text` |  | No |  |
| `remitente` | Remitente. | `citext` |  | No |  |
| `asunto` | Asunto. | `text` |  | Sí |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |
| `asignacion_id` | Foto de la asignación al recibir: una reasignación posterior no reescribe a quién iba dirigida cada carta. | `uuid` |  | Sí | `asignacion_beca(id)` |
| `patrocinador_id` | Referencia a `patrocinador`. | `uuid` |  | Sí | `patrocinador(id)` |
| `mes` | Mes al que corresponde (AAAA-MM). | `text` |  | No |  |
| `a_tiempo` | A tiempo. | `boolean` |  | No |  |
| `recibido_en` | Fecha y hora: recibido. | `timestamptz` |  | No |  |
| `texto_original` | Texto original. | `text` |  | No |  |
| `traduccion` | Traduccion. | `text` |  | Sí |  |
| `veredicto` | Veredicto. Valores permitidos: `limpio`, `revisar`. | `text` |  | Sí |  |
| `motivos` | Motivos. Por defecto: `'{}'`. | `text[]` |  | No |  |
| `autenticacion` | Autenticacion. Valores permitidos: `pass`, `fail`, `desconocida`. Por defecto: `'desconocida'`. | `text` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `sin_identificar`, `sin_patrocinador`, `retenido`, `reenviado`, `rechazado`, `duplicado`. | `text` |  | No |  |
| `revisado_por` | Revisado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `revisado_en` | Fecha y hora: revisado. | `timestamptz` |  | Sí |  |
| `correo_cola_id` | Referencia a `correo_cola`. | `uuid` |  | Sí | `correo_cola(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `buzon_destino` | Buzon destino. | `text` |  | Sí |  |
| `patrocinador_correo` | Patrocinador correo. | `text` |  | Sí |  |
| `resend_email_id` | Resend email id. | `text` |  | Sí |  |
| `estado_entrega` | Estado de entrega. Valores permitidos: `enviado`, `entregado`, `rebotado`. | `text` |  | Sí |  |
| `entrega_detalle` | Entrega detalle. | `text` |  | Sí |  |
| `entrega_en` | Fecha y hora: entrega. | `timestamptz` |  | Sí |  |

## Solicitudes, rendiciones y enlace con contabilidad

Trámites con flujo de aprobación (compras, materiales, pasajes, constancias), sus pasos y adjuntos, y la rendición de gastos del personal, que enlaza con el esquema `contabilidad`.

### `solicitud`

Solicitudes y trámites con flujo de aprobación (compras, materiales, pasajes, constancias, entre otros).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `folio` | Número legible para nombrarla por teléfono o en un papel. El UUID sigue siendo la clave; el folio es solo para personas. Único. | `bigint` |  | No |  |
| `tipo` | Tipo o clase del registro. Valores permitidos: `constancia`, `carta`, `cita_administracion`, `permiso`, `otro`, `alta_expediente`, `beca`, `gasto`, `compra`, `MATERIALES`, `PASAJE`, `OTRO`. | `text` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `solicitado`, `enviada`, `en_revision`, `pendiente_direccion`, `aprobada`, `aceptada`, `pagada`, `entregado`, `rechazada`, `completada`, `cancelada`. Por defecto: `'enviada'`. | `text` |  | No |  |
| `titulo` | Título. Regla: `(((length(titulo) >= 1) AND (length(titulo) <= 160)))`. | `text` |  | No |  |
| `detalle` | Detalle. Regla: `(((detalle IS NULL) OR (length(detalle) <= 2000)))`. | `text` |  | Sí |  |
| `solicitante_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |
| `monto` | Monto. Regla: `(((monto IS NULL) OR (monto > (0)::numeric)))`. | `numeric(12,2)` |  | Sí |  |
| `fecha_requerida` | Fecha de requerida. | `date` |  | Sí |  |
| `hora_preferida` | Hora de preferida. | `text` |  | Sí |  |
| `requiere_direccion` | Indica si requiere dirección. Por defecto: `false`. | `boolean` |  | No |  |
| `responsable_id` | Quién la tomó. Se llena al pasar a revisión. | `uuid` |  | Sí | `usuario(id)` |
| `respuesta` | Lo último que se le dijo al solicitante: la hora confirmada, el motivo del rechazo, dónde recoger la constancia. Regla: `(((respuesta IS NULL) OR (length(respuesta) <= 2000)))`. | `text` |  | Sí |  |
| `resuelta_en` | Fecha y hora: resuelta. | `timestamptz` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `moneda` | Moneda. Valores permitidos: `DOP`, `USD`. Por defecto: `'USD'`. | `text` |  | No |  |
| `tipo_material_id` | Referencia a `tipo_material`. | `uuid` |  | Sí | `tipo_material(id)` |
| `proveedor_id` | Referencia a `contabilidad.proveedor`. | `uuid` |  | Sí | `contabilidad.proveedor(id)` |
| `lugar_pasaje_id` | Referencia a `lugar_pasaje`. | `uuid` |  | Sí | `lugar_pasaje(id)` |
| `lugar_pasaje_otro` | Lugar pasaje otro. Por defecto: `false`. | `boolean` |  | No |  |
| `motivo_pasaje` | Motivo pasaje. Regla: `(((motivo_pasaje IS NULL) OR (length(motivo_pasaje) <= 300)))`. | `text` |  | Sí |  |
| `periodo_pasaje` | Período pasaje. Valores permitidos: `hoy`, `semana`, `personalizado`. | `text` |  | Sí |  |
| `dias_pasaje` | Días pasaje. | `jsonb` |  | Sí |  |
| `proposito_otro` | Propósito otro. Regla: `(((proposito_otro IS NULL) OR (length(proposito_otro) <= 300)))`. | `text` |  | Sí |  |
| `proveedor_nombre` | Proveedor nombre. Regla: `(((proveedor_nombre IS NULL) OR (length(proveedor_nombre) <= 160)))`. | `text` |  | Sí |  |
| `proveedor_rnc` | Proveedor rnc. | `text` |  | Sí |  |
| `monto_entregado` | Monto de entregado. Regla: `(((monto_entregado IS NULL) OR (monto_entregado > (0)::numeric)))`. | `numeric(12,2)` |  | Sí |  |
| `entregado_por` | Entregado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `entregado_en` | Fecha y hora: entregado. | `timestamptz` |  | Sí |  |
| `en_historial_pasaje` | En historial pasaje. Por defecto: `false`. | `boolean` |  | No |  |
| `fondo_pasaje_id` | Referencia a `contabilidad.fondo_pasaje`. | `uuid` |  | Sí | `contabilidad.fondo_pasaje(id)` |
| `desglose_entrega` | Desglose entrega. | `jsonb` |  | Sí |  |

### `solicitud_paso`

Pasos del historial de una solicitud: quién revisó, aprobó o rechazó y con qué comentario.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `solicitud_id` | Referencia a `solicitud`. | `uuid` |  | No | `solicitud(id)` |
| `estado_anterior` | NULL en el primer paso: la solicitud no venía de ningún estado. | `text` |  | Sí |  |
| `estado_nuevo` | Estado de nuevo. | `text` |  | No |  |
| `comentario` | Comentario en texto libre. Regla: `(((comentario IS NULL) OR (length(comentario) <= 2000)))`. | `text` |  | Sí |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `solicitud_adjunto`

Archivos adjuntos a una solicitud (cotizaciones, comprobantes).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `solicitud_id` | Referencia a `solicitud`. Único. | `uuid` |  | No | `solicitud(id)` |
| `ruta` | Clave dentro del bucket `documentos`. La compone el servidor con ids; nunca contiene el nombre que eligió quien subió el archivo. Regla: `(((length(ruta) >= 1) AND (length(ruta) <= 300)))`. Único. | `text` |  | No |  |
| `nombre` | Nombre. Regla: `(((length(nombre) >= 1) AND (length(nombre) <= 200)))`. | `text` |  | No |  |
| `formato` | Formato. Valores permitidos: `pdf`, `png`, `jpg`, `docx`. | `text` |  | No |  |
| `tamano_bytes` | Tope de 10 MB, el mismo de las entregas del aula. Regla: `(((tamano_bytes > 0) AND (tamano_bytes <= 10485760)))`. | `integer` |  | No |  |
| `subido_por` | Subido por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `lugar_pasaje`

Catálogo de lugares con tarifa de pasaje para las solicitudes de pasaje.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `monto` | Monto. Regla: `((monto > (0)::numeric))`. | `numeric(12,2)` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `multiplicar_por_dias` | Si es TRUE, el período Personalizado multiplica el monto por la cantidad de días seleccionados; si es FALSE, aplica el monto base una sola vez. Por defecto: `true`. | `boolean` |  | No |  |

### `tipo_material`

Catálogo de tipos de material para las solicitudes de materiales.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `rendicion_gasto`

Rendición de gastos del personal (con factura y extracción asistida), enlazada a caja, factura de proveedor y solicitud.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `codigo` | Código. Único. | `text` |  | No |  |
| `empleado_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `programa_id` | Referencia a `proyecto`. | `uuid` |  | Sí | `proyecto(id)` |
| `proveedor_nombre` | Proveedor nombre. | `text` |  | No |  |
| `proveedor_rnc` | Proveedor rnc. | `text` |  | Sí |  |
| `ncf` | Ncf. | `text` |  | Sí |  |
| `fecha_comprobante` | Fecha de comprobante. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `moneda` | Moneda. Valores permitidos: `DOP`, `USD`. Por defecto: `'DOP'`. | `text` |  | No |  |
| `monto_total` | Monto de total. Regla: `((monto_total > (0)::numeric))`. | `numeric(14,2)` |  | No |  |
| `monto_itbis` | Monto de itbis. Regla: `((monto_itbis >= (0)::numeric))`. Por defecto: `0`. | `numeric(14,2)` |  | No |  |
| `concepto` | Concepto. | `text` |  | No |  |
| `comprobante_url` | Comprobante url. | `text` |  | Sí |  |
| `ocr_data` | Ocr data. | `jsonb` |  | Sí |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `enviada`, `en_revision`, `aprobada`, `rechazada`, `contabilizada`. Por defecto: `'enviada'`. | `text` |  | No |  |
| `factura_proveedor_id` | Referencia a `contabilidad.factura_proveedor`. | `uuid` |  | Sí | `contabilidad.factura_proveedor(id)` |
| `movimiento_caja_id` | Referencia a `contabilidad.caja_movimiento`. | `uuid` |  | Sí | `contabilidad.caja_movimiento(id)` |
| `motivo_rechazo` | Motivo rechazo. | `text` |  | Sí |  |
| `revisado_por` | Revisado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `revisado_en` | Fecha y hora: revisado. | `timestamptz` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `solicitud_id` | Referencia a `solicitud`. | `uuid` |  | Sí | `solicitud(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |

## Operaciones: proyectos, tareas, agenda e inventario

Proyectos con fases, hitos, actividades y tareas; agenda institucional (eventos y reuniones); motor de prioridades de Inicio; bitácora diaria del personal e inventario de activos con QR.

### `proyecto`

Proyectos institucionales.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `responsable` | Responsable. | `text` |  | Sí |  |
| `estado` | Planificacion, en_curso, completado, pausado. Por defecto: `'planificacion'`. | `text` |  | No |  |
| `fecha_inicio` | Fecha de inicio. | `date` |  | Sí |  |
| `fecha_fin` | Fecha de fin. | `date` |  | Sí |  |
| `progreso` | Progreso. Regla: `(((progreso >= 0) AND (progreso <= 100)))`. Por defecto: `0`. | `integer` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `responsable_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |

### `proyecto_fase`

Fases de un proyecto, mostradas en el diagrama de Gantt.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `proyecto_id` | Referencia a `proyecto`. | `uuid` |  | No | `proyecto(id)` |
| `nombre` | Nombre. | `text` |  | No |  |
| `orden` | Posición para ordenar la presentación. Por defecto: `1`. | `integer` |  | No |  |
| `color` | Color. Por defecto: `'#2096BA'`. | `text` |  | Sí |  |
| `fecha_inicio` | Fecha de inicio. | `date` |  | Sí |  |
| `fecha_fin` | Fecha de fin. | `date` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `proyecto_hito`

Hitos de un proyecto.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `proyecto_id` | Referencia a `proyecto`. | `uuid` |  | No | `proyecto(id)` |
| `nombre` | Nombre. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `fecha` | Fecha. | `date` |  | No |  |
| `alcanzado` | Alcanzado. Por defecto: `false`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `proyecto_miembro`

Miembros de un proyecto (relación N:M con `usuario`).

Llave primaria compuesta: (`proyecto_id`, `usuario_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `proyecto_id` | Referencia a `proyecto`. | `uuid` | Sí | No | `proyecto(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` | Sí | No | `usuario(id)` |
| `asignado_por` | Asignado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `proyecto_rol`

Roles del sistema a los que se asigna un proyecto.

Llave primaria compuesta: (`proyecto_id`, `rol`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `proyecto_id` | Referencia a `proyecto`. | `uuid` | Sí | No | `proyecto(id)` |
| `rol` | Rol del sistema al que aplica. Valores permitidos: `admin`, `docente`, `contabilidad`, `habitudes`, `dir_habitudes`, `chofer`. | `text` | Sí | No |  |
| `asignado_por` | Asignado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `actividad`

Actividades de un proyecto con fechas y estado propios; agrupan tareas.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `proyecto_id` | Referencia a `proyecto`. | `uuid` |  | No | `proyecto(id)` |
| `nombre` | Nombre. | `text` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `planificacion`, `en_curso`, `pausado`, `completado`. Por defecto: `'planificacion'`. | `text` |  | No |  |
| `prioridad` | Prioridad. Valores permitidos: `baja`, `media`, `alta`, `urgente`. Por defecto: `'media'`. | `text` |  | No |  |
| `fecha_inicio` | Fecha de inicio. | `date` |  | Sí |  |
| `fecha_fin` | Fecha de fin. | `date` |  | Sí |  |
| `responsable_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `tarea`

Tareas de trabajo, con estado, prioridad, fechas y jerarquía de subtareas.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `titulo` | Título. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `proyecto_id` | Referencia a `proyecto`. | `uuid` |  | Sí | `proyecto(id)` |
| `visibilidad` | Todos, asignados. Por defecto: `'asignados'`. | `text` |  | No |  |
| `estado` | Pendiente, en_progreso, completada, cancelada. Valores permitidos: `por_hacer`, `en_progreso`, `en_revision`, `completada`, `cancelada`. Por defecto: `'por_hacer'`. | `text` |  | No |  |
| `prioridad` | Baja, media, alta, urgente. Por defecto: `'media'`. | `text` |  | No |  |
| `fecha_limite` | Fecha de limite. | `date` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `fase_id` | Referencia a `proyecto_fase`. | `uuid` |  | Sí | `proyecto_fase(id)` |
| `tarea_padre_id` | Referencia a `tarea`. | `uuid` |  | Sí | `tarea(id)` |
| `fecha_inicio` | Fecha de inicio. | `date` |  | Sí |  |
| `progreso` | Progreso. Regla: `(((progreso >= 0) AND (progreso <= 100)))`. Por defecto: `0`. | `integer` |  | Sí |  |
| `horas_estimadas` | Horas estimadas. Regla: `((horas_estimadas >= (0)::numeric))`. Por defecto: `0`. | `numeric(6,2)` |  | Sí |  |
| `horas_reales` | Horas reales. Regla: `((horas_reales >= (0)::numeric))`. Por defecto: `0`. | `numeric(6,2)` |  | Sí |  |
| `es_hito` | Indica si es hito. Por defecto: `false`. | `boolean` |  | No |  |
| `actividad_id` | Referencia a `actividad`. | `uuid` |  | Sí | `actividad(id)` |
| `entidad_tipo` | Tipo de la entidad a la que se refiere el registro. Valores permitidos: `estudiante`, `patrocinador`, `activo`, `persona`, `proyecto`, `solicitud`, `liceo`. | `text` |  | Sí |  |
| `entidad_id` | Identificador de la entidad a la que se refiere el registro (referencia polimórfica, sin FK). | `uuid` |  | Sí |  |

### `tarea_asignado`

Personas asignadas a una tarea (relación N:M).

Llave primaria compuesta: (`tarea_id`, `usuario_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `tarea_id` | Referencia a `tarea`. | `uuid` | Sí | No | `tarea(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` | Sí | No | `usuario(id)` |
| `asignado_por` | Asignado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |

### `tarea_comentario`

Comentarios sobre una tarea.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `tarea_id` | Referencia a `tarea`. | `uuid` |  | No | `tarea(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `texto` | Texto. Regla: `(((length(TRIM(BOTH FROM texto)) > 0) AND (length(texto) <= 2000)))`. | `text` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `tarea_dependencia`

Dependencias entre tareas (para el Gantt).

Llave primaria compuesta: (`tarea_origen_id`, `tarea_destino_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `tarea_origen_id` | Referencia a `tarea`. | `uuid` | Sí | No | `tarea(id)` |
| `tarea_destino_id` | Referencia a `tarea`. | `uuid` | Sí | No | `tarea(id)` |
| `tipo` | Tipo o clase del registro. Valores permitidos: `FS`, `SS`, `FF`, `SF`. Por defecto: `'FS'`. | `text` |  | No |  |
| `dias_retraso` | Días retraso. Por defecto: `0`. | `integer` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `colaborador_bitacora_diaria`

Bitácora diaria de trabajo del personal.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `fecha` | Fecha. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | No |  |
| `tarea_id` | Referencia a `tarea`. | `uuid` |  | Sí | `tarea(id)` |
| `minutos_dedicados` | Minutos dedicados. Regla: `((minutos_dedicados >= 0))`. Por defecto: `0`. | `integer` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `evento`

Eventos del calendario institucional.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `titulo` | Título. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `tipo` | Academico, administrativo, social, reunion, otro. Por defecto: `'otro'`. | `text` |  | No |  |
| `fecha` | Fecha. | `date` |  | No |  |
| `hora_inicio` | Hora de inicio. | `text` |  | Sí |  |
| `hora_fin` | Hora de fin. | `text` |  | Sí |  |
| `ubicacion` | Ubicación. | `text` |  | Sí |  |
| `responsable` | Responsable. | `text` |  | Sí |  |
| `estado` | Programado, en_curso, completado, cancelado. Por defecto: `'programado'`. | `text` |  | No |  |
| `tarea_id` | Si fue autogenerado por una tarea. | `uuid` |  | Sí | `tarea(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |
| `audiencia` | Audiencia. Valores permitidos: `todos`, `estudiantes`, `personal`. Por defecto: `'todos'`. | `text` |  | No |  |

### `reunion`

Reuniones de la agenda institucional (con estudiantes o con personal).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `folio` | Folio. Único. | `bigint` |  | No |  |
| `titulo` | Título. | `text` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `tipo` | Tipo o clase del registro. Valores permitidos: `coordinacion`, `seguimiento_estudiante`, `departamental`, `direccion`, `tutoria`, `general`. Por defecto: `'coordinacion'`. | `text` |  | No |  |
| `modalidad` | Modalidad. Valores permitidos: `presencial`, `virtual`, `hibrida`. Por defecto: `'presencial'`. | `text` |  | No |  |
| `lugar_o_enlace` | Lugar o enlace. | `text` |  | Sí |  |
| `fecha` | Fecha. | `date` |  | No |  |
| `hora_inicio` | Hora de inicio. | `time` |  | No |  |
| `hora_fin` | Hora de fin. | `time` |  | No |  |
| `organizador_usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `programada`, `en_curso`, `realizada`, `cancelada`, `reprogramada`. Por defecto: `'programada'`. | `text` |  | No |  |
| `conclusiones_o_minuta` | Conclusiones o minuta. | `text` |  | Sí |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `actualizado_en` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `reunion_participante`

Participantes convocados a una reunión.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `reunion_id` | Referencia a `reunion`. | `uuid` |  | No | `reunion(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |
| `rol_en_reunion` | Rol en reunion. Valores permitidos: `anfitrion`, `participante`, `invitado`, `secretario`. Por defecto: `'participante'`. | `text` |  | No |  |
| `asistencia` | Asistencia. Valores permitidos: `pendiente`, `confirmada`, `asistio`, `ausente`, `justificada`. Por defecto: `'pendiente'`. | `text` |  | No |  |
| `nota` | Nota. | `text` |  | Sí |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (reunion_id, estudiante_id); (reunion_id, usuario_id).

### `prioridad_pospuesta`

Ítems del motor de prioridades que una persona pospuso hasta una fecha (día RD). Ítems del motor de prioridades de Inicio que una persona pospuso hasta una fecha.

Llave primaria compuesta: (`user_id`, `item_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `user_id` | Referencia a `usuario`. | `uuid` | Sí | No | `usuario(id)` |
| `item_id` | Item id. Regla: `(((char_length(item_id) >= 3) AND (char_length(item_id) <= 120)))`. | `text` | Sí | No |  |
| `hasta` | Hasta. | `date` |  | No |  |
| `creada_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `responsabilidades_personal`

Tipos de pendiente (src/lib/prioridades/catalogo.ts) que atiende cada persona. Fila __configurado__ = la persona ya fue personalizada. Tipos de pendiente del motor de prioridades que atiende cada persona.

Llave primaria compuesta: (`user_id`, `tipo_prioridad`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `user_id` | Referencia a `usuario`. | `uuid` | Sí | No | `usuario(id)` |
| `tipo_prioridad` | Tipo de prioridad. Regla: `(((char_length(tipo_prioridad) >= 3) AND (char_length(tipo_prioridad) <= 60)))`. | `text` | Sí | No |  |

### `inventario_activo`

Activos físicos de la Fundación identificados con código QR, con su custodio y ubicación.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `codigo` | Código. Único. | `varchar(20)` |  | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `categoria` | Categoría. Valores permitidos: `mobiliario`, `tecnologia`, `herramientas`, `electrodomesticos`, `vehiculos`, `otros`. | `varchar(50)` |  | No |  |
| `ubicacion` | Ubicación. | `text` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `operativo`, `mantenimiento`, `prestado`, `baja`. Por defecto: `'operativo'`. | `varchar(20)` |  | No |  |
| `foto_url` | Foto url. | `text` |  | Sí |  |
| `codigo_qr` | Código de qr. | `text` |  | No |  |
| `responsable_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `valor_estimado` | Valor estimado. Regla: `((valor_estimado >= (0)::numeric))`. | `numeric(12,2)` |  | Sí |  |
| `numero_serie` | Número de serie. | `varchar(100)` |  | Sí |  |
| `marca_modelo` | Marca modelo. | `varchar(150)` |  | Sí |  |
| `notas` | Notas en texto libre. | `text` |  | Sí |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `inventario_historial`

Historial de movimientos y auditorías de cada activo del inventario.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `activo_id` | Referencia a `inventario_activo`. | `uuid` |  | No | `inventario_activo(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `accion` | Acción. Valores permitidos: `creacion`, `movimiento_ubicacion`, `cambio_custodio`, `cambio_estado`, `auditoria_qr`, `mantenimiento`, `edicion`. | `varchar(50)` |  | No |  |
| `ubicacion_anterior` | Ubicación anterior. | `text` |  | Sí |  |
| `ubicacion_nueva` | Ubicación nueva. | `text` |  | Sí |  |
| `responsable_anterior_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `responsable_nuevo_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `estado_anterior` | Estado de anterior. | `varchar(20)` |  | Sí |  |
| `estado_nuevo` | Estado de nuevo. | `varchar(20)` |  | Sí |  |
| `notas` | Notas en texto libre. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

## Transporte y comedor

Transporte institucional (rutas, paradas, horarios, inscripciones, viajes, posiciones GPS, avisos e incidencias) y la inscripción diaria al comedor. Son procesos independientes: no comparten tablas ni llaves.

### `transporte_ruta`

Rutas del transporte institucional.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `codigo` | Código. Único. | `varchar(30)` |  | No |  |
| `nombre` | Nombre. | `varchar(100)` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | Sí |  |
| `sentido` | Sentido. Valores permitidos: `horario`, `antihorario`. Por defecto: `'horario'`. | `varchar(20)` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `transporte_parada`

Paradas de cada ruta.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `ruta_id` | Referencia a `transporte_ruta`. | `uuid` |  | No | `transporte_ruta(id)` |
| `orden` | Posición para ordenar la presentación. | `integer` |  | No |  |
| `nombre` | Nombre. | `varchar(100)` |  | No |  |
| `referencia` | Referencia. | `text` |  | Sí |  |
| `lat` | Lat. | `numeric(9,6)` |  | No |  |
| `lng` | Lng. | `numeric(9,6)` |  | No |  |
| `minutos_estimados` | Minutos estimados. Por defecto: `0`. | `integer` |  | No |  |

Combinaciones únicas: (ruta_id, orden).

### `transporte_horario`

Horarios de salida de cada ruta.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `codigo` | Código. Único. | `varchar(30)` |  | No |  |
| `nombre` | Nombre. | `varchar(100)` |  | No |  |
| `hora_salida` | Hora de salida. | `time` |  | No |  |
| `hora_llegada_estimada` | Hora de llegada estimada. | `time` |  | No |  |
| `ruta_id` | Referencia a `transporte_ruta`. | `uuid` |  | No | `transporte_ruta(id)` |
| `orden` | Posición para ordenar la presentación. Por defecto: `1`. | `integer` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |

### `transporte_inscripcion_recurrente`

Inscripción recurrente de un estudiante a un horario y parada.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | No | `estudiante(id)` |
| `horario_id` | Referencia a `transporte_horario`. | `uuid` |  | No | `transporte_horario(id)` |
| `dia_semana` | 1=Lunes .. 6=Sábado. Regla: `(((dia_semana >= 1) AND (dia_semana <= 6)))`. | `smallint` |  | No |  |
| `parada_abordaje_id` | Referencia a `transporte_parada`. | `uuid` |  | No | `transporte_parada(id)` |
| `parada_destino_id` | Referencia a `transporte_parada`. | `uuid` |  | No | `transporte_parada(id)` |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

Combinaciones únicas: (estudiante_id, dia_semana, horario_id).

### `transporte_inscripcion_diaria`

Inscripción puntual de un día al transporte.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `fecha` | Fecha. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `horario_id` | Referencia a `transporte_horario`. | `uuid` |  | No | `transporte_horario(id)` |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |
| `nombre_beneficiario` | Nombre de beneficiario. | `varchar(150)` |  | No |  |
| `matricula_o_telefono` | Matrícula o teléfono. | `varchar(50)` |  | Sí |  |
| `parada_abordaje_id` | Referencia a `transporte_parada`. | `uuid` |  | No | `transporte_parada(id)` |
| `parada_destino_id` | Referencia a `transporte_parada`. | `uuid` |  | No | `transporte_parada(id)` |
| `presente` | Presente. Por defecto: `false`. | `boolean` |  | No |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `inscrito_por` | Inscrito por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `via` | Via. Valores permitidos: `publica`, `estudiante`, `asistida`. Por defecto: `'publica'`. | `varchar(12)` |  | No |  |

### `transporte_viaje`

Viaje realizado por un chofer en un horario, con su estado.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `horario_id` | Referencia a `transporte_horario`. | `uuid` |  | No | `transporte_horario(id)` |
| `chofer_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `fecha` | Fecha. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `programado`, `en_curso`, `completado`, `averiado`, `cancelado`. Por defecto: `'programado'`. | `varchar(20)` |  | No |  |
| `lat_actual` | Lat actual. | `numeric(9,6)` |  | Sí |  |
| `lng_actual` | Lng actual. | `numeric(9,6)` |  | Sí |  |
| `rumbo` | Rumbo. Por defecto: `0`. | `numeric(5,2)` |  | Sí |  |
| `velocidad_kmh` | Velocidad kmh. Por defecto: `0`. | `numeric(5,2)` |  | Sí |  |
| `parada_actual_id` | Referencia a `transporte_parada`. | `uuid` |  | Sí | `transporte_parada(id)` |
| `iniciado_en` | Fecha y hora: iniciado. | `timestamptz` |  | Sí |  |
| `finalizado_en` | Fecha y hora: finalizado. | `timestamptz` |  | Sí |  |
| `actualizado_en` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `transporte_posicion`

Punto GPS del recorrido de un viaje; se inserta como máximo cada 5 s por viaje. Puntos GPS del recorrido de un viaje.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. | `bigint` | Sí | No |  |
| `viaje_id` | Referencia a `transporte_viaje`. | `uuid` |  | No | `transporte_viaje(id)` |
| `lat` | Lat. | `numeric(9,6)` |  | No |  |
| `lng` | Lng. | `numeric(9,6)` |  | No |  |
| `precision_m` | Precision m. | `numeric(7,1)` |  | Sí |  |
| `rumbo` | Rumbo. | `numeric(5,2)` |  | Sí |  |
| `velocidad_kmh` | Velocidad kmh. | `numeric(5,2)` |  | Sí |  |
| `registrado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `transporte_aviso`

Avisos de llegada a paradas durante un viaje.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `viaje_id` | Referencia a `transporte_viaje`. | `uuid` |  | No | `transporte_viaje(id)` |
| `tipo` | Tipo o clase del registro. Valores permitidos: `arranco`, `paso`, `llegando`. | `text` |  | No |  |
| `parada_id` | Referencia a `transporte_parada`. | `uuid` |  | Sí | `transporte_parada(id)` |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `transporte_incidencia`

Incidencias reportadas en un viaje.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `viaje_id` | Referencia a `transporte_viaje`. | `uuid` |  | No | `transporte_viaje(id)` |
| `chofer_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `tipo` | Tipo o clase del registro. Valores permitidos: `averia_mecanica`, `transito_pesado`, `desvio_ruta`, `accidente`, `otro`. | `varchar(30)` |  | No |  |
| `descripcion` | Descripción en texto libre. | `text` |  | No |  |
| `lat` | Lat. | `numeric(9,6)` |  | Sí |  |
| `lng` | Lng. | `numeric(9,6)` |  | Sí |  |
| `creado_en` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `inscripcion_comida`

Inscripción diaria al almuerzo del comedor (también desde la página pública).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `fecha` | Fecha. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `hora_inscripcion` | Hora de inscripción. | `text` |  | No |  |
| `confirmado` | Confirmado. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `servido` | La cocina ya sirvió a esta persona (se marca en la lista del comedor). Por defecto: `false`. | `boolean` |  | No |  |
| `estado` | Inscrito: come hoy · espera: apuntado después del cierre, sin plato asegurado · retirado: se quitó (sale tachado) · rechazado: espera no aprobada. Valores permitidos: `inscrito`, `espera`, `retirado`, `rechazado`. Por defecto: `'inscrito'`. | `text` |  | No |  |
| `estudiante_id` | Referencia a `estudiante`. | `uuid` |  | Sí | `estudiante(id)` |
| `retirado_en` | Fecha y hora: retirado. | `timestamptz` |  | Sí |  |
| `revisado_por` | Revisado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `revisado_en` | Fecha y hora: revisado. | `timestamptz` |  | Sí |  |

Combinaciones únicas: (nombre, fecha).

## Elly AI (inteligencia artificial)

Asistente Elly AI: agentes por rol, conversaciones y mensajes, acciones propuestas con aprobación humana y cadena SHA-256, consumo y cuotas, uso de voz, adjuntos, base de conocimiento y extracciones OCR.

### `ai_agente`

Agentes de Elly AI por rol: instrucciones editables, modelo y límites.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `clave` | Clave única de identificación. | `text` | Sí | No |  |
| `roles` | Roles que lo usan (ver src/lib/ia-agentes.ts) | `text[]` |  | No |  |
| `instrucciones` | Se añade al prompt base; NULL = solo el base. | `text` |  | Sí |  |
| `modelo` | Modelo. | `text` |  | Sí |  |
| `max_tokens` | Max tokens. Regla: `((max_tokens > 0))`. | `integer` |  | Sí |  |
| `limite_hora` | Limite hora. Regla: `((limite_hora > 0))`. Por defecto: `30`. | `integer` |  | No |  |
| `herramientas` | Vacío hasta la fase 4. Por defecto: `'{}'`. | `text[]` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `updated_by` | Updated by (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `permite_acciones` | Indica si permite acciones. Por defecto: `true`. | `boolean` |  | No |  |
| `max_pasos_accion` | Max pasos acción. Regla: `(((max_pasos_accion >= 1) AND (max_pasos_accion <= 20)))`. Por defecto: `8`. | `integer` |  | No |  |
| `estilo_respuesta` | Estilo respuesta. Valores permitidos: `conciso`, `normal`, `detallado`. Por defecto: `'normal'`. | `text` |  | No |  |

### `conversacion_ia`

Conversaciones de una persona con Elly AI.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `ambito` | Ambito. Valores permitidos: `interno`, `estudiantil`. Por defecto: `'interno'`. | `text` |  | No |  |
| `titulo` | Título. | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `mensaje_ia`

Mensajes de cada conversación con Elly AI.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `conversacion_id` | Referencia a `conversacion_ia`. | `uuid` |  | No | `conversacion_ia(id)` |
| `rol` | Rol del sistema al que aplica. Valores permitidos: `user`, `assistant`, `system`. | `text` |  | No |  |
| `contenido` | Contenido en texto. | `text` |  | No |  |
| `tokens` | Tokens. Regla: `((tokens >= 0))`. | `integer` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `ai_accion`

Acciones que Elly AI propone o ejecuta mediante herramientas, con aprobación humana y cadena de hash SHA-256.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `conversacion_id` | Referencia a `conversacion_ia`. | `uuid` |  | Sí | `conversacion_ia(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `agente_clave` | Agente clave (referencia a `ai_agente`). | `text` |  | Sí | `ai_agente(clave)` |
| `herramienta` | Nombre de la herramienta invocada por el agente. | `text` |  | No |  |
| `argumentos` | Ya sanitizados. | `jsonb` |  | Sí |  |
| `resultado` | Resultado de la operación. | `jsonb` |  | Sí |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `propuesta`, `aprobada`, `rechazada`, `ejecutada`, `fallida`. Por defecto: `'propuesta'`. | `text` |  | No |  |
| `aprobador_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `entidad_tipo` | Tipo de la entidad a la que se refiere el registro. | `text` |  | Sí |  |
| `entidad_id` | Identificador de la entidad a la que se refiere el registro (referencia polimórfica, sin FK). | `uuid` |  | Sí |  |
| `reversible` | Reversible. Por defecto: `false`. | `boolean` |  | No |  |
| `deshacer` | Deshacer. | `jsonb` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `hash_previo` | Hash del registro anterior en la cadena de integridad. | `character(64)` |  | Sí |  |
| `hash` | Hash SHA-256 del registro (eslabón de la cadena de integridad). | `character(64)` |  | Sí |  |
| `deshecha_el` | Fecha y hora: deshecha. | `timestamptz` |  | Sí |  |

### `ai_uso`

Consumo de tokens y costo de cada llamada al modelo de lenguaje.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `rol` | Rol del sistema al que aplica. | `text` |  | No |  |
| `agente_clave` | Agente clave (referencia a `ai_agente`). | `text` |  | Sí | `ai_agente(clave)` |
| `conversacion_id` | Referencia a `conversacion_ia`. | `uuid` |  | Sí | `conversacion_ia(id)` |
| `modelo` | Modelo. | `text` |  | No |  |
| `tokens_entrada` | Tokens entrada. Regla: `((tokens_entrada >= 0))`. Por defecto: `0`. | `integer` |  | No |  |
| `tokens_salida` | Tokens salida. Regla: `((tokens_salida >= 0))`. Por defecto: `0`. | `integer` |  | No |  |
| `tokens_cache` | Tokens cache. Regla: `((tokens_cache >= 0))`. Por defecto: `0`. | `integer` |  | No |  |
| `costo_usd` | NULL si el modelo no tiene precio. | `numeric(12,6)` |  | Sí |  |
| `latencia_ms` | Latencia ms. Regla: `((latencia_ms >= 0))`. | `integer` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `ai_uso_voz`

Consumo de la síntesis de voz de Elly AI (caracteres y costo).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `rol` | Rol del sistema al que aplica. | `text` |  | Sí |  |
| `caracteres` | Caracteres. Regla: `((caracteres >= 0))`. | `integer` |  | No |  |
| `latencia_ms` | Latencia ms. Regla: `((latencia_ms >= 0))`. | `integer` |  | No |  |
| `costo_usd` | Costo de usd. Por defecto: `0`. | `numeric(12,6)` |  | No |  |
| `ok` | Ok. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `segundos_cobrados` | Segundos cobrados. Por defecto: `0`. | `numeric(10,2)` |  | No |  |

### `ai_cuota`

Cuotas mensuales de tokens de Elly AI por persona o por rol, con umbral de aviso.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `rol` | Rol del sistema al que aplica. | `text` |  | Sí |  |
| `tokens_mes` | Tokens mes. Regla: `((tokens_mes > 0))`. | `bigint` |  | No |  |
| `aviso_pct` | Aviso pct. Regla: `(((aviso_pct >= 1) AND (aviso_pct <= 100)))`. Por defecto: `80`. | `integer` |  | No |  |
| `anulada_hasta` | El administrador levanta el tope hasta esta fecha. | `timestamptz` |  | Sí |  |
| `anulada_por` | Anulada por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `ai_precio_modelo`

Precios por token de cada modelo de lenguaje, para calcular el costo.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `modelo` | Modelo. | `text` | Sí | No |  |
| `usd_entrada_mtok` | Usd entrada mtok. Regla: `((usd_entrada_mtok >= (0)::numeric))`. | `numeric(10,4)` |  | No |  |
| `usd_salida_mtok` | Usd salida mtok. Regla: `((usd_salida_mtok >= (0)::numeric))`. | `numeric(10,4)` |  | No |  |
| `usd_cache_lectura_mtok` | Usd cache lectura mtok. Regla: `((usd_cache_lectura_mtok >= (0)::numeric))`. Por defecto: `0`. | `numeric(10,4)` |  | No |  |
| `vigente_desde` | Vigente desde. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `ia_adjunto`

Archivos adjuntados por una persona en el chat con Elly AI.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `mime` | Mime. Valores permitidos: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`. | `text` |  | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `contenido` | Contenido en texto. | `bytea` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `fragmento_conocimiento`

Fragmentos de la base de conocimiento de Elly AI por agente, con índice de texto y columna de embedding.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `fuente_tipo` | Entidad de origen: 'estudiante', 'curso', 'evento', ... | `text` |  | No |  |
| `fuente_id` | Id del registro de origen (si aplica) | `uuid` |  | Sí |  |
| `contenido` | Fragmento de texto indexado. | `text` |  | No |  |
| `metadata` | Datos auxiliares para filtrar/citar. | `jsonb` |  | Sí |  |
| `embedding` | Vector de embedding (ajustar dimensión al modelo) | `vector(1536)` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `agentes` | Agentes. Por defecto: `'{}'`. | `text[]` |  | No |  |
| `titulo` | Título. | `text` |  | Sí |  |
| `fuente` | Fuente. | `text` |  | Sí |  |
| `version` | Versión. | `text` |  | Sí |  |
| `vigente_hasta` | Vigente hasta. | `date` |  | Sí |  |
| `verificado_el` | Última revisión humana de la norma. | `date` |  | Sí |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | Sí | `usuario(id)` |
| `contenido_tsv` | Contenido tsv. | `tsvector` |  | Sí |  |
| `orden` | Posición para ordenar la presentación. Por defecto: `0`. | `integer` |  | No |  |

### `extraccion_ocr`

Rastro de cada lectura OCR de documentos por IA: modelo, confianza y campos leídos.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `documento_id` | Referencia a `documento`. | `uuid` |  | Sí | `documento(id)` |
| `estudiante_id` | Destino (si aplica) | `uuid` |  | Sí | `estudiante(id)` |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `pendiente`, `procesando`, `completado`, `error`. Por defecto: `'pendiente'`. | `text` |  | No |  |
| `modelo` | Modelo de IA usado. | `text` |  | Sí |  |
| `confianza` | Confianza. Regla: `(((confianza >= 0.00) AND (confianza <= 100.00)))`. | `numeric(5,2)` |  | Sí |  |
| `datos_extraidos` | Campos detectados por la IA. | `jsonb` |  | Sí |  |
| `mensaje_error` | Mensaje error. | `text` |  | Sí |  |
| `creado_por_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

## Comunicación, archivos y sitio público

Notificaciones internas, cola de correo, avisos push, chat interno, documentos almacenados y contenidos del sitio público (noticias y portada).

### `notificacion`

Notificaciones internas dirigidas a una persona.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `titulo` | Título. | `text` |  | No |  |
| `mensaje` | Mensaje. | `text` |  | No |  |
| `tipo` | Info, alerta, tarea. Por defecto: `'info'`. | `text` |  | No |  |
| `leida` | Leida. Por defecto: `false`. | `boolean` |  | No |  |
| `enlace` | Ruta interna asociada (opcional) | `text` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `push_enviado_en` | Fecha y hora: push enviado. | `timestamptz` |  | Sí |  |

### `correo_cola`

Cola de correos salientes con reintentos.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `destinatario` | Destinatario. | `text` |  | No |  |
| `asunto` | Asunto. | `text` |  | No |  |
| `cuerpo_html` | Cuerpo html. | `text` |  | No |  |
| `cuerpo_texto` | Cuerpo texto. | `text` |  | Sí |  |
| `adjuntos` | Adjuntos. | `jsonb` |  | Sí |  |
| `estado` | Estado del registro dentro de su ciclo de vida. Valores permitidos: `pendiente`, `enviado`, `fallido`. Por defecto: `'pendiente'`. | `text` |  | No |  |
| `intentos` | Intentos. Por defecto: `0`. | `integer` |  | No |  |
| `ultimo_error` | Último error. | `text` |  | Sí |  |
| `enviado_en` | Fecha y hora: enviado. | `timestamptz` |  | Sí |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `tipo` | Tipo o clase del registro. | `text` |  | Sí |  |
| `notificacion_id` | Referencia a `notificacion`. | `uuid` |  | Sí | `notificacion(id)` |
| `resend_id` | Resend id. | `text` |  | Sí |  |
| `clave_idempotencia` | Clave idempotencia. | `text` |  | Sí |  |

### `usuario_push_subscription`

Suscripciones de navegador o teléfono para notificaciones push (Web Push).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `usuario_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `endpoint` | Endpoint. Único. | `text` |  | No |  |
| `p256dh` | P256dh. | `text` |  | No |  |
| `auth` | Auth. | `text` |  | No |  |
| `user_agent` | User agent. | `text` |  | Sí |  |
| `activa` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `push_despacho`

Marca del último despacho de notificaciones push, para no repetir envíos.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Regla: `((id = 1))`. | `integer` | Sí | No |  |
| `ultimo` | Último. Por defecto: `'-infinity'`. | `timestamptz` |  | No |  |

### `push_recordatorio`

Recordatorios push enviados que no son notificaciones (p. ej. reunión por empezar).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `clave` | Clave única de identificación. | `text` | Sí | No |  |
| `enviado_en` | Fecha y hora: enviado. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `chat_canal`

Canales del chat interno (por departamento o directos).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `tipo` | Tipo o clase del registro. Valores permitidos: `directo`, `grupo`, `departamento`, `hilo_caso`. | `text` |  | No |  |
| `nombre` | Nombre. | `text` |  | Sí |  |
| `departamento_id` | Referencia a `departamento`. | `uuid` |  | Sí | `departamento(id)` |
| `entidad_tipo` | Tipo de la entidad a la que se refiere el registro. Valores permitidos: `gasto`, `solicitud`, `proyecto`, `estudiante`. | `text` |  | Sí |  |
| `entidad_id` | Identificador de la entidad a la que se refiere el registro (referencia polimórfica, sin FK). | `uuid` |  | Sí |  |
| `creado_por` | Creado por (referencia a `usuario`). | `uuid` |  | No | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `chat_participante`

Participantes de cada canal del chat interno.

Llave primaria compuesta: (`canal_id`, `usuario_id`).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `canal_id` | Referencia a `chat_canal`. | `uuid` | Sí | No | `chat_canal(id)` |
| `usuario_id` | Referencia a `usuario`. | `uuid` | Sí | No | `usuario(id)` |
| `rol` | Rol del sistema al que aplica. Valores permitidos: `admin`, `miembro`, `observador`. Por defecto: `'miembro'`. | `text` |  | No |  |
| `ultimo_leido_mensaje_id` | Último leido mensaje id. | `uuid` |  | Sí |  |
| `silenciado` | Silenciado. Por defecto: `false`. | `boolean` |  | No |  |
| `unido_el` | Fecha y hora: unido. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `chat_mensaje`

Mensajes del chat interno.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `canal_id` | Referencia a `chat_canal`. | `uuid` |  | No | `chat_canal(id)` |
| `remitente_id` | Referencia a `usuario`. | `uuid` |  | No | `usuario(id)` |
| `contenido` | Contenido en texto. | `text` |  | Sí |  |
| `tipo` | Tipo o clase del registro. Valores permitidos: `texto`, `imagen`, `archivo`, `nota_voz`, `comprobante_gasto`, `sistema`. Por defecto: `'texto'`. | `text` |  | No |  |
| `documento_id` | Referencia a `documento`. | `uuid` |  | Sí | `documento(id)` |
| `datos_extra` | { monto, rnc, ncf, comercio, estado, categoria, vehiculo_id, proyecto_id }. | `jsonb` |  | Sí |  |
| `editado` | Editado. Por defecto: `false`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `documento`

Metadatos de archivos guardados en Supabase Storage (la tabla guarda la ruta, no el archivo).

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `nombre` | Nombre. | `text` |  | No |  |
| `storage_key` | Ruta/clave dentro del bucket. Único. | `text` |  | No |  |
| `tipo` | Foto, expediente_escaneado, material_educativo, etc. | `text` |  | Sí |  |
| `mime` | Mime. | `text` |  | Sí |  |
| `tamano_bytes` | Tamano bytes. Regla: `((tamano_bytes >= 0))`. | `bigint` |  | Sí |  |
| `subido_por_id` | Referencia a `usuario`. | `uuid` |  | Sí | `usuario(id)` |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |

### `noticia`

Noticias publicadas en el sitio público.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `titulo` | Título. | `text` |  | No |  |
| `resumen` | Entradilla para la tarjeta del listado. Si se deja vacía, la UI recorta el contenido; tenerla aparte permite escribir un resumen que se lea bien en dos líneas. | `text` |  | Sí |  |
| `contenido` | Contenido en texto. | `text` |  | Sí |  |
| `imagen_url` | Imagen url. | `text` |  | Sí |  |
| `fecha` | Fecha que se muestra y por la que se ordena. No es `created_at`: una nota sobre algo de marzo puede redactarse en agosto. Por defecto: `CURRENT_DATE`. | `date` |  | No |  |
| `autor` | Autor. | `text` |  | Sí |  |
| `publicada` | Publicada. Por defecto: `false`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `metadata` | Datos adicionales en formato JSON. Por defecto: `'{}'`. | `jsonb` |  | No |  |

### `landing_slide`

Diapositivas de la portada del sitio público.

| Atributo | Descripción | Tipo | PK | Nulo | FK |
|---|---|---|:---:|:---:|---|
| `id` | Identificador único del registro. Por defecto: `gen_random_uuid()`. | `uuid` | Sí | No |  |
| `titulo` | Título. | `text` |  | No |  |
| `subtitulo` | Subtitulo. | `text` |  | Sí |  |
| `texto` | Texto. | `text` |  | Sí |  |
| `imagen_url` | URL o storage key de la imagen de fondo. | `text` |  | Sí |  |
| `cta_texto` | Etiqueta del botón (opcional) | `text` |  | Sí |  |
| `cta_enlace` | Ruta/URL del botón (opcional) | `text` |  | Sí |  |
| `orden` | Orden de aparición. Por defecto: `0`. | `integer` |  | No |  |
| `activo` | Indica si el registro está vigente; se retira sin borrarse. Por defecto: `true`. | `boolean` |  | No |  |
| `created_at` | Fecha y hora de creación del registro. Por defecto: `now()`. | `timestamptz` |  | No |  |
| `updated_at` | Fecha y hora de la última modificación. Por defecto: `now()`. | `timestamptz` |  | No |  |

---

## Esquema `contabilidad` (referencia)

El módulo contable vive en un esquema propio para separar sus permisos, su bitácora encadenada y sus reglas de inmutabilidad (nada se borra; los períodos cerrados no se modifican). Sus 82 tablas, según las migraciones que las crean (la tabla `presupuesto_linea` se eliminó en la migración 0153), son:

`activo_categoria`, `activo_fijo`, `alerta`, `arqueo`, `arqueo_denominacion`, `articulo`, `asiento`, `asiento_linea`, `asiento_recurrente`, `banco`, `bitacora`, `caja`, `caja_desglose`, `caja_movimiento`, `calculadora_historial`, `categoria`, `centro_costo`, `cierre_anual`, `codigo_transaccion`, `comprobante_recibido`, `comprobante_retencion`, `comprobante_secuencia`, `conciliacion`, `conciliacion_linea`, `conciliacion_partida`, `conteo_fisico`, `conteo_fisico_linea`, `cuenta_bancaria`, `cuenta_contable`, `cuenta_por_pagar`, `debida_diligencia`, `declaracion`, `depreciacion_linea`, `depreciacion_mensual`, `donacion`, `empleado`, `entidad`, `extracto_linea`, `factura_adjunto`, `factura_proveedor`, `fondo`, `fondo_liberacion`, `fondo_pasaje`, `fondo_pasaje_desglose`, `formato_estado_banco`, `impuesto_cargo`, `inventario_movimiento`, `movimiento_bancario`, `nomina`, `nomina_linea`, `nomina_programa`, `nomina_tardanza_permiso`, `nomina_tipo`, `nomina_vacacion`, `obligacion_fiscal`, `orden_compra`, `orden_compra_linea`, `pago`, `parametro`, `periodo_contable`, `presupuesto`, `presupuesto_area_estado`, `presupuesto_general`, `presupuesto_mensual`, `presupuesto_tipo`, `presupuesto_tipo_cuenta`, `promesa_cuota`, `promesa_donacion`, `proveedor`, `proveedor_cuenta_bancaria`, `recibo`, `recibo_adjunto`, `regla_automatica`, `regla_legal`, `retencion_factura`, `secuencia`, `snapshot_financiero`, `solicitud_cambio_cuenta_bancaria`, `tasa_cambio`, `tasareal_actualizacion`, `tercero`, `transferencia_interna`.

Desde `public` se referencian `contabilidad.articulo` (en `estudiante_material_costo`), `contabilidad.caja_movimiento` y `contabilidad.factura_proveedor` (en `rendicion_gasto`), y `contabilidad.fondo_pasaje` y `contabilidad.proveedor` (en `solicitud`). [Dato a completar por el autor: decidir si el diccionario detallado del esquema `contabilidad` se incluye como segundo anexo; puede generarse con el mismo procedimiento de solo lectura.]
