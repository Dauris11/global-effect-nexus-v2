# Portal GlobalEffect

**Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect** — nombre formal del proyecto. «Portal GlobalEffect» es el nombre del producto (parte administrativa ERP y portal del estudiante y del docente) y «Elly AI», su asistente de IA.

**ERP institucional** de la **Fundación Global Effect** (La Vega, República Dominicana): sistema de gestión (académico, expedientes, patrocinio, operaciones, finanzas, solicitudes y aprobaciones) con **portal del estudiante integrado**. Proyecto final de grado — UCATECI.

> **Historia del alcance:** en octubre de 2026 la Fundación retiró el departamento de Psicología (migración `0030`; el expediente pasó a administración y **Solicitudes y aprobaciones**, migración `0031`, ocupó el lugar de la cita) y los cursos técnicos (migración `0047`; solo quedan becados y Global Effect 360). Ninguno de los dos existe hoy.

## Dónde ver el avance (para quien se une al proyecto)

| Qué | Dónde |
|---|---|
| **Qué falta y qué se cerró** (la lista viva) | [`docs/estado/pendientes.md`](docs/estado/pendientes.md) |
| **Por qué se decidió cada cosa** (bitácora de la tesis) | [`docs/estado/bitacora-tesis.md`](docs/estado/bitacora-tesis.md) |
| Estado real de cada pantalla | [`docs/estado/progreso.md`](docs/estado/progreso.md) |
| Plan del expediente académico por fases | [`docs/estado/plan-expediente-academico.md`](docs/estado/plan-expediente-academico.md) |
| **Lo que tiene que entregar o decidir la Fundación** | [`docs/estado/por-entregar.md`](docs/estado/por-entregar.md) |
| Toda la documentación (tesis, módulos, datos, guía de desarrollo) | [`docs/README.md`](docs/README.md) |
| Reglas para los agentes de IA que programan (Claude Code, Antigravity) | [`CLAUDE.md`](CLAUDE.md) · [`AGENTS.md`](AGENTS.md) |

> **Estado (2026-12-13):** base de datos en Supabase (**125 tablas** en `public` más el esquema `contabilidad`; **206 migraciones**, la última `0201`) y app en **Next.js 16 + React 19 + Tailwind 4** con **Supabase Auth + RBAC** de nueve roles (`owner`, `developer`, `admin`, `docente`, `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes`, `chofer`), verificación en dos pasos para owner, developer y contabilidad, i18n `es/en` y capa `server/` por dominio. `/inicio` es la entrada de todos los roles.
>
> **Hecho:** landing pública y login; inicio único por persona (`/inicio`); Académico y Global Effect 360 (aula virtual); Expedientes con OCR y **historial de etapas**; reclutamiento de Habitudes hasta becado activo; Contabilidad dominicana (ASFL) con nómina, caja y conciliación; costo por estudiante; Solicitudes y aprobaciones; Patrocinadores; Servicios mensuales; **Transporte** con mapa en vivo, GPS del chofer y recorrido real; Inventario con QR; Reportes con tablas exportables; y **Elly AI**.
>
> **Elly AI** (asistente por rol) funciona con **Claude (Anthropic)** en su uso final (`IA_PROVEEDOR=anthropic`); Groq, Gemini y OpenAI quedan solo para desarrollo, habla con voz de **ElevenLabs**, hace la entrevista de ingreso del reclutamiento y responde con el reglamento de cada universidad; tiene capas de seguridad (alcance solo de la Fundación, rechazo de código/JSON/órdenes, datos como no confiables). La base de conocimiento la edita administración. **Cartas mensuales a patrocinadores:** el agente revisa y traduce lo que los becados escriben al buzón de la Fundación, y el cumplimiento del mes se deriva solo en la planilla de servicios; lo que falta entregar está en [`docs/estado/por-entregar.md`](docs/estado/por-entregar.md).
>
> **Sistema visual:** norma en [`docs/09-sistema-visual.md`](docs/09-sistema-visual.md) (turquesa `#2096BA`, Plus Jakarta Sans; si una pantalla y el documento no coinciden, gana el documento).
>
> Antes de dar algo por terminado: `npm run lint && npm run build && npm run i18n:check && npm run audit:ui && npm run audit:seguridad`.

---

# Puesta en marcha

Todo lo que hace falta para levantar el proyecto en una máquina nueva. Si algo falla, salta a [Si algo falla](#si-algo-falla) antes de darle vueltas.

## Paso 0 — Instalar las herramientas base

Se instalan **una sola vez** en la máquina:

| Herramienta | Versión | Cómo |
|---|---|---|
| **Node.js** | 20.9 o superior (**recomendado 22 LTS**) | [nodejs.org](https://nodejs.org) — el instalador trae npm |
| **npm** | 10 o superior | viene con Node |
| **Git** | cualquiera reciente | [git-scm.com](https://git-scm.com) |
| **GitHub CLI** | opcional pero cómodo | [cli.github.com](https://cli.github.com) — resuelve el acceso al repo privado |
| **VS Code** | opcional | extensiones útiles: ESLint, Tailwind CSS IntelliSense |

Comprobar:

```bash
node -v    # v20.9.0 o superior
npm -v     # 10.x o superior
git --version
```

> **Por qué se recomienda Node 22:** con Node 20 algunos scripts que hablan con Supabase avisan de que falta soporte nativo de WebSocket. Los scripts del repo ya lo evitan usando `fetch`, así que Node 20 funciona; con Node 22 no aparece nunca.

## Paso 1 — Clonar el repositorio

```bash
git clone <URL del repositorio>   # pídela a Dauris
cd <carpeta del repositorio>
```

El repositorio es **privado**. Si `git clone` pide credenciales, autenticarse antes:

```bash
gh auth login        # opción "HTTPS" + "Login with a web browser"
```

(Alternativa sin `gh`: crear un token personal en GitHub → Settings → Developer settings → Personal access tokens, y usarlo como contraseña.)

## Paso 2 — Instalar dependencias

```bash
npm install
```

Descarga todo lo que declara `package.json` en `node_modules/` (esa carpeta **no** se versiona). Tarda unos minutos la primera vez.

## Paso 3 — Variables de entorno

```bash
cp .env.example .env.local
```

`.env.local` guarda las llaves reales. **No está en git y nunca debe subirse.** Los valores hay que pedírselos a Dauris por un canal privado (no por el chat del grupo ni por correo sin cifrar).

| Variable | Para qué sirve | De dónde sale |
|---|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL: migraciones, scripts y toda la capa `server/` | Supabase → Project Settings → Database → Connection string |
| `PGHOST` · `PGPORT` · `PGDATABASE` · `PGUSER` · `PGPASSWORD` | Las mismas credenciales por separado, para `psql` y herramientas de BD | igual que arriba |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase (la usa el navegador) | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Llave pública (`anon`): login y Storage desde el cliente | Supabase → API |
| `SUPABASE_URL` | La misma URL, para el código de servidor | Supabase → API |
| `SUPABASE_SECRET_KEY` | Llave secreta (`service_role`): crear usuarios desde scripts. **Solo servidor, nunca en el cliente** | Supabase → API |
| `SUPABASE_JWKS_URL` | Llaves públicas con las que se verifica la firma del JWT de sesión | Supabase → API (`/auth/v1/.well-known/jwks.json`) |
| `SUPABASE_STORAGE_BUCKET` | Bucket de documentos y expedientes | `documentos` |
| `RESEND_API_KEY` · `RESEND_FROM` | Envío de correos (aviso de tarea asignada) | panel de Resend |
| `N8N_WEBHOOK_URL` | Webhook de automatizaciones (CRM/notificaciones) | instancia de n8n |
| `IA_PROVEEDOR` | Lista ordenada de proveedores de Elly AI, p. ej. `groq,openai`: usa el primero y, si falla, el siguiente. Opciones: `groq` y `gemini` (gratuitos), `openai` (de pago) | tú eliges |
| `ANTHROPIC_API_KEY` · `ANTHROPIC_MODEL` | Elly AI con Claude, el único proveedor del uso final (`IA_PROVEEDOR=anthropic`) | [platform.claude.com](https://platform.claude.com) |
| `GROQ_API_KEY` · `GROQ_MODEL` · `GROQ_MODEL_VISION` | Elly AI con Groq. No lee PDF; el OCR de imágenes exige un modelo de visión en `GROQ_MODEL_VISION` | [console.groq.com/keys](https://console.groq.com/keys) |
| `GEMINI_API_KEY` · `GEMINI_MODEL` | Elly AI con Gemini | [Google AI Studio](https://aistudio.google.com/apikey) |
| `OPENAI_API_KEY` · `OPENAI_MODEL` | Elly AI con OpenAI (**la API no es gratis**: la cuenta necesita saldo) | [platform.openai.com](https://platform.openai.com/api-keys) |
| `CORREO_ENTRANTE_SECRET` | Secreto con el que el buzón de la Fundación llama a `/api/correo/entrante` (cartas a patrocinadores) | cualquier cadena larga y aleatoria |
| `CRON_SECRET` | Protege `/api/cron/correos`, que vacía la cola de correos salientes | cualquier cadena larga y aleatoria |

**Lo mínimo para arrancar** son las de Supabase y `DATABASE_URL`. Sin `RESEND_API_KEY`, `N8N_WEBHOOK_URL` ni clave de IA la app funciona igual: solo quedan inactivos el correo, el webhook y la IA.

> **Sobre la IA y los datos:** lo que Elly envía a Gemini (notas, cédulas del OCR, cartas) lo recibe Google. En la capa **gratuita** Google puede usarlo para mejorar sus productos; en el nivel de **pago** no. Con datos reales conviene la clave de un proyecto con facturación activa.

### Despliegue en Vercel

Las mismas variables de `.env.local` van en Vercel → Project → Settings → Environment Variables (Production y Preview; marcar las secretas como *Sensitive*; ninguna lleva el prefijo `NEXT_PUBLIC_` salvo las dos de Supabase que ya lo traen). Después de añadir o cambiar una variable hay que **redesplegar**.

## Paso 4 — Base de datos

La base de datos **compartida ya está desplegada en Supabase**, así que normalmente **no hay que hacer nada**. Para confirmar que la conexión funciona:

```bash
npm run db:migrate      # dirá "Base de datos al día" si no falta ninguna migración
```

Solo si se trabaja contra una base **nueva y vacía**:

```bash
npm run db:migrate            # crea el esquema (db/migrations/0001..0201)
npm run db:seed               # roles, permisos, períodos y catálogos
npm run db:seed:usuarios      # los usuarios de prueba de más abajo
npm run db:seed:operaciones   # 3 proyectos, 10 tareas y 9 eventos de demostración
npm run db:seed:portales      # expediente del estudiante de prueba y clase de 360 del docente
```

Los cuatro seeds son **idempotentes**: se pueden repetir sin duplicar nada.

> `db:seed:operaciones` es el que llena el tablero y el calendario, y `db:seed:portales` el que llena los portales de estudiante y docente. Sin ellos esas pantallas se ven vacías —correctamente, pero no se puede revisar nada—.

## Paso 5 — Arrancar

```bash
npm run dev
```

Abrir **http://localhost:3000**. Redirige a `/es`. La app está en **español** (por defecto) e **inglés**: para ver la versión en inglés, cambiar el prefijo a `/en` (p. ej. http://localhost:3000/en/inicio). Todos los roles entran por `/inicio`.

---

## Usuarios para entrar

El sistema es **solo por invitación**: nadie se registra por su cuenta. Un usuario puede entrar únicamente si su correo ya existe en la tabla `usuario` **y** tiene identidad en Supabase Auth. `npm run db:seed:usuarios` crea los dos lados para estas cuentas, una por rol, para poder probar cada portal:

| Correo | Rol | Qué puede ver |
|---|---|---|
| `admin@globaleffect.org` | `owner` | Todo el sistema y «Ver como» (dueños de la Fundación) |
| `coordinacion@globaleffect.org` | `admin` | Operación general, expedientes de todos los estudiantes y bandeja de solicitudes |
| `docente@globaleffect.org` | `docente` | Sus clases de Global Effect 360: tareas, entregas y nota final |
| `estudiante@globaleffect.org` | `estudiante` | Portal estudiantil y sus trámites (solicitudes) |
| `contabilidad@globaleffect.org` | `contabilidad` | Contabilidad, caja, nómina y patrocinadores |
| `habitudes@globaleffect.org` | `habitudes` | Reclutamiento y seguimiento de Habitudes |
| `director.habitudes@globaleffect.org` | `dir_habitudes` | Supervisión de Habitudes |
| `chofer@globaleffect.org` | `chofer` | Rutas y GPS del transporte |

**Contraseña de todas:** `GlobalEffect2026!` (se puede cambiar con la variable `DEMO_PASSWORD` antes de correr el seed).

Para probar los permisos en serio conviene entrar con **`coordinacion@`** y no con `admin@`: `owner` pasa todos los controles y esconde los errores de RBAC.

> Son cuentas **de demostración para desarrollo**. Antes de desplegar a producción hay que eliminarlas o cambiarles la contraseña (tarea de S12 — Seguridad).

Para invitar a alguien más: agregarlo a la lista `USUARIOS` de [`scripts/seed-usuarios.mjs`](scripts/seed-usuarios.mjs) y volver a ejecutar el script.

---

## Si algo falla

| Síntoma | Causa y solución |
|---|---|
| `Unexpected file in persistence directory: ".../Icon\r"` | macOS crea archivos de icono de carpeta que Turbopack no soporta. `npm run limpiar` los borra (y `npm run dev` ya lo hace solo antes de arrancar). Si insiste: `rm -rf .next` |
| `Node.js 20 detected without native WebSocket support` | Un script usa `supabase-js`, que en Node 20 pide WebSocket. Los scripts del repo lo evitan con `fetch`; si aparece en código nuevo, usar la API REST o actualizar a Node 22 |
| `invalidCredentials` al entrar | La contraseña no coincide o el usuario no existe en Supabase Auth. Correr `npm run db:seed:usuarios` |
| `notRegistered` al entrar | Las credenciales son correctas pero el correo no está invitado en la tabla `usuario`. Agregarlo al script de usuarios |
| `ECONNREFUSED` o timeout de la BD | Revisar `DATABASE_URL` en `.env.local` y que la IP tenga acceso en Supabase |
| Pantallas vacías con todo bien configurado | Faltan los datos de demostración: `npm run db:seed`, `npm run db:seed:operaciones` y `npm run db:seed:portales` |
| "Todavía no tienes expediente enlazado" al entrar como estudiante | El usuario no tiene fila en `estudiante` con su `usuario_id`. Es el estado correcto; para la demo, `npm run db:seed:portales` |
| El puerto 3000 está ocupado | `npm run dev -- -p 3001` |
| Cambié `messages/*.json` y sale el nombre de la clave | Falta esa clave en uno de los dos idiomas. `es.json` y `en.json` deben tener exactamente las mismas |

> Las dependencias y sus versiones están en `package.json`; el stack explicado, en [`docs/02-arquitectura-tecnica.md`](docs/02-arquitectura-tecnica.md#4-stack-tecnológico).

---

## Cómo trabajar en el repo

Más de una persona empuja al mismo `main`, así que:

- Todo se commitea y se sube **directo a `main`**, sin ramas ni PR. Antes de empujar, `git pull --rebase origin main`.
- Commits descriptivos **en español**.
- La base de Supabase es compartida: una migración y el código que la usa se aplican (`npm run db:migrate`) y se suben juntos.
- Antes de subir, las comprobaciones que tienen que pasar:

```bash
npm run lint && npm run build && npm run i18n:check && npm run audit:ui && npm run audit:seguridad
```

- **La norma visual es [`docs/09-sistema-visual.md`](docs/09-sistema-visual.md) y [`.claude/rules/design-system.md`](.claude/rules/design-system.md)**; si una pantalla y la norma no coinciden, gana la norma.
- Todo texto visible pasa por `next-intl` y va en **los dos** idiomas (`messages/es.json` y `messages/en.json`). Cero cadenas literales en JSX.
- Convenciones de código, patrón de módulo, RBAC y migraciones: [docs/07 · Guía de Desarrollo](docs/07-guia-desarrollo.md).

---

## Estructura del proyecto

```
Global Effect/
├─ src/
│  ├─ app/
│  │  ├─ [locale]/                     # rutas por idioma (App Router)
│  │  │  ├─ (auth)/                    # acceso: login general y callback de OAuth
│  │  │  ├─ (portal)/                  # área autenticada: un layout con el armazón
│  │  │  │  ├─ inicio/                 # entrada única de todos los roles
│  │  │  │  └─ <módulo>/               # académico, expedientes, solicitudes, calendario, contabilidad…
│  │  │  ├─ comida/                    # inscripción pública al almuerzo
│  │  │  └─ layout.tsx · page.tsx      # raíz por idioma y landing
│  │  └─ globals.css                   # tokens de Tailwind 4 (CSS-first)
│  ├─ components/
│  │  ├─ ui/                           # primitivos del kit (botón, tarjeta, diálogo…)
│  │  ├─ layout/                       # armazón: barra lateral, barra superior, campana
│  │  └─ <dominio>/                    # un directorio por módulo: academico, expedientes, solicitudes, landing…
│  ├─ server/<dominio>/                # consultas.ts (lectura) y acciones.ts ("use server") por módulo
│  ├─ lib/                             # db · auth · rbac · nav · paleta · fechas · vocabulario compartido (expedientes, solicitudes…)
│  ├─ i18n/                            # next-intl: routing, request, navigation, mensajes de cliente
│  └─ proxy.ts                         # i18n + sesión de Supabase
├─ messages/                           # es · en (mismas claves en los dos)
├─ scripts/                            # migrate · seed* · auditar-i18n · limpiar-iconos
├─ db/
│  ├─ migrations/                      # 0001..0201 (.sql por dominio)
│  ├─ seed.sql
│  └─ README.md                        # guía de despliegue de la BD
├─ docs/                               # TODA la documentación (ver docs/README.md)
├─ CLAUDE.md · AGENTS.md               # reglas cortas para los agentes de IA
├─ .env.example                        # plantilla de entorno
└─ package.json · tsconfig.json · next.config.mjs · eslint.config.mjs
```

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo (limpia antes los `Icon` de macOS) |
| `npm run build` | Build de producción + validación de tipos |
| `npm run start` | Sirve el build de producción |
| `npm run lint` | Linter |
| `npm run limpiar` | Borra los archivos `Icon` que crea macOS y rompen Turbopack |
| `npm run db:migrate` | Aplica las migraciones SQL pendientes (idempotente) |
| `npm run db:seed` | Roles, permisos, períodos y catálogos (`db/seed.sql`) |
| `npm run db:seed:usuarios` | Crea/actualiza los usuarios de demostración |
| `npm run db:seed:operaciones` | Proyectos, tareas y eventos de demostración (tablero y calendario) |
| `npm run db:seed:portales` | Expediente del estudiante de prueba y clase de 360 del docente (portales por rol) |

---

## Documentación

Todo está en **[`docs/`](docs/)** — un archivo por tema. Empezar por [`docs/README.md`](docs/README.md).

| Tema | Documento |
|---|---|
| Visión y alcance | [docs/tesis/1-primera-entrega.md](docs/tesis/1-primera-entrega.md) |
| **Arquitectura técnica y stack** | [docs/02-arquitectura-tecnica.md](docs/02-arquitectura-tecnica.md) |
| Módulos funcionales (31) | [docs/03-modulos-funcionales.md](docs/03-modulos-funcionales.md) |
| Modelo de datos y diccionario | [docs/tesis/4-cuarta-entrega.md](docs/tesis/4-cuarta-entrega.md) · [anexo del diccionario](docs/tesis/anexo-diccionario-de-datos.md) |
| Plan de trabajo y sprints | [docs/historico/05-plan-de-trabajo.md](docs/historico/05-plan-de-trabajo.md) |
| Entregas de la tesis | [docs/tesis/README.md](docs/tesis/README.md) |
| **Guía de desarrollo (convenciones)** | [docs/07-guia-desarrollo.md](docs/07-guia-desarrollo.md) |
| **Sistema visual (norma)** | [docs/09-sistema-visual.md](docs/09-sistema-visual.md) |
| Estado: progreso, pendientes, plan | [docs/estado/](docs/estado/) |
| Rediseño en curso | [docs/estado/rediseno-app-web.md](docs/estado/rediseno-app-web.md) |

Diagramas editables: [`docs/diagramas/Diagramas_Tesis.drawio`](docs/diagramas/README.md) (draw.io), con sus imágenes al lado.

---

## Cómo continuar

El trabajo en curso es el **rediseño como app web** (estilo Airbnb, con la marca de siempre): [`docs/estado/rediseno-app-web.md`](docs/estado/rediseno-app-web.md), por fases y en orden. El estado de cada pantalla está en [`docs/estado/progreso.md`](docs/estado/progreso.md) y la cola de pendientes en [`docs/estado/pendientes.md`](docs/estado/pendientes.md). La planificación original de sprints está en `docs/historico/sprints-clickup.csv`.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 + Radix UI · PostgreSQL 17 (Supabase, `pg` sin ORM) · **Supabase Auth** + RBAC propio · next-intl (es/en) · ECharts · FullCalendar · SVAR Gantt · Leaflet · motion · Resend · Groq/OpenAI/Gemini (Elly AI) · ElevenLabs (voz). Detalle completo en [docs/02-arquitectura-tecnica.md](docs/02-arquitectura-tecnica.md#4-stack-tecnológico).

## Equipo

Gabriela García · Dauris Santana — Escuela de Ingeniería en Sistemas y Computación, UCATECI.
