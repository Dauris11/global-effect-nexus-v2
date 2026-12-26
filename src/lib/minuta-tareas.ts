/**
 * La sección «Tareas» de una minuta, en los dos sentidos: cómo se escribe y cómo se lee. Va por reglas y no por modelo:
 * lo que cuenta es la minuta que alguien guardó (pudo corregir a Elly o escribirla entera a mano) y tiene que servir sin IA.
 *
 *   Tareas
 *   - Comprar las sillas (responsable: Ana Pérez; fecha: 15/01/2027)
 */
export type LineaTarea = {
  /** El texto normalizado: con esto y la reunión se sabe si la tarea ya se creó. */
  clave: string;
  que: string;
  quien: string | null;
  /** `YYYY-MM-DD`, solo si es una fecha de verdad. */
  fecha: string | null;
};

export const MAXIMO_TAREAS_MINUTA = 20;
const TITULOS = new Set(["tareas", "tasks", "compromisos", "tareas y compromisos"]);

export const llano = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const enLinea = (s: string) => s.replace(/\s+/g, " ").trim();

/** Acepta `15/01/2027` y `2027-01-15`; lo que no existe en el calendario (30/02) no es una fecha. */
export function fechaDeMinuta(s: string): string | null {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s.trim());
  const iso = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T12:00:00Z`);

  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

export function escribirTarea(t: { que: string; quien?: string; fecha?: string }, idioma: "es" | "en"): string {
  const iso = fechaDeMinuta(t.fecha ?? "");
  const fecha = iso ? iso.split("-").reverse().join("/") : enLinea(t.fecha ?? "");
  const quien = enLinea(t.quien ?? "");
  const datos = [quien && `${idioma === "en" ? "owner" : "responsable"}: ${quien}`, fecha && `${idioma === "en" ? "due" : "fecha"}: ${fecha}`].filter(Boolean);

  return `${enLinea(t.que)}${datos.length > 0 ? ` (${datos.join("; ")})` : ""}`;
}

export function tareasDeMinuta(minuta: string | null): LineaTarea[] {
  const lineas: LineaTarea[] = [];
  let dentro = false;

  for (const cruda of (minuta ?? "").split("\n")) {
    const linea = enLinea(cruda);
    if (!linea) continue;
    const punto = /^(?:[-*•]|\d{1,2}[.)])\s+(.+)$/.exec(linea);

    if (!punto) {
      dentro = TITULOS.has(llano(linea));
      continue;
    }
    if (!dentro) continue;

    const datos = /\(([^()]*(?:responsable|fecha|owner|due)\s*:[^()]*)\)\s*\.?$/i.exec(punto[1]);
    const dato = (nombres: string) => datos && (new RegExp(`(?:^|;)\\s*(?:${nombres})\\s*:\\s*([^;]+)`, "i").exec(datos[1])?.[1].trim() ?? null);
    const que = datos ? punto[1].slice(0, datos.index).trim() : punto[1];
    const clave = llano(que).slice(0, 200);

    if (!clave || lineas.some((l) => l.clave === clave)) continue;
    lineas.push({ clave, que: que.slice(0, 600), quien: dato("responsable|owner") || null, fecha: fechaDeMinuta(dato("fecha|due") ?? "") });
  }

  return lineas.slice(0, MAXIMO_TAREAS_MINUTA);
}

/** «Ana» vale si en la reunión hay una sola Ana. Entre dos, elegir sería adivinar: lo decide quien dirige. */
export function personaDeLinea<P extends { nombre: string }>(quien: string | null, personas: readonly P[]): P | null {
  const partes = llano(quien ?? "").split(" ").filter(Boolean);
  if (partes.length === 0) return null;
  const exactas = personas.filter((p) => llano(p.nombre) === partes.join(" "));
  const posibles = exactas.length > 0 ? exactas : personas.filter((p) => partes.every((x) => llano(p.nombre).split(" ").includes(x)));

  return posibles.length === 1 ? posibles[0] : null;
}
