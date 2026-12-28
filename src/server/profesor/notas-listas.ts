import { createHash } from "node:crypto";

import { consultarUna } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import { aprobada } from "@/lib/notas";
import { inscritosDeClase360, inscritosDeMateria } from "@/server/profesor/consultas";
import { sqlEntregaViva } from "@/server/profesor/entrega-viva";

export type NotasListas = {
  origen: "g360" | "universidad";
  clase: string;
  notas: { id: string; nombre: string; nota: number; decision: "aprobada" | "reprobada" }[];
  /** Sin nada entregado o calificado: esas las pone el docente. */
  sinNota: number;
  /** Cambia si cambia cualquier nota: lo aprobado es exactamente lo que se vio. */
  huella: string;
};

/**
 * Las notas finales que ya salen solas de lo calificado en una clase y un período. Vacío si el período no ha cerrado o
 * si queda una entrega sin corregir: el cálculo la ignoraría y la nota saldría mal.
 */
export async function notasListas(claseId: string, periodoId: string): Promise<NotasListas | null> {
  const c = await consultarUna<{ clase: string; es360: boolean; periodo: string; cerro: boolean; sin_corregir: number }>(
    `SELECT coalesce(m3.nombre, mu.nombre) AS clase, m3.id IS NOT NULL AS es360, p.nombre AS periodo, p.fecha_fin < $3::date AS cerro,
            (SELECT count(*)::int FROM entrega_estudiante d JOIN asignacion a ON a.id = d.asignacion_id
              WHERE (a.materia_360_id = $1 OR a.materia_id = $1) AND (a.periodo_id IS NULL OR a.periodo_id = p.id)
                AND d.estado IN ('entregado', 'tarde') AND ${sqlEntregaViva("d", "a")}) AS sin_corregir
       FROM periodo p LEFT JOIN materia_360 m3 ON m3.id = $1 LEFT JOIN materia mu ON mu.id = $1
      WHERE p.id = $2 AND (m3.id IS NOT NULL OR mu.id IS NOT NULL)`,
    [claseId, periodoId, diaEnRD()],
  );
  if (!c || !c.cerro || c.sin_corregir > 0) return null;

  const faltan = c.es360
    ? (await inscritosDeClase360(claseId)).filter((i) => i.periodo === c.periodo && i.estado === "cursando" && i.nota === null)
    : (await inscritosDeMateria(claseId)).filter((i) => i.periodo_id === periodoId && i.estado === "activa" && i.nota_final === null);
  const notas = faltan.flatMap((i) =>
    // Quien no entregó nada saldría con un 0: reprobar a alguien así lo decide el docente, no un promedio.
    i.notaPropuesta === null || i.entregadas === 0 ? [] : [{ id: i.id, nombre: i.nombre, nota: i.notaPropuesta, decision: aprobada(i.notaPropuesta) ? ("aprobada" as const) : ("reprobada" as const) }],
  );
  if (notas.length === 0) return null;

  const huella = createHash("sha256").update(notas.map((n) => `${n.id}:${n.nota}`).sort().join("|")).digest("hex").slice(0, 24);

  return { origen: c.es360 ? "g360" : "universidad", clase: c.clase, notas, sinNota: faltan.length - notas.length, huella };
}
