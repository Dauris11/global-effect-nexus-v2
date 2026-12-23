# Arquitectura técnica y stack — Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

> Arquitectura de la aplicación (capas, carpetas y decisiones) y stack tecnológico con sus versiones. Absorbe el antiguo `08-stack-tecnologico.md` (fusionado aquí el 13 dic 2026). La base de datos se detalla en la [cuarta entrega de la tesis](tesis/4-cuarta-entrega.md) y en el [anexo del diccionario de datos](tesis/anexo-diccionario-de-datos.md). Última revisión: 13 dic 2026.

## 1. Capas del sistema

```
┌────────────────────────────────────────────────────────────┐
│  Cliente (navegador)                                         │
│  Next.js App Router · React 19 · Radix UI · componentes      │
│  propios (src/components/ui, src/components/app)             │
└───────────────┬────────────────────────────────────────────┘
                │  Server Actions / Route Handlers
┌───────────────▼────────────────────────────────────────────┐
│  Servidor (Next.js 16)                                       │
│  • Supabase Auth + proxy.ts (i18n + sesión) + RBAC           │
│  • Capa de dominio: src/server/<dominio>/                    │
│    consultas.ts (lectura) + acciones.ts ("use server")       │
│  • Elly AI: chat con herramientas, OCR, voz, conocimiento    │
└───────────────┬────────────────────────────────────────────┘
                │  pg (node-postgres), consultas $1,$2…
┌───────────────▼────────────────────────────────────────────┐
│  PostgreSQL 17 (Supabase) — 125 tablas en public más el      │
│  esquema contabilidad; RBAC en rol_permiso · Storage         │
└────────────────────────────────────────────────────────────┘
```

## 2. Estructura de carpetas (estado real)

```
src/
├─ app/[locale]/
│  ├─ (auth)/                 # login, callback de OAuth, verificación en dos pasos
│  ├─ (portal)/               # área autenticada con el armazón (barra lateral y superior)
│  │                          #   /inicio es la entrada de todos los roles
│  └─ layout.tsx · page.tsx   # raíz por idioma y landing pública
├─ app/api/                   # route handlers (correo entrante, cron, push…)
├─ components/
│  ├─ ui/                     # primitivos; ui/grafico/, ui/calendario-base.tsx, ui/gantt-base.tsx
│  ├─ app/                    # piezas de página: PageHeader, StatusBadge, SidePanelForm…
│  └─ <dominio>/              # un directorio por módulo
├─ server/<dominio>/          # consultas.ts + acciones.ts por módulo (ia/, contabilidad/, costos/…)
├─ lib/                       # db.ts · auth.ts · rbac.ts · roles.ts · nav.ts · paleta.ts · fechas.ts
│                             #   status-map.ts · modelo-ia.ts · respaldo.ts · contabilidad/ · prioridades/
├─ i18n/                      # next-intl: routing, request, navigation
└─ proxy.ts                   # i18n + sesión de Supabase
messages/                     # es.json · en.json (mismas claves)
db/                           # migraciones .sql (0001–0201) + seed.sql + README
docs/                         # documentación (ver docs/README.md)
```

`src/server/portales/` es la excepción al patrón: solo lectura, recortada a quien mira.

## 3. Decisiones de arquitectura

- **Acceso a datos sin ORM:** SQL a mano con `pg` y consultas parametrizadas (`consultar`, `consultarUna`, `enTransaccion` en `src/lib/db.ts`); control total del DDL/DML y defensa contra inyección. Tipado con interfaces TypeScript; la validación de entrada se hace a mano en cada acción (uuid, enums, rangos y tamaños), porque un `select` o un `FormData` se pueden manipular.
- **Autenticación:** Supabase Auth (email + contraseña o Google, sesión en cookies, solo por invitación). Las credenciales viven en `auth.users`; la tabla `usuario` guarda perfil y `rol_id`, enlazada por `usuario.auth_user_id` (migración `0014`). Owner, developer y contabilidad pueden activar la verificación en dos pasos (migración `0176`).
- **RBAC granular:** roles y permisos por módulo (`rol`, `permiso`, `rol_permiso`), exigidos en cada pantalla y acción con `requerirUsuario` / `requerirRol` / `requerirPermiso` (`src/lib/auth.ts`). Lo que puede una persona sale de `usuarioTienePermiso` (rol más excepciones de `usuario_permiso`). Roles vigentes: `owner`, `developer`, `admin`, `docente`, `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes` y `chofer`. El antiguo `super_admin` pasó a `owner` (migraciones `0065` y `0138`).
- **Internacionalización:** segmento de ruta `/[locale]`, diccionarios `messages/{es,en}.json`. Los enums se guardan como código y se traducen en la UI, no en la BD.
- **Almacenamiento:** archivos en Supabase Storage; sus metadatos en la tabla `documento`.
- **Aprobaciones como capa transversal:** el módulo de Solicitudes y aprobaciones (`solicitud`, `solicitud_paso`) registra la decisión y su rastro, pero no ejecuta efectos: el módulo dueño (contabilidad, expedientes, patrocinio) hace el cambio. Así el flujo de aprobación no duplica la lógica de cada dominio.
- **Contabilidad aparte:** el libro contable vive en su propio esquema `contabilidad`; los asientos automáticos se arman con códigos de transacción (`src/lib/contabilidad/codigos-transaccion.ts`), no con códigos de cuenta literales.
- **IA (Elly AI):** un agente por rol con herramientas y permisos; contexto recuperado de la base de conocimiento por búsqueda de texto (`tsvector` en español + similitud de palabras). La columna `embedding` (pgvector) existe pero no se usa hasta elegir proveedor de embeddings. Historial, extracciones y uso persistidos y auditables.

## 4. Stack tecnológico

Versiones tomadas de `package.json` (13 dic 2026). La lista completa de dependencias es la de `package.json`.

| Área | Tecnología | Notas |
|---|---|---|
| **Framework** | Next.js 16.2 (App Router) + React 19.2 | Server Components, Server Actions, rutas por archivo. Node.js ≥ 20.9 (recomendado 22 LTS). |
| **Lenguaje** | TypeScript 6 (`strict`) | |
| **Base de datos** | Supabase: PostgreSQL 17 (pgcrypto, citext, pg_trgm, vector), Storage | |
| **Acceso a BD** | `pg` 8 (pool con SSL) | SQL parametrizado, sin ORM. |
| **Autenticación** | Supabase Auth (`@supabase/ssr` 0.7, `@supabase/supabase-js` 2) | Sesión en cookies; RBAC propio sobre `usuario` y `rol_permiso`. |
| **Estilos** | Tailwind CSS 4 (CSS-first, tokens en `globals.css`) + Radix UI + componentes propios | Sin `tailwind.config.ts`. Patrón `cn()` (`clsx` + `tailwind-merge`). |
| **Tipografía** | Plus Jakarta Sans + IBM Plex Mono (códigos y folios) | Vía `next/font`. |
| **Iconos** | `lucide-react`, solo a través de `@/components/ui/icon` | Sin emojis. |
| **i18n** | next-intl 4 | `es` (por defecto) y `en`. |
| **Gráficos** | ECharts 6, solo vía `src/components/ui/grafico/` | Barras, línea/área, anillo, medidor. |
| **Calendario** | FullCalendar 6, solo vía `ui/calendario-base.tsx` | |
| **Gantt** | SVAR Gantt (`@svar-ui/react-gantt` 2), solo vía `ui/gantt-base.tsx` | |
| **Mapas** | Leaflet 1.9 + OpenStreetMap | Transporte con GPS del chofer. |
| **Animación** | motion | Respeta `prefers-reduced-motion`. |
| **Datos en cliente** | Server Components + Server Actions + `revalidatePath` | Sin TanStack Query. |
| **Formularios** | `<form action>` + `useActionState`, en panel lateral (`SidePanelForm`) | Sin React Hook Form ni Zod. |
| **Fechas** | date-fns 4 + `src/lib/fechas.ts` | Zona `America/Santo_Domingo`. |
| **Exportaciones** | exceljs (Excel), pdf-lib (PDF), docx (Word), CSV | Reportes exportables. |
| **Imágenes y PDF** | sharp, `@napi-rs/canvas`, unpdf | Compresión y lectura de PDF en servidor. |
| **QR** | qrcode + html5-qrcode | Etiquetas y escaneo del inventario. |
| **Notificaciones push** | web-push | |

### Integraciones externas

| Servicio | Uso | Variables de entorno |
|---|---|---|
| **Supabase** | BD, Auth, Storage | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`, `SUPABASE_STORAGE_BUCKET`, `DATABASE_URL` / `PG*` |
| **Resend** | Correo saliente y buzón entrante (por REST con `fetch`, sin SDK) | `RESEND_API_KEY`, `RESEND_FROM`, `RESEND_WEBHOOK_SECRET` |
| **IA: Claude (Anthropic)**; Groq, Gemini u OpenAI solo en desarrollo | Elly AI: chat con herramientas, OCR de expedientes, revisión y traducción de cartas. Por REST con `fetch`, sin SDK. `src/lib/modelo-ia.ts` lee `IA_PROVEEDOR` como lista ordenada (p. ej. `groq,openai`): usa el primero y, si falla, el siguiente (`src/lib/respaldo.ts`). Groq y OpenAI comparten adaptador (Chat Completions). | `IA_PROVEEDOR`, `GROQ_*`, `OPENAI_*`, `GEMINI_*` |
| **ElevenLabs** | Voz de Elly (modelo Multilingual v2, migraciones `0193`–`0198`) | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOZ_ID`, `ELEVENLABS_MODELO` |
| **n8n** | Webhooks de automatización | `N8N_WEBHOOK_URL` |

Plantilla completa en [`.env.example`](../.env.example).

### Modelo de autenticación

```
Navegador ──login──▶ Supabase Auth (auth.users)   cookies de sesión, JWT firmado
     │
     ▼
proxy.ts ── sesión ──▶ verificación del JWT (JWKS)
     │
     ▼
requerirUsuario() ── usuario JOIN rol WHERE auth_user_id = sub
     │                 (+ segundo paso si el rol real lo tiene activado)
     ▼
requerirPermiso('modulo.accion') ── usuarioTienePermiso: rol_permiso + usuario_permiso
```

- **Sincronización:** el trigger `handle_new_auth_user()` solo enlaza por email (los usuarios se invitan, no se registran; migración `0016`).
- **Owner y developer** pasan cualquier `requerirRol` (`esRolTotal`); lo técnico (`tecnico.*`, migración `0144`) es solo del developer.
- **Frontera de seguridad:** el acceso a datos de negocio va siempre por el servidor (`pg`, SQL parametrizado) autorizado con `requerirPermiso`. El cliente de Supabase se limita a Auth y Storage; la API pública de Supabase está cerrada (migración `0186`).

## 5. Convenciones del stack

- **Sin ORM:** parámetros posicionales (`$1,$2…`); nunca interpolar entrada del usuario (`npm run audit:seguridad` lo vigila).
- **Patrón por dominio:** `src/server/<dominio>/{consultas,acciones}.ts`. Un componente cliente solo importa tipos de `consultas`; los valores compartidos van en `src/lib/`.
- **Envoltorios obligatorios:** no se importa `echarts`, `@fullcalendar/*` ni `@svar-ui/*` fuera de `ui/grafico/`, `ui/calendario-base.tsx` y `ui/gantt-base.tsx`.
- **i18n:** todo texto visible en `messages/{es,en}.json` con las mismas claves (`npm run i18n:check`).
- **Fechas:** «hoy» sale de `claveDia()` / `diaEnRD()`, nunca de `CURRENT_DATE`.

Convenciones completas en la [Guía de desarrollo](07-guia-desarrollo.md); norma visual en [09 · Sistema visual](09-sistema-visual.md).
