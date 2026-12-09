import { fileURLToPath } from "url";
import { dirname } from "path";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
const projectRoot = dirname(fileURLToPath(import.meta.url));

const esProduccion = process.env.NODE_ENV === "production";

/** Origen (y websocket) de Supabase: auth, REST y storage se llaman desde el navegador. */
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseWs = supabase.replace(/^https:/, "wss:");

/**
 * Política de contenido. Qué se permite y por qué:
 * - script/style `'unsafe-inline'`: Next inyecta los scripts de hidratación y el de apariencia en línea
 *   y aún no hay nonce por petición (un nonce volvería dinámicas las páginas, justo lo que se evita
 *   para el LCP de `/`). `'unsafe-eval'` solo en desarrollo (React lo usa para depurar).
 * - img: Supabase Storage (avatares, adjuntos), teselas de OpenStreetMap y CARTO (mapas Leaflet),
 *   `data:` y `blob:` (vistas previas de subidas, el mapa de La Vega) y la foto de cuenta de Google.
 * - frame: el iframe de Google Maps (solo bajo demanda) y las salas Jitsi/8x8 de Reuniones.
 * - connect: Supabase (HTTP y websocket). Groq, Gemini y OpenAI se llaman desde el servidor, no aquí.
 *   Hugging Face (`huggingface.co` y su CDN `*.hf.co`): de ahí baja el navegador, una vez, la voz
 *   de Elly (Piper), que luego genera el audio en el propio dispositivo.
 * - `'wasm-unsafe-eval'`: deja compilar WebAssembly (el motor de esa voz), no habilita `eval`.
 * - `frame-ancestors 'none'`: nadie puede incrustar el portal (clickjacking).
 * Probado en `/`, `/login`, `/comida` y `/transporte` sin errores de CSP en consola.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${esProduccion ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase} https://server.arcgisonline.com https://lh3.googleusercontent.com`,
  "font-src 'self' data:",
  "media-src 'self' blob:",
  `connect-src 'self' ${supabase} ${supabaseWs} https://huggingface.co https://*.hf.co`,
  "frame-src https://www.google.com https://meet.jit.si https://8x8.vc",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(esProduccion ? ["upgrade-insecure-requests"] : []),
].join("; ");

const cabecerasSeguridad = [
  { key: "Content-Security-Policy", value: csp },
  // Dos años y subdominios; sin `preload` hasta que el cliente confirme el dominio definitivo.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Geolocalización: visitas de Habitudes y guagua del chofer. Cámara/micrófono/pantalla: solo la
  // propia página y las salas de Reuniones (Jitsi y 8x8), que las piden desde su iframe.
  {
    key: "Permissions-Policy",
    value:
      'geolocation=(self), camera=(self "https://meet.jit.si" "https://8x8.vc"), microphone=(self "https://meet.jit.si" "https://8x8.vc"), display-capture=(self "https://meet.jit.si" "https://8x8.vc"), payment=(), usb=()',
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Fija la raíz del workspace (hay otro lockfile en el home del usuario).
  turbopack: { root: projectRoot },
  // `quality={72}` del hero se ignoraba (salía 75) porque Next 16 solo admite las calidades declaradas aquí.
  images: { qualities: [72, 75] },
  // Solo en desarrollo: abrir el portal por 127.0.0.1 (p. ej. para no caer en la app instalada de
  // localhost) sin que Next bloquee sus scripts; bloqueados, la página no se hidrata.
  allowedDevOrigins: ["127.0.0.1"],
  async headers() {
    return [{ source: "/:path*", headers: cabecerasSeguridad }];
  },
  // pg y el lienzo nativo (portadas de PDF) solo corren en el servidor y no se empaquetan.
  serverExternalPackages: ["pg", "@napi-rs/canvas"],
  // El tope por defecto de una Server Action es 1 MB y las subidas (entregas,
  // cotizaciones de compra) admiten 10 MB: sin esto fallan antes de llegar a
  // la validación de tamaño del servidor, con un error opaco.
  experimental: {
    // `forbidden()` + `forbidden.tsx`: la pantalla «esto es del equipo de desarrollo» de /dev.
    authInterrupts: true,
    serverActions: { bodySizeLimit: "12mb" },
    // Volver a una pantalla vista hace menos de 30 s no pide nada al servidor. Las
    // acciones que cambian datos llaman a `updateTag`/`revalidatePath`, que vacían
    // esta caché, así que no se ve lo viejo después de guardar.
    staleTimes: { dynamic: 30, static: 180 },
  },
  // Los inicios de antes (tablero ejecutivo, bandeja, resúmenes por rol) ya no existen: `/inicio` es la
  // única entrada. Redirección permanente (308) para no romper marcadores ni enlaces de avisos ya guardados.
  async redirects() {
    const antiguas = [
      "/ejecutivo",
      "/bandeja",
      "/administrativo",
      "/contabilidad/mi-dia",
      "/portal/contabilidad",
      "/portal/profesor",
      "/portal/estudiante",
      "/habitudes",
    ];

    // Raíces de los módulos del sidebar (`/estudiantes`…): sin pantalla propia, llevan a su primera pestaña.
    const modulos = {
      "/estudiantes": { base: "/estudiantes/expedientes", tabs: { riesgo: "/estudiantes/en-riesgo", becas: "/estudiantes/becas" } },
      "/academico": {
        base: "/academico/universidades",
        tabs: { calificaciones: "/academico/calificaciones", periodos: "/academico/periodos", prematricula: "/academico/global-effect-360/prematricula", materias: "/academico/global-effect-360/materias", "global-effect-360": "/academico/global-effect-360" },
      },
      "/proyectos": { base: "/proyectos/tablero", tabs: { "linea-de-tiempo": "/proyectos/linea-de-tiempo", "mis-tareas": "/proyectos/mis-tareas" } },
      "/operaciones": {
        base: "/operaciones/inventario",
        tabs: { "servicios-mensuales": "/operaciones/servicios-mensuales", comida: "/operaciones/comida", transporte: "/operaciones/transporte" },
      },
    };
    const aModulos = Object.entries(modulos).flatMap(([origen, { base, tabs }]) =>
      ["", "/en"].flatMap((prefijo) => [
        // `/academico?tab=periodos` → la pestaña; sin `tab`, la primera.
        ...Object.entries(tabs).map(([tab, destino]) => ({
          source: `${prefijo}${origen}`,
          has: [{ type: "query", key: "tab", value: tab }],
          destination: `${prefijo}${destino}`,
          permanent: true,
        })),
        { source: `${prefijo}${origen}`, destination: `${prefijo}${base}`, permanent: true },
      ]),
    );

    // Rutas anteriores reordenadas para que cada URL coincida con el nombre de su módulo y submódulo.
    const reubicadas = [
      ["/expedientes/riesgo", "/estudiantes/en-riesgo"],
      ["/expedientes", "/estudiantes/expedientes"],
      ["/expedientes/:id", "/estudiantes/expedientes/:id"],
      ["/academico/universidades/calificaciones", "/academico/calificaciones"],
      ["/academico/universidades/calificaciones/:id", "/academico/calificaciones/:id"],
      ["/academico/clases-360", "/academico/global-effect-360"],
      // Prematrícula y Materias son de Global Effect 360 (dic 2026).
      ["/academico/prematricula", "/academico/global-effect-360/prematricula"],
      ["/academico/materias", "/academico/global-effect-360/materias"],
      ["/patrocinadores/becas", "/estudiantes/becas"],
      ["/patrocinadores/correos", "/patrocinadores/cartas"],
      ["/patrocinadores", "/patrocinadores/lista"],
      ["/administrativo/solicitudes", "/solicitudes"],
      ["/administrativo/proyectos/roles", "/proyectos/tablero/roles"],
      ["/administrativo/proyectos", "/proyectos/tablero"],
      ["/administrativo/proyectos/:id", "/proyectos/tablero/:id"],
      ["/calendario/gantt", "/proyectos/linea-de-tiempo"],
      ["/administrativo/tareas/hoy", "/proyectos/mis-tareas/hoy"],
      ["/administrativo/tareas", "/proyectos/mis-tareas"],
      ["/administrativo/inventario/nuevo", "/operaciones/inventario/nuevo"],
      ["/administrativo/inventario/escanear", "/operaciones/inventario/escanear"],
      ["/administrativo/inventario", "/operaciones/inventario"],
      ["/administrativo/inventario/:id/editar", "/operaciones/inventario/:id/editar"],
      ["/administrativo/inventario/:id", "/operaciones/inventario/:id"],
      ["/servicios-mensuales", "/operaciones/servicios-mensuales"],
      ["/inscripcion-comida", "/operaciones/comida"],
      ["/administrativo/transporte", "/operaciones/transporte"],
      ["/administrativo/actividad", "/reportes/registro-de-actividad"],
      ["/operaciones/registro-de-actividad", "/reportes/registro-de-actividad"],
      ["/contabilidad/reportes/costo-estudiantes", "/reportes/costo-por-estudiante"],
      ["/contabilidad/reportes/costo-estudiantes/registro", "/reportes/costo-por-estudiante/registro"],
      ["/administrativo/rendiciones", "/operaciones/rendiciones"],
      // Programas pasan a ser proyectos y el Hub se une a Materiales (dic 2026).
      ["/academias/programas", "/proyectos/tablero"],
      ["/habitudes/programas", "/proyectos/tablero"],
      ["/academias/materiales", "/habitudes/materiales"],
      ["/habitudes/hub", "/habitudes/materiales"],
      ["/habitudes/recursos", "/habitudes/materiales"],
      ["/habitudes/visitas/nueva", "/habitudes/visitas/registrar"],
      // El reclutamiento pasa a ser una pestaña de Visitas (dic 2026).
      ["/habitudes/reclutamiento", "/habitudes/visitas/reclutamiento"],
      ["/habitudes/reclutamiento/:path*", "/habitudes/visitas/reclutamiento/:path*"],
      // «Equipo» se funde en «Profesores hoy» (dic 2026): las asignaciones pasaron a Liceos.
      ["/habitudes/equipo", "/habitudes/hoy"],
      ["/contabilidad/reportes", "/contabilidad/estados-financieros"],
      ["/contabilidad/actividad", "/contabilidad/registro-de-actividad"],
      ["/reuniones", "/calendario/reuniones"],
      ["/configuracion/landing", "/configuracion/anuncios"],
      // «Personal» pasa a «Usuarios»: no todos son personal (estudiantes externos de cursos técnicos y 360).
      ["/configuracion/personal", "/configuracion/usuarios"],
      ["/configuracion/personal/:id", "/configuracion/usuarios/:id"],
      ["/dev", "/configuracion/herramientas-tecnicas"],
      ["/portal/profesor/entregas", "/portal/profesor/por-calificar"],
      // «Mi beca» se retiró: lo que tenía de servicio y reunión vive ahora en Servicio mensual.
      ["/portal/estudiante/beca", "/portal/estudiante/servicio-mensual"],
    ].flatMap(([origen, destino]) => [
      { source: origen, destination: destino, permanent: true },
      { source: `/en${origen}`, destination: `/en${destino}`, permanent: true },
    ]);

    return [
      ...antiguas.flatMap((origen) => [
        { source: origen, destination: "/inicio", permanent: true },
        { source: `/en${origen}`, destination: "/en/inicio", permanent: true },
      ]),
      ...reubicadas,
      ...aModulos,
    ];
  },
};

export default withNextIntl(nextConfig);
