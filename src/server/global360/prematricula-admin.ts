import { consultar } from "@/lib/db";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";
import { sqlEligioTanda, sqlFaltaElegirTanda } from "@/server/global360/minimo";

export type EleccionEstudiante = {
  id: string;
  nombre: string;
  /** Ya tiene clase de Global Effect 360 en la tanda de la ventana. */
  eligio: boolean;
  /** Se le puede avisar: tiene cuenta de acceso. */
  puedeAvisarse: boolean;
};

/**
 * Los estudiantes activos y si ya eligieron su clase de 360 en la tanda de la ventana: es lo que decide el progreso
 * «9 de 13 eligieron» y a quién se le puede recordar. Las materias de la universidad no cuentan, y quien ya aprobó todo
 * el programa no sale: no tiene nada que elegir.
 */
export async function eleccionesDeLaVentana({ periodo_id, ronda }: { periodo_id: string; ronda: 1 | 2 }): Promise<EleccionEstudiante[]> {
  return consultar<EleccionEstudiante>(
    `SELECT e.id, ${nombreDistinguible("e")} AS nombre,
            ${sqlEligioTanda("e.id", "$1::uuid", "$2::int")} AS eligio,
            (e.usuario_id IS NOT NULL) AS "puedeAvisarse"
       FROM estudiante e
      WHERE e.estado = 'activo'
        AND (${sqlEligioTanda("e.id", "$1::uuid", "$2::int")} OR ${sqlFaltaElegirTanda("e.id", "$1::uuid", "$2::int")})
      ORDER BY eligio, e.nombre`,
    [periodo_id, ronda],
  );
}
