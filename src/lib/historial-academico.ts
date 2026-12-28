import { leerEtiquetaPeriodo, rondasDelRegimen } from "@/lib/gradua";
import { NOTA_APROBADA } from "@/lib/notas";

/**
 * Historial académico de UN estudiante: todas las materias que cursó, período por
 * período, de la carrera y de Global Effect 360 juntas.
 *
 * Es una función pura sobre lo que ya leen `recordNativoDelEstudiante`,
 * `notasDelEstudiante` e `historial360DelEstudiante`: el portal del estudiante y el
 * expediente ya traen esas tres lecturas, así que el historial unido no cuesta
 * ninguna consulta más ni puede contar distinto que el récord.
 *
 * La clave de un período es su etiqueta «2026-III» y no `periodo.id`: la carrera
 * guarda año + ronda (`resultado_materia`) o el texto del cuatrimestre
 * (`historial_calificacion`), sin fila en `periodo` para los años viejos. Esa
 * etiqueta es la misma convención que `periodo.nombre`, así que 360 y universidad
 * caen en el mismo grupo.
 */

export type OrigenHistorial = "universidad" | "g360";

export type MateriaDelHistorial = {
  id: string;
  origen: OrigenHistorial;
  codigo: string | null;
  nombre: string;
  creditos: number | null;
  /** Nota sobre 100; `null` si solo hay letra (el gradua no trae número) o aún no hay nota. */
  nota: number | null;
  letra: string | null;
  /** aprobada, reprobada, retirada, cursando, prematriculada o pendiente (status-map). */
  estado: string;
};

export type PeriodoDelHistorial = {
  clave: string;
  /** Índice del período en la carrera (solo con récord nativo). */
  indice: number | null;
  materias: MateriaDelHistorial[];
};

type EntradaRecord = {
  periodos: readonly {
    periodo: string;
    indice: number | null;
    intentos: readonly { id: string; codigo: string; nombre: string; creditos: number; letra: string; nota: number | null; estado: string }[];
  }[];
} | null;

type EntradaLegado = readonly { id: string; materia: string; periodo: string; nota: number; letra: string }[];

type Entrada360 = {
  periodos: readonly { nombre: string; materias: readonly { id: string; materia: string; estado: string; nota: number | null }[] }[];
};

/**
 * Orden de las etiquetas: la más reciente primero. Las que no siguen la forma
 * «AAAA-I» (períodos de 360 con otro nombre) van al final, por nombre.
 */
export function compararPeriodos(a: string, b: string): number {
  const pa = leerEtiquetaPeriodo(a);
  const pb = leerEtiquetaPeriodo(b);

  if (pa && pb) return pb.anio - pa.anio || pb.ronda - pa.ronda;
  if (pa) return -1;
  if (pb) return 1;

  return b.localeCompare(a);
}

export function unirHistorial({
  record,
  legado,
  historial360,
}: {
  record: EntradaRecord;
  legado: EntradaLegado;
  historial360: Entrada360;
}): PeriodoDelHistorial[] {
  const grupos = new Map<string, PeriodoDelHistorial>();
  const grupo = (clave: string) => {
    let g = grupos.get(clave);

    if (!g) {
      g = { clave, indice: null, materias: [] };
      grupos.set(clave, g);
    }

    return g;
  };

  // El récord nativo manda; el historial anterior solo se usa si no hay nativo,
  // igual que la pestaña académica: mezclar los dos contaría dos veces la misma materia.
  if (record) {
    for (const p of record.periodos) {
      const g = grupo(p.periodo);

      g.indice = p.indice;
      for (const i of p.intentos) {
        g.materias.push({ id: i.id, origen: "universidad", codigo: i.codigo, nombre: i.nombre, creditos: i.creditos, nota: i.nota, letra: i.letra, estado: i.estado });
      }
    }
  } else {
    for (const n of legado) {
      grupo(n.periodo).materias.push({
        id: n.id,
        origen: "universidad",
        codigo: null,
        nombre: n.materia,
        creditos: null,
        nota: n.nota,
        letra: n.letra,
        estado: n.nota >= NOTA_APROBADA ? "aprobada" : "reprobada",
      });
    }
  }

  for (const p of historial360.periodos) {
    for (const m of p.materias) {
      // Una nota de 360 mientras se cursa es provisional: en el historial solo cuenta la decidida.
      const decidida = m.estado === "aprobada" || m.estado === "reprobada";

      grupo(p.nombre).materias.push({ id: m.id, origen: "g360", codigo: null, nombre: m.materia, creditos: null, nota: decidida ? m.nota : null, letra: null, estado: m.estado });
    }
  }

  return [...grupos.values()].sort((a, b) => compararPeriodos(a.clave, b.clave));
}

/**
 * Cuatrimestre de un día `YYYY-MM-DD` (ene–abr → I, may–ago → II, sep–dic → III), o
 * trimestre si la universidad va por trimestres. Es una sugerencia: la persona elige otro si no es ese.
 * Recibe el día ya calculado en RD (`diaEnRD()`): con `new Date()` en un servidor
 * en UTC, la noche del 31 de agosto ya sería el tercer cuatrimestre.
 */
export function periodoDeDia(dia: string, regimen?: string | null): { anio: number; ronda: number } {
  const mes = Number(dia.slice(5, 7));

  return { anio: Number(dia.slice(0, 4)), ronda: Math.ceil(mes / (12 / rondasDelRegimen(regimen))) };
}

const promedioDe = (materias: readonly MateriaDelHistorial[]) => {
  const conNota = materias.filter((m) => m.nota !== null);

  return conNota.length === 0 ? null : conNota.reduce((s, m) => s + (m.nota ?? 0), 0) / conNota.length;
};

/**
 * Cifras de un período (o de todo el historial). El promedio va POR PROGRAMA: 360
 * tiene su propio promedio y no se mezcla con la carrera (ver `historial-360.ts`).
 */
export function resumenDePeriodo(materias: readonly MateriaDelHistorial[]) {
  return {
    materias: materias.length,
    aprobadas: materias.filter((m) => m.estado === "aprobada").length,
    promedioCarrera: promedioDe(materias.filter((m) => m.origen === "universidad")),
    promedio360: promedioDe(materias.filter((m) => m.origen === "g360")),
  };
}
