import { consultar, consultarUna } from "@/lib/db";
import { soloDigitos, type Plano } from "@/lib/expediente-papel";
import { enlaceDeDocumento } from "@/lib/supabase/almacen";

import type { ClienteSql } from "./cuenta-estudiante";

/**
 * Expedientes en papel a medio pasar (0244): consultas y lo que comparten las acciones. Un borrador no es un estudiante
 * hasta que alguien lo confirma. Quien llama ya comprobó `expedientes.leer` o `expedientes.escribir`.
 */

export type EstadoBorrador = "por_leer" | "leyendo" | "por_revisar" | "confirmado" | "descartado";
export type MotivoLectura = "sin_clave" | "ilegible" | "parcial" | "error";

/** Una lectura dura como mucho lo que la ruta (5 min): pasado esto, el servidor murió a mitad y se puede retomar. */
export const LECTURA_ABANDONADA = "interval '6 minutes'";

export type FilaBorrador = {
  id: string;
  nombre: string | null;
  archivo: string | null;
  paginas: number;
  grupo: number | null;
  situacion: string;
  estado: EstadoBorrador;
  motivo: MotivoLectura | null;
  dudosos: number;
  por: string | null;
};

export type FiltroBorradores = { grupo?: number };

/** La cola: primero lo que espera a una persona. Los cerrados no salen; ya son expedientes. */
export async function borradoresAbiertos({ grupo }: FiltroBorradores = {}): Promise<FilaBorrador[]> {
  return consultar<FilaBorrador>(
    `SELECT b.id, b.valores ->> 'nombre' AS nombre, o.archivo, coalesce(o.n, 0)::int AS paginas, b.grupo, b.situacion::text AS situacion,
            CASE WHEN b.estado = 'leyendo' AND b.leyendo_desde < now() - ${LECTURA_ABANDONADA} THEN 'por_leer' ELSE b.estado END AS estado,
            b.motivo, cardinality(b.dudosos)::int AS dudosos, u.nombre AS por
       FROM expediente_borrador b
       LEFT JOIN usuario u ON u.id = b.creado_por
       LEFT JOIN LATERAL (SELECT count(*) AS n, (array_agg(nombre ORDER BY orden))[1] AS archivo
                            FROM expediente_original WHERE borrador_id = b.id) o ON true
      WHERE b.estado IN ('por_leer', 'leyendo', 'por_revisar') AND ($1::int IS NULL OR b.grupo = $1)
      ORDER BY (b.estado = 'por_revisar') DESC, b.creado_en
      LIMIT 300`,
    [grupo ?? null],
  );
}

export type AvanceGrupo = {
  grupo: number | null;
  /** Cuántos dice la Fundación que son; `null` si nadie lo ha puesto. */
  total: number | null;
  enPortal: number;
  delPapel: number;
  /** Ya entran al portal con su cuenta. */
  conCuenta: number;
  /** Se registraron con el enlace del grupo y esperan que se les apruebe. */
  porAprobar: number;
  porRevisar: number;
  porLeer: number;
  /** `null` sin total: no se inventa cuántos faltan. */
  faltan: number | null;
};

export async function avancePorGrupo(): Promise<AvanceGrupo[]> {
  const filas = await consultar<Omit<AvanceGrupo, "faltan">>(
    `WITH est AS (
       SELECT e.grupo, count(*)::int AS en_portal, count(e.usuario_id)::int AS con_cuenta,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM expediente_original o WHERE o.estudiante_id = e.id))::int AS del_papel
         FROM estudiante e WHERE e.tipo = 'becado' GROUP BY e.grupo
     ), bor AS (
       SELECT grupo, count(*) FILTER (WHERE estado = 'por_revisar')::int AS por_revisar,
              count(*) FILTER (WHERE estado IN ('por_leer', 'leyendo'))::int AS por_leer
         FROM expediente_borrador WHERE estado IN ('por_leer', 'leyendo', 'por_revisar') GROUP BY grupo
     ), sol AS (
       SELECT grupo, count(*)::int AS n FROM registro_solicitud WHERE estado = 'pendiente' GROUP BY grupo
     ), g AS (SELECT grupo FROM est UNION SELECT grupo FROM bor UNION SELECT grupo FROM sol UNION SELECT grupo FROM grupo_becados)
     SELECT g.grupo, gb.total, coalesce(est.en_portal, 0) AS "enPortal", coalesce(est.del_papel, 0) AS "delPapel",
            coalesce(est.con_cuenta, 0) AS "conCuenta", coalesce(sol.n, 0) AS "porAprobar",
            coalesce(bor.por_revisar, 0) AS "porRevisar", coalesce(bor.por_leer, 0) AS "porLeer"
       FROM g
       LEFT JOIN est ON est.grupo IS NOT DISTINCT FROM g.grupo
       LEFT JOIN bor ON bor.grupo IS NOT DISTINCT FROM g.grupo
       LEFT JOIN sol ON sol.grupo = g.grupo
       LEFT JOIN grupo_becados gb ON gb.grupo = g.grupo
      ORDER BY g.grupo DESC NULLS LAST`,
  );

  return filas.map((f) => ({ ...f, faltan: f.total === null ? null : Math.max(0, f.total - f.enPortal - f.porRevisar - f.porLeer) }));
}

export type Original = { id: string; nombre: string; mime: string; enlace: string | null };

export type BorradorParaRevisar = {
  id: string;
  grupo: number | null;
  situacion: string;
  estado: EstadoBorrador;
  motivo: MotivoLectura | null;
  valores: Plano;
  dudosos: string[];
  confianza: number | null;
  version: number;
  estudiante_id: string | null;
};

export async function borradorPorId(id: string): Promise<BorradorParaRevisar | null> {
  return consultarUna<BorradorParaRevisar>(
    `SELECT id, grupo, situacion::text AS situacion,
            CASE WHEN estado = 'leyendo' AND leyendo_desde < now() - ${LECTURA_ABANDONADA} THEN 'por_leer' ELSE estado END AS estado,
            motivo, valores, dudosos, confianza, version, estudiante_id
       FROM expediente_borrador WHERE id = $1`,
    [id],
  );
}

/** Las páginas, con enlace firmado de una hora: revisar un expediente largo lleva más que los diez minutos de siempre. */
export async function originalesDeBorrador(id: string): Promise<Original[]> {
  const filas = await consultar<{ id: string; nombre: string; mime: string; ruta: string }>(
    `SELECT id, nombre, mime, ruta FROM expediente_original WHERE borrador_id = $1 ORDER BY orden`,
    [id],
  );

  return Promise.all(filas.map(async ({ ruta, ...o }) => ({ ...o, enlace: await enlaceDeDocumento(ruta, 3600) })));
}

/** Los originales de un estudiante, sin enlace: se abre cada uno por su ruta, que deja constancia de quién lo vio. */
export async function originalesDeEstudiante(estudianteId: string): Promise<{ id: string; nombre: string }[]> {
  return consultar(`SELECT id, nombre FROM expediente_original WHERE estudiante_id = $1 ORDER BY creado_en, orden`, [estudianteId]);
}

export async function rutasDeOriginales(estudianteId: string): Promise<string[]> {
  return (await consultar<{ ruta: string }>(`SELECT ruta FROM expediente_original WHERE estudiante_id = $1`, [estudianteId])).map((f) => f.ruta);
}

export type Coincidencia = { id: string; nombre: string; cedula: string | null; matricula: string | null };
export type Coincidencias = {
  /** Ya está en el portal: no se crea otro, se completa el suyo. */
  mismaCedula: Coincidencia | null;
  /** Se llama igual o casi, con otra cédula o sin ella: puede ser otra persona o una cédula mal leída. */
  parecidos: Coincidencia[];
  /** Otro expediente en papel de la cola con la misma cédula: el mismo papel subido dos veces. */
  otroBorrador: string | null;
};

const pool: ClienteSql = { query: async (sql, v) => ({ rows: await consultar(sql, v), rowCount: null }) };

export async function buscarCoincidencias(plano: Plano, borradorId: string, cliente: ClienteSql = pool): Promise<Coincidencias> {
  const cedula = soloDigitos(plano.cedula);
  const nombre = plano.nombre ?? "";
  const vacias = { rows: [] as Record<string, unknown>[] };
  // De una en una: dentro de la transacción es una sola conexión.
  const misma = cedula.length >= 7
    ? await cliente.query(`SELECT id, nombre, cedula, matricula FROM estudiante WHERE regexp_replace(coalesce(cedula, ''), '\\D', '', 'g') = $1 LIMIT 1`, [cedula])
    : vacias;
  const parecidos = nombre
    ? await cliente.query(
        `SELECT id, nombre, cedula, matricula FROM estudiante
          WHERE similarity(lower(nombre), lower($1)) >= 0.7 AND id IS DISTINCT FROM $2::uuid
          ORDER BY similarity(lower(nombre), lower($1)) DESC LIMIT 5`,
        [nombre, misma.rows[0]?.id ?? null],
      )
    : vacias;
  const otro = cedula.length >= 7
    ? await cliente.query(
        `SELECT id FROM expediente_borrador
          WHERE id <> $2 AND estado = 'por_revisar' AND regexp_replace(coalesce(valores ->> 'cedula', ''), '\\D', '', 'g') = $1 LIMIT 1`,
        [cedula, borradorId],
      )
    : vacias;

  return {
    mismaCedula: (misma.rows[0] as Coincidencia | undefined) ?? null,
    parecidos: parecidos.rows as Coincidencia[],
    otroBorrador: (otro.rows[0]?.id as string | undefined) ?? null,
  };
}

/**
 * El borrador ya es (o completó) un expediente: sus originales pasan al estudiante y sus datos se borran, porque viven en
 * la ficha. `false` si otra persona lo cerró antes. Va en la transacción de quien guarda el expediente.
 */
export async function cerrarBorrador(cliente: ClienteSql, borradorId: string, estudianteId: string, usuarioId: string): Promise<boolean> {
  const { rows } = await cliente.query(
    `UPDATE expediente_borrador
        SET estado = 'confirmado', estudiante_id = $2, cerrado_por = $3, cerrado_en = now(), valores = '{}'::jsonb, dudosos = '{}', motivo = NULL
      WHERE id = $1 AND estado = 'por_revisar' RETURNING id`,
    [borradorId, estudianteId, usuarioId],
  );

  if (!rows[0]) return false;
  await cliente.query(`UPDATE expediente_original SET estudiante_id = $2 WHERE borrador_id = $1`, [borradorId, estudianteId]);

  return true;
}
