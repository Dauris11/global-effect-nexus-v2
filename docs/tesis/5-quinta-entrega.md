# Sistema Web Inteligente para la Gestión Académica y Administrativa de la Fundación Global Effect

## Quinta Entrega — Estándares del sistema, reglas de negocio y diseño de reportes

Universidad Católica del Cibao (UCATECI) · Escuela de Ingeniería en Sistemas y Computación · ISC 109 Proyecto Integrador de Conocimientos

Fuentes en el repositorio: `CLAUDE.md`, `.claude/rules/design-system.md`, `docs/07-guia-desarrollo.md`, `docs/09-sistema-visual.md`, `docs/ux-rules.md`, `docs/referencia/codigos-de-transaccion.md`, `docs/referencia/estandar-graficos.md`, `docs/referencia/exportaciones.md`, `docs/estado/pendientes.md`, `package.json`, `tsconfig.json`, `scripts/migrate.mjs`, `scripts/probar-seguridad.ts`, `scripts/auditar-ui.mjs`, `scripts/auditar-i18n.mjs`, `db/migrations/`, `src/lib/` (`rbac.ts`, `auth.ts`, `db.ts`, `fechas.ts`, `roles.ts`, `segundo-paso.ts`, `solicitudes.ts`, `reportes.ts`, `exportar.ts`, `periodo-reporte.ts`), `src/server/` (`expedientes/`, `habitudes/`, `solicitudes/`, `contabilidad/`, `ia/`, `academico/`, `estudiantes/`, `reportes/`, `exportar/`), `src/app/[locale]/(portal)/reportes/`, `src/app/api/exportar/`, `src/app/api/exportar-tabla/`, `src/app/api/costos/exportar/`, `src/app/api/actividad/registro/`.

---

## Presentación

Esta entrega responde a los tres apartados que la guía de la asignatura asigna a la Quinta Entrega: estándares del sistema, reglas de negocio y diseño de reportes. A diferencia de las primeras entregas, redactadas cuando el sistema estaba en fase de diseño, este documento describe el sistema tal como quedó construido al 12 de diciembre de 2026: cada estándar y cada regla se contrastó con el código fuente del repositorio y se indica el archivo donde se impone. Cuando un estándar declarado no se cumple todavía en toda la aplicación, se dice expresamente.

El producto se denomina Portal GlobalEffect y agrupa la parte administrativa (ERP) de la Fundación, el portal del estudiante y el del docente. El asistente de inteligencia artificial integrado se denomina Elly AI.

---

## 1. Estándares del sistema

Un estándar del sistema es una convención obligatoria que todo el código, la interfaz y la base de datos deben seguir para que el producto sea consistente, mantenible y seguro, con independencia de quién escriba cada parte (Sommerville, 2016). En este proyecto los estándares no son solo una recomendación escrita: la mayoría está respaldada por una comprobación automática que falla si se incumple (sección 1.4).

### 1.1 Estándares de codificación

| Estándar | Descripción | Dónde se verifica |
|---|---|---|
| Lenguaje y tipado | Todo el código de aplicación está escrito en TypeScript con el modo estricto activado (`"strict": true`). Se evita `any` salvo casos justificados. | `tsconfig.json`; `npm run build` compila y comprueba tipos. |
| Marco de trabajo | Next.js 16 con App Router (rutas bajo `src/app/[locale]`), React 19, componentes de servidor por defecto y acciones de servidor (*Server Actions*) para escribir. | `package.json` |
| Idioma del código | Nombres de funciones, variables, archivos y comentarios en español (`consultarUna`, `requerirPermiso`, `cambiarSituacionExpediente`). Los comentarios explican **por qué** se tomó una decisión, no qué hace la línea. | Revisión de código; regla 5 de `CLAUDE.md`. |
| Nomenclatura | `camelCase` para funciones y variables en TypeScript, `PascalCase` para componentes, `MAYÚSCULAS_CON_GUION_BAJO` para constantes y códigos (p. ej. `CAJ_GENERAL_FALTANTE`), `snake_case` en singular y en español para tablas y columnas (`estudiante`, `asignacion_beca`). | `docs/07-guia-desarrollo.md` §1 |
| Capa servidor por dominio | La lógica de negocio vive en `src/server/<dominio>/`, con `consultas.ts` (lecturas) y `acciones.ts` (escrituras con su control de acceso). Un componente de cliente solo importa **tipos** de `consultas`; los valores compartidos entre servidor y cliente van en `src/lib/`. | Regla 6 de `CLAUDE.md`; p. ej. `src/server/solicitudes/{consultas,acciones}.ts`. |
| Acceso a datos sin ORM | Toda consulta se escribe a mano con el cliente `pg` (node-postgres) y parámetros posicionales (`$1, $2…`) mediante `consultar`, `consultarUna`, `enTransaccion` y, en contabilidad, `enTransaccionComo` (que fija el usuario para la bitácora). Ningún valor de entrada se interpola en el texto SQL. Es la defensa recomendada frente a la inyección de SQL (OWASP Foundation, s. f.). | `src/lib/db.ts`; comprobación 4 de `npm run audit:seguridad`. |
| Validación en la frontera | Los datos que llegan de un formulario o de una acción se validan en el servidor antes de tocar la base (esquemas Zod o comprobaciones explícitas de forma, como la de UUID). | p. ej. `src/server/expedientes/acciones-embudo.ts` |
| Control de acceso en cada puerta | Cada página del portal y cada acción de servidor llama a una puerta (`requerirUsuario`, `requerirRol`, `requerirPermiso` u otra equivalente) antes de hacer nada. Esconder un botón no se considera control de acceso. Un *route handler* usa `usuarioVerificado()`, que incluye la verificación en dos pasos. | `src/lib/auth.ts`; comprobaciones 1 a 3 de `npm run audit:seguridad`. |
| Permisos por persona | Para decidir qué puede una persona se usa `usuarioTienePermiso(usuario, permiso)`, que combina el reparto del rol leído de `rol_permiso` con las excepciones individuales de `usuario_permiso`. `tienePermiso(rol, …)` solo describe el reparto de fábrica. | `src/lib/rbac.ts` |
| Fechas | La Fundación está en `America/Santo_Domingo` y el servidor corre en UTC. «Hoy» se obtiene con `claveDia()` o `diaEnRD()` y, en SQL, con `(now() AT TIME ZONE 'America/Santo_Domingo')::date`. Está prohibido `CURRENT_DATE`. | `src/lib/fechas.ts` (ver RN-13). |
| Secretos | Las claves (base de datos, proveedores de IA, correo) viven solo en variables de entorno; ningún componente de cliente lee una variable secreta. | Comprobación 5 de `npm run audit:seguridad`. |
| Errores traducibles | Las acciones devuelven un estado con clave fija (`"motivo_requerido"`, `"faltan_datos_universidad"`, `"tope_creditos"`…) y la pantalla lo traduce; en producción Next.js oculta el texto de una excepción lanzada. | p. ej. `src/server/expedientes/acciones.ts` |

### 1.2 Estándares de interfaz

La norma visual completa está en `docs/09-sistema-visual.md`, su resumen operativo en `.claude/rules/design-system.md` y las reglas de experiencia de usuario en `docs/ux-rules.md`; cuando chocan, manda este último.

| Estándar | Descripción |
|---|---|
| Lenguaje visual | Aplicación web de superficie blanca, tinta fuerte, un único acento usado con moderación, tarjetas con radio generoso (`rounded-card`, 16 px) y sombras suaves; en el teléfono se comporta como aplicación (barra inferior y hojas que suben desde abajo). |
| Color de marca | Turquesa `#2096BA` (hover `#187a99`, oscuro `#0a6a8a`, suave `#5FB8D4`), tinta `#171A1D` y grises. El turquesa se reserva para la acción principal, lo activo, los enlaces y el icono seleccionado. Se pinta siempre con *tokens* (`bg-marca-500`, `text-tinta-2`), nunca con hexadecimales sueltos en un `.tsx`, porque cada persona puede elegir acento azul o negro y modo claro, oscuro o del sistema. |
| Colores de estado | Única excepción al color: los estados de una entidad usan los *tokens* `status-*` (`success`, `warning`, `danger`, `info`, `progress`, `done`, `neutral`) a través de `<StatusBadge>` y `src/lib/status-map.ts`, siempre con icono para que la diferencia se lea también en escala de grises. Nunca en botones ni banners. |
| Sin degradados ni arcoíris | Prohibidos los degradados y cualquier matiz fuera de marca (`red`, `green`, `amber`, `violet`…). |
| Tipografía | Plus Jakarta Sans (400–700) y IBM Plex Mono solo para códigos y folios. Escala: título de página 26 px, sección 17 px, cuerpo 14 px, etiqueta 13 px, metadato 12,5 px, KPI 28 px; cifras con `tabular-nums`. |
| Iconos | Solo `lucide-react` a través de `@/components/ui/icon` (lo impone ESLint con `no-restricted-imports`), en 16, 18, 20 o 24 px y trazo 1,75. Nunca emojis. |
| Componentes | Primitivos en `src/components/ui/` y componentes de página en `src/components/app/` (`PageHeader`, `PageContainer`, `StatusBadge`, `EmptyState`, `FilterBar`, `SidePanelForm`, `MenuMasAcciones`). Un solo componente de botón con cinco variantes; lo destructivo va dentro del menú «⋯» con confirmación que nombra el elemento. |
| Pantallas | Una pantalla, un propósito; una sola acción primaria arriba a la derecha con verbo y objeto; máximo cuatro métricas y solo en Inicio; filtros en vivo sin botón «Aplicar»; crear y editar en panel lateral de 480–560 px con lo opcional en «Más detalles»; todo estado vacío con icono, frase y acción siguiente. Los gráficos viven solo en Reportes. |
| Accesibilidad | Objetivos táctiles de al menos 44 px en pantallas táctiles, foco visible (halo de 3 px), `aria-current="page"` en la navegación, `aria-label` y `title` en botones de solo icono, gráficos con `role="img"` y una tabla equivalente oculta para lectores de pantalla, animaciones que se apagan con `prefers-reduced-motion` y contraste mínimo 4,5:1 comprobado con axe-core en modo claro y oscuro. Estos criterios siguen las pautas WCAG 2.2 (World Wide Web Consortium [W3C], 2023). |
| Internacionalización | Todo texto visible está en `messages/es.json` **y** `messages/en.json` con las mismas claves (`next-intl`); cero cadenas literales en JSX. Los valores de estado se guardan como código en la base y solo se traducen en la interfaz. Las rutas llevan el prefijo de idioma (`/es`, `/en`). |
| Gráficos, calendario y Gantt | Solo a través de `src/components/ui/grafico/` (Apache ECharts), `ui/calendario-base.tsx` y `ui/gantt-base.tsx`; ningún otro archivo importa esas librerías. |

### 1.3 Estándares de base de datos

| Estándar | Descripción | Evidencia |
|---|---|---|
| Motor | PostgreSQL gestionado por Supabase; la aplicación se conecta desde el servidor con `pg`. Supabase Auth gestiona las credenciales y la tabla `usuario` guarda el perfil y el rol. | `src/lib/db.ts`, `src/lib/supabase/` |
| Migraciones numeradas | Cada cambio de esquema es un archivo `.sql` en `db/migrations/` con prefijo numérico (`0001_…` a `0201_…`; 206 archivos, algunos números comparten prefijo por trabajo en paralelo). Una migración aplicada no se edita: se crea otra. | `db/migrations/` |
| Idempotencia | El ejecutor `npm run db:migrate` registra cada archivo aplicado en la tabla `_migracion` y solo ejecuta lo pendiente; dentro de cada migración se usan `IF NOT EXISTS`, `CREATE OR REPLACE` y `ON CONFLICT DO NOTHING` para poder repetirla sin efectos. | `scripts/migrate.mjs`; p. ej. `0192_una_beca_activa_y_programa.sql` |
| Base compartida | La base de Supabase es compartida por el equipo: una migración y el código que la usa se aplican y se suben juntos. | Regla 11 de `CLAUDE.md` |
| Nombres | Tablas y columnas en `snake_case`, singular y español; esquemas separados por dominio cuando conviene (`contabilidad.*`). | `docs/07-guia-desarrollo.md` §5 |
| Claves | Clave primaria `id uuid` con `gen_random_uuid()`; `created_at`/`updated_at` con el disparador `set_updated_at()`; claves foráneas con `ON DELETE` explícito; reglas de negocio físicas con `CHECK`, `UNIQUE` e índices únicos parciales. | p. ej. `0036_contabilidad_bancos_recibos.sql` |
| Seguridad de filas (RLS) | Desde la migración `0186`, todas las tablas tienen *Row Level Security* activada y los roles `anon` y `authenticated` de la API pública de Supabase no tienen privilegios; el portal lee y escribe solo desde el servidor. | `db/migrations/0186_cerrar_api_publica_supabase.sql`; documentación de PostgreSQL sobre políticas de seguridad de filas (PostgreSQL Global Development Group, s. f.-b). |
| Auditoría contable | Toda tabla `contabilidad.*` llama a `contabilidad.auditar_tabla(...)`, que instala la bitácora encadenada, prohíbe `DELETE` y `TRUNCATE` y bloquea los registros de un período cerrado. | `0035_contabilidad_bitacora_cadena.sql` (ver RN-07 y RN-08) |
| Montos | Los montos viajan como texto de extremo a extremo y se suman en centavos para no perder precisión. | `src/lib/contabilidad/formato.ts` |
| Extensibilidad | Las entidades principales tienen una columna `metadata jsonb` para campos futuros sin alterar el esquema. | `docs/07-guia-desarrollo.md` §5 |

### 1.4 Estándares de control de versiones y verificación

| Estándar | Descripción |
|---|---|
| Flujo de Git | Todo se confirma y se sube directo a la rama `main`, sin ramas ni *pull requests*; antes de empujar se ejecuta `git pull --rebase origin main`, porque más de una persona empuja al mismo repositorio. Los mensajes de confirmación se escriben en español con prefijo de tipo (`feat(...)`, `fix(...)`). |
| Despliegue | Vercel construye y publica la rama principal. |
| Documentación del avance | El estado del proyecto se registra solo en `docs/estado/` (`progreso.md`, `pendientes.md`, `bitacora-tesis.md`); no se crean más archivos `.md` en la raíz. |
| Verificación obligatoria antes de terminar | `npm run lint && npm run build && npm run i18n:check && npm run audit:ui && npm run audit:seguridad`. |

Qué comprueba cada orden:

| Orden | Qué falla si no se cumple |
|---|---|
| `npm run lint` | ESLint: estilo, *hooks* de React, importaciones prohibidas (iconos fuera de `ui/icon`, `echarts` fuera de `ui/grafico`). |
| `npm run build` | Compilación de Next.js y comprobación de tipos de TypeScript en modo estricto. |
| `npm run i18n:check` | Que `es.json` y `en.json` tengan exactamente las mismas claves y que toda clave usada exista (`scripts/auditar-i18n.mjs`). |
| `npm run audit:ui` | Colores fuera de la marca en `src/` y hexadecimales sueltos en archivos `.tsx`, con las excepciones listadas y justificadas (`scripts/auditar-ui.mjs`). |
| `npm run audit:seguridad` | Lee el código (no la base) y falla si una acción de servidor, una página del portal o un *route handler* no tiene puerta, si una consulta SQL interpola `${…}` sin justificación, o si un componente de cliente lee un secreto (`scripts/probar-seguridad.ts`). |

Además existen pruebas de extremo a extremo con Playwright en `e2e/` (`ux-guard.spec.ts`, que recorre cada rol en modo claro y oscuro con reglas de altura de botones, iconos, títulos y contraste vía axe-core; `roles.spec.ts`; `login.spec.ts`) y guiones de prueba por dominio en `scripts/` (`probar-codigos-transaccion.ts`, `probar-elly-ai.ts`, `probar-vista-asiento.ts`, entre otros). El `package.json` no define una orden `test` unificada: las pruebas unitarias de dominio son parciales y se señalan como limitación en la Sexta Entrega.

---

## 2. Reglas de negocio

Una regla de negocio es una declaración que define o restringe algún aspecto del negocio y que el sistema debe hacer cumplir (Ross, 2003). Las reglas siguientes se extrajeron del código fuente y de las decisiones registradas en `CLAUDE.md` y `docs/estado/pendientes.md`; cada una se verificó en el archivo que se indica. Se imponen en el servidor (acción de servidor, función SQL o restricción física), no solo en la interfaz.

### RN-01 — Solo los estudiantes activos son de la Fundación; pasar a activo exige datos universitarios completos

- **Enunciado:** un estudiante solo cuenta como becado de la Fundación (reportes, índices, becas, cuenta del portal) cuando su estado es `activo`. Para pasar a `activo`, el expediente debe tener universidad, carrera y plan de estudios del catálogo y número de matrícula. Cualquier estado distinto de activo suelta la cuenta del portal del estudiante.
- **Módulo:** Estudiantes › Expedientes.
- **Dónde se impone:** `src/server/expedientes/acciones.ts` (`cambiarSituacionExpediente` devuelve `faltan_datos_universidad`; `datosDeActivo` en el alta y la edición); los reportes filtran `e.estado = 'activo'` en `src/server/reportes/estudiantes.ts`.
- **Por qué:** un becado sin universidad, carrera ni plan no puede tener récord, avance ni costo calculables; y contar como becados a quienes no están activos inflaría las cifras que se informan a la Junta y a los patrocinadores.

### RN-02 — El reclutamiento avanza por estados en un tablero y los requisitos se evalúan en persona

- **Enunciado:** el camino de un candidato es Reclutado → Primer filtro (postulado) → Academia de Liderazgo → Becado activo, con la salida Retirado. Promover es mover la tarjeta de una columna a otra en el tablero Kanban; el sistema no evalúa requisitos automáticos entre etapas porque la Fundación los mide en persona. Moverlo exige `expedientes.escribir`; ver el tablero, `expedientes.leer`.
- **Módulo:** Estudiantes › Reclutamiento.
- **Dónde se impone:** `src/server/expedientes/embudo.ts` (`ESTADOS_EMBUDO`), `src/server/expedientes/acciones-embudo.ts` (`moverEnEmbudoAction`, que delega en `cambiarSituacionExpediente` y registra quién dio el primer filtro y la validación administrativa), `src/app/[locale]/(portal)/estudiantes/reclutamiento/page.tsx`. La ausencia de comprobaciones de requisitos en `moverEnEmbudoAction` responde a la decisión del 12 de diciembre de 2026 registrada en `docs/estado/pendientes.md`.
- **Por qué:** las entrevistas, la Academia y el visto bueno son juicios humanos; codificarlos como reglas automáticas sin que la Fundación los haya definido habría inventado criterios.

### RN-03 — Salir de la vida activa exige motivo y queda en el historial

- **Enunciado:** pasar un expediente a `inactivo`, `graduado`, `suspendido` o `retirado` exige escribir el motivo. Todo cambio de etapa se guarda en `estudiante_etapa` con estado anterior, estado nuevo, quién, motivo y fecha efectiva, y en la bitácora general (`expediente.situacion_cambiada`).
- **Módulo:** Estudiantes › Expedientes y Reclutamiento.
- **Dónde se impone:** `src/server/expedientes/acciones.ts` (`SITUACIONES_CON_MOTIVO`); `src/server/expedientes/acciones-embudo.ts` (devuelve `motivo_requerido` al mover a Retirado sin motivo).
- **Por qué:** las salidas tienen consecuencias sobre la beca, el patrocinio y la cuenta del portal; sin motivo no se puede rendir cuentas ni analizar la deserción.

### RN-04 — El reclutador recibe aviso de cada movimiento de su reclutado

- **Enunciado:** cuando otra persona mueve en el tablero a un candidato, el profesor de Habitudes que lo reclutó recibe una notificación con el nuevo estado y, si lo hay, el motivo.
- **Módulo:** Reclutamiento / Habitudes.
- **Dónde se impone:** `src/server/expedientes/acciones-embudo.ts` (`notificarUsuario` con `reclutado_por`).
- **Por qué:** el reclutador acompaña al joven desde el liceo; enterarse por el sistema evita que el seguimiento dependa de mensajes informales.

### RN-05 — El profesor de Habitudes solo ve a sus reclutados

- **Enunciado:** un profesor de Habitudes ve únicamente los candidatos que él reclutó (`reclutado_por` igual a su usuario, o fichas antiguas con su nombre como facilitador). Sigue viendo a su reclutado cuando llega a activo, solo si llegó por reclutamiento. El director de Habitudes (`habitudes.supervisar`) ve todos.
- **Módulo:** Habitudes › Reclutamiento.
- **Dónde se impone:** `src/server/habitudes/reclutamiento-nucleo.ts` (filtro en la consulta y comprobación antes de editar la ficha).
- **Por qué:** principio de mínimo privilegio sobre datos personales de menores y jóvenes; cada profesor necesita sus casos, no la cartera completa (Ley núm. 172-13, 2013).

### RN-06 — Un estudiante tiene como máximo una beca activa

- **Enunciado:** no pueden coexistir dos asignaciones de beca activas para el mismo estudiante. El patrocinador es opcional: la beca la otorga la Fundación.
- **Módulo:** Estudiantes › Becas / Patrocinadores.
- **Dónde se impone:** índice único parcial `ux_asignacion_beca_una_activa ON asignacion_beca (estudiante_id) WHERE estado = 'activo'` en `db/migrations/0192_una_beca_activa_y_programa.sql`.
- **Por qué:** se detectaron tres estudiantes con dos becas activas que duplicaban el conteo de becados; la restricción física impide que el error vuelva por cualquier camino.

### RN-07 — En contabilidad nada se borra: se anula con motivo

- **Enunciado:** ningún registro contable se elimina. Lo que está mal se anula y la anulación exige un motivo de al menos cinco caracteres.
- **Módulo:** Contabilidad.
- **Dónde se impone:** disparador de `contabilidad.auditar_tabla` en `db/migrations/0035_contabilidad_bitacora_cadena.sql` (lanza «en contabilidad nada se borra; el registro se anula con motivo» ante `DELETE` y rechaza `TRUNCATE`); restricciones `movimiento_anulado_con_motivo` y `recibo_anulado_con_motivo` y función `contabilidad.anular_recibo` en `0036_contabilidad_bancos_recibos.sql`.
- **Por qué:** la trazabilidad contable exige que todo movimiento deje rastro; borrar destruiría la evidencia ante auditores, la DGII y los patrocinadores.

### RN-08 — Un período contable cerrado no se modifica

- **Enunciado:** no se puede insertar, modificar ni mover un registro hacia o desde un período contable cerrado; la corrección se registra como ajuste en el período abierto.
- **Módulo:** Contabilidad › Cierre.
- **Dónde se impone:** función `contabilidad._periodo_cerrado` y disparador de protección en `db/migrations/0035_contabilidad_bitacora_cadena.sql`.
- **Por qué:** los estados financieros de un período cerrado ya se reportaron; alterarlos después rompe la consistencia con lo informado.

### RN-09 — Los asientos automáticos se arman con códigos de transacción

- **Enunciado:** un proceso que genera un asiento (nómina, donaciones, fondos, cierre, inventario, activos fijos, cajas, calculadoras) no escribe códigos de cuenta literales: indica «tantos pesos del código X» y el motor decide la cuenta y el lado según lo que configuró la contadora. Si un código no tiene cuenta, si la cuenta está inactiva o es agrupadora, o si el asiento no cuadra, el proceso se detiene con un error traducible. Todo proceso ofrece la opción «Asiento» para ver antes qué se generará.
- **Módulo:** Contabilidad.
- **Dónde se impone:** `src/lib/contabilidad/codigos-transaccion.ts` (definiciones), `src/server/contabilidad/codigos-transaccion/asiento.ts` (`construirLineasPorCodigo`), tabla `contabilidad.codigo_transaccion` (migración `0115`); usado en `src/server/contabilidad/{nomina,donaciones,fondos,cierre,inventario,activos-fijos,calculadoras}/`. Referencia: `docs/referencia/codigos-de-transaccion.md`.
- **Por qué:** desacopla los módulos del catálogo contable; cuando la Fundación renumeró cuentas (migración `0154`) no hubo que tocar el código de los módulos.

### RN-10 — La diferencia del cuadre de Caja General va a faltante o sobrante

- **Enunciado:** al cuadrar la Caja General, un faltante se registra con el código `CAJ_GENERAL_FALTANTE` (cuenta 1.1.2.2, débito) y un sobrante con `CAJ_GENERAL_SOBRANTE` (cuenta 4.3.4, crédito); la caja chica usa sus propios códigos de arqueo.
- **Módulo:** Contabilidad › Cajas.
- **Dónde se impone:** `src/server/contabilidad/cajas/asiento.ts`, `src/lib/contabilidad/codigos/grupo-tesoreria.ts`.
- **Por qué:** una diferencia de caja no puede desaparecer: debe quedar como cuenta por cobrar o como ingreso, para investigarla.

### RN-11 — El costo por estudiante es información restringida

- **Enunciado:** el costo integral de un becado y el reporte comparativo por carrera solo los ven quienes tienen `expedientes.costos.leer`, que de fábrica corresponde a owner y developer, administración y contabilidad. Nunca lo ven estudiante, docente, chofer ni los roles de Habitudes.
- **Módulo:** Expedientes › Costos y Reportes › Costo por estudiante.
- **Dónde se impone:** permiso creado en `db/migrations/0112_costo_por_estudiante.sql` (otorgado entonces al rol de los dueños de la Fundación —hoy `owner`, migración `0138`—, a `contabilidad` y a `admin`), con RLS en sus tablas; reparto en `src/lib/rbac.ts`; la página `reportes/costo-por-estudiante/page.tsx` y la descarga `src/app/api/costos/exportar/route.ts` comprueban el permiso y registran cada exportación en la bitácora contable.
- **Por qué:** son cifras de la Junta y de contabilidad; mostradas a un becado o a un docente podrían generar comparaciones entre estudiantes y presiones indebidas.

### RN-12 — El transporte es solo para cinco zonas y no se acopla al comedor

- **Enunciado:** solo usan la guagua los estudiantes que viven en Rincón, Jima, Ranchito, Saba Rey o Rancho Viejo (o que ya tienen una inscripción de transporte activa). El derecho a comida no depende del transporte ni viceversa.
- **Módulo:** Transporte / Comedor.
- **Dónde se impone:** `src/server/estudiantes/beca.ts` (`ZONAS_TRANSPORTE` y `usaTransporte`, que no consulta nada del comedor); el costo de transporte se registra solo para esos estudiantes (`0112_costo_por_estudiante.sql`, tabla `estudiante_transporte_costo`).
- **Por qué:** refleja la operación real de la ruta de la Fundación; ofrecer transporte a otras comunidades crearía expectativas que la ruta no cubre.

### RN-13 — «Hoy» es el día de La Vega, no el del servidor

- **Enunciado:** toda fecha «de hoy» (asistencia, comedor, vencimientos, etapas, reportes) se calcula en la zona `America/Santo_Domingo`.
- **Módulo:** Transversal.
- **Dónde se impone:** `src/lib/fechas.ts` (`ZONA_HORARIA`, `diaEnRD`, `claveDia`); en SQL, `(now() AT TIME ZONE 'America/Santo_Domingo')::date`. A la fecha de este documento no hay usos de `CURRENT_DATE` en `src/server` ni `src/lib`.
- **Por qué:** el servidor corre en UTC; a partir de las 8:00 p. m. de La Vega ya es el día siguiente en UTC, y un turno de noche quedaba registrado en la fecha equivocada (hallazgo del 1 de noviembre de 2026, `docs/estado/bitacora-tesis.md`).

### RN-14 — Los permisos técnicos son exclusivos del rol developer

- **Enunciado:** los permisos `tecnico.*` (configuración de IA, base de conocimiento, actividad técnica, auditoría, parámetros, panel de desarrollo) solo los tiene el rol `developer`. Ni el owner, ni una excepción personal, ni un cambio en `rol_permiso` los otorgan a otro rol.
- **Módulo:** Configuración / Seguridad.
- **Dónde se impone:** `src/lib/rbac.ts` (`usuarioTienePermiso` devuelve `false` para `esPermisoTecnico` si el rol no es `developer`); migración `0144`.
- **Por qué:** separa la administración del negocio (dueños de la Fundación) de la administración técnica, y evita que un cambio de configuración de la IA o de parámetros lo haga quien no conoce sus efectos.

### RN-15 — Verificación en dos pasos para los roles sensibles

- **Enunciado:** las cuentas cuyo rol **real** es owner, developer o contabilidad pueden activar la verificación en dos pasos (aplicación autenticadora con el MFA de Supabase o código por correo). Activarla es voluntario desde Mi perfil; sin método solo se muestra un aviso. Una vez activada, se exige en cada sesión y «Ver como» no la salta. «Confiar en este dispositivo» dura hasta cerrar sesión.
- **Módulo:** Autenticación.
- **Dónde se impone:** `src/lib/segundo-paso.ts` (`ROLES_SEGUNDO_PASO`, código por correo de 10 minutos y 5 intentos), `src/lib/auth.ts` (`exigirSegundoPaso` dentro de `requerirUsuario`; `usuarioVerificado` en rutas de API); migración `0176`.
- **Por qué:** estos roles tocan dinero, nómina y todos los datos; una contraseña robada no debe bastar (Grassi et al., 2017; M'Raihi et al., 2011).

### RN-16 — Siempre hay un owner activo y solo owner o developer tocan el rol developer

- **Enunciado:** no se puede desactivar, borrar ni cambiar de rol al último owner activo. Solo un owner o un developer puede asignar o quitar el rol developer, y solo ellos pueden convertir a alguien en owner.
- **Módulo:** Configuración › Equipo y cuentas.
- **Dónde se impone:** `src/lib/roles.ts` (`validarCambioDeCuenta`, con los resultados `ultimo_owner`, `solo_developer` y `solo_owner`).
- **Por qué:** evita que la Fundación quede sin nadie con control total y que una cuenta administrativa se eleve a sí misma.

### RN-17 — Elly AI solo ejecuta acciones con aprobación de la persona y dentro de sus permisos

- **Enunciado:** las herramientas de Elly AI que solo leen se ejecutan de inmediato; las que escriben (`nivel: "confirmacion"`) se **proponen** y solo se ejecutan cuando la misma persona pulsa Aprobar, una sola vez, y siempre que sus permisos reales (rol más excepciones) lo permitan en ese momento. Hay acciones prohibidas aun con aprobación: contabilizar en período cerrado, borrar evidencias, enviar declaraciones a la DGII, cambiar permisos, desactivar la bitácora y aprobar desembolsos. Cada acción queda en `ai_accion` con cadena de *hash* SHA-256.
- **Módulo:** Elly AI.
- **Dónde se impone:** `src/server/ia/herramientas/tipos.ts` (`Nivel`, `PROHIBIDAS`), `src/server/ia/aprobaciones.ts` (`aprobarAccionIA` busca la acción por id **y** usuario, comprueba `puedeUsarHerramienta` y marca `aprobada` con un `UPDATE` condicional), `src/server/ia/cadena.ts`.
- **Por qué:** un modelo de lenguaje puede equivocarse o ser manipulado mediante instrucciones inyectadas (OWASP Foundation, 2024); la decisión final y la responsabilidad quedan en una persona autorizada.

### RN-18 — Nadie aprueba su propia solicitud

- **Enunciado:** quien creó una solicitud no puede tomarla, aprobarla ni rechazarla; solo cancelarla. En las que requieren dirección, quien aprobó el primer nivel tampoco puede aprobar el segundo.
- **Módulo:** Solicitudes y aprobaciones.
- **Dónde se impone:** `src/lib/solicitudes.ts` (`accionesPermitidas`, variables `propia` y `aprobo_primer_nivel`), comprobado de nuevo en `src/server/solicitudes/acciones.ts` antes de cambiar el estado.
- **Por qué:** separación de funciones, control interno básico para compras, rendiciones y desembolsos.

### RN-19 — Rechazar una solicitud exige motivo

- **Enunciado:** el rechazo, en cualquier nivel, requiere un comentario; sin él la acción devuelve `falta_comentario`. Cada cambio de estado deja una fila en `solicitud_paso` y una notificación.
- **Módulo:** Solicitudes y aprobaciones.
- **Dónde se impone:** `src/server/solicitudes/acciones.ts` (única vía de rechazo).
- **Por qué:** quien pidió necesita saber qué corregir, y la Fundación necesita el rastro de por qué se negó un gasto.

### RN-20 — La inscripción en materias respeta el tope de créditos de la universidad

- **Enunciado:** al inscribir a un becado en una materia universitaria (en la prematrícula o por administración fuera de la ventana), la suma de créditos del período no puede pasar el tope de su universidad. Retirar no borra: deja la inscripción en `retirada`, y una inscripción ya calificada no se toca.
- **Módulo:** Académico.
- **Dónde se impone:** `src/server/academico/inscripciones.ts` (estado `tope_creditos`), `src/server/universidades/reglas.ts` (`topeCreditosDelEstudiante`); el tope es editable en la ficha de cada universidad (migración `0200`).
- **Por qué:** cada universidad fija su carga máxima en su reglamento; inscribir de más compromete el índice del becado y, con él, la beca.

### RN-21 — Toda exportación queda registrada

- **Enunciado:** cada documento o tabla que se descarga (PDF, Word, Excel o CSV) genera un registro `exportacion.generada` en la bitácora con quién y qué; las descargas del costo por estudiante, además, en la bitácora contable.
- **Módulo:** Reportes / Exportaciones.
- **Dónde se impone:** `src/app/api/exportar/[tipo]/route.ts`, `src/app/api/exportar-tabla/route.ts`, `src/app/api/costos/exportar/route.ts`.
- **Por qué:** un archivo exportado sale del control del sistema; saber quién lo sacó es la única medida posible después.

### RN-22 — El permiso se evalúa por persona y en el servidor

- **Enunciado:** lo que una persona puede hacer es el reparto de su rol en `rol_permiso` más sus excepciones individuales (que ganan sobre el rol). Owner y developer pasan cualquier exigencia de rol. Cada pantalla y cada acción exige su permiso en el servidor; el menú solo deriva la visibilidad del mismo permiso.
- **Módulo:** Transversal (RBAC).
- **Dónde se impone:** `src/lib/rbac.ts` (`usuarioTienePermiso`, `esRolTotal`), `src/lib/auth.ts` (`requerirPermiso`, `requerirRol`), `src/lib/nav.ts`; vigilado por `scripts/probar-seguridad.ts`.
- **Por qué:** sigue el modelo de control de acceso basado en roles (Ferraiolo & Kuhn, 1992; Ferraiolo et al., 2001) y permite casos reales, como el profesor de Habitudes que además da una clase de Global Effect 360, sin crear un rol para una sola persona.

---

## 3. Diseño de reportes

### 3.1 Principios

1. **Las tablas son lo principal.** Desde el 12 de diciembre de 2026, lo central de cada reporte son los datos en tablas (`TablaReporte`, `src/components/reportes/tabla-reporte.tsx`), que llevan su propio botón **Exportar**. Los gráficos son de apoyo y van debajo de la tabla.
2. **Un solo tipo de gráfico.** Dentro de Reportes, solo barras horizontales (`GraficoBarras` con `orientacion="filas"`) de Apache ECharts, a través de `src/components/ui/grafico/`. Esta elección se apoya en que la comparación de longitudes sobre una base común se percibe con más precisión que la de ángulos o áreas (Cleveland & McGill, 1984; Few, 2012), y en que los nombres largos (carreras, proyectos) se leen mejor en filas.
3. **Una gráfica cuyas categorías son estados** (de proyecto o de tarea) pinta cada barra con el *token* `status-*` del estado y lleva su tabla; el resto usa la rampa de marca.
4. **Mismos datos en pantalla y en papel.** Los documentos exportados salen de las mismas consultas que la pantalla (`src/server/exportar/documentos/reportes.ts`).
5. **La puerta es la de la página.** El menú lateral de Reportes (`src/lib/reportes.ts`, `SECCIONES_REPORTES`) muestra solo las secciones cuyo permiso tiene la persona, y cada página vuelve a exigirlo con `requerirPermiso` o `requerirRol`.

### 3.2 Exportación

Hay dos mecanismos:

| Mecanismo | Cómo funciona | Formatos | Control |
|---|---|---|---|
| Tabla tal como se ve | `ExportarTabla` envía columnas y filas ya calculadas a `POST /api/exportar-tabla`, que solo les da forma (PDF con logo y fecha, Word, Excel, CSV). Máximo 5 000 filas, 40 columnas y 500 caracteres por celda. | PDF, DOCX, XLSX, CSV | Sesión verificada (`usuarioVerificado`); no abre datos nuevos: exporta lo que la página ya mostró tras su puerta. Registro en bitácora. |
| Documento del catálogo | `MenuExportar` pide `GET /api/exportar/[tipo]?formato=…`; el documento se arma en el servidor (`src/server/exportar/documentos/`) con los formatos de `FORMATOS_DE` (`src/lib/exportar.ts`) y el permiso de `src/server/exportar/catalogo.ts`. Con `&ver=1` el PDF se abre para imprimir. | Según el documento | Permiso del catálogo; registro en bitácora. |

Los reportes contables (balanza, diario, mayor, bancos, cuentas por pagar y formatos DGII 606/607/608/609) viven en Contabilidad › Reportes con su propia exportación (`/api/contabilidad/exportar`) y no forman parte de esta sección.

### 3.3 Catálogo de reportes

Los datos de todas las maquetas son **ficticios** y solo ilustran la forma de la tabla (Estudiante 01, Universidad A, Carrera B, etc.); no corresponden a personas ni a cifras reales de la Fundación.

#### R-01 Resumen (`/reportes/resumen`)

- **Propósito:** tablero ejecutivo de la dirección: becados activos, índice promedio, en riesgo, sin patrocinador, solicitudes esperando dirección, patrocinadores activos, saldos de banco (DOP y USD) y aporte mensual comprometido, con las tablas de reparto.
- **Quién lo ve:** `requerirRol(["owner"])`, que admite owner y developer. Los saldos de banco y el aporte mensual son solo del owner.
- **Filtros:** ninguno (situación actual).
- **Tablas:** «Becados por universidad» (Universidad · Becados · %), «Becados por carrera» (Carrera · Becados · %) y «Cumplimiento del mes» (Concepto · Becados).
- **Exportación:** cada tabla, PDF, Word, Excel y CSV.

| Universidad | Becados | % |
|---|---:|---:|
| Universidad A | 12 | 40 % |
| Universidad B | 9 | 30 % |
| Universidad C | 6 | 20 % |
| Sin asignar | 3 | 10 % |

#### R-02 Estudiantes (`/reportes/estudiantes`)

- **Propósito:** cuántos becados hay, dónde estudian y cómo van con el servicio mensual.
- **Quién lo ve:** `expedientes.leer`; el bloque de servicio mensual, además, `operaciones.leer`.
- **Filtros:** mes del servicio mensual (últimos doce meses).
- **Tablas:** en el documento exportado, cifras (becados activos, en riesgo, en prueba académica, solo por la Fundación) y las tablas «Becados por universidad» y «Becados por carrera» (Nombre · Becados · % del total). En pantalla, cifras y barras horizontales desglosables.
- **Exportación:** documento `reporte-estudiantes`: PDF, Word, Excel y CSV.

| Carrera | Becados | % del total |
|---|---:|---:|
| Carrera A | 8 | 27 % |
| Carrera B | 7 | 23 % |
| Carrera C | 5 | 17 % |

#### R-03 Costo por estudiante (`/reportes/costo-por-estudiante`)

- **Propósito:** costo integral invertido por carrera y por becado (universidad, materiales, transporte, trámites), para comparar carreras y presupuestar.
- **Quién lo ve:** `expedientes.costos.leer` (ver RN-11). El acceso directo para registrar costos solo aparece a quien tiene `contabilidad.registrar` y no abre expedientes.
- **Filtros:** ninguno.
- **Columnas:** Universidad · Carrera · Becados con costo · Total invertido · Promedio por becado · Promedio por cuatrimestre · Promedio por graduado.
- **Exportación:** Excel, en dos vistas (por carrera y por estudiante), vía `/api/costos/exportar`.

| Universidad | Carrera | Becados con costo | Total invertido | Promedio por becado | Promedio por cuatrimestre | Promedio por graduado |
|---|---|---:|---:|---:|---:|---:|
| Universidad A | Carrera A | 4 de 5 | RD$ 400,000.00 | RD$ 100,000.00 | RD$ 12,500.00 | — |
| Universidad B | Carrera B | 3 de 3 | RD$ 270,000.00 | RD$ 90,000.00 | RD$ 11,250.00 | RD$ 240,000.00 |

#### R-04 Ingresos y salidas (`/reportes/becas`)

- **Propósito:** quién entró a la beca, quién fue suspendido, quién se graduó, quién salió y quién fue reactivado en el período.
- **Quién lo ve:** `expedientes.leer`.
- **Filtros:** período (día, semana, mes o año) y fecha ancla, con flechas para avanzar y retroceder (`src/lib/periodo-reporte.ts`).
- **Tablas:** «Becados hoy por estado» (Estado · Total) y «Detalle de movimientos» (Fecha · Estudiante · Movimiento · Motivo). Gráfico de apoyo: movimientos del período en barras horizontales.
- **Exportación:** cada tabla, PDF, Word, Excel y CSV.

| Fecha | Estudiante | Movimiento | Motivo |
|---|---|---|---|
| 03/11/2026 | Estudiante 01 | Ingreso | — |
| 10/11/2026 | Estudiante 02 | Suspensión | Índice por debajo del mínimo (ejemplo) |
| 28/11/2026 | Estudiante 03 | Graduación | Completó el plan (ejemplo) |

#### R-05 Clases y servicios (`/reportes/clases-y-servicios`)

- **Propósito:** por estudiante, materias de la universidad, clases de Global Effect 360 con su asistencia y cumplimiento del servicio mensual.
- **Quién lo ve:** `expedientes.leer`.
- **Filtros:** período (día, semana, mes o año) y fecha.
- **Columnas:** Estudiante · Estado · Materias (universidad) · Clases 360 · Asistencia 360 · Servicio (meses cumplidos) · Reuniones.
- **Exportación:** PDF, Word, Excel y CSV.

| Estudiante | Estado | Materias (universidad) | Clases 360 | Asistencia 360 | Servicio (meses cumplidos) | Reuniones |
|---|---|---:|---:|---:|---:|---:|
| Estudiante 01 | Activo | 5 | 2 | 92 % | 1 de 1 | 1 |
| Estudiante 02 | Activo | 4 | 1 | 75 % | 0 de 1 | 0 |

#### R-06 Académico (`/reportes/academico`)

- **Propósito:** cómo van las notas en cada período, con el resumen de períodos y materias.
- **Quién lo ve:** `academico.leer`.
- **Filtros:** período académico (o todos).
- **Tablas:** «Distribución por banda» (Rango de nota · Notas · %), seguida de su gráfico de barras; cifras de notas registradas, promedio general, aprobadas y reprobadas.
- **Exportación:** la tabla, PDF, Word, Excel y CSV.

| Rango de nota | Notas | % |
|---|---:|---:|
| Banda 1 (la más alta) | 40 | 50 % |
| Banda 2 | 24 | 30 % |
| Banda 3 | 10 | 13 % |
| Banda 4 (la más baja) | 6 | 7 % |

#### R-07 Global Effect 360 (`/reportes/global-effect-360`)

- **Propósito:** cómo van las clases de Global Effect 360: promedios por materia, entregas y asistencia.
- **Quién lo ve:** `academico.leer`.
- **Filtros:** período académico.
- **Tablas:** «Promedio por materia de Global Effect 360» (Materia · Promedio), con su gráfico; resumen de inscritos y entregas por clase.
- **Exportación:** la tabla, PDF, Word, Excel y CSV.

| Materia | Promedio |
|---|---:|
| Materia 360 A | 88.5 |
| Materia 360 B | 81.0 |
| Materia 360 C | 76.3 |

#### R-08 Materias (`/reportes/materias` y su detalle)

- **Propósito:** cada materia (universitaria o de 360) en cada período: inscritos, notas y asistencia de cada día de clase; el detalle muestra la lista de una materia con la marca de cada sesión.
- **Quién lo ve:** `academico.leer`. Un docente sin `expedientes.leer` ve solo sus materias (`docenteDelReporte`, `src/server/reportes/materias.ts`) y no ve el botón de exportar; administración ve todas.
- **Filtros:** período académico.
- **Columnas (pantalla):** Materia · Período · Docente · Inscritos · Promedio · Aprobados · Clases dadas · Asistencia. El documento exportado añade Tipo, Retirados y Reprobados. El detalle: Estudiante · Estado · Nota · Asistencia · Ausencias · una columna por día (P, T, A).
- **Exportación:** documentos `reporte-materias` y `asistencia-materia`: PDF, Word, Excel y CSV. El catálogo de exportación exige `expedientes.leer`, más estricto que la página.

| Materia | Tipo | Período | Docente | Inscritos | Retirados | Promedio | Aprobados | Reprobados | Clases dadas | Asistencia |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Materia A | Universitaria | Período 1 | Docente A | 6 | 0 | 85.0 | 6 | 0 | 12 | 94 % |
| Materia 360 B | Global Effect 360 | Período 1 | Docente B | 10 | 1 | 79.5 | 8 | 1 | 10 | 88 % |

#### R-09 Patrocinadores (`/reportes/patrocinadores`)

- **Propósito:** cuántos patrocinadores acompañan a los becados y a cuántos beca la Fundación sola.
- **Quién lo ve:** `patrocinadores.leer`.
- **Filtros:** ninguno.
- **Tablas:** en el documento exportado, cifras (patrocinadores activos, con becados, becados con patrocinador, becados solo por la Fundación) y «Becados por patrocinador» (Patrocinador · Becados). En pantalla, cifras y barras horizontales desglosables.
- **Exportación:** documento `reporte-patrocinadores`: PDF, Word, Excel y CSV.

| Patrocinador | Becados |
|---|---:|
| Patrocinador A | 4 |
| Patrocinador B | 2 |
| Patrocinador C | 1 |

#### R-10 Operaciones (`/reportes/operaciones`)

- **Propósito:** cómo van los proyectos y las tareas del equipo.
- **Quién lo ve:** `operaciones.leer`.
- **Filtros:** ninguno.
- **Tablas:** «Proyectos por estado» (Estado · Proyectos · %), «Tareas por estado» (Estado · Tareas · %) y «Avance por proyecto» (Proyecto · Avance). Las barras de estado usan el color de su estado; tocar una barra abre el detalle.
- **Exportación:** cada tabla (PDF, Word, Excel, CSV) y el documento `reporte-operaciones` con las cifras y la tabla Proyecto · Estado · Tareas · Hechas · Avance.

| Proyecto | Estado | Tareas | Hechas | Avance |
|---|---|---:|---:|---:|
| Proyecto A | En curso | 10 | 6 | 60 % |
| Proyecto B | Planificación | 4 | 0 | 0 % |
| Proyecto C | Completado | 8 | 8 | 100 % |

#### R-11 Transporte (`/reportes/transporte`)

- **Propósito:** cuántos usan la guagua y el pasaje, qué viajes van más llenos y en qué días, para decidir horarios, rutas y presupuesto.
- **Quién lo ve:** `transporte.gestionar`.
- **Filtros:** período (día, semana, mes o año) y fecha.
- **Tablas:** «Uso en el período» (Fecha · Pasajeros · Pasajes entregados, con su gráfico), «Viajes con más gente» (Fecha · Horario · Ruta · Estado · Pasajeros), «Por horario», «Por día de la semana», «Paradas donde más suben» (· Pasajeros), «Pasaje por destino» (· Pasajes entregados) y «Quiénes más usan el transporte» (Estudiante · Viajes en guagua · Pasajes entregados · Monto entregado).
- **Exportación:** cada tabla, PDF, Word, Excel y CSV.

| Estudiante | Viajes en guagua | Pasajes entregados | Monto entregado |
|---|---:|---:|---:|
| Estudiante 01 | 18 | 0 | 0 |
| Estudiante 02 | 0 | 8 | 800 |
| Estudiante 03 | 12 | 2 | 200 |

#### R-12 Habitudes (`/reportes/habitudes`)

- **Propósito:** impacto del programa Habitudes en los liceos: visitas realizadas, estudiantes alcanzados, liceos visitados y promedio por visita, por mes y por liceo. Es la misma página que `/habitudes/reportes`.
- **Quién lo ve:** `habitudes.supervisar` (director de Habitudes, administración, owner y developer).
- **Filtros:** ninguno.
- **Columnas:** «Impacto por liceo»: Liceo · Visitas · Estudiantes.
- **Exportación:** no tiene (ver 3.4).

| Liceo | Visitas | Estudiantes |
|---|---:|---:|
| Liceo A | 4 | 120 |
| Liceo B | 2 | 65 |

#### R-13 Equipo (`/reportes/equipo`)

- **Propósito:** quién tiene cuenta, quién entró alguna vez y cómo se reparten los roles.
- **Quién lo ve:** `usuarios.administrar`.
- **Filtros:** ninguno.
- **Contenido:** cuentas activas con acceso, sin entrar nunca e inactivas; reparto por rol. Hoy solo gráficos (ver 3.4).
- **Exportación:** no tiene.

Maqueta de la tabla propuesta:

| Rol | Cuentas |
|---|---:|
| Administrativo | 3 |
| Docente | 5 |
| Estudiante | 30 |

#### R-14 Uso de IA (`/reportes/uso-de-ia`)

- **Propósito:** cuánto se usa Elly AI en el mes, quién la usa y para qué: consumo por día, por rol, por agente, por modelo y por usuario, cuotas por rol y uso de la voz.
- **Quién lo ve:** `requerirRol(["owner"])` (owner y developer).
- **Filtros:** ninguno (mes en curso y últimos 30 días).
- **Exportación:** no tiene.

Maqueta de la tabla propuesta:

| Rol | Conversaciones | Tokens |
|---|---:|---:|
| Administrativo | 40 | 120 000 |
| Docente | 15 | 30 000 |

#### R-15 Actividad (`/reportes/registro-de-actividad`)

- **Propósito:** bitácora general de lo que se hizo en el sistema, para revisiones y auditoría.
- **Quién lo ve:** rol admin, owner o developer **y** `operaciones.leer`.
- **Filtros:** período, pestaña, búsqueda de texto, usuario, acción, entidad, desde y hasta (`src/lib/registro-actividad.ts`), con paginación.
- **Columnas:** Fecha · Usuario · Acción · Entidad · Detalle.
- **Exportación:** Excel, CSV y PDF con los filtros aplicados, vía `/api/actividad/registro` (misma doble puerta de rol y permiso).

| Fecha | Usuario | Acción | Entidad | Detalle |
|---|---|---|---|---|
| 01/12/2026 09:14 | Usuario A | Cambió la situación | Estudiante | Activo → Graduado (ejemplo) |
| 01/12/2026 10:02 | Usuario B | Generó una exportación | Reporte | Reporte de operaciones, PDF (ejemplo) |

### 3.4 Estado frente al principio vigente

El principio de «tablas primero y solo barras horizontales» se adoptó el 12 de diciembre de 2026 y no está aplicado aún en todas las secciones. A la fecha:

| Sección | Situación |
|---|---|
| Resumen, Ingresos y salidas, Clases y servicios, Transporte, Operaciones, Académico (bandas), Global Effect 360 (por materia) | Cumplen: tabla exportable en pantalla y, si hay gráfico, barras horizontales debajo. |
| Estudiantes y Patrocinadores | En pantalla solo cifras y barras; la tabla existe en el documento exportable (`reporte-estudiantes`, `reporte-patrocinadores`). Falta la tabla en pantalla. |
| Académico y Global Effect 360 | Los bloques de resumen de períodos, materias y clases que se reutilizan en modo reporte todavía incluyen gráficos de anillo. |
| Costo por estudiante | Tabla propia (no `TablaReporte`) con el gráfico antes de la tabla; exporta solo a Excel. |
| Habitudes | Tabla HTML sin exportación y gráfico de impacto con vista de tendencia. |
| Equipo | Sin tabla; usa anillo y barras. |
| Uso de IA | Sin tabla exportable; usa líneas, anillos y barras. |
| Materias | El permiso de exportación (`expedientes.leer`) es más estricto que el de la página (`academico.leer`); es intencional para que un docente no exporte, pero conviene documentarlo en la pantalla. |

[Dato a completar por el autor: fecha prevista para alinear estas secciones con el principio vigente.]

---

## Referencias de esta entrega

Las referencias completas, en formato APA 7.ª edición, están en la Sexta Entrega (`docs/tesis/6-sexta-entrega.md`). Se citan aquí: Cleveland y McGill (1984); Ferraiolo y Kuhn (1992); Ferraiolo et al. (2001); Few (2012); Grassi et al. (2017); Ley núm. 172-13 (2013); M'Raihi et al. (2011); OWASP Foundation (2024; s. f.); PostgreSQL Global Development Group (s. f.-b); Ross (2003); Sommerville (2016); W3C (2023).
