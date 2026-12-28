# Portal GlobalEffect — reglas para agentes

ERP institucional de la Fundación Global Effect (La Vega, RD) con portal del
estudiante integrado. Proyecto final de grado (UCATECI). Next.js 16 (App Router,
`src/app/[locale]`), React 19, Tailwind 4 CSS-first, shadcn/Radix, Supabase
(Auth + Postgres vía `pg`, sin ORM), `next-intl` es/en.

`CLAUDE.md` y `AGENTS.md` dicen lo mismo: uno lo lee Claude Code y el otro
Antigravity/Gemini. Si cambias uno, cambia el otro en el mismo commit.

## Nombres (no cambiar sin avisar)

- **Proyecto / tesis:** «Sistema Web Inteligente para la Gestión Académica y
  Administrativa de la Fundación Global Effect».
- **Producto y portal:** «Portal GlobalEffect» (según el subdominio): la parte
  administrativa ERP y el portal del estudiante y del docente para las clases.
- **Asistente de IA:** «Elly AI». El nombre «Nexus» ya no existe: no lo
  reintroduzcas en textos, código, documentos ni datos.

## Comandos

```bash
npm run dev            # http://localhost:3000
npm run lint           # ESLint
npm run build          # build + tipos
npm run i18n:check     # claves de es.json y en.json simétricas y existentes
npm run audit:ui       # colores fuera de la marca y hex sueltos
npm run audit:seguridad # toda acción, página y ruta con puerta; SQL sin interpolar
npm run audit:mensajes # cada pantalla recibe los textos que usan sus componentes cliente
npm run db:migrate     # migraciones de db/migrations (idempotente)
npm run db:seed        # y db:seed:usuarios · db:seed:operaciones · db:seed:portales
```

## Reglas duras

1. **Marca:** turquesa `#2096BA`, hover `#177a99`, oscuro `#156f8c`, suave
   `#74c5dd`, tinta `#171A1D` y grises. Nada de arcoíris. `SEMAFORO`
   (`#1E9E6A`/`#B4342B`) solo para estados de entidad y siempre con icono.
   Usa los tokens y `src/lib/paleta.ts`, no hex sueltos.
   **EXCEPCIÓN — colores de estado (nov 2026):** los colores de la marca NO se
   tocan: turquesa, hover, oscuro, suave, tinta y grises siguen siendo la
   identidad, los botones, los enlaces y la navegación. Solo estados, estatus,
   prioridades y módulos pueden llevar color, y de UN estándar: los tokens
   `est-*` y `pri-*` de `globals.css` a través de `src/lib/estados-trabajo.ts`
   (`ESTADO` de `paleta.ts` ya los usa). Siempre con icono; nunca en botones,
   banners ni gráficas; no se inventan colores por pantalla.
   Única salvedad en gráficas (ronda 4, dic 2026): una gráfica cuyas categorías SON estados (de proyecto, tarea, solicitud…) pinta cada estado con su token `status-*` vía `tokenDeEstado` (`src/lib/status-map.ts`) y lleva leyenda; nunca negro para un estado. Las gráficas de categorías usan la rampa `SERIE` (`paleta.ts`: la marca y siete tonos de la paleta ampliada, ocho colores en un orden validado para daltonismo; la novena serie va a gris).
   **PALETA AMPLIADA (dic 2026, decisión del usuario: el portal se parecía demasiado a Asana):**
   además de la marca hay nueve tonos cálidos —`coral`, `mango`, `menta`, `cielo`, `lavanda`,
   `frambuesa`, `ciruela`, `lima`, `arena`— como tokens (`bg-coral-50`, `text-menta-700`…) vía
   `src/lib/paleta-ampliada.ts` (`CLASES_TONO`, `tonoDeClave`). Se usan en gráficas (`SERIE`, todas las
   categorías), tarjetas, avatares, etiquetas, secciones e iconos de formulario. Botones, enlaces y
   navegación siguen en la marca; los estados siguen en `status-*`. Los nombres de Tailwind
   (`emerald`, `rose`…) siguen prohibidos: solo los tokens de la paleta.
   **Estilo cálido (app educativa):** botones y campos en píldora (`rounded-campo`; el área de texto `rounded-area`, 20 px), campos de
   40 px con relleno suave (un `<input>`/`<select>` nativo usa la utilidad `campo` de `globals.css`, la misma de
   `Input`; nunca su propia cadena de alto, fondo y foco), foco con halo de marca, formularios con encabezado de icono en su tono y secciones con color.
   Tarjetas de cifra, accesos y estados vacíos con el icono en su tono (`clasesDeClave`), avatares sin
   foto con iniciales en su tono, tablas con encabezado en velo de marca, lo activo/seleccionado (chip,
   pestaña) en marca y no en negro, y radios 12/16/24 (`control`/`card`/`hoja`).
2. **i18n:** todo texto visible va en `messages/es.json` **y** `messages/en.json`.
   Cero cadenas literales en JSX.
   En el portal, los textos de un componente cliente se dan con `<TextosDePantalla messages={await mensajesExtra([…])}>`
   (suma a lo del armazón), nunca con `NextIntlClientProvider` (lo reemplaza). `npm run audit:mensajes` avisa si falta uno.
3. **SQL:** parametrizado con `consultar` / `consultarUna` / `enTransaccion`
   (`src/lib/db.ts`). Nada de interpolar valores.
4. **RBAC:** cada pantalla y cada acción con `requerirUsuario` / `requerirRol` /
   `requerirPermiso` (`src/lib/auth.ts`); los permisos en `src/lib/rbac.ts`
   copian `rol_permiso`. Esconder un botón no es control de acceso.
5. **Código en español:** nombres, archivos y comentarios. Los comentarios
   explican **por qué**, no qué.
6. **Capa servidor:** `src/server/<dominio>/{consultas,acciones}.ts`. Un
   componente cliente solo importa **tipos** de `consultas`; los valores
   compartidos van en `src/lib/`.
7. **Avance:** solo en `docs/estado/`. No crear más `.md` en la raíz.
8. Psicología ya no existe (migración `0030`, oct 2026): no reintroducirla.
9. Los cursos técnicos ya no existen (migración `0047`, oct 2026): no
   reintroducirlos. Solo hay becados y Global Effect 360.
   Las clases de Global Effect 360 (religión, Excel, lo que sea) son de la **Fundación**, no de la universidad, aunque
   las tomen becados universitarios: no cuentan como materias de la carrera, ni en créditos ni en índice, y las de la
   carrera no cuentan para el mínimo de 2 de 360 por cuatrimestre (`src/server/global360/minimo.ts`, la única cuenta).
   El rol docente **solo da clases de 360**: las materias de la universidad salen del pénsum y sus notas las sube Administración en
   Calificaciones. `materia.profesor_usuario_id` es historial, no abre nada: no lo uses para decidir qué ve o hace un docente.
10. Roles (migraciones `0065` y `0138`): `owner` (los dueños de la Fundación: TODOS los permisos y «Ver como»;
    antes `super_admin`), `developer` (equipo de desarrollo, lo de owner menos los datos de contabilidad; no es dueño de nada),
    `admin`, `docente`, `estudiante`, `contabilidad`, `habitudes`, `dir_habitudes` y `chofer`. `colaborador` ya no
    existe: no lo reintroduzcas, y `super_admin` tampoco. Owner y developer pasan cualquier `requerirRol` (`esRolTotal`
    en `src/lib/rbac.ts`). Para decidir qué puede una PERSONA usa `usuarioTienePermiso(usuario, …)`, nunca
    `tienePermiso(rol, …)`, que es solo el reparto de fábrica. Las funciones fuera del rol (p. ej. dar clases de 360)
    se controlan por permiso (`docencia.impartir`), no por `rol ===`.
    **Contabilidad solo la ven el contable y el owner** (migración `0236`, 26 dic 2026): `contabilidad.*`, `finanzas.*` y
    `expedientes.costos.leer` (`esPermisoContable`) se niegan a todo otro rol, aunque tenga una excepción personal. El
    developer entra a `/contabilidad` y ve solo el mapa y comprobaciones de sí o no (`tecnico.contabilidad`), nunca datos,
    tampoco con «Ver como»: por eso `usuarioTienePermiso` mira `rolReal`. `requerirRol(["owner"])` deja pasar al developer:
    una cifra de dinero se protege con el permiso, no con el rol. Una acción contable lleva `requerirPermiso`, nunca
    `requerirUsuario` a secas. Pruebas: `probar-roles.ts` y `probar-acceso-contable-bd.ts`.
    **Cuentas de contable** (26 dic 2026): solo owner y developer dan el rol `contabilidad` o tocan una cuenta contable
    (`solo_contable` en `validarCambioDeCuenta`); administración no. El contable PLENO (`esContablePleno`) crea y maneja en
    `/contabilidad/equipo` a otros contables limitados, eligiendo sus accesos uno a uno: nunca uno que él no tenga ni todos
    (`src/lib/equipo-contable.ts`). Un limitado no maneja a nadie. Pruebas: `probar-roles.ts` y `probar-equipo-contable-bd.ts`.
    **Funciones por persona** (migración `0251`, 28 dic 2026): `src/lib/permisos-edicion.ts` (`FUNCIONES_POR_PERSONA`, `puedeDarAPersona`). Un admin puede
    dar a una persona de aulas o de apoyo lo de dar 360 o ser profesor de Habitudes aunque él no lo tenga; nunca a un rol entero, ni a sí mismo, ni a owner,
    developer o contable. Las cartas a patrocinadores van por `cartas.leer|editar|revisar|aprobar`, no por `patrocinadores.escribir`.
    Prueba: `probar-nota-y-funciones-bd.ts`.
    Lo TÉCNICO (`tecnico.ia|conocimiento|contabilidad|actividad|auditoria|parametros|dev_panel`, migración `0144`) es solo del
    `developer`: `usuarioTienePermiso` se lo niega a todo otro rol, owner incluido. Etiquetas, colores y «Ver como» de
    los roles salen de `src/lib/roles.ts`; las reglas de asignación (solo owner o developer tocan developer, siempre un owner
    activo) de `validarCambioDeCuenta`.
    **Verificación en dos pasos** (migración `0176`): owner, developer y contabilidad (rol REAL) pasan por
    `exigirSegundoPaso` dentro de `requerirUsuario` (app de autenticación con el MFA de Supabase, o código por
    correo). Para el contable y los dueños es OBLIGATORIA (`obligaSegundoPaso`): sin método solo ven `/verificacion/configurar`. Para el developer activarla es voluntario desde Mi perfil (solo un aviso); activada, se exige. Las pantallas `/verificacion*` usan `obtenerUsuarioActual()` para no hacer bucle. «Confiar en este
    dispositivo» vale hasta cerrar sesión. Un route handler (o una acción que no puede redirigir) usa
    `usuarioVerificado()` (sesión + segundo paso, devuelve `null`), nunca `obtenerUsuarioActual()` a pelo: lo
    vigila `npm run audit:seguridad`.
11. **Git:** todo se commitea y se sube directo a `main`, sin ramas ni PR. Antes
    de empujar, `git pull --rebase origin main` (hay más de una persona
    empujando). La base de Supabase es compartida: una migración y el código
    que la usa se aplican y se suben juntos (`npm run db:migrate`).
12. **Fechas:** la Fundación está en `America/Santo_Domingo` y el servidor corre
    en UTC. «Hoy» sale de `claveDia()` / `diaEnRD()` (`src/lib/fechas.ts`) y, en
    SQL, de `(now() AT TIME ZONE 'America/Santo_Domingo')::date`. Nunca
    `CURRENT_DATE` ni `new Date().toISOString().slice(0, 10)`.
13. **Contabilidad:** el catálogo es el de `Catalogo Contable.xlsx` (137 cuentas, migraciones
    `0154` y `0155`; antes `0148` y `0121`). La `0154` renumeró cuentas 5.x conservando su id (p. ej.
    Becas 5.2.3.2 → 5.2.4.2): no reintroduzcas los códigos viejos (`1.1.01.xx`, `5.2.3.2.4`,
    `5.2.3.10`…; «Otros Gastos» es 5.3.3). La diferencia del cuadre de Caja General va a 1.1.2.2
    (faltante) o 4.3.4 (sobrante) vía `CAJ_GENERAL_*`. En contabilidad nada se borra: se anula con motivo.
    **Quien registra no aprueba** (`debeAprobarOtro`, `src/server/contabilidad/sesion.ts`); el «Asistente del contable» es un
    preajuste de `usuario_permiso` (`PERMISOS_QUE_NO_TIENE_EL_ASISTENTE`), no un rol: comprueba permisos, nunca `rol === "contabilidad"`.
    El costo por estudiante (`/expedientes` pestaña «Costos» y su reporte)
    es dato contable: solo contable y owner (tampoco administración ni developer).
14. **Gráficos, calendarios y Gantt:** solo a través de `ui/grafico/`,
    `ui/calendario-base.tsx` y `ui/gantt-base.tsx`. No importes `echarts`,
    `@fullcalendar/*` ni `@svar-ui/*` en otro sitio.
15. **Inicio único:** `/inicio` es la entrada de todos los roles (lista de lo que a cada persona le
    toca, del motor `src/server/prioridades`). `/ejecutivo`, `/bandeja`, `/administrativo`,
    `/contabilidad/mi-dia`, `/portal/contabilidad`, `/portal/profesor` y `/portal/estudiante`
    redirigen (308) ahí. «Pendientes», Tareas y Torre de control como inicios ya no existen: no los
    recrees. El tablero ejecutivo es Reportes › Resumen (`/reportes/resumen`), con entrada en el menú
    interno de Reportes (ronda 4); los saldos de banco y el aporte mensual siguen siendo solo del owner.
16. **Transporte:** solo lo usan los estudiantes de Rincón, Jima, Ranchito, Saba
    Rey y Rancho Viejo. Comedor y transporte no se acoplan.
17. **Permisos reales** viven en `rol_permiso` (base de datos); `rbac.ts` es el
    reparto de fábrica y puede diferir. Un cambio de permisos va en migración.
    La visibilidad del menú se DERIVA del permiso que declara cada entrada de
    `src/lib/nav.ts` (`permiso`, `algunPermiso` o `universal: true` con su porqué)
    y debe ser el mismo que exige la pantalla; no hay pantalla de visibilidad ni
    tabla `visibilidad_menu` (migración `0114`). `npx tsx
    scripts/probar-menu-por-permisos.ts` falla si una entrada queda sin declarar.
18. **Asientos automáticos:** se arman con códigos de transacción
    (`src/lib/contabilidad/codigos-transaccion.ts`), no con códigos de cuenta
    literales. Ver `docs/referencia/codigos-de-transaccion.md`.
19. **Recorrido guiado** (27 dic 2026): cada pantalla del menú y cada permiso tienen su acción en
    `src/lib/recorrido-acciones.ts` y su texto en `recorrido.accion.*` (es y en). De ahí salen el recorrido, «Lo que puedes
    hacer» de `/ayuda` y lo que Elly dice de dónde se hace algo. Al añadir una pantalla, una función o un permiso, añade su
    acción: a cada persona que pueda usarla le sale sola como nueva. Lo visto se guarda en `usuario.metadata.recorrido`.
    El amarillo `resalte` es solo de ese marco y su aviso. Prueba: `npx tsx scripts/probar-recorrido.ts`.
20. **Reglas configurables** (28 dic 2026): las necesidades de la Fundación cambian, así que un plazo, un tope o «qué pasa cuando…» se ajusta
    desde el portal (`src/lib/parametros.ts` y Configuración › Parámetros), no con un valor fijo en el código. Lo que solo decide el dueño
    lleva `soloOwner`. Configurar no abre permisos cerrados: contabilidad, lo técnico y los límites de cuentas siguen fuera.
21. **Situación del estudiante** (28 dic 2026): solo la cambia `cambiarSituacion` (`src/server/expedientes/situacion.ts`); nunca un `UPDATE` de
    `estado` en otro sitio (salvo el avance en lote y «Pasar a becado», que dejan su propio historial). Salir o volver a una etapa anterior pide motivo (`pideMotivo`); la beca directa por excepción, no. El
    patrocinio de quien sale se cierra o espera al owner según `patrocinio.*`. Prueba: `probar-situacion-y-patrocinio-bd.ts`.

## UX (26 nov 2026)

`docs/ux-rules.md` es ley para el rediseño: encabezado `PageHeader`, estados con
`StatusBadge` (`src/lib/status-map.ts`, tokens `status-*`, siempre con icono), vacíos con
acción, filtros en vivo, formularios en ventana al centro y, si son largos, por pasos con revisión final (sin interruptor de modo). Tipografía: Plus
Jakarta Sans + IBM Plex Mono (Inter ya no existe). Componentes en `src/components/app/`;
muestra en `/ui-kit` (solo desarrollo). Estándar de elementos (ronda 4): iconos SOLO desde
`@/components/ui/icon` (16/18/20/24 px, trazo 1.75), H1 26 · H2 17 · H3 15, inputs 40 (antes 36), chips 30, `Tabs` 40,
lo destructivo dentro de ⋯; ver `docs/ux-rules.md`. Donde choque con las reglas 1 y de formularios de
`design-system.md`, manda `ux-rules.md`.

## Qué leer según la tarea

| Tarea | Documentos |
|---|---|
| Diseño / UI | `docs/09-sistema-visual.md` + `.claude/rules/design-system.md` |
| Datos / migraciones | `docs/diagramas/` + `db/README.md` |
| Módulos y portales | `docs/03-modulos-funcionales.md` + `docs/referencia/` |
| Convenciones | `docs/07-guia-desarrollo.md` |
| Estado y qué falta | `docs/estado/progreso.md` + `docs/estado/pendientes.md` (arriba, «Resumen de lo abierto») |
| Qué tiene que entregar o decidir el usuario | `docs/estado/por-entregar.md` |
| Roles y coherencia entre módulos | `docs/estado/auditoria-roles.md` + `docs/estado/auditoria-coherencia-roles-modulos.md` + `docs/diagramas/diagrama-comunicacion.html` |
| Asientos automáticos / códigos de transacción | `docs/referencia/codigos-de-transaccion.md` |
| Gráficos, calendario, Gantt | `docs/referencia/estandar-graficos.md`, `estandar-calendario.md`, `estandar-gantt.md` |
| Costo por estudiante | `docs/estado/plan-costo-por-estudiante.md` |
| Rediseño en curso | `docs/estado/rediseno-app-web.md` |

`docs/historico/prototipo-base44/` es histórico (prototipo v1): no es normativo.

## Antes de terminar

`npm run lint && npm run build && npm run i18n:check && npm run audit:ui && npm run audit:seguridad && npm run audit:mensajes`,
y actualiza `docs/estado/pendientes.md` con lo que se cierra o aparece.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
