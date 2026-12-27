import { consultar, consultarUna } from "@/lib/db";
import type { EstadoCarta } from "@/lib/correos-patrocinador";
import { verMontos } from "@/server/patrocinadores/montos";

/**
 * Un patrocinador y los estudiantes a los que patrocina: el eslabón que unía la
 * lista de patrocinadores, las becas y los expedientes y que no existía. Una
 * persona puede tener varios becados, de ahí que sea una lista.
 */

export type PatrocinadorDetalle = {
  id: string;
  nombre: string;
  tipo: string;
  email: string | null;
  telefono: string | null;
  pais: string | null;
  idioma: "es" | "en";
  estado: string;
  /** NULL si quien mira no ve montos (`verMontos`), aquí y en cada becado. */
  monto_mensual: number | null;
  notas: string | null;
};

export async function patrocinadorPorId(id: string): Promise<PatrocinadorDetalle | null> {
  return consultarUna<PatrocinadorDetalle>(
    `SELECT id, nombre, tipo::text AS tipo, email::text AS email, telefono, pais, idioma, estado,
            CASE WHEN $2::boolean THEN coalesce(monto_mensual, 0)::float8 END AS monto_mensual, notas
       FROM patrocinador WHERE id = $1`,
    [id, await verMontos()],
  );
}

export type BecadoDePatrocinador = {
  estudiante_id: string;
  nombre: string;
  estado_estudiante: string;
  programa: string | null;
  universidad: string | null;
  grupo: number | null;
  foto_url: string | null;
  monto: number | null;
  desde: string;
  hasta: string | null;
  activa: boolean;
  /** Carta de este mes, derivada de `correo_patrocinador`. */
  carta: EstadoCarta;
};

/** Becados del patrocinador, los vigentes primero. `mes` es `YYYY-MM`. */
export async function becadosDelPatrocinador(patrocinadorId: string, mes: string): Promise<BecadoDePatrocinador[]> {
  return consultar<BecadoDePatrocinador>(
    `SELECT e.id AS estudiante_id, e.nombre, e.estado::text AS estado_estudiante, coalesce((SELECT ca.nombre FROM carrera ca WHERE ca.id = e.carrera_id), e.programa) AS programa, e.universidad,
            e.grupo::int AS grupo, e.foto_url,
            CASE WHEN $3::boolean THEN a.monto::float8 END AS monto, a.fecha_inicio::text AS desde, a.fecha_fin::text AS hasta,
            (a.estado = 'activo') AS activa,
            CASE WHEN a.estado <> 'activo' THEN 'no_aplica'
                 WHEN c.ok THEN 'cumplio' WHEN c.rev THEN 'en_revision' WHEN c.tarde THEN 'tardia'
                 ELSE 'no_envio' END AS carta
       FROM asignacion_beca a
       JOIN estudiante e ON e.id = a.estudiante_id
       LEFT JOIN LATERAL (
              SELECT bool_or(estado = 'reenviado' AND a_tiempo)                    AS ok,
                     bool_or(estado = 'retenido'  AND a_tiempo)                    AS rev,
                     bool_or(estado IN ('reenviado', 'retenido') AND NOT a_tiempo) AS tarde
                FROM correo_patrocinador
               WHERE estudiante_id = e.id AND mes = $2) c ON TRUE
      WHERE a.patrocinador_id = $1
      ORDER BY (a.estado = 'activo') DESC, e.nombre`,
    [patrocinadorId, mes, await verMontos()],
  );
}
