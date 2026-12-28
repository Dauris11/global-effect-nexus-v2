// Guardián de seguridad: lee el código (no la base) y falla si algo que toca datos queda sin puerta.
//
//  1. Toda función exportada de un archivo "use server" llama a una puerta (`requerir*`, o una función
//     del mismo archivo que la llama) antes de hacer nada. Una acción de servidor es un endpoint público:
//     cualquiera con la sesión abierta, o sin ella, puede invocarla con un POST aunque el botón no exista.
//  2. Toda página de `(portal)` llama a una puerta propia. El layout exige sesión, pero NO permiso: sin
//     su `requerirPermiso` un estudiante abre la pantalla de contabilidad escribiendo la URL.
//  3. Todo route handler pasa por una puerta, o verifica un secreto o una firma (cron, webhooks).
//     `obtenerUsuarioActual()` a pelo no cuenta: no pasa por la verificación en dos pasos.
//  4. Ninguna consulta SQL interpola `${…}` en el texto, salvo fragmentos fijos listados con su porqué.
//  5. Ningún componente de cliente lee una variable de entorno secreta.
//
// Las excepciones van en las listas de abajo, cada una con su porqué. Una excepción sin porqué no vale.
// Uso: npx tsx scripts/probar-seguridad.ts
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";

const RAIZ = join(import.meta.dirname, "..");
const SRC = join(RAIZ, "src");

/** Lo que cuenta como puerta. */
const PUERTAS = new Set([
  "requerirUsuario",
  "requerirPermiso",
  "requerirAcademicoDelEquipo",
  "requerirRol",
  "requerirBeneficiosBeca",
  "requerirDocencia",
  "requerirDesarrollador",
  "usuarioVerificado",
]);

// ── Excepciones (ruta relativa a src/ :: nombre) con su porqué ───────────────────────────────────

const ACCIONES_PUBLICAS: Record<string, string> = {
  "server/auth/acciones.ts::iniciarSesion": "es la entrada: todavía no hay sesión",
  "server/auth/acciones.ts::solicitarRecuperacionContrasena": "recuperar la clave es sin sesión; responde igual exista o no la cuenta",
  "server/auth/acciones.ts::cerrarSesion": "cerrar la sesión propia no necesita permiso",
  "server/auth/acciones.ts::salirVerComoUsuario": "salir de la suplantación debe funcionar siempre; comprueba el rol real",
  "server/auth/acciones-segundo-paso.ts::prepararTotp": "segundo paso: sesión sin verificar a propósito; con método activo exige sesión verificada",
  "server/auth/acciones-segundo-paso.ts::enviarCodigoCorreo": "segundo paso: sesión sin verificar a propósito; no envía si el método es la app",
  "server/auth/acciones-segundo-paso.ts::cambiarMetodoSegundoPaso": "exige sesionVerificada dentro",
  "server/auth/acciones-segundo-paso.ts::cerrarOtrosAccesos": "sesión sin verificar a propósito (acaba de elegir su clave); solo toca la cuenta propia",
  "server/auth/acciones-segundo-paso.ts::olvidarDispositivos": "con método activo exige sesionVerificada dentro",
  "server/registro/acciones.ts::enviarRegistro": "registro por grupo: todavía no es usuario; exige el enlace vigente (192 bits) y una identidad de Google verificada, y solo escribe su propia solicitud",
  "server/registro/acciones.ts::usarOtraCuenta": "cerrar la sesión propia no necesita permiso",
  "server/comida/acciones.ts::inscribirseAComida": "puerta pública del comedor (/comida), con tope por IP",
  "server/transporte/acciones.ts::inscribirPuntualDiaria": "puerta pública de transporte, con tope por IP",
}
const PAGINAS_SIN_PUERTA: Record<string, string> = {
  "app/[locale]/(portal)/configuracion/contabilidad/page.tsx": "reexporta contabilidad/configuracion, que tiene su puerta",
  "app/[locale]/(portal)/portal/chofer/gastos/page.tsx": "reexporta operaciones/rendiciones, que tiene su puerta",
  "app/[locale]/(portal)/reportes/habitudes/page.tsx": "reexporta habitudes/reportes, que tiene su puerta",
}
const RUTAS_SIN_PUERTA: Record<string, string> = {
  "app/auth/callback/route.ts": "es el regreso del inicio de sesión con Google; la pantalla de destino aplica las puertas",
  "app/api/correo/entrante/route.ts": "webhook: secreto CORREO_ENTRANTE_SECRET comparado con timingSafeEqual",
  "app/api/correo/resend/route.ts": "webhook: firma Svix (HMAC) comparada con timingSafeEqual",
  "app/api/reuniones/enlace/[token]/route.ts": "sala de espera del enlace compartido: pública a propósito, token de 192 bits, tope por IP y solo permite pedir entrada",
  "app/api/reuniones/[id]/pase/route.ts": "POST pasa por quienEstaEnSala; GET solo dice si una reunión terminó, para que un «terminar» falso no eche a nadie",
  "app/api/cron/correos/route.ts": "cron: CRON_SECRET comparado con timingSafeEqual",
  "app/api/transporte/posicion/route.ts": "pública a propósito (puerta /transporte): tope por IP, id del viaje imposible de adivinar y sin ids del chofer",
}
const SQL_INTERPOLADO: Record<string, string> = {
  // Revisados a mano el 8 dic 2026: ninguno lleva un valor de la petición ni de Elly al texto del SQL.
  "server/actividad/registro.ts::diasSerie": "fuente: una de dos constantes; inicio/whereSql: rangos de fecha fijos y marcadores $n de construirCondiciones; diasSerie, pLimit y pOffset: números y marcadores",
  "server/actividad/registro.ts::fuente": "fuente: una de dos constantes; inicio/whereSql: rangos de fecha fijos y marcadores $n de construirCondiciones; diasSerie, pLimit y pOffset: números y marcadores",
  "server/actividad/registro.ts::inicio": "fuente: una de dos constantes; inicio/whereSql: rangos de fecha fijos y marcadores $n de construirCondiciones; diasSerie, pLimit y pOffset: números y marcadores",
  "server/actividad/registro.ts::pLimit": "fuente: una de dos constantes; inicio/whereSql: rangos de fecha fijos y marcadores $n de construirCondiciones; diasSerie, pLimit y pOffset: números y marcadores",
  "server/actividad/registro.ts::pOffset": "fuente: una de dos constantes; inicio/whereSql: rangos de fecha fijos y marcadores $n de construirCondiciones; diasSerie, pLimit y pOffset: números y marcadores",
  "server/actividad/registro.ts::whereSql": "fuente: una de dos constantes; inicio/whereSql: rangos de fecha fijos y marcadores $n de construirCondiciones; diasSerie, pLimit y pOffset: números y marcadores",
  "server/colaborador/consultas.ts::condiciones.join(\" AND \")": "condiciones y verIdx: solo marcadores $n; los valores van en parametros",
  "server/colaborador/consultas.ts::verIdx": "condiciones y verIdx: solo marcadores $n; los valores van en parametros",
  "server/contabilidad/activos-fijos/consultas.ts::whereClausula": "WHERE armado con marcadores $n",
  "server/contabilidad/asientos/vista-sql.ts::funcion": "nombre de función validado con /^contabilidad\\.lineas_[a-z0-9_]+$/ y marcadores $n",
  "server/contabilidad/asientos/vista-sql.ts::marcas": "nombre de función validado con /^contabilidad\\.lineas_[a-z0-9_]+$/ y marcadores $n",
  "server/contabilidad/automatizacion/consultas.ts::gastos": "CTE fija del mismo archivo, sin valores",
  "server/contabilidad/bancos/transacciones.ts::colCheck": "columna elegida entre dos literales",
  "server/contabilidad/comprobantes/recibidos-consultas.ts::where": "WHERE armado con marcadores $n",
  "server/contabilidad/dgii/calculo-impuestos.ts::anioStr": "anioStr = String(ejercicio: number): solo dígitos",
  "server/contabilidad/inventario/consultas.ts::whereClausula": "WHERE armado con marcadores $n y literales",
  "server/contabilidad/nomina/acciones.ts::campos.join(\", \")": "SET armado con columnas literales y marcadores $n",
  "server/contabilidad/nomina/configuracion/consultas.ts::filtro": "filtro literal y «hoy» en hora RD, fijo",
  "server/contabilidad/nomina/configuracion/consultas.ts::hoy": "filtro literal y «hoy» en hora RD, fijo",
  "server/contabilidad/nomina/consultas.ts::whereClausula": "WHERE armado con marcadores $n y literales",
  "server/contabilidad/presupuesto/consultas.ts::sqlEjecutado(categoria)": "sqlEjecutado devuelve una de dos expresiones literales",
  "server/contabilidad/reportes/consultas.ts::extraMov": "filtros con marcadores $n; signo es una de dos expresiones literales",
  "server/contabilidad/reportes/consultas.ts::filtroCuenta.replace(\"$3\", \"$1\")": "filtros con marcadores $n; signo es una de dos expresiones literales",
  "server/contabilidad/reportes/consultas.ts::filtroExtra": "filtros con marcadores $n; signo es una de dos expresiones literales",
  "server/contabilidad/reportes/consultas.ts::signo": "filtros con marcadores $n; signo es una de dos expresiones literales",
  "server/contabilidad/reportes/consultas.ts::where": "filtros con marcadores $n; signo es una de dos expresiones literales",
  "server/expedientes/consultas.ts::ORDEN_SQL[orden]": "ORDEN_SQL[orden] con orden validado contra ORDENES_EXPEDIENTE (lib/filtros-expedientes.ts)",
  "server/ia/consultas-admin.ts::columna": "columna de un tipo cerrado; truncSql/pasoSql de una lista cerrada",
  "server/ia/consultas-admin.ts::pasoSql": "columna de un tipo cerrado; truncSql/pasoSql de una lista cerrada",
  "server/ia/consultas-admin.ts::truncSql": "columna de un tipo cerrado; truncSql/pasoSql de una lista cerrada",
  "server/ia/herramientas/contabilidad.ts::PERIODOS[periodo]": "PERIODOS[periodo] con Object.hasOwn sobre la constante",
  "server/inventario/consultas.ts::where": "WHERE armado con marcadores $n",
  "server/reuniones/clase-en-linea.ts::tabla.asistencia": "tabla y columna elegidas entre literales según origen",
  "server/reuniones/clase-en-linea.ts::tabla.columna": "tabla y columna elegidas entre literales según origen",
  "server/reuniones/clase-en-linea.ts::tabla.sesion": "tabla y columna elegidas entre literales según origen",
  "server/profesor/acciones-clase.ts::tabla.asistencia": "tabla y columna elegidas entre literales según origen",
  "server/profesor/acciones-clase.ts::tabla.columna": "tabla y columna elegidas entre literales según origen",
  "server/profesor/acciones-clase.ts::tabla.inscripcion": "tabla y columna elegidas entre literales según origen",
  "server/profesor/acciones-clase.ts::tabla.sesion": "tabla y columna elegidas entre literales según origen",
  "server/profesor/acciones.ts::campoDocente": "tabla y columna elegidas entre literales según origen",
  "server/profesor/acciones.ts::tabla": "tabla y columna elegidas entre literales según origen",
  "server/reuniones/consultas.ts::whereCond": "WHERE con marcadores $n",
  "server/reuniones/consultas.ts::whereCond ? `JOIN reunion r ON r.id = rp.reunion_id ${whereCond}` : \"\"": "WHERE con marcadores $n",
};

// ── Utilidades ────────────────────────────────────────────────────────────────────────────────────

function archivos(dir: string, filtro: (ruta: string) => boolean, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);

    if (statSync(ruta).isDirectory()) archivos(ruta, filtro, salida);
    else if (filtro(ruta)) salida.push(ruta);
  }

  return salida;
}

const rel = (ruta: string) => relative(SRC, ruta).replaceAll("\\", "/");

function fuente(ruta: string) {
  return ts.createSourceFile(ruta, readFileSync(ruta, "utf8"), ts.ScriptTarget.Latest, true, ruta.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

function esUseServer(sf: ts.SourceFile): boolean {
  const primera = sf.statements[0];

  return Boolean(primera && ts.isExpressionStatement(primera) && ts.isStringLiteral(primera.expression) && primera.expression.text === "use server");
}

/** Nombres de las funciones llamadas dentro de un nodo (`a()`, `x.a()`). */
function llamadas(nodo: ts.Node): Set<string> {
  const nombres = new Set<string>();
  const visitar = (n: ts.Node) => {
    if (ts.isCallExpression(n)) {
      const e = n.expression;

      if (ts.isIdentifier(e)) nombres.add(e.text);
      else if (ts.isPropertyAccessExpression(e)) nombres.add(e.name.text);
    }
    ts.forEachChild(n, visitar);
  };

  visitar(nodo);

  return nombres;
}

/** Funciones de nivel superior del archivo, exportadas o no, con su cuerpo. */
function funcionesDe(sf: ts.SourceFile): Map<string, { nodo: ts.Node; exportada: boolean }> {
  const mapa = new Map<string, { nodo: ts.Node; exportada: boolean }>();
  const exportada = (n: ts.Node) => Boolean(ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));

  for (const s of sf.statements) {
    if (ts.isFunctionDeclaration(s) && s.name) mapa.set(s.name.text, { nodo: s, exportada: exportada(s) });
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
          mapa.set(d.name.text, { nodo: d.initializer, exportada: exportada(s) });
        }
      }
    }
  }

  return mapa;
}

/**
 * ¿Pasa la función por una puerta? Directa, o a través de otra función del mismo archivo, o de una
 * función importada que esté en `envoltorios` (funciones de otros archivos que ya se sabe que la llaman).
 */
function tienePuerta(nombre: string, funciones: ReturnType<typeof funcionesDe>, envoltorios: Set<string>, visto = new Set<string>()): boolean {
  if (visto.has(nombre)) return false;
  visto.add(nombre);
  const f = funciones.get(nombre);

  if (!f) return false;

  for (const llamada of llamadas(f.nodo)) {
    if (PUERTAS.has(llamada) || envoltorios.has(llamada)) return true;
    if (funciones.has(llamada) && tienePuerta(llamada, funciones, envoltorios, visto)) return true;
  }

  return false;
}

/**
 * Funciones de `src/` (fuera de los "use server") que pasan siempre por una puerta: por ejemplo un
 * `exigirX()` de `src/server/<dominio>/permisos.ts`. Se calculan solas, a punto fijo.
 */
function envoltoriosGlobales(todos: string[]): Set<string> {
  const env = new Set<string>();
  const porArchivo = todos.map((r) => funcionesDe(fuente(r)));
  let cambio = true;

  while (cambio) {
    cambio = false;
    for (const funciones of porArchivo) {
      for (const [nombre, f] of funciones) {
        if (!f.exportada || env.has(nombre) || PUERTAS.has(nombre)) continue;
        if (tienePuerta(nombre, funciones, env)) {
          env.add(nombre);
          cambio = true;
        }
      }
    }
  }

  return env;
}

// ── Comprobaciones ────────────────────────────────────────────────────────────────────────────────

const fallos: string[] = [];
const todos = archivos(SRC, (r) => /\.(ts|tsx)$/.test(r));
const envoltorios = envoltoriosGlobales(todos);

// 1. Acciones de servidor
let acciones = 0;
for (const ruta of todos) {
  const sf = fuente(ruta);

  if (!esUseServer(sf)) continue;
  const funciones = funcionesDe(sf);

  for (const [nombre, f] of funciones) {
    if (!f.exportada) continue;
    acciones += 1;
    const clave = `${rel(ruta)}::${nombre}`;

    if (ACCIONES_PUBLICAS[clave]) continue;
    if (!tienePuerta(nombre, funciones, envoltorios)) fallos.push(`acción sin puerta: ${clave}`);
  }
}

// 2. Páginas del portal
const paginas = archivos(join(SRC, "app", "[locale]", "(portal)"), (r) => r.endsWith("page.tsx"));
for (const ruta of paginas) {
  const sf = fuente(ruta);
  const usadas = llamadas(sf);
  const clave = rel(ruta);
  // Una página que solo redirige (`redirigir` de i18n o `redirect` de Next) no enseña nada: la de destino pone la puerta.
  const soloRedirige = usadas.has("redirect") || usadas.has("permanentRedirect") || usadas.has("redirigir");

  if (PAGINAS_SIN_PUERTA[clave]) continue;
  if ([...usadas].some((n) => PUERTAS.has(n) || envoltorios.has(n))) continue;
  if (soloRedirige && !usadas.has("consultar") && !usadas.has("consultarUna")) continue;
  fallos.push(`página sin puerta: ${clave}`);
}

// 3. Route handlers
const rutas = archivos(join(SRC, "app"), (r) => /route\.tsx?$/.test(r));
for (const ruta of rutas) {
  const texto = readFileSync(ruta, "utf8");
  const usadas = llamadas(fuente(ruta));
  const clave = rel(ruta);

  if (RUTAS_SIN_PUERTA[clave]) continue;
  if ([...usadas].some((n) => PUERTAS.has(n) || envoltorios.has(n))) continue;
  if (usadas.has("obtenerUsuarioActual") && usadas.has("sesionVerificada")) continue;
  fallos.push(`ruta sin puerta${usadas.has("obtenerUsuarioActual") ? " (obtenerUsuarioActual sin sesionVerificada)" : ""}: ${clave}`);
  void texto;
}

// 4. SQL interpolado
/** Funciones que devuelven SQL fijo a partir de un alias literal (`fotoDeUsuario("u")`). */
const AYUDANTES_SQL = new Set(["fotoDeUsuario", "fotoDeEstudiante", "fotoPorNombre", "columnasReglas", "nombreComparable", "nombreDistinguible", "unirCartaDelMes", "sqlEligioTanda", "sqlFaltaElegirTanda", "tomadas", "elegibles", "sqlEntradaAcademia", "sqlEstadoEnFecha", "sqlEntregaViva"]);

/**
 * Un fragmento que no puede traer datos de nadie: una constante del módulo en MAYÚSCULAS (`SQL_HOY_RD`,
 * `SELECT_VIAJE`), el número de un marcador (`params.length`), un literal, o un ayudante de SQL con argumentos
 * literales. Lo demás se revisa a mano y, si es seguro, va a `SQL_INTERPOLADO` con su porqué.
 */
function fragmentoFijo(e: ts.Expression, sf: ts.SourceFile): boolean {
  if (ts.isParenthesizedExpression(e)) return fragmentoFijo(e.expression, sf);
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isNumericLiteral(e)) return true;
  if (ts.isIdentifier(e)) return /^[A-Z][A-Z0-9_]*$/.test(e.text);
  if (ts.isPropertyAccessExpression(e)) {
    return e.name.text === "length" || (/^[A-Z][A-Z0-9_]*$/.test(e.expression.getText(sf)) && /^[A-Z0-9_]+$/i.test(e.name.text));
  }
  if (ts.isConditionalExpression(e)) return fragmentoFijo(e.whenTrue, sf) && fragmentoFijo(e.whenFalse, sf);
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) return fragmentoFijo(e.left, sf) && fragmentoFijo(e.right, sf);
  if (ts.isTemplateExpression(e)) return e.templateSpans.every((s) => fragmentoFijo(s.expression, sf));
  if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && AYUDANTES_SQL.has(e.expression.text)) {
    return e.arguments.every((a) => ts.isStringLiteral(a));
  }

  return false;
}

const FUNCIONES_SQL = new Set(["consultar", "consultarUna", "query"]);
for (const ruta of todos) {
  const sf = fuente(ruta);
  const visitar = (n: ts.Node) => {
    if (ts.isCallExpression(n)) {
      const e = n.expression;
      const nombre = ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : "";
      const sql = n.arguments[0];

      if (FUNCIONES_SQL.has(nombre) && sql && ts.isTemplateExpression(sql)) {
        const linea = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const dudosas = sql.templateSpans.map((s) => s.expression).filter((x) => !fragmentoFijo(x, sf)).map((x) => x.getText(sf));

        for (const expresion of dudosas) {
          if (!SQL_INTERPOLADO[`${rel(ruta)}::${expresion}`]) fallos.push(`SQL interpolado: ${rel(ruta)}:${linea} → ${expresion}`);
        }
      }
    }
    ts.forEachChild(n, visitar);
  };

  visitar(sf);
}

// 5. Secretos en el cliente
const SECRETO = /process\.env\.(?!NEXT_PUBLIC_|NODE_ENV)[A-Z_]+/;
for (const ruta of todos) {
  const texto = readFileSync(ruta, "utf8");

  if (!/^["']use client["']/.test(texto.trimStart())) continue;
  const m = texto.match(SECRETO);

  if (m) fallos.push(`variable secreta en componente de cliente: ${rel(ruta)} (${m[0]})`);
}

// Las rutas de Storage van con la clave de servicio: una con `../` o `?` llegaría a otra parte de Supabase.
const { rutaSegura } = await import("../src/lib/supabase/almacen");

for (const mala of ["../contabilidad/x.pdf", "habitudes/../../../rest/v1/usuario", "a/b?x=1", "a/b#c", "a\\b", "a/%2e%2e/b", "/a", "a//b", "a/./b", ""]) {
  try {
    rutaSegura(mala);
    fallos.push(`almacen.ts: acepta la ruta «${mala}»`);
  } catch {
    // Es lo esperado.
  }
}
if (rutaSegura("habitudes/guia/1_Año nuevo.pdf") !== "habitudes/guia/1_A%C3%B1o%20nuevo.pdf") fallos.push("almacen.ts: rompe una ruta normal");

// 6. La API pública de Supabase (migración 0186): con la clave del navegador nadie lee ni escribe tablas.
//    Solo si hay base configurada; sin `.env.local` (CI sin secretos) se salta y lo dice.
const { config } = await import("dotenv");

config({ path: join(RAIZ, ".env.local"), quiet: true });
if (process.env.DATABASE_URL) {
  const { consultar, pool } = await import("../src/lib/db");
  const abiertas = await consultar<{ tabla: string }>(
    `SELECT n.nspname || '.' || c.relname AS tabla
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r', 'p') AND n.nspname IN ('public', 'contabilidad')
        AND (NOT c.relrowsecurity
             OR has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
             OR has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))`,
  );

  for (const a of abiertas) fallos.push(`tabla abierta a la API pública de Supabase: ${a.tabla} (falta RLS o sobran privilegios de anon/authenticated)`);
  await pool.end();
} else {
  console.log("· sin DATABASE_URL: no se comprobó la API pública de Supabase");
}

console.log(`acciones: ${acciones} · páginas: ${paginas.length} · rutas: ${rutas.length} · envoltorios: ${envoltorios.size}`);
if (fallos.length > 0) {
  console.error(`\n✗ ${fallos.length} problemas de seguridad:\n  ${fallos.join("\n  ")}`);
  process.exit(1);
}
console.log("✓ seguridad: toda acción, página y ruta pasa por una puerta; SQL sin interpolar; secretos fuera del cliente");
