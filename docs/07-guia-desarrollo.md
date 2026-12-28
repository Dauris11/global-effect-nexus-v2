# Guía de Desarrollo — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

Convenciones y flujos de trabajo del proyecto. Léela antes de escribir código; las reglas duras resumidas están en `CLAUDE.md`. Última revisión: 13 dic 2026.

> **Regla de oro:** todo el código va **documentado** (comentario de cabecera por archivo y en funciones no triviales, explicando por qué). Este es un proyecto de tesis; la documentación importa tanto como el código.

---

## 1. Convenciones

- **Código en español:** nombres, archivos y comentarios. Los comentarios explican **por qué**, no qué.
- **TypeScript estricto.** Nada de `any` salvo casos justificados.
- **Nomenclatura:** `camelCase` en código TS; `snake_case`, en español y en singular, en la base de datos (`estudiante`, no `students`).
- **Sin ORM.** El acceso a datos se escribe a mano con `pg` y **parámetros posicionales** (`$1, $2…`) a través de `consultar` / `consultarUna` / `enTransaccion` (`src/lib/db.ts`). **Nunca** interpolar valores en el SQL (`npm run audit:seguridad` lo vigila).
- **Validación a mano** en cada Server Action (uuid, enums, rangos y tamaños): sin Zod ni React Hook Form. Un `select` o un `FormData` se pueden manipular.
- **i18n:** los textos de interfaz van en `messages/{es,en}.json`. Cero cadenas literales en JSX. Los valores de estado se guardan como **código** en la BD y se traducen solo en la UI.
- **Estilos:** Tailwind CSS 4 (config CSS-first en `globals.css`, sin `tailwind.config.ts`) + Radix UI + componentes propios, usando `cn()` de `src/lib/utils.ts`. Norma visual: [09 · Sistema visual](09-sistema-visual.md) y `docs/ux-rules.md`.
- **Fechas:** la Fundación está en `America/Santo_Domingo` y el servidor en UTC. «Hoy» sale de `claveDia()` / `diaEnRD()` (`src/lib/fechas.ts`); en SQL, de `(now() AT TIME ZONE 'America/Santo_Domingo')::date`. Nunca `CURRENT_DATE`.
- **Secretos:** solo en `.env.local` (nunca en el repo).

---

## 2. Estructura de un módulo (patrón por dominio)

Cada módulo de negocio vive en `src/server/<dominio>/`:

```
src/server/solicitudes/
├─ consultas.ts   # lecturas parametrizadas y los tipos que devuelven
└─ acciones.ts    # "use server": escrituras con su control de permisos
```

Los módulos grandes parten esos dos archivos por tema (`acciones-embudo.ts`, `acciones-entrevista.ts`…). Un componente cliente solo importa **tipos** de `consultas`; los valores compartidos (vocabularios, reglas puras) van en `src/lib/`. La UI no accede a la BD directamente.

### Ejemplo — consulta parametrizada (`consultas.ts`)

```ts
import { consultarUna } from "@/lib/db";

export type Estudiante = { id: string; nombre: string; patrocinador_nombre: string | null };

export async function leerEstudiante(id: string): Promise<Estudiante | null> {
  return consultarUna<Estudiante>(
    `SELECT e.id, e.nombre, p.nombre AS patrocinador_nombre
       FROM estudiante e
       LEFT JOIN patrocinador p ON p.id = e.patrocinador_id
      WHERE e.id = $1`,
    [id],
  );
}
```

### Ejemplo — Server Action con validación y permiso (`acciones.ts`)

```ts
"use server";
import { consultarUna } from "@/lib/db";
import { requerirPermiso } from "@/lib/auth";

export async function crearEstudiante(formData: FormData) {
  // El permiso se comprueba aquí: esconder el botón no es control de acceso.
  await requerirPermiso("expedientes.escribir");

  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre || nombre.length > 200) return { ok: false, error: "nombre" };

  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO estudiante (nombre) VALUES ($1) RETURNING id`,
    [nombre],
  );
  return { ok: true, id: fila!.id };
}
```

> Referencia real del patrón: `src/server/solicitudes/` y `src/server/expedientes/`; almacenamiento en `src/lib/supabase/almacen.ts`.

---

## 3. Autenticación y RBAC

- **Supabase Auth** gestiona las credenciales (`auth.users`); la tabla `usuario` guarda perfil + `rol_id`, enlazada por `usuario.auth_user_id` (migración `0014`).
- **Login:** dos vías, ambas **solo para usuarios invitados** (existentes y activos en `usuario`):
  1. **Google (OAuth):** `signInWithOAuth` (cliente) → `src/app/auth/callback/route.ts` (intercambia el code, valida la invitación, redirige).
  2. **Correo + contraseña:** Server Action del login en `src/app/[locale]/(auth)/login/`.
- **Entrada única:** tras el login todos van a `/inicio` (`PORTAL_POR_ROL` en `src/lib/rbac.ts`); el chofer, a `/portal/chofer`.
- **Invitación (no registro):** el trigger de `0016` solo enlaza por email (no auto-crea). Si la identidad no tiene `usuario` activo, se cierra la sesión y se rechaza.
- **Clientes:** `src/lib/supabase/{server,client}.ts` (`@supabase/ssr`).
- **Puertas** (`src/lib/auth.ts`): `requerirUsuario()`, `requerirRol([...])` y `requerirPermiso("codigo.permiso")` en cada pantalla y cada acción. Un route handler (o una acción que no puede redirigir) usa `usuarioVerificado()` (sesión + segundo paso, devuelve `null`), nunca `obtenerUsuarioActual()` a pelo.
- **Qué puede una persona:** `usuarioTienePermiso(usuario, …)` (rol + excepciones de `usuario_permiso`). `tienePermiso(rol, …)` es solo el reparto de fábrica. Las funciones fuera del rol (p. ej. dar clases de 360) se controlan por permiso (`docencia.impartir`), no por `rol ===`.
- **Owner y developer** pasan cualquier `requerirRol` (`esRolTotal`). Lo técnico (`tecnico.*`, migración `0144`) es solo del developer, owner incluido fuera.
- **Verificación en dos pasos** (migración `0176`): owner, developer y contabilidad pasan por `exigirSegundoPaso` dentro de `requerirUsuario` si la activaron en Mi perfil; para contabilidad es obligatoria y sin activarla no se entra.
- La protección por rutas vive en `src/proxy.ts`: i18n + refresco de sesión + guard del área `(portal)`. La autorización fina, en cada pantalla y acción.

Permisos reales: tabla `rol_permiso` (base de datos); `src/lib/rbac.ts` es el reparto de fábrica y puede diferir. Un cambio de permisos va en migración. La visibilidad del menú se deriva del permiso que declara cada entrada de `src/lib/nav.ts` (`npx tsx scripts/probar-menu-por-permisos.ts`).

Roles (9): `owner` (antes `super_admin`, migraciones `0065` y `0138`), `developer`, `admin`, `docente`, `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes` y `chofer`. El expediente es de administración: `admin` y `owner` tienen `expedientes.leer/escribir/eliminar` sobre todos los estudiantes; `habitudes` solo `expedientes.postular`. Etiquetas, colores y «Ver como» de los roles salen de `src/lib/roles.ts`.

### Regla crítica — solicitudes y aprobaciones
- **Nadie aprueba su propia solicitud.** La acción lo comprueba en el servidor, no solo la UI.
- **`requiere_direccion` se fija al crear** y no se recalcula: un cambio de umbral no altera solicitudes en curso.
- **La solicitud no ejecuta efectos.** "Aprobada" es la decisión; el módulo dueño (contabilidad, expedientes, patrocinio) hace el cambio y entonces se marca `completada`.
- **Cada cambio de estado** escribe una fila en `solicitud_paso` y una notificación; aprobar, rechazar y completar van además a `audit_log`. Rechazar exige comentario.

### Regla crítica — contabilidad (esquema `contabilidad`, migraciones 0032-0036)
- **Toda tabla nueva de `contabilidad.*` llama `SELECT contabilidad.auditar_tabla('contabilidad.<tabla>')`** al final de su migración. Eso instala la bitácora, prohíbe `DELETE`/`TRUNCATE` y bloquea los registros de un período cerrado. Una tabla sin esa llamada queda fuera de la auditoría.
- **Toda escritura contable usa `enTransaccionComo(contexto, …)`** (`src/lib/db.ts`), nunca `enTransaccion`: el disparador aborta si falta `app.usuario_id`. Ese fallo es intencional.
- **Cuando un UPDATE es aprobar, anular, pagar, conciliar o cerrar/reabrir**, se llama `fijarAccion(cliente, accion, motivo)` antes (`src/server/contabilidad/bitacora.ts`); si no, el auditor ve un «editar».
- **Las lecturas sensibles** (nómina, volantes, exportaciones, adjuntos) pasan por `registrarLectura()`. La base no ve lecturas.
- **Nada se borra:** lo que está mal se anula con motivo. Una tabla con fecha contable lleva `periodo_id` para que el bloqueo de período cerrado la cubra.
- **Permisos por persona:** `requerirPermiso` resuelve el rol más las excepciones de `usuario_permiso` (`usuarioTienePermiso` en `src/lib/rbac.ts`). Owner y developer tienen todos los permisos contables.
- **El dinero que se mueve lo mueve la base:** `contabilidad.contabilizar_recibo`, `anular_recibo`, `transferir` y `cerrar_conciliacion` (0036) crean movimiento, asiento y contra-asiento en la misma transacción. Una pantalla nueva las llama; no reescribe sus pasos en TypeScript.
- **Montos como texto** de punta a punta (`::text` en el SELECT); para sumar en pantalla, `sumarMontos` de `src/lib/contabilidad/formato.ts`, en centavos.
- **Catálogo:** el de `Catalogo Contable.xlsx` (migraciones `0154` y `0155`); no reintroducir códigos viejos. Los asientos automáticos se arman con códigos de transacción (`src/lib/contabilidad/codigos-transaccion.ts`; ver `docs/referencia/codigos-de-transaccion.md`), no con códigos de cuenta literales.
- Pruebas: `npm run db:probar:contabilidad` (contra la BD) y `npm run test:contabilidad` (monto en letras y adaptadores, sin BD).

---

## 4. Internacionalización (i18n)

- Componentes de servidor/cliente: `const t = useTranslations("home");  t("title")` (o `getTranslations` en el servidor).
- Agregar textos en **los dos** diccionarios `messages/{es,en}.json` (mismas claves). `es` es el idioma por defecto.
- Navegación con prefijo de idioma: usar `Link`, `redirect`, `useRouter` de `src/i18n/navigation.ts` (no los de `next/navigation`).

---

## 5. Base de datos y migraciones

- El esquema son archivos `.sql` numerados en `db/migrations/`. **No editar** una migración ya aplicada; crear una nueva.
- Crear un cambio de esquema:
  1. Nuevo archivo `db/migrations/NNNN_<descripcion>.sql` con el número siguiente a la última (al 13 dic 2026, `0201_entrevista_ingreso.sql`).
  2. `npm run db:migrate` (aplica solo lo pendiente; registra el nombre del archivo en la tabla `_migracion`).
  3. La base de Supabase es compartida: la migración y el código que la usa se aplican y se suben juntos.
- Convenciones del esquema: PK `id uuid` (`gen_random_uuid()`), `created_at`/`updated_at` con trigger `set_updated_at()`, FKs con `ON DELETE` explícito, `CHECK`/`UNIQUE` de negocio.
- Extensibilidad: las entidades principales tienen `metadata JSONB` para campos futuros sin alterar el esquema.
- Referencia completa: [modelo de datos](tesis/4-cuarta-entrega.md), [diccionario de datos](tesis/anexo-diccionario-de-datos.md) y [`db/README.md`](../db/README.md).

---

## 6. Componentes de interfaz

- **Primitivos** en `src/components/ui/` (Radix + propios; `components.json` permite traer uno de shadcn con `npx shadcn@latest add <nombre>` y adaptarlo a los tokens). Piezas de página en `src/components/app/` (`PageHeader`, `StatusBadge`, `EmptyState`, `FilterBar`, `SidePanelForm`…); lo de un dominio, en `src/components/<dominio>/`.
- **Iconos** solo desde `@/components/ui/icon`.
- **Gráficos, calendario y Gantt** solo a través de `ui/grafico/` (ECharts), `ui/calendario-base.tsx` (FullCalendar) y `ui/gantt-base.tsx` (SVAR Gantt). No se importa `echarts`, `@fullcalendar/*` ni `@svar-ui/*` en otro sitio.
- Los tokens de color/tema viven en `src/app/globals.css` (`@theme inline`) y los patrones armados en `src/lib/paleta.ts`. Estados con `StatusBadge` (`src/lib/status-map.ts`), siempre con icono.

---

## 7. Flujo de Git

- Todo se commitea y se sube **directo a `main`**, sin ramas ni PR. Antes de empujar, `git pull --rebase origin main` (hay más de una persona empujando).
- Commits descriptivos en español.
- `.env.local`, `node_modules/` y `.next/` están en `.gitignore` (no versionar).

---

## 8. Verificación antes de subir

```bash
npm run lint && npm run build && npm run i18n:check && npm run audit:ui && npm run audit:seguridad && npm run audit:mensajes
```

Y actualizar `docs/estado/pendientes.md` con lo que se cierra o aparece.

Para cambios de BD, probar `npm run db:migrate` contra una base de prueba y verificar el borrado en cascada y las restricciones.

---

## 9. Mapa rápido de "dónde está qué"

| Necesito… | Está en… |
|---|---|
| Conexión a la BD | `src/lib/db.ts` (`consultar`, `consultarUna`, `enTransaccion`, `enTransaccionComo`) |
| Clientes Supabase (Auth/Storage) | `src/lib/supabase/{server,client}.ts` |
| Login / sesión | `src/lib/auth.ts` (`requerirUsuario`, `requerirRol`, `requerirPermiso`) · login: `src/app/[locale]/(auth)/login/` |
| Permisos | `src/lib/rbac.ts` (`usuarioTienePermiso`, reparto de fábrica) · `rol_permiso` en la BD |
| Menú | `src/lib/nav.ts` (permiso por entrada) |
| Lógica por dominio | `src/server/<dominio>/{consultas,acciones}.ts` · archivos: `src/lib/supabase/almacen.ts` |
| Traducciones | `messages/*.json` + `src/i18n/` |
| Esquema / tablas | `db/migrations/` · [diccionario](tesis/anexo-diccionario-de-datos.md) |
| Qué hace cada módulo | [03-modulos-funcionales.md](03-modulos-funcionales.md) |
| Qué sigue | [estado/pendientes.md](estado/pendientes.md) · sprints: [05-plan-de-trabajo.md](historico/05-plan-de-trabajo.md) |
| Stack y versiones | [02-arquitectura-tecnica.md](02-arquitectura-tecnica.md) |
