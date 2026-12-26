import { consultar } from "@/lib/db";
import type { Sancion } from "@/lib/sanciones";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";

const SELECCION = `
  SELECT s.id, s.estudiante_id, e.nombre AS estudiante, s.motivo, s.nota, s.creada_en::text AS creada_en, u.nombre AS creada_por,
         s.enterado_en::text AS enterado_en, s.anulada_en::text AS anulada_en, s.anulada_motivo, e.usuario_id IS NOT NULL AS con_cuenta
    FROM sancion s
    JOIN estudiante e ON e.id = s.estudiante_id
    LEFT JOIN usuario u ON u.id = s.creada_por`;

/** Todas, de la más reciente a la más antigua (Estudiantes › Sanciones). */
export async function todasLasSanciones(): Promise<Sancion[]> {
  return consultar<Sancion>(`${SELECCION} ORDER BY s.creada_en DESC LIMIT 1000`);
}

export async function sancionesDelEstudiante(estudianteId: string | null): Promise<Sancion[]> {
  if (!estudianteId) return [];

  return consultar<Sancion>(`${SELECCION} WHERE s.estudiante_id = $1 ORDER BY s.creada_en DESC`, [estudianteId]);
}

/** Las que el estudiante todavía no ha marcado como leídas (su Inicio se lo recuerda). */
export async function sancionesSinLeer(estudianteId: string): Promise<{ id: string; motivo: string }[]> {
  return consultar(`SELECT id, motivo FROM sancion WHERE estudiante_id = $1 AND enterado_en IS NULL AND anulada_en IS NULL ORDER BY creada_en DESC`, [estudianteId]);
}

/** Becados a los que se les puede poner una sanción: los que están dentro del programa. */
export async function becadosParaSancionar(): Promise<{ id: string; nombre: string; con_cuenta: boolean }[]> {
  return consultar(
    `SELECT id, ${nombreDistinguible("estudiante")} AS nombre, usuario_id IS NOT NULL AS con_cuenta FROM estudiante
      WHERE tipo = 'becado' AND estado IN ('activo', 'suspendido', 'standby_tecnico') ORDER BY estudiante.nombre`,
  );
}
