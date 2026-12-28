// El recorrido guiado frente al menú y los permisos reales: nada sin explicar, nada que la persona no pueda abrir, y un
// permiso nuevo trae solo lo suyo. No necesita base de datos.
// Uso: npx tsx scripts/probar-recorrido.ts
import { readFileSync } from "node:fs";

export {};

const { ACCIONES_POR_PANTALLA } = await import("../src/lib/recorrido-acciones");
const { avisoDe, clavesDe, MAXIMO_POR_PASO, pasosDe } = await import("../src/lib/recorrido");
const { MODULOS, modulosVisibles } = await import("../src/lib/nav-modulos");
const { accesoDeHref } = await import("../src/lib/nav");
const { esPermisoContable, esPermisoTecnico, permisosEfectivos, PERMISOS, PERMISOS_POR_ROL, ROLES } = await import("../src/lib/rbac");
type Usuario = Parameters<typeof pasosDe>[0];
type Permiso = (typeof PERMISOS)[number];

let fallos = 0;
const prueba = (nombre: string, malos: readonly unknown[]) => {
  console.log(`${malos.length === 0 ? "✓" : "✗"} ${nombre}${malos.length ? `\n    ${malos.join("\n    ")}` : ""}`);
  if (malos.length) fallos++;
};
const claves = (u: Usuario, vistas?: string[]) => clavesDe(pasosDe(u, { vistas: vistas && new Set(vistas) }));
const todas = Object.values(ACCIONES_POR_PANTALLA).flatMap((x) => Object.keys(x));
const permisosDe = (a: unknown): string[] => (a === "*" ? [] : typeof a === "string" ? [a] : (a as string[]));
const de = (clave: string) => permisosDe(Object.values(ACCIONES_POR_PANTALLA).flatMap((x) => Object.entries(x)).find(([k]) => k === clave)![1]);

// ── El catálogo ──
const pestanas = new Set(Object.values(MODULOS).flatMap((m) => m.pestanas.map((p) => p.href)));
prueba("toda pantalla del menú tiene acciones", [...pestanas].filter((h) => !ACCIONES_POR_PANTALLA[h]));
prueba("toda pantalla del catálogo existe", Object.keys(ACCIONES_POR_PANTALLA).filter((h) => h.startsWith("/") && !accesoDeHref(h)));
prueba("ninguna clave repetida", todas.filter((c, i) => todas.indexOf(c) !== i));
for (const idioma of ["es", "en"]) {
  const textos = JSON.parse(readFileSync(`messages/${idioma}.json`, "utf8")).recorrido.accion as Record<string, string>;

  prueba(`${idioma}: cada acción con su texto, y ninguno de sobra ni largo`, [...todas.filter((c) => !textos[c]), ...Object.keys(textos).filter((c) => !todas.includes(c)), ...Object.entries(textos).filter(([, x]) => x.length > 95).map(([c]) => c)]);
}

/** Permisos sin acción propia, con su porqué. */
const SIN_ACCION: Partial<Record<Permiso, string>> = {
  "contabilidad.auditar": "ninguna pantalla lo exige todavía",
  "finanzas.leer": "compatibilidad con el tablero viejo",
  "finanzas.escribir": "compatibilidad con el tablero viejo",
  "calificaciones.registrar": "calificar va con la docencia: la misma pantalla y la misma acción",
};
const cubiertos = new Set(Object.values(ACCIONES_POR_PANTALLA).flatMap((x) => Object.values(x).flatMap(permisosDe)));
prueba("todo permiso tiene su acción o su porqué", PERMISOS.filter((p) => !cubiertos.has(p) && !SIN_ACCION[p]));
prueba("ningún porqué de sobra", Object.keys(SIN_ACCION).filter((p) => cubiertos.has(p)));

// ── Cada rol ──
for (const rol of ROLES) {
  const u: Usuario = { rol };
  const suyos = new Set(permisosEfectivos(u));
  const modulos = modulosVisibles(rol, { acceso: accesoDeHref, puede: (p) => suyos.has(p) });
  const pasos = pasosDe(u);

  prueba(`${rol}: ${pasos.length} pasos, uno por módulo y en su orden`, [
    ...modulos.filter((m) => !pasos.some((p) => p.objetivo === m.href)).map((m) => m.id),
    ...pasos.filter((p) => p.objetivo?.startsWith("/") && !modulos.some((m) => m.href === p.objetivo)).map((p) => p.id),
  ]);
  prueba(`${rol}: ninguna acción sin su permiso`, claves(u).filter((c) => { const n = de(c); return n.length > 0 && !n.some((p) => suyos.has(p as Permiso)); }));
  prueba(`${rol}: termina en la cuenta y ningún paso pasa de lo legible`, [...(pasos.at(-1)?.objetivo === "cuenta" ? [] : ["no termina en la cuenta"]), ...pasos.filter((p) => clavesDe([p]).length > MAXIMO_POR_PASO).map((p) => p.id)]);
  prueba(`${rol}: visto todo, no queda nada`, claves(u, claves(u)));

  // Un permiso nuevo, a título personal: salen solo acciones que ese permiso abre, y nunca lo reservado a otro rol.
  for (const permiso of PERMISOS.filter((p) => !suyos.has(p))) {
    const con: Usuario = { rol, excepciones: [{ permiso, concedido: true }] };
    const nuevas = claves(con, claves(u));
    const vale = permisosEfectivos(con).includes(permiso);
    // Abrir la pantalla con el permiso nuevo destapa también lo que ya podía hacer en ella.
    const ajenas = nuevas.filter((c) => { const n = de(c); return n.length > 0 && !n.includes(permiso) && !n.some((p) => suyos.has(p as Permiso)); });

    // Escribir sin poder leer no abre la pantalla: no hay nada que enseñar.
    const abre = Object.entries(ACCIONES_POR_PANTALLA).some(([h, x]) => {
      const a = accesoDeHref(h);
      const entra = !h.startsWith("/") || (a?.universal ? rol !== "estudiante" : [a?.permiso, ...(a?.algunPermiso ?? [])].some((p) => p && (p === permiso || suyos.has(p))));

      return entra && Object.values(x).some((n) => permisosDe(n).includes(permiso));
    });

    if (ajenas.length || (!vale && nuevas.length) || (vale && abre && nuevas.length === 0 && !SIN_ACCION[permiso])) prueba(`${rol} + ${permiso}`, ajenas.length ? ajenas : nuevas.length ? nuevas : ["no aparece nada nuevo"]);
  }
}

// Lo que el rol trae y no se le enseña, con su porqué: un permiso nuevo en un rol sin sitio donde usarlo hace fallar.
const COORDINA = ["beca.beneficios", "calificaciones.registrar", "docencia.impartir", "habitudes.evidencias.auditar", "habitudes.evidencias.subir", "rendicion.enviar", "reuniones.clase_en_linea", "transporte.operar"];
const NO_SE_ENSENA: Partial<Record<(typeof ROLES)[number], readonly string[]>> = {
  // Son el trabajo de otros roles: lo pueden hacer, pero no es lo suyo ni está en su menú.
  owner: COORDINA,
  developer: COORDINA,
  admin: COORDINA,
  // Leer lo académico y las operaciones solo le sirve al docente y al estudiante dentro de sus propias pantallas.
  docente: ["academico.leer", "habitudes.evidencias.subir", "habitudes.recursos.subir", "habitudes.recursos.leer"],
  estudiante: ["academico.leer"],
  // Ni patrocinadores ni rendiciones están en el menú de Contabilidad: los usa desde sus propios módulos.
  contabilidad: ["patrocinadores.leer", "rendicion.enviar"],
  // Reportes no está en el menú de la dirección de Habitudes; su reporte es «Reportes de impacto».
  dir_habitudes: ["operaciones.leer", "reuniones.reportes"],
  // El chofer no hace trámites (decisión de la Fundación).
  chofer: ["rendicion.enviar"],
};
for (const rol of ROLES) {
  const vistas = new Set(claves({ rol }).flatMap(de));

  prueba(`${rol}: todo permiso de su rol se enseña o tiene su porqué`, permisosEfectivos({ rol }).filter((p) => !vistas.has(p) && !SIN_ACCION[p] && !NO_SE_ENSENA[rol]?.includes(p)));
}
prueba("contabilidad: su inventario, que solo está en el buscador, también sale", pasosDe({ rol: "contabilidad" }).some((p) => p.enlace === "/operaciones/inventario") ? [] : ["no sale"]);

// ── Casos que se rompen solos ──
const dev: Usuario = { rol: "developer" };
prueba("developer: nada contable, solo el mapa", [...claves(dev).filter((c) => de(c).some(esPermisoContable)), ...(claves(dev).includes("contaMapa") ? [] : ["falta el mapa"])]);
prueba("developer mirando como contable: nada contable", claves({ rol: "contabilidad", rolReal: "developer" }).filter((c) => de(c).some(esPermisoContable)));
prueba("owner: nada técnico", claves({ rol: "owner" }).filter((c) => { const n = de(c); return n.length > 0 && n.every(esPermisoTecnico); }));
const limitado = claves({ rol: "contabilidad", permisosRol: ["contabilidad.leer", "contabilidad.registrar"] });
prueba("contable limitado: ni aprueba ni cierra ni ve la nómina", ["cajasAprobar", "cierreMes", "nominaGenerar", "equipoContable"].filter((c) => limitado.includes(c)));
prueba("administración: Habitudes solo para ver", [
  ...["precalificar", "reclutar", "liceosGestionar"].filter((c) => claves({ rol: "admin" }).includes(c)),
  ...["precalificacionVer", "reclutamientoVer", "liceosVer", "profesoresHoy"].filter((c) => !claves({ rol: "admin" }).includes(c)).map((c) => `falta ${c}`),
]);
const externo = claves({ rol: "estudiante", permisosRol: PERMISOS_POR_ROL.estudiante.filter((p) => p !== "beca.beneficios") });
prueba("estudiante sin beca: ni comida ni transporte", ["miComida", "miTransporte", "miServicio"].filter((c) => externo.includes(c)));
prueba("prematrícula cerrada: no se enseña", clavesDe(pasosDe({ rol: "estudiante" }, { ocultas: new Set(["/portal/estudiante/prematricula"]) })).filter((c) => c === "prematricula"));
const conClases: Usuario = { rol: "habitudes", excepciones: [{ permiso: "docencia.impartir", concedido: true }] };
prueba("Habitudes que da clases: sus módulos salen en el menú y se enmarcan", ["/portal/profesor/clases", "/portal/profesor/por-calificar"].filter((h) => !pasosDe(conClases).some((p) => p.objetivo === h)));
const conInventario = pasosDe({ rol: "chofer", excepciones: [{ permiso: "inventario.leer", concedido: true }] }).find((p) => p.enlace === "/operaciones/inventario");
prueba("permiso personal fuera de su menú: se ofrece abrir la pantalla", conInventario && conInventario.objetivo === null && conInventario.etiqueta ? [] : ["no sale"]);
prueba("permiso quitado a título personal: desaparece", claves({ rol: "admin", excepciones: [{ permiso: "inventario.leer", concedido: false }] }).filter((c) => c === "inventarioVer"));

// ── Qué aviso toca ──
const casos: [string, Parameters<typeof avisoDe>, string | null][] = [
  ["cuenta nueva", [{}, 9, "2026-12-27"], "primera"],
  ["a medias", [{ vistas: ["x"] }, 4, "2026-12-27"], "seguir"],
  ["terminado y con permiso nuevo", [{ vistas: ["x"], fin: true }, 1, "2026-12-27"], "nuevo"],
  ["terminado", [{ vistas: ["x"], fin: true }, 0, "2026-12-27"], null],
  ["dijo «Ahora no» hoy", [{ aplazado: "2026-12-27" }, 9, "2026-12-27"], null],
  ["dijo «Ahora no» ayer", [{ aplazado: "2026-12-26" }, 9, "2026-12-27"], "primera"],
];
prueba("el aviso que toca en cada caso", casos.filter(([, a, espera]) => avisoDe(...a) !== espera).map(([n]) => n));

console.log(fallos ? `\n${fallos} con fallos` : `\nRecorrido en orden: ${todas.length} acciones`);
process.exit(fallos ? 1 : 0);
