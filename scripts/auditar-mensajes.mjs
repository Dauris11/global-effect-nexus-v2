// Qué espacios de textos usan los componentes CLIENTE de cada pantalla, siguiendo sus importaciones, y si la pantalla los
// recibe. Un espacio que falta se ve en pantalla como «contab.titulo». Uso: node scripts/auditar-mensajes.mjs [--detalle]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const RAIZ = resolve("src");
const APP = join(RAIZ, "app");
const leidos = new Map();

function resolver(desde, ruta) {
  const base = ruta.startsWith("@/") ? join(RAIZ, ruta.slice(2)) : ruta.startsWith(".") ? resolve(dirname(desde), ruta) : null;

  if (!base) return null;
  for (const f of [base, `${base}.tsx`, `${base}.ts`, join(base, "index.tsx"), join(base, "index.ts")]) if (existsSync(f) && statSync(f).isFile() && /\.tsx?$/.test(f)) return f;

  return null;
}

function leer(archivo) {
  if (leidos.has(archivo)) return leidos.get(archivo);
  const crudo = readFileSync(archivo, "utf8");
  const codigo = crudo.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const imports = [];
  const constantes = new Set();

  for (const m of codigo.matchAll(/(?:^|\n)\s*(import|export)\s+(type\s+)?([^;"']*?\sfrom\s*)?["']([^"']+)["']/g)) {
    // `import { type A, type B }` tampoco trae código.
    const nombres = m[3]?.match(/^\s*\{([^}]*)\}/)?.[1]?.split(",").map((x) => x.trim()).filter(Boolean);

    if (m[2] || (nombres?.length && nombres.every((n) => n.startsWith("type ")))) continue;
    if (nombres?.length && nombres.every((n) => n.startsWith("type ") || /^[A-Z][A-Z0-9_]+$/.test(n))) constantes.add(m[4]);
    imports.push(m[4]);
  }
  for (const m of codigo.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) imports.push(m[1]);
  const r = {
    cliente: /^\s*["']use client["']/.test(codigo),
    servidor: /^\s*["']use server["']/.test(codigo) || /import\s+["']server-only["']/.test(codigo),
    destinos: [...new Set(imports.filter((i) => !constantes.has(i)).map((i) => resolver(archivo, i)).filter(Boolean))],
    // Importar solo constantes (EN_MAYÚSCULAS) no pinta el componente que las guarda.
    usa: [...codigo.matchAll(/useTranslations\(\s*(?:["'`]([\w-]+)[^)]*|([^)]*))\)/g)].map((m) => m[1] ?? `?${m[2].trim()}`),
    da: [...codigo.matchAll(/mensajes(Cliente|Extra|Publicos)\(\s*(\[[^\]]*\])?/g)].map((m) => ({ tipo: m[1], extra: [...(m[2] ?? "").matchAll(/["'](\w+)["']/g)].map((x) => x[1]) })),
  };

  leidos.set(archivo, r);

  return r;
}

/** Espacios que necesitan los componentes cliente alcanzables, y desde qué archivo. */
export function necesita(entrada) {
  const usos = new Map();
  const vistos = new Set();
  const pila = [[entrada, false]];

  while (pila.length) {
    const [archivo, enCliente] = pila.pop();
    const m = leer(archivo);
    const cliente = enCliente || m.cliente;

    if (vistos.has(`${archivo}${cliente}`) || (cliente && m.servidor)) continue;
    vistos.add(`${archivo}${cliente}`);
    if (cliente) for (const u of m.usa) usos.set(u, usos.get(u) ?? relative(RAIZ, archivo));
    for (const d of m.destinos) pila.push([d, cliente]);
  }

  return usos;
}

const paginas = [];
(function andar(d) {
  for (const n of readdirSync(d)) {
    const f = join(d, n);

    if (statSync(f).isDirectory()) andar(f);
    else if (/^(page|layout|error|not-found|loading|template)\.tsx$/.test(n)) paginas.push(f);
  }
})(APP);

const fuente = readFileSync(join(RAIZ, "i18n/mensajes-cliente.ts"), "utf8");
const lista = (nombre) => [...fuente.slice(fuente.indexOf(`const ${nombre} =`)).split("] as const")[0].matchAll(/^\s*"(\w+)",|"(\w+)"/gm)].map((m) => m[1] ?? m[2]);
const BASE = new Set(lista("ESPACIOS_BASE"));
const PUBLICOS = new Set(lista("ESPACIOS_PUBLICOS"));
/** `useTranslations()` sin espacio: usan claves de `roles` y `permisosAdmin`, revisadas a mano. */
const SIN_ESPACIO = new Set(["?"]);
/** Se alcanzan al importar, pero esa pantalla nunca los pinta. */
const NO_SE_PINTA = new Set([
  // El aviso de obligatorias solo sale con guía; leer un papel usa el dictado, que no la lleva.
  "[locale]/(portal)/estudiantes/expedientes/papel/[id]/page.tsx guiaEntrevista",
]);
let fallos = 0;
const quien = new Map();

for (const f of paginas) {
  if (f.includes("(dev)")) continue; // La muestra de componentes no llega a producción.
  const enPortal = f.includes("(portal)");
  const da = new Set(enPortal ? BASE : PUBLICOS);

  // Lo que ponen la propia pantalla y los layouts que tiene encima.
  for (let d = dirname(f); d.startsWith(APP); d = dirname(d)) {
    const l = join(d, "layout.tsx");

    for (const a of new Set([d === dirname(f) ? f : l, l])) if (existsSync(a)) for (const x of leer(a).da) { x.extra.forEach((e) => da.add(e)); if (x.tipo === "Cliente") BASE.forEach((e) => da.add(e)); }
  }
  // Un proveedor puede vivir en un componente de servidor de la pantalla.
  const pila = [f];
  const vistos = new Set();

  while (pila.length) {
    const a = pila.pop();

    if (vistos.has(a)) continue;
    vistos.add(a);
    const m = leer(a);

    if (m.cliente) continue;
    for (const x of m.da) x.extra.forEach((e) => da.add(e));
    pila.push(...m.destinos);
  }
  const usos = necesita(f);
  const falta = [...usos].filter(([e]) => !da.has(e) && !SIN_ESPACIO.has(e) && !NO_SE_PINTA.has(`${relative(APP, f)} ${e}`) && !(e === "salaNativa" && f.endsWith("(portal)/layout.tsx")));

  for (const e of usos.keys()) quien.set(e, [...(quien.get(e) ?? []), relative(APP, f).replace("[locale]/", "")]);
  if (falta.length) {
    fallos += 1;
    console.log(`✗ ${relative(APP, f)}\n${falta.map(([e, a]) => `    ${e} ← ${a}`).join("\n")}`);
  }
}

// En el portal un `NextIntlClientProvider` a secas tapa los textos del armazón: solo lo usan el armazón y la sala (que se
// llevan su juego completo a la ventana flotante).
const CON_JUEGO_COMPLETO = /\(portal\)\/layout\.tsx$|reuniones\/sala\/\[id\]\/page\.tsx$|llamada\/anfitrion\.tsx$/;

for (const [archivo] of leidos) {
  if (!/\(portal\)|\/components\//.test(archivo) || CON_JUEGO_COMPLETO.test(archivo)) continue;
  if (readFileSync(archivo, "utf8").includes("<NextIntlClientProvider")) { fallos += 1; console.log(`✗ ${relative(RAIZ, archivo)}: usa <TextosDePantalla>, no <NextIntlClientProvider>`); }
}
if (process.argv.includes("--detalle")) for (const e of BASE) { const p = quien.get(e) ?? []; console.log(`\n${e}: ${p.length} pantallas${p.length < 200 ? `\n  ${p.join("\n  ")}` : ""}`); }
if (fallos) { console.error(`\n${fallos} pantallas usan textos que no reciben`); process.exit(1); }
console.log(`✓ mensajes: ${paginas.length} pantallas reciben los textos que usan`);
