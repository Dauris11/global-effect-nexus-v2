import type { PoolClient } from "pg";

import { definicionDe, validarParametro } from "@/lib/parametros";
import { avisar } from "@/server/compartidos/avisar";

/**
 * La nota final de una clase de 360 ya cerrada (28 dic 2026). La pone su docente. Otra persona la cambia solo con un motivo, y el
 * docente se entera. Aquí la regla; la usan las dos puertas: la lista de la clase y el expediente del estudiante.
 */
export type NotaPrevia = { id: string; estado: string; nota: number | null; ronda: number; docente: string | null; clase: string; estudiante: string };

const SQL = `SELECT i.id, i.estado, i.nota::float8 AS nota, i.ronda, m.docente_id AS docente, m.nombre AS clase, e.nombre AS estudiante
  FROM inscripcion_360 i JOIN materia_360 m ON m.id = i.materia_id JOIN estudiante e ON e.id = i.estudiante_id`;

/** Bloquea la fila: dos personas cambiando la misma nota esperan turno. */
export async function leerNota(cliente: PoolClient, por: { id: string } | { estudianteId: string; materiaId: string; periodoId: string }): Promise<NotaPrevia | null> {
  const { rows } =
    "id" in por
      ? await cliente.query<NotaPrevia>(`${SQL} WHERE i.id = $1 FOR UPDATE OF i`, [por.id])
      : await cliente.query<NotaPrevia>(`${SQL} WHERE i.estudiante_id = $1 AND i.materia_id = $2 AND i.periodo_id = $3 FOR UPDATE OF i`, [por.estudianteId, por.materiaId, por.periodoId]);

  return rows[0] ?? null;
}

const estaCerrada = (estado: string) => estado === "aprobada" || estado === "reprobada";

/** `true` si se cambia una nota cerrada por otra persona que no es su docente: hace falta el motivo y se avisa. */
export const cambiaNotaAjena = (previa: NotaPrevia | null, nuevo: { estado: string; nota: number | null }, usuarioId: string): boolean =>
  previa !== null && estaCerrada(previa.estado) && previa.docente !== usuarioId && (previa.estado !== nuevo.estado || previa.nota !== nuevo.nota);

/** Aprobar por debajo del mínimo es del docente, que conoce el porqué; desde fuera de la clase sería un error al escribir. */
export async function apruebaBajoElMinimo(cliente: PoolClient, nuevo: { estado: string; nota: number | null }): Promise<boolean> {
  if (nuevo.estado !== "aprobada" || nuevo.nota === null) return false;
  const def = definicionDe("becas.nota_minima_360")!;
  const { rows } = await cliente.query<{ valor: string }>(`SELECT valor FROM parametro_institucional WHERE clave = $1`, [def.clave]);
  const minimo = validarParametro(def, rows[0]?.valor ?? String(def.defecto));

  return minimo.ok && nuevo.nota < Number(minimo.valor);
}

export const avisarCambioDeNota = (previa: NotaPrevia, motivo: string, porId: string) =>
  avisar([previa.docente], {
    clave: "nota360Cambiada",
    valores: { estudiante: previa.estudiante, clase: previa.clase, motivo },
    tipo: "calificacion",
    enlace: "/portal/profesor/clases",
    excepto: porId,
  });
