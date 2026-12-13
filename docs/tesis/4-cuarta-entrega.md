# Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

## Cuarta entrega: diagrama entidad-relación, diagrama de flujo de datos y diccionario de datos

Universidad Católica Tecnológica del Cibao (UCATECI) · ISC 109 Proyecto Integrador de Conocimientos

**Fuentes en el repositorio:** `docs/entregables/guia-entregas.pdf`; catálogo de la base de datos real (PostgreSQL 17.6 en Supabase, consultas de solo lectura a `pg_catalog` del 12 de diciembre de 2026); `db/migrations/` (de `0001` a `0201`); `src/lib/db.ts`; `src/lib/auth.ts`; `src/server/` (procesos por dominio); `src/server/ia/`; `src/proxy.ts`; `docs/estado/servicios-externos.md`; `docs/historico/diagrama-entidad-relacion.md` y `docs/historico/diagrama-flujo-datos.md` (diagramas anteriores, que esta entrega actualiza); `docs/04-modelo-de-datos/esquema.dbml`; `CLAUDE.md`.

---

## 1. Diagrama entidad-relación

### 1.1 Alcance y notación

La base de datos del Portal GlobalEffect tiene dos esquemas de aplicación: `public`, con **125 tablas** y **243 llaves foráneas**, y `contabilidad`, con **82 tablas**. Los diagramas de esta sección se generaron a partir de las llaves foráneas reales del esquema `public`, no de un diseño previo, de modo que reflejan la base tal como está. Debido al tamaño del modelo se presenta primero una vista global por dominios y luego un diagrama por dominio.

Notación (pata de gallo, Mermaid `erDiagram`): `||` exactamente uno, `|o` cero o uno, `o{` cero o muchos, `o|` cero o uno del lado hijo (relación 1:1). Si la llave foránea admite nulos, el lado padre se dibuja como `|o` (participación opcional). El rótulo de cada relación es la columna que la implementa. En cada entidad se muestran la llave primaria (PK), las llaves foráneas (FK) y hasta cuatro atributos obligatorios; la lista completa de atributos está en el [anexo del diccionario de datos](anexo-diccionario-de-datos.md). Las entidades de otro dominio aparecen sin atributos para mostrar el enlace; las de otros esquemas llevan el prefijo del esquema con guion bajo (`auth_users`, `contabilidad_proveedor`).

### 1.2 Vista global por dominios

Cada nodo es un dominio funcional y cada flecha indica cuántas llaves foráneas van de las tablas de un dominio a las de otro. La concentración de flechas hacia «Usuarios, roles y seguridad» se explica porque casi todas las tablas registran a la persona que creó, revisó o aprobó el registro.

```mermaid
flowchart LR
  seguridad["Usuarios, roles y seguridad (13 tablas)"]
  estudiantes["Estudiantes y expedientes (13 tablas)"]
  academico["Académico universitario (19 tablas)"]
  g360["Global Effect 360 y aula virtual (14 tablas)"]
  habitudes["Habitudes (7 tablas)"]
  patrocinio["Patrocinio (3 tablas)"]
  solicitudes["Solicitudes, rendiciones y enlace con contabilidad (6 tablas)"]
  operaciones["Operaciones: proyectos, tareas, agenda e inventario (18 tablas)"]
  transporte["Transporte y comedor (10 tablas)"]
  ia["Elly AI (inteligencia artificial) (11 tablas)"]
  comunicacion["Comunicación, archivos y sitio público (11 tablas)"]
  ext_auth["auth (Supabase Auth)"]
  ext_contabilidad["Esquema contabilidad"]
  operaciones -->|"18 FK"| seguridad
  estudiantes -->|"13 FK"| seguridad
  ia -->|"11 FK"| seguridad
  g360 -->|"9 FK"| seguridad
  habitudes -->|"9 FK"| seguridad
  academico -->|"8 FK"| seguridad
  solicitudes -->|"7 FK"| seguridad
  comunicacion -->|"7 FK"| seguridad
  academico -->|"6 FK"| estudiantes
  estudiantes -->|"5 FK"| academico
  g360 -->|"5 FK"| academico
  solicitudes -->|"4 FK"| ext_contabilidad
  transporte -->|"4 FK"| seguridad
  estudiantes -->|"3 FK"| comunicacion
  g360 -->|"3 FK"| estudiantes
  transporte -->|"3 FK"| estudiantes
  estudiantes -->|"2 FK"| habitudes
  patrocinio -->|"2 FK"| estudiantes
  solicitudes -->|"2 FK"| estudiantes
  operaciones -->|"2 FK"| estudiantes
  seguridad -->|"1 FK"| ext_auth
  estudiantes -->|"1 FK"| patrocinio
  estudiantes -->|"1 FK"| ext_contabilidad
  academico -->|"1 FK"| comunicacion
  habitudes -->|"1 FK"| estudiantes
  patrocinio -->|"1 FK"| comunicacion
  patrocinio -->|"1 FK"| seguridad
  solicitudes -->|"1 FK"| operaciones
  ia -->|"1 FK"| comunicacion
  ia -->|"1 FK"| estudiantes
```

### 1.3 Dominio: Usuarios, roles y seguridad

Identidad de las personas con cuenta, roles y permisos (RBAC), excepciones por persona, verificación en dos pasos, bitácora general y parámetros de la institución.

```mermaid
erDiagram
    usuario {
        uuid id PK
        uuid rol_id FK
        uuid auth_user_id FK
        uuid suspendido_por FK
        text email
        text nombre
        text idioma
        bool activo
    }
    rol {
        uuid id PK
        text nombre
    }
    permiso {
        uuid id PK
        text codigo
    }
    rol_permiso {
        uuid rol_id PK,FK
        uuid permiso_id PK,FK
    }
    usuario_permiso {
        uuid id PK
        uuid usuario_id FK
        uuid permiso_id FK
        uuid otorgado_por FK
        bool concedido
    }
    segundo_factor {
        uuid usuario_id PK,FK
        text metodo
        timestamptz activado_en
    }
    codigo_verificacion {
        uuid id PK
        uuid usuario_id FK
        text codigo_hash
        timestamptz expira_en
        int intentos
    }
    dispositivo_confiable {
        uuid id PK
        uuid usuario_id FK
        text token_hash
        timestamptz ultimo_uso
    }
    audit_log {
        uuid id PK
        uuid usuario_id FK
        text accion
        text entidad
    }
    parametro_institucional {
        text clave PK
        uuid actualizado_por FK
        text valor
    }
    departamento {
        uuid id PK
        text codigo
        text nombre
        bool activo
    }
    departamento_colaborador {
        uuid departamento_id PK,FK
        uuid usuario_id PK,FK
        bool es_responsable
    }
    auth_users |o--o| usuario : "auth_user_id"
    rol ||--o{ usuario : "rol_id"
    usuario |o--o{ usuario : "suspendido_por"
    permiso ||--o{ rol_permiso : "permiso_id"
    rol ||--o{ rol_permiso : "rol_id"
    usuario |o--o{ usuario_permiso : "otorgado_por"
    permiso ||--o{ usuario_permiso : "permiso_id"
    usuario ||--o{ usuario_permiso : "usuario_id"
    usuario ||--o| segundo_factor : "usuario_id"
    usuario ||--o{ codigo_verificacion : "usuario_id"
    usuario ||--o{ dispositivo_confiable : "usuario_id"
    usuario |o--o{ audit_log : "usuario_id"
    usuario |o--o{ parametro_institucional : "actualizado_por"
    departamento ||--o{ departamento_colaborador : "departamento_id"
    usuario ||--o{ departamento_colaborador : "usuario_id"
```

**Lectura del diagrama.** `usuario` es la entidad más referenciada del modelo: casi todos los dominios la apuntan para registrar quién creó, revisó o aprobó algo. Se enlaza 1:1 con `auth.users` (credencial de Supabase Auth). `rol_permiso` resuelve la relación N:M entre roles y permisos, y `usuario_permiso` las excepciones por persona. `segundo_factor` es 1:1 con `usuario` (su PK es la FK). `_migracion` es la tabla de control del ejecutor de migraciones y no se relaciona con ninguna otra, por eso no aparece en el diagrama. Entidades de otros dominios o esquemas mostradas como enlace: `auth.users`.

### 1.4 Dominio: Estudiantes y expedientes

Expediente administrativo del becado: datos personales, familia, vivienda, salud, situación socioeconómica, etapas del expediente, entrevista de ingreso, servicio mensual y costo por estudiante.

```mermaid
erDiagram
    estudiante {
        uuid id PK
        uuid foto_id FK
        uuid patrocinador_id FK
        uuid imagen_habitudes_id FK
        uuid expediente_id FK
        uuid usuario_id FK
        uuid universidad_id FK
        uuid carrera_id FK
        uuid pensum_id FK
        uuid reclutado_por FK
        uuid liceo_id FK
        uuid filtro_habitudes_por FK
        uuid validado_admin_por FK
        uuid academia_id FK
        uuid visita_reclutamiento_id FK
        text nombre
        enum tipo
        enum estado
        jsonb metadata
    }
    familiar {
        uuid id PK
        uuid estudiante_id FK
        enum parentesco
        text nombre
    }
    perfil_vivienda {
        uuid estudiante_id PK,FK
        text municipio
    }
    perfil_salud {
        uuid estudiante_id PK,FK
    }
    perfil_socioeconomico {
        uuid estudiante_id PK,FK
    }
    estudiante_etapa {
        bigint id PK
        uuid estudiante_id FK
        uuid usuario_id FK
        enum estado_nuevo
    }
    estudiante_cambio_plan {
        uuid id PK
        uuid estudiante_id FK
        uuid usuario_id FK
    }
    entrevista_ingreso {
        uuid id PK
        uuid estudiante_id FK
        uuid realizada_por FK
        text transcripcion
    }
    registro_servicio {
        uuid id PK
        uuid estudiante_id FK
        text mes
        bool hizo_servicio
        bool asistio_reunion
    }
    servicio_mensual_fecha {
        text mes PK
        uuid actualizado_por FK
    }
    evidencia_servicio {
        uuid id PK
        uuid estudiante_id FK
        uuid revisado_por FK
        text mes
        text archivo_ruta
        text archivo_tipo
        text estado
    }
    estudiante_material_costo {
        uuid id PK
        uuid estudiante_id FK
        uuid articulo_id FK
        uuid creado_por FK
        uuid anulado_por FK
        varchar concepto
        int cantidad
        numeric costo_unitario_dop
        date fecha
    }
    estudiante_transporte_costo {
        uuid id PK
        uuid estudiante_id FK
        uuid periodo_id FK
        uuid creado_por FK
        uuid anulado_por FK
        smallint dias_asignados
        numeric costo_asignado_dop
    }
    academia |o--o{ estudiante : "academia_id"
    carrera |o--o{ estudiante : "carrera_id"
    documento |o--o{ estudiante : "expediente_id"
    usuario |o--o{ estudiante : "filtro_habitudes_por"
    documento |o--o{ estudiante : "foto_id"
    documento |o--o{ estudiante : "imagen_habitudes_id"
    habitudes_liceo |o--o{ estudiante : "liceo_id"
    patrocinador |o--o{ estudiante : "patrocinador_id"
    pensum |o--o{ estudiante : "pensum_id"
    usuario |o--o{ estudiante : "reclutado_por"
    universidad |o--o{ estudiante : "universidad_id"
    usuario |o--o| estudiante : "usuario_id"
    usuario |o--o{ estudiante : "validado_admin_por"
    habitudes_visita_evidencia |o--o{ estudiante : "visita_reclutamiento_id"
    estudiante ||--o{ familiar : "estudiante_id"
    estudiante ||--o| perfil_vivienda : "estudiante_id"
    estudiante ||--o| perfil_salud : "estudiante_id"
    estudiante ||--o| perfil_socioeconomico : "estudiante_id"
    estudiante ||--o{ estudiante_etapa : "estudiante_id"
    usuario |o--o{ estudiante_etapa : "usuario_id"
    estudiante ||--o{ estudiante_cambio_plan : "estudiante_id"
    usuario |o--o{ estudiante_cambio_plan : "usuario_id"
    estudiante ||--o{ entrevista_ingreso : "estudiante_id"
    usuario |o--o{ entrevista_ingreso : "realizada_por"
    estudiante ||--o{ registro_servicio : "estudiante_id"
    usuario |o--o{ servicio_mensual_fecha : "actualizado_por"
    estudiante ||--o{ evidencia_servicio : "estudiante_id"
    usuario |o--o{ evidencia_servicio : "revisado_por"
    usuario |o--o{ estudiante_material_costo : "anulado_por"
    contabilidad_articulo |o--o{ estudiante_material_costo : "articulo_id"
    usuario |o--o{ estudiante_material_costo : "creado_por"
    estudiante ||--o{ estudiante_material_costo : "estudiante_id"
    usuario |o--o{ estudiante_transporte_costo : "anulado_por"
    usuario |o--o{ estudiante_transporte_costo : "creado_por"
    estudiante ||--o{ estudiante_transporte_costo : "estudiante_id"
    periodo ||--o{ estudiante_transporte_costo : "periodo_id"
```

**Lectura del diagrama.** `estudiante` es el centro del expediente. Los perfiles de vivienda, salud y situación socioeconómica son 1:1 (la PK de cada perfil es la FK al estudiante), mientras que familiares, etapas, entrevistas, cambios de plan, servicio mensual y costos son 1:N. El estudiante apunta a su universidad, carrera y pénsum (dominio académico), a su liceo y a la visita en que se le reclutó (Habitudes) y a su patrocinador. Entidades de otros dominios o esquemas mostradas como enlace: `academia`, `carrera`, `contabilidad.articulo`, `documento`, `habitudes_liceo`, `habitudes_visita_evidencia`, `patrocinador`, `pensum`, `periodo`, `universidad`, `usuario`.

### 1.5 Dominio: Académico universitario

Catálogo de universidades, carreras y pénsum; períodos, materias e inscripciones; historial y resultados por materia; carga de calificaciones, récord del liceo y asistencia a las materias.

```mermaid
erDiagram
    universidad {
        uuid id PK
        text siglas
        text nombre
        text regimen
        bool activa
    }
    carrera {
        uuid id PK
        uuid universidad_id FK
        text nombre
        bool activa
    }
    pensum {
        uuid id PK
        uuid carrera_id FK
        text version
        bool vigente
    }
    pensum_materia {
        uuid id PK
        uuid pensum_id FK
        text codigo
        text nombre
        smallint creditos
        array prerrequisitos
    }
    periodo {
        uuid id PK
        text nombre
        date fecha_inicio
        date fecha_fin
        text estado
    }
    materia {
        uuid id PK
        uuid periodo_id FK
        uuid profesor_usuario_id FK
        text nombre
        text estado
        jsonb metadata
    }
    inscripcion {
        uuid id PK
        uuid estudiante_id FK
        uuid materia_id FK
        uuid periodo_id FK
        text estado
    }
    historial_calificacion {
        uuid id PK
        uuid estudiante_id FK
        text cuatrimestre
        text materia
        numeric nota_numerica
        text nota_letra
    }
    resultado_materia {
        uuid id PK
        uuid estudiante_id FK
        uuid archivo_id FK
        text codigo
        text nombre
        smallint creditos
        smallint anio
    }
    archivo_academico {
        uuid id PK
        uuid estudiante_id FK
        uuid pensum_id FK
        uuid subido_por FK
        uuid record_liceo_id FK
        uuid universidad_id FK
        text tipo
        text ruta
        text nombre
        int tamano
    }
    carga_calificaciones {
        uuid id PK
        uuid universidad_id FK
        uuid creado_por FK
        uuid confirmada_por FK
        smallint anio
        smallint ronda
        text medio
        text estado
    }
    carga_calificaciones_fila {
        uuid id PK
        uuid carga_id FK
        uuid estudiante_id FK
        int orden
        array problemas
    }
    record_liceo {
        uuid id PK
        uuid estudiante_id FK
        uuid confirmado_por FK
        uuid creado_por FK
    }
    record_liceo_grado {
        uuid id PK
        uuid record_id FK
        smallint grado
        smallint anio_inicio
        smallint anio_fin
        text centro
    }
    record_liceo_nota {
        uuid id PK
        uuid grado_id FK
        smallint orden
        text materia
        bool es_modulo
        numeric nota
    }
    sesion_materia {
        uuid id PK
        uuid materia_id FK
        uuid periodo_id FK
        uuid creado_por FK
        date fecha
    }
    asistencia_materia {
        uuid sesion_id PK,FK
        uuid inscripcion_id PK,FK
        uuid marcado_por FK
        bool presente
        timestamptz marcado_en
        bool tarde
    }
    academia {
        uuid id PK
        text nombre
        text tipo
        text estado
        jsonb metadata
    }
    material {
        uuid id PK
        uuid academia_id FK
        uuid documento_id FK
        text titulo
        text tipo
        jsonb metadata
    }
    universidad ||--o{ carrera : "universidad_id"
    carrera ||--o{ pensum : "carrera_id"
    pensum ||--o{ pensum_materia : "pensum_id"
    periodo |o--o{ materia : "periodo_id"
    usuario |o--o{ materia : "profesor_usuario_id"
    estudiante ||--o{ inscripcion : "estudiante_id"
    materia ||--o{ inscripcion : "materia_id"
    periodo ||--o{ inscripcion : "periodo_id"
    estudiante ||--o{ historial_calificacion : "estudiante_id"
    archivo_academico |o--o{ resultado_materia : "archivo_id"
    estudiante ||--o{ resultado_materia : "estudiante_id"
    estudiante |o--o{ archivo_academico : "estudiante_id"
    pensum |o--o{ archivo_academico : "pensum_id"
    record_liceo |o--o{ archivo_academico : "record_liceo_id"
    usuario |o--o{ archivo_academico : "subido_por"
    universidad |o--o{ archivo_academico : "universidad_id"
    usuario |o--o{ carga_calificaciones : "confirmada_por"
    usuario |o--o{ carga_calificaciones : "creado_por"
    universidad ||--o{ carga_calificaciones : "universidad_id"
    carga_calificaciones ||--o{ carga_calificaciones_fila : "carga_id"
    estudiante |o--o{ carga_calificaciones_fila : "estudiante_id"
    usuario |o--o{ record_liceo : "confirmado_por"
    usuario |o--o{ record_liceo : "creado_por"
    estudiante ||--o| record_liceo : "estudiante_id"
    record_liceo ||--o{ record_liceo_grado : "record_id"
    record_liceo_grado ||--o{ record_liceo_nota : "grado_id"
    usuario |o--o{ sesion_materia : "creado_por"
    materia ||--o{ sesion_materia : "materia_id"
    periodo ||--o{ sesion_materia : "periodo_id"
    inscripcion ||--o{ asistencia_materia : "inscripcion_id"
    usuario |o--o{ asistencia_materia : "marcado_por"
    sesion_materia ||--o{ asistencia_materia : "sesion_id"
    academia ||--o{ material : "academia_id"
    documento |o--o{ material : "documento_id"
```

**Lectura del diagrama.** El catálogo se encadena `universidad` → `carrera` → `pensum` → `pensum_materia`. El rendimiento se guarda por intento en `resultado_materia`, que puede provenir de un `archivo_academico` leído; la carga masiva pasa por `carga_calificaciones` y sus filas antes de confirmarse. El récord del liceo se descompone en grados y notas. `materia` e `inscripcion` cuelgan de `periodo`, y la asistencia se registra por `sesion_materia`. Entidades de otros dominios o esquemas mostradas como enlace: `documento`, `estudiante`, `usuario`.

### 1.6 Dominio: Global Effect 360 y aula virtual

Programa formativo propio de la Fundación (Global Effect 360) y aula virtual: materias, prematrícula, sesiones, asistencia, tareas, entregas, exámenes y plantillas.

```mermaid
erDiagram
    materia_360 {
        uuid id PK
        uuid docente_id FK
        text nombre
        int creditos
        bool activa
        int orden
    }
    inscripcion_360 {
        uuid id PK
        uuid estudiante_id FK
        uuid materia_id FK
        uuid periodo_id FK
        uuid decidida_por FK
        text estado
        int ronda
    }
    ventana_prematricula {
        uuid id PK
        uuid periodo_id FK
        timestamptz abre
        timestamptz cierra
        bool activa
        int ronda
    }
    sesion_360 {
        uuid id PK
        uuid materia_360_id FK
        uuid periodo_id FK
        uuid creado_por FK
        date fecha
    }
    asistencia_360 {
        uuid sesion_id PK,FK
        uuid inscripcion_id PK,FK
        uuid marcado_por FK
        bool presente
        timestamptz marcado_en
        bool tarde
    }
    asignacion {
        uuid id PK
        uuid materia_id FK
        uuid materia_360_id FK
        uuid creada_por_id FK
        uuid periodo_id FK
        text titulo
        enum tipo
        timestamptz fecha_publicacion
        int limite_mb
    }
    entrega_estudiante {
        uuid id PK
        uuid asignacion_id FK
        uuid estudiante_id FK
        uuid revisada_por_id FK
        enum estado
    }
    examen_config {
        uuid asignacion_id PK,FK
        int intentos_max
        text cuenta_intento
        text navegacion
        text revision
    }
    examen_pregunta {
        uuid id PK
        uuid asignacion_id FK
        int orden
        text tipo
        text enunciado
        numeric puntos
    }
    examen_intento {
        uuid id PK
        uuid asignacion_id FK
        uuid estudiante_id FK
        int numero
        text estado
        array orden_preguntas
        timestamptz iniciado_en
    }
    examen_respuesta {
        uuid intento_id PK,FK
        uuid pregunta_id PK,FK
        uuid revisada_por_id FK
    }
    examen_plantilla {
        uuid id PK
        uuid usuario_id FK
        text titulo
        jsonb config
        jsonb preguntas
    }
    examen_origen {
        uuid asignacion_id PK,FK
        uuid plantilla_id FK
        jsonb config
    }
    tarea_plantilla {
        uuid id PK
        uuid usuario_id FK
        text titulo
        numeric puntaje_maximo
        text modo_entrega
        array formatos
    }
    usuario |o--o{ materia_360 : "docente_id"
    usuario |o--o{ inscripcion_360 : "decidida_por"
    estudiante ||--o{ inscripcion_360 : "estudiante_id"
    materia_360 ||--o{ inscripcion_360 : "materia_id"
    periodo ||--o{ inscripcion_360 : "periodo_id"
    periodo ||--o{ ventana_prematricula : "periodo_id"
    usuario |o--o{ sesion_360 : "creado_por"
    materia_360 ||--o{ sesion_360 : "materia_360_id"
    periodo ||--o{ sesion_360 : "periodo_id"
    inscripcion_360 ||--o{ asistencia_360 : "inscripcion_id"
    usuario |o--o{ asistencia_360 : "marcado_por"
    sesion_360 ||--o{ asistencia_360 : "sesion_id"
    usuario |o--o{ asignacion : "creada_por_id"
    materia_360 |o--o{ asignacion : "materia_360_id"
    materia |o--o{ asignacion : "materia_id"
    periodo |o--o{ asignacion : "periodo_id"
    asignacion ||--o{ entrega_estudiante : "asignacion_id"
    estudiante ||--o{ entrega_estudiante : "estudiante_id"
    usuario |o--o{ entrega_estudiante : "revisada_por_id"
    asignacion ||--o| examen_config : "asignacion_id"
    asignacion ||--o{ examen_pregunta : "asignacion_id"
    asignacion ||--o{ examen_intento : "asignacion_id"
    estudiante ||--o{ examen_intento : "estudiante_id"
    examen_intento ||--o{ examen_respuesta : "intento_id"
    examen_pregunta ||--o{ examen_respuesta : "pregunta_id"
    usuario |o--o{ examen_respuesta : "revisada_por_id"
    usuario ||--o{ examen_plantilla : "usuario_id"
    asignacion ||--o| examen_origen : "asignacion_id"
    examen_plantilla |o--o{ examen_origen : "plantilla_id"
    usuario ||--o{ tarea_plantilla : "usuario_id"
```

**Lectura del diagrama.** Global Effect 360 sigue el mismo patrón que las materias universitarias: catálogo (`materia_360`), inscripción por período, sesiones y asistencia. El aula virtual gira alrededor de `asignacion` (tarea, material, anuncio o examen), que puede pertenecer a una materia universitaria o a una de 360; las entregas y todo el módulo de exámenes (configuración 1:1, preguntas, intentos, respuestas) cuelgan de ella. Entidades de otros dominios o esquemas mostradas como enlace: `estudiante`, `materia`, `periodo`, `usuario`.

### 1.7 Dominio: Habitudes

Programa Habitudes en liceos públicos: liceos, profesores y estudiantes asignados, horario de clases, períodos sin clases, recursos compartidos y evidencias de las visitas.

```mermaid
erDiagram
    habitudes_liceo {
        uuid id PK
        text nombre
        text distrito_educativo
        bool activo
        text municipio
    }
    habitudes_liceo_profesor {
        uuid id PK
        uuid liceo_id FK
        uuid profesor_id FK
        uuid asignado_por FK
        text tanda
        text materia_taller
        bool activo
        timestamptz asignado_en
    }
    habitudes_liceo_estudiante {
        uuid id PK
        uuid liceo_id FK
        uuid estudiante_id FK
        uuid registrado_por FK
        bool activo
        timestamptz registrado_en
    }
    habitudes_horario {
        uuid id PK
        uuid profesor_id FK
        uuid liceo_id FK
        uuid creado_por FK
        smallint dia_semana
        time hora_inicio
        time hora_fin
        bool activo
    }
    habitudes_periodo_sin_clases {
        uuid id PK
        uuid profesor_id FK
        uuid creado_por FK
        date desde
        date hasta
    }
    habitudes_recurso {
        uuid id PK
        uuid subido_por_id FK
        text titulo
        text categoria
        text formato
        text archivo_url
    }
    habitudes_visita_evidencia {
        uuid id PK
        uuid liceo_id FK
        uuid facilitador_id FK
        uuid horario_id FK
        date fecha_visita
        text tema_impartido
        text tanda
        int estudiantes_impactados
    }
    usuario |o--o{ habitudes_liceo_profesor : "asignado_por"
    habitudes_liceo ||--o{ habitudes_liceo_profesor : "liceo_id"
    usuario ||--o{ habitudes_liceo_profesor : "profesor_id"
    estudiante ||--o{ habitudes_liceo_estudiante : "estudiante_id"
    habitudes_liceo ||--o{ habitudes_liceo_estudiante : "liceo_id"
    usuario |o--o{ habitudes_liceo_estudiante : "registrado_por"
    usuario |o--o{ habitudes_horario : "creado_por"
    habitudes_liceo ||--o{ habitudes_horario : "liceo_id"
    usuario ||--o{ habitudes_horario : "profesor_id"
    usuario |o--o{ habitudes_periodo_sin_clases : "creado_por"
    usuario |o--o{ habitudes_periodo_sin_clases : "profesor_id"
    usuario |o--o{ habitudes_recurso : "subido_por_id"
    usuario ||--o{ habitudes_visita_evidencia : "facilitador_id"
    habitudes_horario |o--o{ habitudes_visita_evidencia : "horario_id"
    habitudes_liceo ||--o{ habitudes_visita_evidencia : "liceo_id"
```

**Lectura del diagrama.** `habitudes_liceo` es el centro: a él se asignan profesores y estudiantes (relaciones N:M con atributos), su horario y las evidencias de cada visita. Los recursos compartidos y los períodos sin clases solo se relacionan con la persona que los registró. Entidades de otros dominios o esquemas mostradas como enlace: `estudiante`, `usuario`.

### 1.8 Dominio: Patrocinio

Patrocinadores, asignación de becas a estudiantes y cartas mensuales de los becados a sus patrocinadores.

```mermaid
erDiagram
    patrocinador {
        uuid id PK
        text nombre
        enum tipo
        text estado
        jsonb metadata
    }
    asignacion_beca {
        uuid id PK
        uuid estudiante_id FK
        uuid patrocinador_id FK
        numeric monto
        date fecha_inicio
        text estado
    }
    correo_patrocinador {
        uuid id PK
        uuid estudiante_id FK
        uuid asignacion_id FK
        uuid patrocinador_id FK
        uuid revisado_por FK
        uuid correo_cola_id FK
        text message_id
        text remitente
        text mes
        bool a_tiempo
    }
    estudiante ||--o{ asignacion_beca : "estudiante_id"
    patrocinador ||--o{ asignacion_beca : "patrocinador_id"
    asignacion_beca |o--o{ correo_patrocinador : "asignacion_id"
    correo_cola |o--o{ correo_patrocinador : "correo_cola_id"
    estudiante |o--o{ correo_patrocinador : "estudiante_id"
    patrocinador |o--o{ correo_patrocinador : "patrocinador_id"
    usuario |o--o{ correo_patrocinador : "revisado_por"
```

**Lectura del diagrama.** Un patrocinador financia a varios estudiantes mediante `asignacion_beca` (N:M con atributos de monto y fechas). Las cartas mensuales (`correo_patrocinador`) se relacionan con el estudiante, la asignación, el patrocinador y el correo de salida en cola. Entidades de otros dominios o esquemas mostradas como enlace: `correo_cola`, `estudiante`, `usuario`.

### 1.9 Dominio: Solicitudes, rendiciones y enlace con contabilidad

Trámites con flujo de aprobación (compras, materiales, pasajes, constancias), sus pasos y adjuntos, y la rendición de gastos del personal, que enlaza con el esquema `contabilidad`.

```mermaid
erDiagram
    solicitud {
        uuid id PK
        uuid solicitante_id FK
        uuid estudiante_id FK
        uuid responsable_id FK
        uuid tipo_material_id FK
        uuid proveedor_id FK
        uuid lugar_pasaje_id FK
        uuid entregado_por FK
        uuid fondo_pasaje_id FK
        bigint folio
        text tipo
        text estado
        text titulo
    }
    solicitud_paso {
        uuid id PK
        uuid solicitud_id FK
        uuid usuario_id FK
        text estado_nuevo
    }
    solicitud_adjunto {
        uuid id PK
        uuid solicitud_id FK
        uuid subido_por FK
        text ruta
        text nombre
        text formato
        int tamano_bytes
    }
    lugar_pasaje {
        uuid id PK
        text nombre
        numeric monto
        bool activo
        bool multiplicar_por_dias
    }
    tipo_material {
        uuid id PK
        text nombre
        bool activo
    }
    rendicion_gasto {
        uuid id PK
        uuid empleado_id FK
        uuid programa_id FK
        uuid factura_proveedor_id FK
        uuid movimiento_caja_id FK
        uuid revisado_por FK
        uuid solicitud_id FK
        uuid estudiante_id FK
        text codigo
        text proveedor_nombre
        date fecha_comprobante
        text moneda
    }
    usuario |o--o{ solicitud : "entregado_por"
    estudiante |o--o{ solicitud : "estudiante_id"
    contabilidad_fondo_pasaje |o--o{ solicitud : "fondo_pasaje_id"
    lugar_pasaje |o--o{ solicitud : "lugar_pasaje_id"
    contabilidad_proveedor |o--o{ solicitud : "proveedor_id"
    usuario |o--o{ solicitud : "responsable_id"
    usuario |o--o{ solicitud : "solicitante_id"
    tipo_material |o--o{ solicitud : "tipo_material_id"
    solicitud ||--o{ solicitud_paso : "solicitud_id"
    usuario |o--o{ solicitud_paso : "usuario_id"
    solicitud ||--o| solicitud_adjunto : "solicitud_id"
    usuario |o--o{ solicitud_adjunto : "subido_por"
    usuario ||--o{ rendicion_gasto : "empleado_id"
    estudiante |o--o{ rendicion_gasto : "estudiante_id"
    contabilidad_factura_proveedor |o--o{ rendicion_gasto : "factura_proveedor_id"
    contabilidad_caja_movimiento |o--o{ rendicion_gasto : "movimiento_caja_id"
    proyecto |o--o{ rendicion_gasto : "programa_id"
    usuario |o--o{ rendicion_gasto : "revisado_por"
    solicitud |o--o{ rendicion_gasto : "solicitud_id"
```

**Lectura del diagrama.** `solicitud` guarda el trámite y `solicitud_paso` cada decisión, lo que permite reconstruir quién revisó y aprobó. Los catálogos de lugares de pasaje y tipos de material alimentan las solicitudes. `rendicion_gasto` enlaza el gasto del personal con el esquema `contabilidad` (movimiento de caja y factura del proveedor) y con la solicitud que lo originó. Entidades de otros dominios o esquemas mostradas como enlace: `contabilidad.caja_movimiento`, `contabilidad.factura_proveedor`, `contabilidad.fondo_pasaje`, `contabilidad.proveedor`, `estudiante`, `proyecto`, `usuario`.

### 1.10 Dominio: Operaciones: proyectos, tareas, agenda e inventario

Proyectos con fases, hitos, actividades y tareas; agenda institucional (eventos y reuniones); motor de prioridades de Inicio; bitácora diaria del personal e inventario de activos con QR.

```mermaid
erDiagram
    proyecto {
        uuid id PK
        uuid responsable_id FK
        text nombre
        text estado
        jsonb metadata
    }
    proyecto_fase {
        uuid id PK
        uuid proyecto_id FK
        text nombre
        int orden
    }
    proyecto_hito {
        uuid id PK
        uuid proyecto_id FK
        text nombre
        date fecha
        bool alcanzado
    }
    proyecto_miembro {
        uuid proyecto_id PK,FK
        uuid usuario_id PK,FK
        uuid asignado_por FK
    }
    proyecto_rol {
        uuid proyecto_id PK,FK
        text rol PK
        uuid asignado_por FK
    }
    actividad {
        uuid id PK
        uuid proyecto_id FK
        uuid responsable_id FK
        text nombre
        text estado
        text prioridad
    }
    tarea {
        uuid id PK
        uuid proyecto_id FK
        uuid fase_id FK
        uuid tarea_padre_id FK
        uuid actividad_id FK
        text titulo
        text visibilidad
        text estado
        text prioridad
    }
    tarea_asignado {
        uuid tarea_id PK,FK
        uuid usuario_id PK,FK
        uuid asignado_por FK
    }
    tarea_comentario {
        uuid id PK
        uuid tarea_id FK
        uuid usuario_id FK
        text texto
    }
    tarea_dependencia {
        uuid tarea_origen_id PK,FK
        uuid tarea_destino_id PK,FK
        text tipo
        int dias_retraso
    }
    colaborador_bitacora_diaria {
        uuid id PK
        uuid usuario_id FK
        uuid tarea_id FK
        date fecha
        text descripcion
        int minutos_dedicados
    }
    evento {
        uuid id PK
        uuid tarea_id FK
        text titulo
        text tipo
        date fecha
        text estado
    }
    reunion {
        uuid id PK
        uuid organizador_usuario_id FK
        uuid estudiante_id FK
        bigint folio
        text titulo
        text tipo
        text modalidad
    }
    reunion_participante {
        uuid id PK
        uuid reunion_id FK
        uuid usuario_id FK
        uuid estudiante_id FK
        text rol_en_reunion
        text asistencia
    }
    prioridad_pospuesta {
        uuid user_id PK,FK
        text item_id PK
        date hasta
        timestamptz creada_en
    }
    responsabilidades_personal {
        uuid user_id PK,FK
        text tipo_prioridad PK
    }
    inventario_activo {
        uuid id PK
        uuid responsable_id FK
        uuid creado_por FK
        varchar codigo
        text nombre
        varchar categoria
        text ubicacion
    }
    inventario_historial {
        uuid id PK
        uuid activo_id FK
        uuid usuario_id FK
        uuid responsable_anterior_id FK
        uuid responsable_nuevo_id FK
        varchar accion
    }
    usuario |o--o{ proyecto : "responsable_id"
    proyecto ||--o{ proyecto_fase : "proyecto_id"
    proyecto ||--o{ proyecto_hito : "proyecto_id"
    usuario |o--o{ proyecto_miembro : "asignado_por"
    proyecto ||--o{ proyecto_miembro : "proyecto_id"
    usuario ||--o{ proyecto_miembro : "usuario_id"
    usuario |o--o{ proyecto_rol : "asignado_por"
    proyecto ||--o{ proyecto_rol : "proyecto_id"
    proyecto ||--o{ actividad : "proyecto_id"
    usuario |o--o{ actividad : "responsable_id"
    actividad |o--o{ tarea : "actividad_id"
    proyecto_fase |o--o{ tarea : "fase_id"
    proyecto |o--o{ tarea : "proyecto_id"
    tarea |o--o{ tarea : "tarea_padre_id"
    usuario |o--o{ tarea_asignado : "asignado_por"
    tarea ||--o{ tarea_asignado : "tarea_id"
    usuario ||--o{ tarea_asignado : "usuario_id"
    tarea ||--o{ tarea_comentario : "tarea_id"
    usuario |o--o{ tarea_comentario : "usuario_id"
    tarea ||--o{ tarea_dependencia : "tarea_destino_id"
    tarea ||--o{ tarea_dependencia : "tarea_origen_id"
    tarea |o--o{ colaborador_bitacora_diaria : "tarea_id"
    usuario ||--o{ colaborador_bitacora_diaria : "usuario_id"
    tarea |o--o{ evento : "tarea_id"
    estudiante |o--o{ reunion : "estudiante_id"
    usuario ||--o{ reunion : "organizador_usuario_id"
    estudiante |o--o{ reunion_participante : "estudiante_id"
    reunion ||--o{ reunion_participante : "reunion_id"
    usuario |o--o{ reunion_participante : "usuario_id"
    usuario ||--o{ prioridad_pospuesta : "user_id"
    usuario ||--o{ responsabilidades_personal : "user_id"
    usuario |o--o{ inventario_activo : "creado_por"
    usuario |o--o{ inventario_activo : "responsable_id"
    inventario_activo ||--o{ inventario_historial : "activo_id"
    usuario |o--o{ inventario_historial : "responsable_anterior_id"
    usuario |o--o{ inventario_historial : "responsable_nuevo_id"
    usuario |o--o{ inventario_historial : "usuario_id"
```

**Lectura del diagrama.** Los proyectos se descomponen en fases, hitos, actividades y tareas; `tarea` admite subtareas (autorrelación) y dependencias para el Gantt. Las personas se vinculan a proyectos y tareas por relaciones N:M. Las reuniones tienen participantes que pueden ser personal o estudiantes. El inventario de activos y su historial completan el dominio. Entidades de otros dominios o esquemas mostradas como enlace: `estudiante`, `usuario`.

### 1.11 Dominio: Transporte y comedor

Transporte institucional (rutas, paradas, horarios, inscripciones, viajes, posiciones GPS, avisos e incidencias) y la inscripción diaria al comedor. Son procesos independientes: no comparten tablas ni llaves.

```mermaid
erDiagram
    transporte_ruta {
        uuid id PK
        varchar codigo
        varchar nombre
        varchar sentido
        bool activo
    }
    transporte_parada {
        uuid id PK
        uuid ruta_id FK
        int orden
        varchar nombre
        numeric lat
        numeric lng
    }
    transporte_horario {
        uuid id PK
        uuid ruta_id FK
        varchar codigo
        varchar nombre
        time hora_salida
        time hora_llegada_estimada
    }
    transporte_inscripcion_recurrente {
        uuid id PK
        uuid estudiante_id FK
        uuid horario_id FK
        uuid parada_abordaje_id FK
        uuid parada_destino_id FK
        smallint dia_semana
        bool activo
    }
    transporte_inscripcion_diaria {
        uuid id PK
        uuid horario_id FK
        uuid estudiante_id FK
        uuid parada_abordaje_id FK
        uuid parada_destino_id FK
        uuid inscrito_por FK
        date fecha
        varchar nombre_beneficiario
        bool presente
        varchar via
    }
    transporte_viaje {
        uuid id PK
        uuid horario_id FK
        uuid chofer_id FK
        uuid parada_actual_id FK
        date fecha
        varchar estado
    }
    transporte_posicion {
        bigint id PK
        uuid viaje_id FK
        numeric lat
        numeric lng
        timestamptz registrado_en
    }
    transporte_aviso {
        uuid id PK
        uuid viaje_id FK
        uuid parada_id FK
        text tipo
    }
    transporte_incidencia {
        uuid id PK
        uuid viaje_id FK
        uuid chofer_id FK
        varchar tipo
        text descripcion
    }
    inscripcion_comida {
        uuid id PK
        uuid estudiante_id FK
        uuid revisado_por FK
        text nombre
        date fecha
        text hora_inscripcion
        bool confirmado
    }
    transporte_ruta ||--o{ transporte_parada : "ruta_id"
    transporte_ruta ||--o{ transporte_horario : "ruta_id"
    estudiante ||--o{ transporte_inscripcion_recurrente : "estudiante_id"
    transporte_horario ||--o{ transporte_inscripcion_recurrente : "horario_id"
    transporte_parada ||--o{ transporte_inscripcion_recurrente : "parada_abordaje_id"
    transporte_parada ||--o{ transporte_inscripcion_recurrente : "parada_destino_id"
    estudiante |o--o{ transporte_inscripcion_diaria : "estudiante_id"
    transporte_horario ||--o{ transporte_inscripcion_diaria : "horario_id"
    usuario |o--o{ transporte_inscripcion_diaria : "inscrito_por"
    transporte_parada ||--o{ transporte_inscripcion_diaria : "parada_abordaje_id"
    transporte_parada ||--o{ transporte_inscripcion_diaria : "parada_destino_id"
    usuario ||--o{ transporte_viaje : "chofer_id"
    transporte_horario ||--o{ transporte_viaje : "horario_id"
    transporte_parada |o--o{ transporte_viaje : "parada_actual_id"
    transporte_viaje ||--o{ transporte_posicion : "viaje_id"
    transporte_parada |o--o{ transporte_aviso : "parada_id"
    transporte_viaje ||--o{ transporte_aviso : "viaje_id"
    usuario ||--o{ transporte_incidencia : "chofer_id"
    transporte_viaje ||--o{ transporte_incidencia : "viaje_id"
    estudiante |o--o{ inscripcion_comida : "estudiante_id"
    usuario |o--o{ inscripcion_comida : "revisado_por"
```

**Lectura del diagrama.** La estructura del transporte es jerárquica: ruta → paradas y horarios → inscripciones (recurrentes o diarias) y viajes → posiciones GPS, avisos e incidencias. `inscripcion_comida` pertenece al mismo dominio de servicios pero no tiene ninguna relación con las tablas de transporte: son procesos independientes. Entidades de otros dominios o esquemas mostradas como enlace: `estudiante`, `usuario`.

### 1.12 Dominio: Elly AI (inteligencia artificial)

Asistente Elly AI: agentes por rol, conversaciones y mensajes, acciones propuestas con aprobación humana y cadena SHA-256, consumo y cuotas, uso de voz, adjuntos, base de conocimiento y extracciones OCR.

```mermaid
erDiagram
    ai_agente {
        text clave PK
        uuid updated_by FK
        array roles
        int limite_hora
        array herramientas
        bool activo
    }
    conversacion_ia {
        uuid id PK
        uuid usuario_id FK
        text ambito
    }
    mensaje_ia {
        uuid id PK
        uuid conversacion_id FK
        text rol
        text contenido
    }
    ai_accion {
        uuid id PK
        uuid conversacion_id FK
        uuid usuario_id FK
        text agente_clave FK
        uuid aprobador_id FK
        text herramienta
        text estado
        bool reversible
    }
    ai_uso {
        uuid id PK
        uuid usuario_id FK
        text agente_clave FK
        uuid conversacion_id FK
        text rol
        text modelo
        int tokens_entrada
        int tokens_salida
    }
    ai_uso_voz {
        uuid id PK
        uuid usuario_id FK
        int caracteres
        int latencia_ms
        numeric costo_usd
        bool ok
    }
    ai_cuota {
        uuid id PK
        uuid usuario_id FK
        uuid anulada_por FK
        bigint tokens_mes
        int aviso_pct
    }
    ai_precio_modelo {
        text modelo PK
        numeric usd_entrada_mtok
        numeric usd_salida_mtok
        numeric usd_cache_lectura_mtok
        date vigente_desde
    }
    ia_adjunto {
        uuid id PK
        uuid usuario_id FK
        text mime
        text nombre
        text contenido
    }
    fragmento_conocimiento {
        uuid id PK
        uuid creado_por FK
        text fuente_tipo
        text contenido
        array agentes
        bool activo
    }
    extraccion_ocr {
        uuid id PK
        uuid documento_id FK
        uuid estudiante_id FK
        uuid creado_por_id FK
        text estado
    }
    usuario |o--o{ ai_agente : "updated_by"
    usuario |o--o{ conversacion_ia : "usuario_id"
    conversacion_ia ||--o{ mensaje_ia : "conversacion_id"
    ai_agente |o--o{ ai_accion : "agente_clave"
    usuario |o--o{ ai_accion : "aprobador_id"
    conversacion_ia |o--o{ ai_accion : "conversacion_id"
    usuario |o--o{ ai_accion : "usuario_id"
    ai_agente |o--o{ ai_uso : "agente_clave"
    conversacion_ia |o--o{ ai_uso : "conversacion_id"
    usuario |o--o{ ai_uso : "usuario_id"
    usuario |o--o{ ai_uso_voz : "usuario_id"
    usuario |o--o{ ai_cuota : "anulada_por"
    usuario |o--o{ ai_cuota : "usuario_id"
    usuario ||--o{ ia_adjunto : "usuario_id"
    usuario |o--o{ fragmento_conocimiento : "creado_por"
    usuario |o--o{ extraccion_ocr : "creado_por_id"
    documento |o--o{ extraccion_ocr : "documento_id"
    estudiante |o--o{ extraccion_ocr : "estudiante_id"
```

**Lectura del diagrama.** Cada conversación pertenece a una persona y tiene mensajes; el consumo (`ai_uso`) y las acciones (`ai_accion`) se relacionan con la conversación, el agente y la persona. `ai_accion` registra también quién aprobó y guarda el hash propio y el del registro anterior. `fragmento_conocimiento` y `extraccion_ocr` completan el dominio; la segunda enlaza con el estudiante y el documento leído cuando aplica. Entidades de otros dominios o esquemas mostradas como enlace: `documento`, `estudiante`, `usuario`.

### 1.13 Dominio: Comunicación, archivos y sitio público

Notificaciones internas, cola de correo, avisos push, chat interno, documentos almacenados y contenidos del sitio público (noticias y portada).

```mermaid
erDiagram
    notificacion {
        uuid id PK
        uuid usuario_id FK
        text titulo
        text mensaje
        text tipo
        bool leida
    }
    correo_cola {
        uuid id PK
        uuid notificacion_id FK
        text destinatario
        text asunto
        text cuerpo_html
        text estado
    }
    usuario_push_subscription {
        uuid id PK
        uuid usuario_id FK
        text endpoint
        text p256dh
        text auth
        bool activa
    }
    push_despacho {
        int id PK
        timestamptz ultimo
    }
    push_recordatorio {
        text clave PK
        timestamptz enviado_en
    }
    chat_canal {
        uuid id PK
        uuid departamento_id FK
        uuid creado_por FK
        text tipo
    }
    chat_participante {
        uuid canal_id PK,FK
        uuid usuario_id PK,FK
        text rol
        bool silenciado
        timestamptz unido_el
    }
    chat_mensaje {
        uuid id PK
        uuid canal_id FK
        uuid remitente_id FK
        uuid documento_id FK
        text tipo
        bool editado
    }
    documento {
        uuid id PK
        uuid subido_por_id FK
        text nombre
        text storage_key
    }
    noticia {
        uuid id PK
        text titulo
        date fecha
        bool publicada
        jsonb metadata
    }
    landing_slide {
        uuid id PK
        text titulo
        int orden
        bool activo
    }
    usuario ||--o{ notificacion : "usuario_id"
    notificacion |o--o{ correo_cola : "notificacion_id"
    usuario ||--o{ usuario_push_subscription : "usuario_id"
    usuario ||--o{ chat_canal : "creado_por"
    departamento |o--o{ chat_canal : "departamento_id"
    chat_canal ||--o{ chat_participante : "canal_id"
    usuario ||--o{ chat_participante : "usuario_id"
    chat_canal ||--o{ chat_mensaje : "canal_id"
    documento |o--o{ chat_mensaje : "documento_id"
    usuario ||--o{ chat_mensaje : "remitente_id"
    usuario |o--o{ documento : "subido_por_id"
```

**Lectura del diagrama.** Las notificaciones y la cola de correo son el canal de salida de todos los dominios. El chat interno se organiza en canales con participantes y mensajes. `documento` guarda los metadatos de los archivos de Supabase Storage y es referenciada por el expediente, los materiales y el chat. Las noticias y diapositivas del sitio público no se relacionan con otras tablas. Entidades de otros dominios o esquemas mostradas como enlace: `departamento`, `usuario`.

---

## 2. Diagrama de flujo de datos

El diagrama de flujo de datos (DFD) muestra de dónde vienen los datos, qué procesos los transforman, dónde se
guardan y hacia dónde salen. Se usan los cuatro símbolos de la guía, adaptados a Mermaid: **entidad externa**
(rectángulo con borde doble, `[[ ]]`), **proceso** (rectángulo redondeado, numerado), **almacén de datos**
(cilindro, con las tablas que agrupa) y **flujo** (flecha rotulada con el dato que transporta). El Nivel 0 trata el
sistema como una caja negra; el Nivel 1 lo descompone en sus procesos principales.

### 2.1 Nivel 0: diagrama de contexto

```mermaid
flowchart LR
  OWN[["Owner (dueños de la Fundación)"]]
  DEV[["Developer (equipo de desarrollo)"]]
  ADM[["Admin (administración)"]]
  DOC[["Docente"]]
  EST[["Estudiante"]]
  CON[["Contabilidad"]]
  HAB[["Habitudes y Dir. Habitudes"]]
  CHO[["Chofer"]]
  PUB[["Visitante público"]]
  PAT[["Patrocinador"]]
  DGII[["DGII (Oficina Virtual)"]]
  SUP[["Supabase Auth y Storage"]]
  IAP[["Proveedor de modelos de IA"]]
  ELV[["ElevenLabs (voz)"]]
  RES[["Resend (correo)"]]
  PUSH[["Servicio Web Push"]]

  SYS(("0. Portal GlobalEffect"))

  OWN -->|"decisiones, aprobaciones, configuración"| SYS
  SYS -->|"tablero ejecutivo, reportes, saldos"| OWN
  DEV -->|"parámetros técnicos, agentes de IA, base de conocimiento"| SYS
  SYS -->|"actividad, auditoría, consumo de IA"| DEV
  ADM -->|"expedientes, solicitudes, proyectos, tareas, reuniones"| SYS
  SYS -->|"listados, alertas, reportes"| ADM
  DOC -->|"tareas, exámenes, calificaciones, asistencia"| SYS
  SYS -->|"listas de clase, entregas por calificar"| DOC
  EST -->|"entregas, solicitudes, servicio mensual, preguntas a Elly AI"| SYS
  SYS -->|"notas, historial, horarios, respuestas"| EST
  CON -->|"asientos, facturas, arqueos, conciliaciones, nómina"| SYS
  SYS -->|"estados financieros, libros, archivos 606 y 607"| CON
  HAB -->|"liceos, horarios, evidencias, reclutados"| SYS
  SYS -->|"agenda de visitas, reportes de Habitudes"| HAB
  CHO -->|"viaje iniciado, posición GPS, incidencias, gastos"| SYS
  SYS -->|"pasajeros y paradas del día"| CHO
  PUB -->|"inscripción al comedor, inscripción puntual al transporte"| SYS
  SYS -->|"confirmación, ubicación del autobús"| PUB
  SYS -->|"cartas mensuales de los becados"| PAT
  CON -.->|"archivos 606 y 607 subidos a mano"| DGII
  SYS <-->|"credenciales, sesión, archivos"| SUP
  SYS <-->|"preguntas, documentos para OCR / respuestas, datos leídos"| IAP
  SYS <-->|"texto / audio de la voz de Elly AI"| ELV
  SYS <-->|"correos salientes / cartas entrantes por webhook"| RES
  SYS -->|"avisos urgentes"| PUSH
```

**Explicación.** El sistema intercambia datos con los nueve roles internos, con dos actores sin cuenta (el
visitante de las páginas públicas del comedor y del transporte, y el patrocinador, que recibe las cartas de su
becado por correo) y con servicios externos. Supabase provee la autenticación y el almacenamiento de archivos; los
datos de negocio viven en PostgreSQL y no salen del sistema salvo por los flujos dibujados. El envío de los formatos
606 y 607 a la DGII no es automático: Contabilidad descarga el archivo que genera el sistema y lo sube a la Oficina
Virtual (flecha discontinua). Los proveedores de IA reciben preguntas y documentos y devuelven texto o datos
estructurados; el sistema decide qué se guarda.

### 2.2 Nivel 1: procesos principales

```mermaid
flowchart TB
  %% Entidades externas
  PERS[["Personal interno (owner, admin, contabilidad, habitudes, dir_habitudes, chofer)"]]
  DOC[["Docente"]]
  EST[["Estudiante"]]
  PUB[["Visitante público"]]
  PAT[["Patrocinador"]]
  IAP[["Proveedor de IA"]]
  SUP[["Supabase Auth"]]

  %% Procesos
  P1("1.0 Autenticar y autorizar")
  P2("2.0 Gestionar expedientes y reclutamiento")
  P3("3.0 Gestionar lo académico y el aula virtual")
  P4("4.0 Gestionar solicitudes y rendiciones")
  P5("5.0 Registrar la contabilidad")
  P6("6.0 Gestionar operaciones e Inicio")
  P7("7.0 Operar transporte")
  P8("8.0 Inscribir al comedor")
  P9("9.0 Asistir con Elly AI")
  P10("10.0 Notificar y comunicar")

  %% Almacenes
  D1[("D1 Usuarios y permisos: usuario, rol, rol_permiso, usuario_permiso, segundo_factor")]
  D2[("D2 Expedientes: estudiante, familiar, perfil_*, estudiante_etapa, entrevista_ingreso")]
  D3[("D3 Académico: universidad, pensum, resultado_materia, inscripcion_360, asignacion, entrega_estudiante, examen_*")]
  D4[("D4 Solicitudes: solicitud, solicitud_paso, rendicion_gasto")]
  D5[("D5 Contabilidad: esquema contabilidad, bitacora encadenada")]
  D6[("D6 Operaciones: proyecto, tarea, reunion, evento, inventario_activo")]
  D7[("D7 Transporte: transporte_ruta, transporte_viaje, transporte_posicion")]
  D8[("D8 Comedor: inscripcion_comida")]
  D9[("D9 Elly AI: conversacion_ia, ai_accion, fragmento_conocimiento, extraccion_ocr")]
  D10[("D10 Comunicación: notificacion, correo_cola, correo_patrocinador, chat_mensaje")]
  D11[("D11 Auditoría: audit_log")]

  PERS -->|"correo y contraseña, código del segundo paso"| P1
  DOC -->|"credenciales"| P1
  EST -->|"credenciales"| P1
  P1 <-->|"verificación de sesión"| SUP
  P1 <-->|"perfil, rol, permisos efectivos"| D1

  PERS -->|"ficha, documentos, cambios de etapa"| P2
  P2 <-->|"expediente"| D2
  P2 -->|"documento a leer"| P9

  DOC -->|"tareas, calificaciones, asistencia"| P3
  EST -->|"entregas, respuestas de examen"| P3
  P3 <-->|"materias, notas, entregas"| D3
  P3 -.->|"estudiante inscrito"| D2
  P3 -->|"notas, historial, índice"| EST

  PERS -->|"solicitud, factura, decisión"| P4
  EST -->|"solicitud de pasaje o materiales"| P4
  P4 <-->|"solicitud y sus pasos"| D4
  P4 -->|"gasto aprobado"| P5

  PERS -->|"asientos, arqueos, conciliaciones"| P5
  P5 <-->|"asientos con hash encadenado"| D5
  P5 -->|"estados financieros, 606 y 607"| PERS

  PERS -->|"proyectos, tareas, reuniones, activos"| P6
  P6 <-->|"trabajo y agenda"| D6
  P6 -.->|"pendientes de cada persona"| D4
  P6 -->|"lista de lo que le toca"| PERS

  PERS -->|"viaje, posición GPS, incidencias"| P7
  PUB -->|"inscripción puntual"| P7
  P7 <-->|"rutas, viajes, posiciones"| D7
  P7 -.->|"estudiantes de las cinco zonas"| D2

  PUB -->|"nombre para el almuerzo"| P8
  EST -->|"inscripción al almuerzo"| P8
  P8 <-->|"inscripciones del día"| D8

  EST -->|"pregunta, audio dictado"| P9
  PERS -->|"pregunta, aprobación de acciones"| P9
  P9 <-->|"prompt / respuesta, datos leídos"| IAP
  P9 <-->|"conversaciones, acciones, conocimiento"| D9
  P9 -.->|"lectura según permisos"| D3

  P2 -->|"evento a notificar"| P10
  P4 -->|"evento a notificar"| P10
  P6 -->|"evento a notificar"| P10
  P10 <-->|"avisos y correos en cola"| D10
  P10 -->|"cartas mensuales"| PAT

  P2 -->|"acción sensible"| D11
  P4 -->|"decisión"| D11
  P1 -->|"bloqueo de «Ver como»"| D11
```

**Explicación de los procesos.**

| Proceso | Qué transforma | Entradas principales | Salidas y almacenes |
|---|---|---|---|
| 1.0 Autenticar y autorizar | Convierte credenciales en una sesión con rol y permisos efectivos; exige el segundo paso a los roles que lo tienen activado | Correo y contraseña, código TOTP o por correo | Sesión verificada; lectura de D1; bloqueos de «Ver como» en D11 |
| 2.0 Gestionar expedientes y reclutamiento | Registra al estudiante desde su reclutamiento en un liceo hasta becado activo, con sus etapas y su entrevista de ingreso | Ficha, documentos, decisiones de cada filtro | D2; documentos a 9.0 para OCR; avisos a 10.0 |
| 3.0 Gestionar lo académico y el aula virtual | Calcula historial, índice y alertas; gestiona Global Effect 360, tareas, entregas, exámenes y asistencia | Calificaciones, entregas, asistencia | D3; notas e historial para el estudiante |
| 4.0 Gestionar solicitudes y rendiciones | Lleva cada trámite por sus pasos de revisión y aprobación, sin que nadie apruebe lo propio | Solicitudes, facturas, decisiones | D4; gasto aprobado hacia 5.0; decisiones en D11 |
| 5.0 Registrar la contabilidad | Genera asientos (manuales o automáticos por código de transacción), cuadra cajas y bancos, cierra períodos | Asientos, arqueos, extractos, gastos aprobados | D5 con bitácora encadenada; estados financieros y archivos 606 y 607 |
| 6.0 Gestionar operaciones e Inicio | Organiza proyectos, tareas, reuniones, eventos e inventario y arma, con el motor de prioridades, la lista de lo que le toca a cada persona | Proyectos, tareas, reuniones, activos | D6; lista de Inicio |
| 7.0 Operar transporte | Registra viajes, posiciones GPS e incidencias para las cinco zonas con transporte | Viaje del chofer, inscripciones | D7 |
| 8.0 Inscribir al comedor | Registra la inscripción diaria al almuerzo, también desde la página pública | Nombre o sesión del estudiante | D8 |
| 9.0 Asistir con Elly AI | Responde preguntas con datos que la persona puede ver, propone acciones que la persona aprueba y lee documentos para precargar campos | Pregunta, audio, documento, aprobación | D9; prompt y respuesta con el proveedor de IA |
| 10.0 Notificar y comunicar | Convierte eventos de los demás procesos en notificaciones, correos y avisos push | Eventos de 2.0, 4.0 y 6.0 | D10; cartas a patrocinadores |

**Observaciones de diseño reflejadas en el diagrama.** (1) Comedor (8.0) y transporte (7.0) no comparten almacenes
ni flujos: son servicios independientes. (2) El proceso 9.0 lee los almacenes de otros procesos solo a través de
herramientas sujetas a los permisos de la persona que pregunta, y no escribe en ellos directamente: sus escrituras
son propuestas que vuelven a pasar por el proceso dueño cuando la persona las aprueba. (3) El proceso 1.0 es
transversal: todo flujo de una persona con cuenta hacia los procesos 2.0 a 9.0 pasa antes por él, aunque no se
dibuje cada flecha para mantener el diagrama legible.

### 2.3 Flujo detallado: Elly AI con recuperación de conocimiento

Este flujo corrige el diagrama anterior del proyecto (hoy archivado en `docs/historico/diagrama-flujo-datos.md`, sección
3.4), que describía una búsqueda semántica con pgvector: hoy la recuperación es por texto completo y similitud de
palabras.

```mermaid
flowchart LR
  U[["Persona con sesión"]] -->|"pregunta"| F("9.1 Revisar la entrada")
  F -->|"pregunta normalizada"| M("9.2 Motor del agente")
  F -.->|"rechazo con motivo"| U
  M -->|"consulta y agente del rol"| K[("fragmento_conocimiento: tsvector en español y pg_trgm")]
  K -->|"fragmentos como dato no confiable"| M
  M <-->|"prompt / respuesta o petición de herramienta"| IA[["Proveedor de IA"]]
  M -->|"herramienta de lectura"| H("9.3 Herramientas del rol")
  H -->|"resultado envuelto"| M
  M -->|"propuesta de escritura"| A[("ai_accion con hash encadenado")]
  U -->|"aprobación"| AP("9.4 Aprobar acción")
  AP -->|"ejecución por el módulo dueño"| A
  M -->|"respuesta en texto plano"| U
  M -->|"mensajes y consumo"| C[("conversacion_ia, mensaje_ia, ai_uso")]
```

---

## 3. Diccionario de datos

### 3.1 Procedimiento de elaboración

El diccionario anterior del proyecto, redactado a mano y retirado del repositorio en diciembre de 2026, y quedó desactualizado frente a las migraciones posteriores. Para esta entrega se generó desde la base real, con consultas de solo lectura al catálogo de PostgreSQL (`pg_class`, `pg_attribute`, `pg_constraint`, `pg_attrdef`), que devuelven para cada columna su tipo, si admite nulos, su valor por defecto y su comentario, y para cada tabla sus llaves primarias, únicas, foráneas y restricciones `CHECK`. La descripción de cada atributo se completó con los comentarios de la migración que lo crea; donde no los hay, se aplicó una descripción neutra derivada del nombre, sin atribuirle un significado que no conste en el código. Así el diccionario puede regenerarse cada vez que cambie el esquema.

Atendiendo a la guía de la materia, cada entrada identifica el **nombre** del dato, su **descripción**, su **tipo y longitud**, los **valores permitidos** cuando están restringidos y la **estructura de datos** (tabla) a la que pertenece. Los **alias** de un dato se recogen en la descripción cuando la interfaz lo nombra distinto (por ejemplo, el «período» académico se muestra como «cuatrimestre»).

### 3.2 Resumen por dominio

| Dominio | Tablas | Ejemplos de estructuras de datos |
|---|---:|---|
| Usuarios, roles y seguridad | 13 | [`usuario`](anexo-diccionario-de-datos.md#usuario), [`rol`](anexo-diccionario-de-datos.md#rol), [`permiso`](anexo-diccionario-de-datos.md#permiso), [`rol_permiso`](anexo-diccionario-de-datos.md#rol_permiso) |
| Estudiantes y expedientes | 13 | [`estudiante`](anexo-diccionario-de-datos.md#estudiante), [`familiar`](anexo-diccionario-de-datos.md#familiar), [`perfil_vivienda`](anexo-diccionario-de-datos.md#perfil_vivienda), [`perfil_salud`](anexo-diccionario-de-datos.md#perfil_salud) |
| Académico universitario | 19 | [`universidad`](anexo-diccionario-de-datos.md#universidad), [`carrera`](anexo-diccionario-de-datos.md#carrera), [`pensum`](anexo-diccionario-de-datos.md#pensum), [`pensum_materia`](anexo-diccionario-de-datos.md#pensum_materia) |
| Global Effect 360 y aula virtual | 14 | [`materia_360`](anexo-diccionario-de-datos.md#materia_360), [`inscripcion_360`](anexo-diccionario-de-datos.md#inscripcion_360), [`ventana_prematricula`](anexo-diccionario-de-datos.md#ventana_prematricula), [`sesion_360`](anexo-diccionario-de-datos.md#sesion_360) |
| Habitudes | 7 | [`habitudes_liceo`](anexo-diccionario-de-datos.md#habitudes_liceo), [`habitudes_liceo_profesor`](anexo-diccionario-de-datos.md#habitudes_liceo_profesor), [`habitudes_liceo_estudiante`](anexo-diccionario-de-datos.md#habitudes_liceo_estudiante), [`habitudes_horario`](anexo-diccionario-de-datos.md#habitudes_horario) |
| Patrocinio | 3 | [`patrocinador`](anexo-diccionario-de-datos.md#patrocinador), [`asignacion_beca`](anexo-diccionario-de-datos.md#asignacion_beca), [`correo_patrocinador`](anexo-diccionario-de-datos.md#correo_patrocinador) |
| Solicitudes, rendiciones y enlace con contabilidad | 6 | [`solicitud`](anexo-diccionario-de-datos.md#solicitud), [`solicitud_paso`](anexo-diccionario-de-datos.md#solicitud_paso), [`solicitud_adjunto`](anexo-diccionario-de-datos.md#solicitud_adjunto), [`lugar_pasaje`](anexo-diccionario-de-datos.md#lugar_pasaje) |
| Operaciones: proyectos, tareas, agenda e inventario | 18 | [`proyecto`](anexo-diccionario-de-datos.md#proyecto), [`proyecto_fase`](anexo-diccionario-de-datos.md#proyecto_fase), [`proyecto_hito`](anexo-diccionario-de-datos.md#proyecto_hito), [`proyecto_miembro`](anexo-diccionario-de-datos.md#proyecto_miembro) |
| Transporte y comedor | 10 | [`transporte_ruta`](anexo-diccionario-de-datos.md#transporte_ruta), [`transporte_parada`](anexo-diccionario-de-datos.md#transporte_parada), [`transporte_horario`](anexo-diccionario-de-datos.md#transporte_horario), [`transporte_inscripcion_recurrente`](anexo-diccionario-de-datos.md#transporte_inscripcion_recurrente) |
| Elly AI (inteligencia artificial) | 11 | [`ai_agente`](anexo-diccionario-de-datos.md#ai_agente), [`conversacion_ia`](anexo-diccionario-de-datos.md#conversacion_ia), [`mensaje_ia`](anexo-diccionario-de-datos.md#mensaje_ia), [`ai_accion`](anexo-diccionario-de-datos.md#ai_accion) |
| Comunicación, archivos y sitio público | 11 | [`notificacion`](anexo-diccionario-de-datos.md#notificacion), [`correo_cola`](anexo-diccionario-de-datos.md#correo_cola), [`usuario_push_subscription`](anexo-diccionario-de-datos.md#usuario_push_subscription), [`push_despacho`](anexo-diccionario-de-datos.md#push_despacho) |
| **Total esquema `public`** | **125** | 1256 atributos, 243 llaves foráneas |
| Esquema `contabilidad` (referencia) | 82 | Listado en el anexo |

### 3.3 Muestra: estructura de datos `estudiante` (extracto)

Ficha principal del expediente del estudiante becado: datos personales, de contacto, académicos, de beca y de procedencia. Extracto de los primeros atributos; la tabla completa está en el anexo.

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

### 3.4 Diccionario completo

El diccionario completo, con las 125 tablas y sus 1256 atributos agrupados por dominio, está en el [anexo: diccionario de datos completo del esquema `public`](anexo-diccionario-de-datos.md).

---

## 4. Normalización y escalabilidad

Justificación del diseño de la base de datos que describen los diagramas y el diccionario anteriores. Las cifras
son las del catálogo de la base real del 12 de diciembre de 2026 (migraciones `0001` a `0201`).

### 4.1 Enfoque SMART del diseño

- **Específico:** esquema relacional en PostgreSQL que cubre los dominios de la Fundación (expedientes, académico
  universitario, Global Effect 360, Habitudes, patrocinio, solicitudes, operaciones, transporte y comedor, Elly AI,
  comunicación) en el esquema `public`, y la contabilidad en un esquema propio, `contabilidad`.
- **Medible:** 125 tablas, 1256 atributos y 243 llaves foráneas en `public`; 82 tablas en `contabilidad`. Toda
  llave primaria es un UUID generado por la base.
- **Alcanzable:** SQL escrito a mano, sin ORM, con el cliente `pg` y consultas parametrizadas
  (`consultar`, `consultarUna` y `enTransaccion` en `src/lib/db.ts`); cada cambio es una migración `.sql` numerada
  e idempotente (`npm run db:migrate`).
- **Relevante:** elimina la redundancia del prototipo, deja trazabilidad de cada aprobación y de cada asiento, y es
  la base de los permisos (`rol_permiso`) que la aplicación consulta en cada pantalla y acción.
- **Temporal:** el esquema creció por sprints, de las 35 tablas de los primeros sprints a las 125 actuales, sin
  rehacer las tablas núcleo.

### 4.2 Formas normales aplicadas

**Primera forma normal (atomicidad, sin grupos repetitivos).** Los familiares del estudiante, antes una cadena con
varios valores, son filas de `familiar` (1:N) con su parentesco. Los responsables de una tarea son filas de la tabla
de unión `tarea_asignado` (N:M) y no una lista de correos. La historia de una solicitud no es una lista dentro de la
solicitud: cada paso es una fila de `solicitud_paso`.

**Segunda forma normal (dependencia completa de la llave).** El expediente del estudiante, que en el prototipo era
una sola entidad con decenas de campos heterogéneos, se descompone en `estudiante` (núcleo), `familiar` (1:N) y los
perfiles 1:1 `perfil_vivienda`, `perfil_salud` y `perfil_socioeconomico`. Las etapas del expediente se guardan en su
propio historial (`estudiante_etapa`, migración `0090`) y no como columnas repetidas.

**Tercera forma normal (sin dependencias transitivas).** No se guarda el nombre junto al identificador
(`estudiante_nombre` + `estudiante_id`): solo la llave foránea, y el nombre sale por `JOIN`, lo que evita anomalías
de actualización. **Redundancia controlada:** `solicitud.estado` coincide con el estado del último `solicitud_paso`;
se guarda para que la bandeja filtre con un índice parcial sobre las solicitudes abiertas, y ambos se escriben en la
misma transacción, de modo que no pueden divergir.

### 4.3 Integridad y auditoría

- **Llaves foráneas físicas** con políticas explícitas: `ON DELETE CASCADE` para lo que depende del estudiante
  (perfiles, familiares, inscripciones) y `ON DELETE SET NULL` para referencias opcionales.
- **Restricciones `CHECK`** de dominio (notas de 0 a 100, montos positivos, idioma `es` o `en`, coherencia de fechas)
  y **`UNIQUE`** de negocio (una inscripción por estudiante, materia y período; una materia de Global Effect 360 por
  tanda mediante un índice único parcial; correo y cédula únicos).
- **Contabilidad que no borra:** en el esquema `contabilidad` un movimiento no se elimina, se anula con motivo, y la
  bitácora de asientos se encadena (migración `0035`) para detectar alteraciones.
- **Rastro de acciones** en `audit_log`, con una instantánea JSONB `{antes, despues}` de lo que cambió.
- **Seguridad a nivel de fila** (RLS) habilitada en las tablas sensibles (34 migraciones la activan), como segunda
  barrera detrás del control de acceso de la aplicación.

### 4.4 Escalabilidad

- **Identificadores UUID:** sin colisiones y generables en cualquier parte, útiles para integraciones futuras.
- **Índices dirigidos** en las llaves foráneas y en las columnas de filtro frecuente (estado, fecha, tipo), con
  índices parciales para las colas de trabajo (solicitudes abiertas).
- **Búsqueda por texto:** `pg_trgm` para el buscador de personas y `tsvector` con similitud de palabras para la base
  de conocimiento de Elly AI (`fragmento_conocimiento.contenido_tsv`, consultado en `src/server/ia/conocimiento.ts`).
  La columna `embedding` (`vector(1536)`) existe pero no se usa: la recuperación semántica por embeddings quedó fuera
  del alcance actual.
- **Correo sin distinción de mayúsculas** (`citext`) y **fechas con zona horaria** (`timestamptz`); el «hoy» de la
  Fundación se calcula en `America/Santo_Domingo` aunque el servidor corra en UTC.
- **SQL parametrizado** (`$1`, `$2`…), que además de impedir la inyección favorece la reutilización de planes.

### 4.5 Cambios de alcance reflejados en el esquema

- **Psicología retirada** (migración `0030`, octubre de 2026): se eliminaron el rol, sus permisos y sus tablas; las
  cuentas pasaron a `admin`.
- **Cursos técnicos retirados** (migración `0047`): todo estudiante es becado y Global Effect 360 queda abierto a
  todos.
- **Roles definitivos** (migraciones `0065`, `0138` y `0144`): `owner`, `developer`, `admin`, `docente`,
  `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes` y `chofer`; lo técnico es solo del `developer`.
- **Catálogo contable** de 137 cuentas (migraciones `0154` y `0155`), con asientos automáticos armados por códigos
  de transacción y no por códigos de cuenta literales.
