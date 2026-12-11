/**
 * Período de un reporte: día, semana, mes o año alrededor de una fecha. Vive en `lib/` porque
 * lo usan la página (servidor) y el filtro (cliente), y es aritmética pura de fechas
 * `YYYY-MM-DD` en UTC: «hoy» llega de fuera, de `claveDia()` (hora de La Vega).
 */
export const TIPOS_PERIODO = ["dia", "semana", "mes", "anio"] as const;

export type TipoPeriodo = (typeof TIPOS_PERIODO)[number];

export type Periodo = {
  tipo: TipoPeriodo;
  /** La fecha elegida; el período es el que la contiene. */
  ancla: string;
  /** Primer día incluido. */
  desde: string;
  /** Primer día que YA NO entra: en SQL, `fecha >= desde AND fecha < hasta`. */
  hasta: string;
  /** Cómo se agrupa la tendencia: por día dentro de semana o mes, por mes dentro del año. */
  agrupar: "dia" | "mes";
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const aDate = (f: string) => new Date(`${f}T00:00:00Z`);
const aTexto = (d: Date) => d.toISOString().slice(0, 10);

function sumarDias(f: string, n: number): string {
  const d = aDate(f);

  d.setUTCDate(d.getUTCDate() + n);

  return aTexto(d);
}

/** Lee `?periodo=&fecha=`; lo que no tenga forma se queda en el mes de hoy. */
export function leerPeriodo(parametros: { periodo?: string; fecha?: string }, hoy: string): Periodo {
  const tipo = (TIPOS_PERIODO as readonly string[]).includes(parametros.periodo ?? "") ? (parametros.periodo as TipoPeriodo) : "mes";
  const crudo = parametros.fecha ?? "";
  const ancla = FECHA.test(crudo) && aTexto(aDate(crudo)) === crudo ? crudo : hoy;
  const [anio, mes] = ancla.split("-").map(Number);

  if (tipo === "dia") return { tipo, ancla, desde: ancla, hasta: sumarDias(ancla, 1), agrupar: "dia" };

  if (tipo === "semana") {
    // Semana de lunes a domingo, como el calendario de la Fundación.
    const lunes = sumarDias(ancla, -((aDate(ancla).getUTCDay() + 6) % 7));

    return { tipo, ancla, desde: lunes, hasta: sumarDias(lunes, 7), agrupar: "dia" };
  }

  if (tipo === "anio") return { tipo, ancla, desde: `${anio}-01-01`, hasta: `${anio + 1}-01-01`, agrupar: "mes" };

  const siguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;

  return { tipo, ancla, desde: `${anio}-${String(mes).padStart(2, "0")}-01`, hasta: siguiente, agrupar: "dia" };
}

/** La misma longitud de período, hacia atrás o hacia adelante (flechas ‹ ›). */
export function moverPeriodo(p: Periodo, pasos: -1 | 1): string {
  if (p.tipo === "dia") return sumarDias(p.ancla, pasos);
  if (p.tipo === "semana") return sumarDias(p.ancla, 7 * pasos);

  const [anio, mes] = p.ancla.split("-").map(Number);

  if (p.tipo === "anio") return `${anio + pasos}-01-01`;

  const d = new Date(Date.UTC(anio, mes - 1 + pasos, 1));

  return aTexto(d);
}

/** Todas las claves de la tendencia (días `YYYY-MM-DD` o meses `YYYY-MM`), también las vacías. */
export function clavesDelPeriodo(p: Periodo): string[] {
  const claves: string[] = [];

  if (p.agrupar === "mes") {
    for (let m = 1; m <= 12; m++) claves.push(`${p.desde.slice(0, 4)}-${String(m).padStart(2, "0")}`);

    return claves;
  }

  for (let f = p.desde; f < p.hasta; f = sumarDias(f, 1)) claves.push(f);

  return claves;
}
