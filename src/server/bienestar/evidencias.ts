import { consultar, consultarUna } from "@/lib/db";
import { enlaceDeDocumento, urlDePortada } from "@/lib/supabase/almacen";
import type { EstadoEvidencia, EvidenciaServicio, FechasDelMes } from "@/lib/servicio-mensual";

/**
 * Lecturas del servicio mensual que no son la planilla: las fechas que fija
 * administración para cada mes y las evidencias que suben los estudiantes.
 *
 * Las evidencias viven en el bucket PRIVADO `documentos`: cada lectura firma su
 * enlace aquí, en el servidor, con caducidad. El navegador nunca ve la ruta.
 */

type FilaEvidencia = Omit<EvidenciaServicio, "url"> & { archivo_ruta: string };

const COLUMNAS = `id, estudiante_id, mes, archivo_ruta, archivo_tipo, descripcion,
                  estado, motivo, creado_en::text AS creado_en, revisado_en::text AS revisado_en`;

async function firmar(filas: FilaEvidencia[]): Promise<EvidenciaServicio[]> {
  return Promise.all(
    filas.map(async ({ archivo_ruta, ...resto }) => ({
      ...resto,
      estado: resto.estado as EstadoEvidencia,
      url: await enlaceDeDocumento(archivo_ruta, 1800),
    })),
  );
}

/** El mes en curso según la BASE (hora de La Vega), no según el proceso. */
export async function mesEnCurso(): Promise<string> {
  const fila = await consultarUna<{ mes: string }>(
    `SELECT to_char((now() AT TIME ZONE 'America/Santo_Domingo')::date, 'YYYY-MM') AS mes`,
  );

  return fila?.mes ?? "";
}

/** Lo configurado para un mes, con la fecha de la reunión ya resuelta. Sin otra puesta, el servicio se entrega hasta fin de mes. */
export async function fechasDelMes(mes: string): Promise<FechasDelMes | null> {
  const fila = await consultarUna<Omit<FechasDelMes, "flyer"> & { flyer_ruta: string | null }>(
    `SELECT m.mes,
            public.fecha_reunion_mensual(m.mes)::text AS reunion_fecha,
            coalesce(f.sin_reunion, false) AS sin_reunion,
            reunion_descripcion AS descripcion, flyer_ruta, flyer_alt,
            to_char(reunion_hora, 'HH24:MI') AS reunion_hora,
            reunion_lugar,
            coalesce(servicio_limite, (to_date(m.mes, 'YYYY-MM') + interval '1 month - 1 day')::date)::text AS servicio_limite
       FROM (SELECT $1::text AS mes) m
       LEFT JOIN servicio_mensual_fecha f ON f.mes = m.mes`,
    [mes],
  );

  if (!fila) return null;
  const { flyer_ruta, ...fechas } = fila;

  return { ...fechas, flyer: urlDePortada(flyer_ruta) };
}

/** Las evidencias de un estudiante, la más reciente primero (seis meses bastan para su historia). */
export async function evidenciasDelEstudiante(estudianteId: string | null): Promise<EvidenciaServicio[]> {
  if (!estudianteId) return [];

  const filas = await consultar<FilaEvidencia>(
    `SELECT ${COLUMNAS}
       FROM evidencia_servicio
      WHERE estudiante_id = $1
      ORDER BY creado_en DESC
      LIMIT 12`,
    [estudianteId],
  );

  return firmar(filas);
}

/**
 * La ÚLTIMA evidencia de cada estudiante en el mes, para la planilla.
 *
 * Solo la última: si le rechazaron una y subió otra, la que importa para decidir
 * es la nueva; la historia completa la ve él en su portal.
 */
export async function evidenciasDelMes(mes: string): Promise<Record<string, EvidenciaServicio>> {
  const filas = await consultar<FilaEvidencia>(
    `SELECT DISTINCT ON (estudiante_id) ${COLUMNAS}
       FROM evidencia_servicio
      WHERE mes = $1
      ORDER BY estudiante_id, creado_en DESC`,
    [mes],
  );

  const firmadas = await firmar(filas);

  return Object.fromEntries(firmadas.map((e) => [e.estudiante_id, e]));
}
