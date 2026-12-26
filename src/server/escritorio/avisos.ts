import { consultar } from "@/lib/db";

/**
 * Lo que la app de escritorio enseña como notificación del sistema. Una app Electron no tiene el servicio push de los
 * navegadores, así que pregunta ella. No lleva marca de «entregado»: la app recuerda cuáles enseñó, y así dos equipos de la
 * misma persona reciben los dos. Un día atrás basta: lo más viejo ya no es noticia y sigue en la campana.
 */
export type AvisosEscritorio = { sinLeer: number; avisos: { id: string; titulo: string; mensaje: string; enlace: string | null }[] };

export async function avisosEscritorio(usuarioId: string): Promise<AvisosEscritorio> {
  const filas = await consultar<{ id: string; titulo: string; mensaje: string; enlace: string | null; reciente: boolean; sin_leer: number }>(
    `SELECT id, titulo, mensaje, enlace, created_at > now() - interval '1 day' AS reciente, count(*) OVER ()::int AS sin_leer
       FROM notificacion
      WHERE usuario_id = $1 AND NOT leida
      ORDER BY created_at DESC
      LIMIT 30`,
    [usuarioId],
  );

  return {
    sinLeer: filas[0]?.sin_leer ?? 0,
    avisos: filas.filter((f) => f.reciente).map(({ id, titulo, mensaje, enlace }) => ({ id, titulo, mensaje, enlace })),
  };
}
