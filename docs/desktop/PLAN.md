# Plan para Claude Code: Portal Global Effect como app instalable (Windows primero)

> Guarda este archivo en `docs/desktop/PLAN.md` y arranca con:
> **"Lee `docs/desktop/PLAN.md` completo y ejecuta solo la Fase 0. No escribas código de la app hasta que yo apruebe el resultado."**

## 1. Objetivo

Convertir el portal en una app de escritorio con **Electron** que:

1. Se instale en Windows. Mac va después, con la misma base de código.
2. Se vea y se sienta como el mismo portal, incluida la barra de título.
3. Funcione sin internet en los módulos definidos en la sección 5.
4. Guarde los cambios en la PC y los sincronice al volver la conexión.
5. Pida login una sola vez si el usuario marca "Confiar en este dispositivo".
6. Se descargue desde la landing, que detecta el sistema del visitante.
7. Conviva con la versión en línea: mismos usuarios, mismos datos, mismos permisos.

**Fuera de alcance:** instalador de Mac y apps móviles. No tomes decisiones que los bloqueen.

## 2. Reglas obligatorias

1. `CLAUDE.md`, `docs/ux-rules.md` y `.claude/rules/design-system.md` mandan sobre este plan en todo lo visual. Usa los tokens existentes; no inventes colores ni fuentes, y nada de glassmorphism.
2. La versión en línea no se puede romper. Cada fase termina con el portal web compilando y funcionando igual.
3. **Ningún secreto dentro del instalador.** Solo URL de Supabase y clave pública (`anon`/`publishable`). Nunca `service_role`, claves de IA, de voz ni de correo.
4. Los permisos los decide el servidor (RLS y validación). La app local nunca es la autoridad.
5. No apliques migraciones en producción sin mi aprobación. Primero en local o en una rama.
6. Trabaja en la rama `feat/desktop`, con commits pequeños por tarea.
7. Verifica en la documentación oficial la API y versión vigente de cada librería antes de usarla.
8. Si algo del código contradice este plan, detente y dímelo con una recomendación.

## 3. Arquitectura decidida

| Pieza | Decisión | Motivo |
|---|---|---|
| Contenedor | Electron estable vigente, TypeScript | Una base para Windows y Mac |
| Interfaz local | React + Vite en `desktop/`, reutilizando los componentes del portal | Next.js con Server Components y Server Actions no funciona sin servidor |
| Módulos solo en línea | Portal web cargado dentro del mismo marco de la app (`WebContentsView`) | Evita reescribir todo y se siente como una sola app |
| Base local | SQLite cifrado (`better-sqlite3-multiple-ciphers`), solo en el proceso principal | Rápido, transaccional y cifrado |
| Sincronización | Cola local de cambios + endpoints del portal | Reutiliza validaciones y RLS |
| Instalador | `electron-builder` con NSIS, por usuario, sin pedir administrador | Instalación simple |
| Actualizaciones | `electron-updater` | Automáticas y con progreso |

**Descartado:**

- *Solo abrir la URL en una ventana:* queda inútil sin internet.
- *Empaquetar el servidor de Next.js dentro de la app:* obligaría a incluir secretos y aun así dependería de Supabase.

```
desktop/
  src/main/        ventana, sesión, base local, sincronización, actualizador
  src/preload/     puente mínimo y tipado
  src/renderer/    marco de la app, login, precarga, módulos sin conexión
  src/shared/      tipos y contratos IPC validados con Zod
  build/           íconos y recursos del instalador
  electron-builder.yml
```

**Capa de datos:** define una interfaz por entidad (por ejemplo `EstudiantesRepo`) con dos implementaciones: `web` (la actual) y `desktop` (SQLite por IPC). Los componentes compartidos reciben datos y acciones, y no saben de dónde vienen. Extrae componentes solo de los módulos que irán sin conexión.

## 4. Fase 0: auditoría (sin código de la app)

Entrega `docs/desktop/AUDITORIA.md` con:

1. Versiones reales: Next.js, React, Supabase, gestor de paquetes y hosting (confirma si es Vercel o Cloudflare).
2. Método de login actual (correo, Google u otro) y cómo se manejan las cookies.
3. **Matriz de módulos:** ruta, rol, tablas, Server Actions o API que usa, si depende de un servicio externo, y clasificación `editable sin conexión`, `solo lectura sin conexión` o `solo en línea`.
4. Por cada tabla candidata: tipo de ID, `updated_at`, borrado lógico, triggers, políticas RLS y volumen aproximado.
5. Componentes que se pueden compartir y los que están atados al servidor.
6. Riesgos encontrados y propuesta de primer módulo piloto.

**Detente aquí y espera mi aprobación de la matriz.**

## 5. Alcance sin conexión de la primera versión

Punto de partida; ajústalo con la auditoría:

| Clasificación | Módulos |
|---|---|
| **Editable** | Tareas y proyectos, asistencia, notas de trabajo, registros diarios del comedor, borradores |
| **Solo lectura** | Expediente (datos básicos), clases y horarios, becas, calendario, directorio |
| **Solo en línea** | Contabilidad, usuarios y permisos, chat, Elly (texto y voz), correos, reportes pesados |
| **Nunca se guarda en la PC** | Apoyo psicológico y cualquier nota clínica o confidencial |

- Solo se descargan los datos que el rol ya puede ver y del período activo.
- Los archivos adjuntos se descargan bajo demanda, no todos de entrada.
- Un módulo sin disponibilidad se muestra en el menú con su estado y un mensaje claro. Nunca una pantalla en blanco.

## 6. Fase 1: marco de la app

1. **Instancia única:** abrirla dos veces enfoca la ventana existente.
2. **Barra de título propia:** `titleBarStyle: 'hidden'` con `titleBarOverlay`, para conservar los botones nativos y el Snap de Windows 11. Contiene logo, atrás/adelante, búsqueda, estado de conexión y usuario. Los colores cambian con el modo claro/oscuro.
3. **Barra de tareas:** ícono `.ico` multitamaño, `AppUserModelId`, accesos rápidos, progreso de descarga y distintivo con cambios pendientes.
4. **Menú y atajos:** sin menú genérico de Electron. Búsqueda, recargar, zoom y sincronizar ahora.
5. **Ventana:** recuerda tamaño, posición y monitor. Tamaño mínimo utilizable y soporte de escalado de 100 % a 200 %.
6. **Módulos en línea:** se cargan dentro del marco. El portal detecta el modo escritorio y oculta su propio menú y encabezado para no duplicarlos.
7. **Enlaces externos:** se abren en el navegador, tras validar el protocolo.

**Seguridad (obligatoria):**

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`.
- CSP estricta, y protocolo propio `app://` para la interfaz local en vez de `file://`.
- Navegación limitada a una lista de dominios permitidos.
- Cada canal IPC valida el origen y los datos con Zod. No expongas SQL, rutas de archivos ni tokens al renderer.
- El contenido web remoto no recibe acceso a la base local.

**Aceptación:** la app abre en Windows, navega el portal en línea y no se distingue visualmente de él.

## 7. Fase 2: precarga, login y dispositivo de confianza

### 7.1 Precarga animada

- Aparece de inmediato, antes de cargar la interfaz, con el logo animado y la barra de carga.
- La barra refleja **etapas reales**: abrir base local → verificar sesión → preparar interfaz → buscar cambios. Sin porcentajes inventados.
- Sin internet no espera a la red: abre con datos locales.
- Sin retraso artificial. Respeta `prefers-reduced-motion`.
- Si una etapa falla, muestra qué pasó y un botón para reintentar.

### 7.2 Login

- Pantalla local con el mismo diseño del portal. El primer acceso requiere internet.
- Si hay login con Google u otro proveedor, ábrelo en el navegador del sistema con PKCE y vuelve a la app por `globaleffect://`. No lo hagas dentro de una ventana incrustada.
- **Un solo dueño del token:** el proceso principal guarda y renueva la sesión de la app.
- **El portal web incrustado usa su propia sesión.** Crea un endpoint que, con sesión válida y dispositivo registrado, emita una sesión independiente. No compartas el mismo refresh token entre ambos: Supabase los rota y uno invalidaría al otro.

### 7.3 "Confiar en este dispositivo"

| | Marcado | Sin marcar |
|---|---|---|
| Sesión | Persiste al cerrar | Termina al cerrar |
| Datos locales | Se guardan cifrados | No se guardan |
| Uso sin conexión | Sí | No |

- Desmarcado por defecto, con el texto: "No lo actives en computadoras compartidas".
- Los secretos se cifran con `safeStorage`. Usa la **API asíncrona**: la síncrona está obsoleta y su retiro está anunciado para Electron 46.
- La clave de SQLite es aleatoria, distinta por usuario, y se guarda cifrada con `safeStorage`.
- `safeStorage` en Windows protege frente a otros usuarios de la PC, no frente a otros programas del mismo usuario. Documéntalo.
- Permiso sin conexión de **14 días** desde la última validación (configurable). Al vencer, pide conectarse, pero **conserva los cambios pendientes**.
- Detecta si el reloj del equipo se atrasó para que no sirva de truco.
- Bloqueo opcional con PIN tras inactividad.

### 7.4 Gestión de dispositivos

- Tabla `dispositivos_confianza`: usuario, nombre del equipo, sistema, versión, última conexión, IDs de sesión y fecha de revocación. Con RLS.
- Pantalla "Mis dispositivos" en el portal web. Los administradores pueden revocar los de otros según su rol.
- Revocar elimina las sesiones asociadas en el servidor. En la siguiente conexión, la app borra la base local.
- Un equipo que nunca se conecte no se puede borrar a distancia; ahí protege el límite de 14 días. Dilo en la documentación.
- Cerrar sesión con cambios pendientes avisa y ofrece sincronizar antes de borrar.

**Aceptación:** reinicio la PC sin internet y entro directo con mis datos. Revoco desde la web y, al reconectar, la app pide login y borra lo local.

## 8. Fase 3: base local y sincronización

### 8.1 Preparar Supabase

Cada tabla sincronizable necesita `id uuid` (generable en el cliente), `updated_at` puesto por el servidor, `version` entero que sube con cada cambio y `deleted_at` para borrado lógico. Agrega además:

- `sync_operaciones`: ID de operación único, para que un reintento no duplique nada.
- Índice por `(updated_at, id)` en cada tabla sincronizable.

### 8.2 Guardar en la PC

1. La interfaz escribe en SQLite.
2. En **la misma transacción** se agrega a `cola_cambios`: ID de operación, entidad, ID de registro, acción, campos cambiados, valores anteriores, versión base, fecha, intentos y estado.
3. La pantalla se actualiza al instante y marca el registro como "Pendiente".

### 8.3 Subir

- `POST /api/sync/push` por lotes pequeños y en orden, con el token del usuario.
- Reutiliza las validaciones y reglas de negocio de las Server Actions actuales. Extrae esa lógica a servicios compartidos; no la dupliques.
- El servidor verifica RLS, dispositivo, idempotencia y versión en una transacción.
- Reintentos con espera creciente y variación aleatoria.
- Un error de permiso o validación no bloquea la cola completa: detiene ese cambio y los que dependan de él.

### 8.4 Bajar

- `POST /api/sync/pull` con cursor `(updated_at, id)` por entidad y páginas pequeñas.
- Vuelve a leer una ventana de 2 minutos hacia atrás para no perder transacciones que terminaron tarde. Aplicar dos veces el mismo registro no debe cambiar nada.
- No pises un registro que tenga cambios locales pendientes.
- Reconciliación diaria de IDs visibles, para quitar de la PC lo que el usuario ya no puede ver.

### 8.5 Conflictos

| Caso | Resultado |
|---|---|
| Se editaron campos distintos | Se combinan automáticamente |
| Se editó el mismo campo | Va a "Conflictos": el usuario ve ambos valores y elige |
| Uno editó y otro eliminó | Va a "Conflictos" |
| El usuario perdió el permiso | Se rechaza y se explica, sin perder el texto escrito |

Nunca sobrescribas en silencio. Cada resolución queda en el registro de auditoría.

### 8.6 Cuándo sincroniza

- Al abrir, al recuperar conexión, después de guardar, cada pocos minutos y con el botón "Sincronizar ahora".
- No confíes solo en `navigator.onLine`: comprueba con una petición real al servidor.

### 8.7 Lo que ve el usuario

- Estados en la barra de título: **Al día**, **Sincronizando**, **Sin conexión**, **N cambios pendientes**, **Requiere atención**.
- Panel con cambios pendientes, errores y conflictos en lenguaje sencillo.

### 8.8 Orden

Construye **un solo módulo piloto** de punta a punta (recomendado: tareas). Muéstramelo funcionando y sigue con los demás solo tras mi aprobación.

**Aceptación:** creo, edito y elimino sin internet, cierro la app, la abro, reconecto y todo llega una sola vez.

## 9. Fase 4: instalador y actualizaciones

1. NSIS x64 por usuario, en español, con acceso directo, carpeta elegible y desinstalador que pregunta si borra los datos locales.
2. Compila en **GitHub Actions con `windows-latest`**: el módulo de SQLite es nativo y debe compilarse para la versión exacta de Electron. Déjalo fuera de `asar`.
3. Publica al crear una etiqueta `desktop-v*`: instalador, `latest.yml`, `blockmap` y hash SHA-256.
4. **Alojamiento:** GitHub Releases. Si el repositorio del portal es privado, usa uno público solo para instaladores, sin código. Nunca pongas un token de GitHub en la app, ni el instalador en `public/`.
5. Actualización en segundo plano, con progreso y botón "Reiniciar para actualizar". No reinicies con cambios sin guardar.
6. Migraciones de SQLite versionadas y con respaldo previo. Una actualización jamás borra la cola pendiente.
7. El servidor publica la versión mínima compatible. Si la app es muy vieja, sigue mostrando datos, pero exige actualizar antes de sincronizar.

**Firma de código**

- Deja la firma configurable por secretos de CI; la primera versión de prueba puede ir sin firmar.
- Sin firma, Windows muestra "editor desconocido". Con firma muestra el nombre del editor, pero el aviso de SmartScreen puede seguir hasta que el archivo gane reputación. Un certificado EV ya no lo evita.
- Azure Artifact Signing tiene restricciones por país. Confirma si aplica a la fundación (República Dominicana). Si no aplica, compara certificado OV y Microsoft Store, y recomiéndame uno con su costo.

## 10. Fase 5: descarga en la landing

1. Sección "Descarga la app" y botón en el hero, con el diseño actual de la landing.
2. Detecta con `navigator.userAgentData` y usa `userAgent` como respaldo. Ojo: el iPad se identifica como Mac.

| Dispositivo | Botón principal |
|---|---|
| Windows | **Descargar para Windows** |
| Mac | "Próximamente para Mac" + usar en línea |
| Android / iPhone / iPad | Usar en línea |
| Linux u otro | Usar en línea |

3. Siempre visibles: "Usar la versión en línea" y "Otras plataformas".
4. Muestra versión, tamaño y requisitos leídos de la última publicación, no escritos a mano. Si esa consulta falla, el enlace sigue sirviendo.
5. El contenido base se renderiza en el servidor y el botón se ajusta en el cliente sin saltos de diseño.
6. Página `/descargar` con pasos de instalación, explicación honesta del aviso de Windows y notas de versión.
7. En el portal web, opción discreta "Abrir en la app". No muestres un aviso intrusivo.

## 11. Fase 6: pruebas y cierre

**Automatizadas**

- Unitarias: cola, combinación de campos, reintentos, idempotencia y vencimiento de los 14 días.
- Integración: push y pull contra Supabase local, con un usuario por cada rol.
- Playwright con Electron: precarga, login, uso sin conexión y sincronización.

**Casos que deben pasar**

1. Primer inicio sin internet: explica que hace falta conexión.
2. Corte de red a mitad de un lote: no hay duplicados ni pérdidas.
3. Cierre forzado justo después de guardar: el cambio sigue ahí.
4. Dos equipos editan el mismo campo: aparece el conflicto.
5. Cambio de rol estando desconectado: el servidor rechaza lo que ya no corresponde.
6. Dos usuarios en la misma PC: ninguno ve los datos del otro.
7. Actualización con cambios pendientes: no se pierde nada.
8. 5,000 registros locales: las listas siguen fluidas.
9. Búsqueda de secretos en el instalador descomprimido: cero resultados.
10. Ningún dato de apoyo psicológico en la base local.

**Cierre**

- `npm run audit:ui` y `npm run audit:seguridad` en verde.
- Prueba manual en un Windows 10 u 11 real; compilar desde Mac no la reemplaza.
- Documenta en `docs/desktop/` cómo desarrollar, publicar y resolver problemas, y en `docs/tesis/` la decisión de arquitectura con su diagrama de sincronización.

## 12. Preparado para después

- **Mac:** mismo código, instalador DMG para Apple Silicon e Intel. Requiere cuenta de Apple Developer, firma y notarización.
- **Celular:** Capacitor, reutilizando interfaz, contratos y motor de sincronización. Por eso el motor no debe importar nada de Electron; accede a la base, la red y los secretos mediante interfaces.

## 13. Forma de trabajo

1. Ejecuta **una fase a la vez** y detente al final de cada una.
2. Al cerrar cada fase, entrega: qué se hizo, cómo probarlo, resultado de las pruebas y riesgos abiertos.
3. No marques nada como terminado sin haberlo ejecutado. Si no pudiste probar algo en Windows, dilo.
4. Empieza ahora por la **Fase 0**.
