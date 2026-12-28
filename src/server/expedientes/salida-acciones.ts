"use server";

import { requerirPermiso } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import type { ClaveParametro } from "@/lib/parametros";
import { parametros } from "@/server/parametros/consultas";

export type AlSalir = { patrocinador: string | null; clases: number; /** El patrocinio no se cierra solo: lo decide el dueño. */ decide: boolean };

/** Lo que perdería el estudiante si sale: lo enseña la pantalla antes de guardar. Sin el monto del patrocinio. */
export async function loQuePierdeAlSalir(estudianteId: string, nuevo: string): Promise<AlSalir | null> {
  await requerirPermiso("expedientes.escribir");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(estudianteId)) return null;

  const reglas = await parametros();
  const fila = await consultarUna<Omit<AlSalir, "decide">>(
    `SELECT (SELECT string_agg(p.nombre, ', ') FROM asignacion_beca a JOIN patrocinador p ON p.id = a.patrocinador_id
              WHERE a.estudiante_id = $1 AND a.estado = 'activo') AS patrocinador,
            ((SELECT count(*) FROM inscripcion_360 WHERE estudiante_id = $1 AND estado IN ('prematriculada', 'cursando'))
             + (SELECT count(*) FROM inscripcion WHERE estudiante_id = $1 AND estado = 'activa'))::int AS clases`,
    [estudianteId],
  );

  return fila && { ...fila, decide: reglas[`patrocinio.${nuevo}` as ClaveParametro] === "decidir" };
}
