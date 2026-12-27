import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { dudasDeForma, planoDeLeido, type Plano } from "@/lib/expediente-papel";
import { leerDocumentoGuardado } from "@/lib/supabase/almacen";
import { leerCarpetaEnPapel, type LecturaCarpeta } from "@/server/ia/ocr-expediente";

import { LECTURA_ABANDONADA, type MotivoLectura } from "./borradores";

export type ResultadoLectura = "leido" | "sin_leer" | "ocupado";

/**
 * Lee UN expediente de la cola. Se reclama con un UPDATE para que dos pestañas no lo lean (ni lo paguen) dos veces, y
 * termine como termine queda `por_revisar`: si la IA falló, se completa a mano con el original al lado.
 *
 * `releer`: la persona lo pide sobre uno ya leído. La lectura nunca pisa lo que ya está escrito; solo llena lo vacío.
 */
export async function leerBorrador(
  id: string,
  usuarioId: string,
  releer = false,
  leer: (archivos: File[], usuarioId: string) => Promise<LecturaCarpeta> = leerCarpetaEnPapel,
): Promise<ResultadoLectura> {
  const reclamo = await consultarUna<{ desde: string }>(
    `UPDATE expediente_borrador SET estado = 'leyendo', leyendo_desde = clock_timestamp()
      WHERE id = $1 AND (estado = 'por_leer' OR (estado = 'leyendo' AND leyendo_desde < now() - ${LECTURA_ABANDONADA}) OR ($2 AND estado = 'por_revisar'))
      RETURNING leyendo_desde::text AS desde`,
    [id, releer],
  );

  if (!reclamo) return "ocupado";

  const r = await leerPaginas(id, usuarioId, leer).catch((error): LecturaCarpeta => {
    console.error("[expedientes] no se pudo leer el expediente en papel", error);

    return { estado: "error" };
  });
  const motivo: MotivoLectura | null = r.estado === "ok" ? (r.sinLeer > 0 ? "parcial" : null) : r.estado;

  return enTransaccion(async (cliente) => {
    // La marca de tiempo es de ESTE intento: si tardó tanto que otro lo retomó, el resultado viejo no se guarda.
    const { rows } = await cliente.query(
      `SELECT valores, dudosos FROM expediente_borrador WHERE id = $1 AND estado = 'leyendo' AND leyendo_desde = $2::timestamptz FOR UPDATE`,
      [id, reclamo.desde],
    );

    if (!rows[0]) return "ocupado";
    const previos = rows[0].valores as Plano;
    const leidos = r.estado === "ok" ? planoDeLeido(r.leido) : {};
    const valores: Plano = { ...leidos, ...previos };
    const nuevas = r.estado === "ok" ? [...(r.leido.dudosos ?? []), ...dudasDeForma(valores)].filter((c) => !previos[c]) : [];

    await cliente.query(
      `UPDATE expediente_borrador
          SET estado = 'por_revisar', leyendo_desde = NULL, motivo = $2, valores = $3, dudosos = $4, confianza = coalesce($5, confianza), version = version + 1
        WHERE id = $1`,
      [id, motivo, JSON.stringify(valores), [...new Set([...(rows[0].dudosos as string[]), ...nuevas])], r.estado === "ok" ? r.leido.confianza : null],
    );

    return r.estado === "ok" ? "leido" : "sin_leer";
  });
}

async function leerPaginas(id: string, usuarioId: string, leer: (archivos: File[], usuarioId: string) => Promise<LecturaCarpeta>): Promise<LecturaCarpeta> {
  const paginas = await consultar<{ ruta: string; nombre: string; mime: string }>(
    `SELECT ruta, nombre, mime FROM expediente_original WHERE borrador_id = $1 ORDER BY orden`,
    [id],
  );
  const archivos = await Promise.all(
    paginas.map(async (p) => {
      const blob = await leerDocumentoGuardado(p.ruta);

      return blob && new File([blob], p.nombre, { type: p.mime });
    }),
  );
  const presentes = archivos.filter((a) => a !== null);

  if (presentes.length === 0) return { estado: "error" };
  const r = await leer(presentes, usuarioId);

  return r.estado === "ok" ? { ...r, sinLeer: r.sinLeer + (archivos.length - presentes.length) } : r;
}
