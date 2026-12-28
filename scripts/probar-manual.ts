// El manual (`src/lib/manual`) frente al portal real: que cada botón citado exista y se use, que cada pantalla del menú
// tenga su tarea, y que nadie reciba tareas que su cuenta no puede hacer. No necesita base de datos.
// Uso: npx tsx scripts/probar-manual.ts
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";

export {};

const { TAREAS_MANUAL, tareasDe, REFERENCIA, conEtiquetas } = await import("../src/lib/manual");
const { ETIQUETAS_APP } = await import("../src/lib/manual/etiquetas-app");
const { GRUPOS_MANUAL } = await import("../src/lib/manual/tipos");
const { itemsDeTodoElMenu } = await import("../src/lib/nav");
const { MODULOS_CONTABLES } = await import("../src/lib/contabilidad/modulos");
const { ROLES, PERMISOS_POR_ROL, esPermisoContable } = await import("../src/lib/rbac");
const { buscarTareas, manualDe } = await import("../src/server/manual/consultas");
const { documentoManual } = await import("../src/server/exportar/documentos/manual");

let fallos = 0;
const prueba = (nombre: string, malos: readonly unknown[]) => {
  console.log(`${malos.length === 0 ? "✓" : "✗"} ${nombre}${malos.length ? `\n    ${malos.join("\n    ")}` : ""}`);
  if (malos.length) fallos++;
};

const recorrer = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? recorrer(join(d, n)) : /\.tsx?$/.test(n) ? [join(d, n)] : []));
const archivos = recorrer("src").filter((a) => !a.startsWith("src/lib/manual")).map((ruta) => ({ ruta, codigo: readFileSync(ruta, "utf8") }));
const todo = archivos.map((a) => a.codigo).join("\n");
// Un componente que nadie importa no se ve en ninguna pantalla: sus textos no cuentan (hubo varios al escribir esto).
const vivos = archivos.filter((a) => {
  const nombre = basename(a.ruta).replace(/\.tsx?$/, "");

  return !a.ruta.startsWith("src/components") || nombre === "index" || new RegExp(`["'/]${nombre}["']`).test(todo);
});

const textosDe = (t: (typeof TAREAS_MANUAL)[number]) => [t.titulo, t.para, t.quien ?? "", t.despues, ...t.pasos, ...t.errores.flatMap((e) => [e.pasa, e.hacer])];
const citas = TAREAS_MANUAL.flatMap((t) => textosDe(t).flatMap((x) => [...x.matchAll(REFERENCIA)].map((m) => ({ tarea: t.id, app: Boolean(m[1]), clave: m[2] }))));
const portal = [...new Set(citas.filter((c) => !c.app).map((c) => c.clave))];

for (const idioma of ["es", "en"] as const) {
  const mensajes = JSON.parse(readFileSync(`messages/${idioma}.json`, "utf8"));

  prueba(`${idioma}: toda etiqueta citada existe y no lleva datos variables`, portal.filter((k) => { const v = conEtiquetas(`{${k}}`, mensajes, idioma); return v === k || /\{/.test(v); }));
}

/** `a.b.c.d` se usa si un archivo vivo abre `a`, `a.b` o `a.b.c` y pide el resto, literal o armado (`errores.${x}`). */
const seUsa = (clave: string) => {
  const p = clave.split(".");

  return p.slice(1).some((_, i) => {
    const espacio = p.slice(0, i + 1).join(".");
    const resto = p.slice(i + 1);

    return vivos.some(({ codigo }) => {
      if (!codigo.includes(`"${espacio}"`)) return false;
      if (codigo.includes(`"${resto.join(".")}"`)) return true;

      return resto.some((_, n) => codigo.includes(`\`${n ? `${resto.slice(0, n).join(".")}.` : ""}\${`));
    });
  });
};
prueba("toda etiqueta citada se usa en una pantalla viva", portal.filter((k) => !seUsa(k)));

const { idiomas } = (await import("../desktop/renderer/textos.mjs" as string)) as { idiomas: Record<"es" | "en", unknown> };
const deApp = (o: unknown, k: string) => k.split(".").reduce<unknown>((x, p) => (x as Record<string, unknown> | undefined)?.[p], o);
prueba("las etiquetas de la app son las suyas", Object.entries(ETIQUETAS_APP).filter(([k, v]) => deApp(idiomas.es, k) !== v.es || deApp(idiomas.en, k) !== v.en).map(([k]) => k));
prueba("toda etiqueta de la app citada está en la lista", citas.filter((c) => c.app && !ETIQUETAS_APP[c.clave]).map((c) => c.clave));

const paginas = new Set(archivos.filter((a) => a.ruta.endsWith("page.tsx")).map((a) => a.ruta.replace("src/app/[locale]", "").replace("/page.tsx", "").replace(/\/\([^)]+\)/g, "")));
prueba("toda ruta citada tiene pantalla", TAREAS_MANUAL.flatMap((t) => t.rutas).filter((r) => !paginas.has(r)));
prueba("ningún identificador repetido", TAREAS_MANUAL.map((t) => t.id).filter((id, i, l) => l.indexOf(id) !== i));
prueba("toda captura existe", TAREAS_MANUAL.filter((t) => t.captura && !existsSync(`public/manual/${t.captura.archivo}`)).map((t) => t.id));
prueba("todo tema tiene tareas", GRUPOS_MANUAL.filter((g) => !TAREAS_MANUAL.some((t) => t.grupo === g)));
prueba("ninguna tarea pasa de una página", TAREAS_MANUAL.filter((t) => t.pasos.length > 8 || textosDe(t).join(" ").length > 1800).map((t) => t.id));

// Pantallas que aún no tienen tarea. Al escribir su parte se quitan de aquí; una pantalla nueva sin tarea hace fallar.
const conTarea = new Set(TAREAS_MANUAL.flatMap((t) => t.rutas));
const SIN_ESCRIBIR = /^\/(estudiantes|academico|patrocinadores|proyectos|operaciones|reportes|habitudes|configuracion|portal|personal|auditoria|sitemap|calendario\/linea-de-tiempo|administrativo|finanzas)(\/|$)/;
const REDIRIGE = ["/contabilidad/mi-dia"];
// Las áreas que se suman por una función personal (clases, visitas, cartas) no son de contabilidad.
prueba(
  "toda pantalla de contabilidad tiene su tarea",
  [...MODULOS_CONTABLES.map((m) => m.href), ...itemsDeTodoElMenu("contabilidad").filter((i) => !/^\/(portal\/profesor|habitudes|patrocinadores)\//.test(i.href)).map((i) => i.href)].filter((h) => !conTarea.has(h) && !REDIRIGE.includes(h)),
);
prueba(
  "toda pantalla de los demás menús tiene tarea o espera su parte",
  [...new Set(ROLES.flatMap((r) => itemsDeTodoElMenu(r).map((i) => i.href.split("?")[0])))].filter((h) => !conTarea.has(h) && !REDIRIGE.includes(h) && !SIN_ESCRIBIR.test(h)),
);

// Quién ve qué.
const contables = (u: Parameters<typeof tareasDe>[0]) => tareasDe(u).filter(({ tarea }) => tarea.parte === "contabilidad" && esPermisoContable(tarea.permiso ?? tarea.algunPermiso?.[0] ?? "")).map(({ tarea }) => tarea.id);
for (const rol of ROLES) {
  const n = contables({ rol }).length;

  prueba(`${rol}: ${n} tareas contables`, (rol === "owner" || rol === "contabilidad") === n > 30 && (n === 0 || n > 30) ? [] : [n]);
}
prueba("developer mirando como contable: ninguna tarea contable", contables({ rol: "contabilidad", rolReal: "developer" }));
const limitado = { rol: "contabilidad" as const, permisosRol: ["contabilidad.leer", "contabilidad.registrar"] as const };
prueba("contable limitado: solo lo que puede hacer", tareasDe(limitado).filter(({ tarea }) => tarea.permiso && !(limitado.permisosRol as readonly string[]).includes(tarea.permiso)).map(({ tarea }) => tarea.id));
prueba("chofer: sin solicitudes, porque no las hace", tareasDe({ rol: "chofer" }).filter(({ tarea }) => tarea.id === "pedir-algo").map(({ tarea }) => tarea.id));
prueba("estudiante: sus solicitudes, no las del personal", tareasDe({ rol: "estudiante" }).filter(({ tarea, ruta }) => tarea.id === "pedir-algo" && ruta !== "/portal/estudiante/solicitudes").map(({ ruta }) => ruta));

// Lo que respondería Elly.
const deContable = await manualDe({ rol: "contabilidad", permisosRol: PERMISOS_POR_ROL.contabilidad }, "es");
for (const [pregunta, id] of [
  ["¿Cómo cierro el mes?", "cerrar-mes"],
  ["cómo registro un ingreso de caja", "ingreso-caja"],
  ["no hay internet, cómo registro", "app-registrar"],
  ["quiero pagar a un proveedor", "pagar-cuenta"],
  ["olvidé mi contraseña", "olvide-contrasena"],
  ["conciliar el banco", "conciliar"],
] as const) {
  const halladas = buscarTareas(deContable, pregunta, 3).map((t) => t.id);

  prueba(`Elly halla «${pregunta}»`, halladas.includes(id) ? [] : [halladas.join(", ")]);
}
prueba("un estudiante no halla tareas contables", buscarTareas(await manualDe({ rol: "estudiante" }, "es"), "cerrar el mes, aprobar la nómina y el asiento", 5).filter((t) => t.parte === "contabilidad").map((t) => t.id));
prueba("un estudiante no puede bajar el PDF contable", (await documentoManual("contabilidad", { rol: "estudiante" })) ? ["se generó"] : []);

console.log(fallos ? `\n${fallos} con fallos` : `\nManual en orden: ${TAREAS_MANUAL.length} tareas`);
process.exit(fallos ? 1 : 0);
