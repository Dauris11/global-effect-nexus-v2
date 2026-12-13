# Base de datos — Portal GlobalEffect

Base de datos relacional del sistema, en **PostgreSQL 17** (desplegada en **Supabase**). SQL escrito a mano (sin ORM), en migraciones `.sql` numeradas por dominio.

## Estructura

```
db/
├─ migrations/
│  ├─ 0001_extensiones_y_utilidades.sql   # pgcrypto, citext, pg_trgm, vector + función updated_at
│  ├─ 0002_identidad_rbac.sql             # rol, permiso, rol_permiso, usuario
│  ├─ 0003_transversal.sql                # documento, notificacion, audit_log
│  ├─ 0004_patrocinio.sql                 # patrocinador
│  ├─ 0005_estudiantes.sql                # estudiante + perfiles + familiar + asignacion_beca
│  ├─ 0006_academico.sql                  # periodo, materia, inscripcion, historial (curso y calificacion se retiraron en 0047)
│  ├─ 0007_academias.sql                  # academia, material
│  ├─ 0008 …                              # (histórica; anulada por 0030)
│  ├─ 0009_operaciones.sql                # proyecto, tarea, tarea_asignado, evento, registro_servicio
│  ├─ 0010_bienestar.sql                  # inscripcion_comida
│  ├─ 0011_finanzas.sql                   # transaccion
│  ├─ 0012_ia.sql                         # conversacion_ia, mensaje_ia, extraccion_ocr, fragmento_conocimiento
│  ├─ 0013_extensibilidad_metadata.sql    # columna metadata JSONB en entidades principales
│  ├─ 0014_supabase_auth.sql              # enlace usuario.auth_user_id ↔ auth.users + trigger
│  ├─ 0015_landing.sql                    # landing_slide (hero configurable) + permiso landing.administrar
│  ├─ 0016_auth_invitacion.sql            # login solo por invitación (trigger solo-enlaza) + OAuth Google
│  ├─ 0017 … 0029                         # idiomas, noticia, aula virtual, perfil, Global Effect 360, etc.
│  │                                      #   (0021, 0022, 0024 y 0025 son históricas: anuladas por 0030)
│  ├─ 0030_fin_de_psicologia.sql          # (retiro) borra rol, permisos y tablas de psicología
│  ├─ 0031_solicitudes_y_aprobaciones.sql # solicitud + solicitud_paso
│  ├─ 0032 … 0046                         # esquema contabilidad, inventario con QR, Moodle, Habitudes, agenda, RLS
│  ├─ 0047_fin_de_cursos_tecnicos.sql     # (retiro) regular → becado; borra curso y calificacion
│  ├─ 0048 … 0064                         # contabilidad por fases (terceros, DGII, fondos, nómina, cierre), Elly AI, proyectos, transporte
│  ├─ 0065_roles_y_capacidades.sql        # los ocho roles de la Fundación; `colaborador` se retira
│  ├─ 0066 … 0111                         # 360, conciliación, historial de etapas del expediente, universidades, pensum, notas
│  ├─ 0112 … 0113                         # costo por estudiante
│  ├─ 0114_quitar_visibilidad_menu.sql    # el menú se deriva del permiso; adiós a visibilidad_menu
│  ├─ 0115 … 0137                         # códigos de transacción, bancos, récord del liceo, transporte, comedor
│  ├─ 0138_roles_owner_y_developer.sql    # super_admin → owner; nace developer
│  ├─ 0139 … 0175                         # caja, solicitudes por etapas, catálogo contable del Excel, correos, nómina, reclutamiento
│  ├─ 0176_verificacion_dos_pasos.sql     # segundo paso para owner, developer y contabilidad
│  ├─ 0177 … 0192                         # proyectos, push, conciliación n a m, usuarios externos, API pública cerrada (0186), exámenes
│  ├─ 0193 … 0198                         # voz de Elly (ElevenLabs Multilingual v2)
│  ├─ 0199_enlace_virtual_de_clases.sql
│  ├─ 0200_reglamento_por_universidad.sql
│  └─ 0201_entrevista_ingreso.sql         # entrevista de ingreso con Elly en el reclutamiento
├─ datos/                                # datos de carga (catálogos, pensums)
├─ seed.sql                               # roles, permisos, admin maestro y datos de prueba
└─ README.md
```

## Estado actual

✅ **Desplegada** en Supabase. Al 13 dic 2026: **206 migraciones** (`0001`–`0201`; algunos números se repiten, p. ej. dos `0138`, porque el registro `_migracion` guarda el nombre completo del archivo y se aplican en orden alfabético), **125 tablas** en `public` más el esquema `contabilidad`. Extensiones: `pgcrypto`, `citext`, `pg_trgm`, `vector`.

El detalle de cada tabla está en el [anexo del diccionario de datos](../docs/tesis/anexo-diccionario-de-datos.md) y el modelo explicado en la [cuarta entrega](../docs/tesis/4-cuarta-entrega.md). Las migraciones históricas no se reescriben: una migración posterior las anula.

La forma normal de aplicarlas es `npm run db:migrate` (idempotente: salta las que ya están en `_migracion`).

## Despliegue

### Opción A — con `psql` (recomendada)

Requiere las variables de entorno de `.env.local` (ver `.env.example`). Las migraciones se aplican en orden y luego el seed:

```bash
set -a; source .env.local; set +a       # carga DATABASE_URL / PG*
for f in db/migrations/00*.sql; do
  echo ">>> $f"; psql -v ON_ERROR_STOP=1 -f "$f" || break
done
psql -v ON_ERROR_STOP=1 -f db/seed.sql
```

### Opción B — SQL Editor de Supabase

1. Abre **SQL Editor** en la consola de Supabase.
2. Ejecuta el contenido de cada archivo `db/migrations/0001…0201` **en orden alfabético**.
3. Ejecuta `db/seed.sql`.

Ambas opciones son idempotentes en lo posible (extensiones `IF NOT EXISTS`, seed con `ON CONFLICT`). Las migraciones crean objetos nuevos; para re-crear desde cero, elimina el esquema `public` antes.

## Autenticación (Supabase Auth)

Desde la migración `0014`, las credenciales las gestiona **Supabase Auth** (`auth.users`); la tabla `usuario` conserva el perfil + `rol_id`, enlazada por `usuario.auth_user_id`. Un trigger enlaza automáticamente por email al crear la identidad en Auth (los usuarios se **invitan**, no se registran).

- **Admin maestro:** `admin@globaleffect.org` — rol `owner` (antes `super_admin`, renombrado en `0138`).
- Para habilitar su login, crea su identidad en **Supabase → Authentication → Add user** (o Admin API); el trigger la enlazará por email.
- El `password_hash` bcrypt del seed queda obsoleto (Supabase almacena la contraseña).

### Login por invitación + Google (migración 0016)

- **Solo entran usuarios ya creados** en `usuario` (activos). El trigger `handle_new_auth_user` **solo enlaza** por email; **no** crea perfiles nuevos. Si un email de Google no está invitado, la app cierra la sesión y muestra "no registrado".
- **Google (para todos):** habilita **Authentication → Providers → Google** (Client ID/Secret) y añade la Redirect URL `{SITIO}/auth/callback` (p. ej. `http://localhost:3000/auth/callback`).
- **Tras el login** todos los roles entran por `/inicio`. Roles vigentes: `owner`, `developer`, `admin`, `docente`, `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes` y `chofer` (migraciones `0065` y `0138`).
- **Verificación en dos pasos (0176):** owner, developer y contabilidad pueden activarla desde Mi perfil (app de autenticación o código por correo).

## Notas técnicas

- **Auditoría de fecha:** la función `set_updated_at()` mantiene `updated_at` vía trigger; no hace falta setearla en los `UPDATE`.
- **Fin de psicología (0030):** la Fundación eliminó el departamento. La migración borra las tablas con `DROP` (sin vuelta atrás, por decisión de la Fundación) y las notificaciones de tipo `cita`; `audit_log` no se toca porque es append-only. Las migraciones históricas no se reescriben: se quedan en el repo y la 0030 las anula.
- **Solicitudes (0031):** `solicitud.requiere_direccion` se fija al crear; cada cambio de estado deja una fila en `solicitud_paso`. Las reglas de flujo (nadie aprueba lo suyo, rechazo con comentario) viven en la capa `server/solicitudes/`.
- **Fin de los cursos técnicos (0047):** la Fundación dejó de impartirlos y Global Effect 360 ocupa su lugar. Todo estudiante pasa a `becado` y el valor `regular` sale del ENUM; `curso`, `calificacion` y `tipo_evaluacion` se borran con `DROP` sin copia, igual que en la 0030, y las tareas de curso se van con `asignacion.curso_id`. El trigger «solo becados» de 360 desaparece porque ya no hay a quién dejar fuera, `materia_360.obligatoria` se retira porque todo el catálogo es obligatorio, y un índice único parcial sobre `inscripcion_360(estudiante_id, periodo_id, ronda)` deja una sola materia por tanda: dos por cuatrimestre. `historial_calificacion` no se toca.
- **Roles (0065, 0138):** `super_admin` pasó a `owner` y nació `developer`; `colaborador` dejó de existir. Lo técnico (`tecnico.*`, `0144`) es solo del developer.
- **IA:** la base de conocimiento de Elly se busca por texto (`tsvector` en español + `pg_trgm`). `fragmento_conocimiento.embedding` (`vector(1536)`, HNSW) existe pero no se usa hasta elegir proveedor de embeddings.
- **Verificación rápida:**
  ```sql
  SELECT count(*) FROM pg_tables WHERE schemaname='public';           -- 125 al 13 dic 2026
  SELECT extname, extversion FROM pg_extension
   WHERE extname IN ('pgcrypto','citext','pg_trgm','vector');
  ```
