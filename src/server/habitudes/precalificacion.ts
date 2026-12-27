import type { PoolClient } from "pg";

import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { nombresParecidos } from "@/lib/gradua";
import type { EstadoPrecalificacion, MotivoPrecalificacion } from "@/lib/precalificacion";
import { fusionarGrados, type GradoLiceo } from "@/lib/record-liceo";
import { borrarDocumento, enlaceDeDocumento, leerDocumentoGuardado } from "@/lib/supabase/almacen";
import { escribirRecordConfirmado } from "@/server/record-liceo/guardar";
import { leerRecordDeArchivo, type LecturaRecord } from "@/server/record-liceo/lectura";

/**
 * Precalificación (0246): el récord del liceo, antes de la entrevista. Sin sesión: quien llama ya comprobó
 * `expedientes.postular` y pasa quién mira. Cada profesor ve solo lo suyo; el director de Habitudes, todo.
 */

export type QuienPrecalifica = { usuarioId: string; esDirector: boolean };

export type ArchivoRecord = { id: string; ruta: string; nombre: string; mime: string; tamano: number; leido: boolean };

export type Precalificacion = {
  id: string;
  profesor_id: string;
  profesor: string;
  liceo_id: string;
  liceo: string;
  visita_id: string | null;
  nombre: string | null;
  grado: string | null;
  seccion: string | null;
  estado: EstadoPrecalificacion;
  motivo: MotivoPrecalificacion | null;
  grados: GradoLiceo[];
  archivos: ArchivoRecord[];
  version: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Una lectura que lleva más que esto se quedó a medias: vuelve a la cola. */
const LECTURA_ABANDONADA = "interval '6 minutes'";

/** Pone `precalificacion p` y, en `$1` y `$2`, si dirige y quién es. */
const SQL_VISIBLE = `($1::boolean OR p.profesor_id = $2::uuid)`;

const SQL_PRECALIFICACION = `SELECT p.id, p.profesor_id, u.nombre AS profesor, p.liceo_id, l.nombre AS liceo, p.visita_id, p.nombre, p.grado, p.seccion,
            CASE WHEN p.estado = 'leyendo' AND p.leyendo_desde < now() - ${LECTURA_ABANDONADA} THEN 'por_leer' ELSE p.estado END AS estado,
            p.motivo, p.grados, p.archivos, p.version
       FROM precalificacion p
       JOIN usuario u ON u.id = p.profesor_id
       JOIN habitudes_liceo l ON l.id = p.liceo_id`;

/** Primero lo que espera a una persona. */
export async function listarPrecalificaciones(q: QuienPrecalifica): Promise<Precalificacion[]> {
  return consultar<Precalificacion>(
    `${SQL_PRECALIFICACION}
      WHERE ${SQL_VISIBLE}
      ORDER BY (p.estado = 'por_revisar') DESC, (p.estado = 'aprobado') DESC, l.nombre, p.nombre NULLS LAST, p.creado_en
      LIMIT 500`,
    [q.esDirector, q.usuarioId],
  );
}

export async function precalificacionPorId(q: QuienPrecalifica, id: string): Promise<Precalificacion | null> {
  if (!UUID.test(id)) return null;

  return consultarUna<Precalificacion>(`${SQL_PRECALIFICACION} WHERE ${SQL_VISIBLE} AND p.id = $3`, [q.esDirector, q.usuarioId, id]);
}

/** La puerta de toda entrevista nueva: sin una precalificación aprobada y visible para quien entrevista, no hay ficha. */
export async function precalificacionAprobada(q: QuienPrecalifica, id: string | null | undefined): Promise<Precalificacion | null> {
  const p = id ? await precalificacionPorId(q, id) : null;

  return p?.estado === "aprobado" ? p : null;
}

export async function archivosConEnlace(archivos: readonly ArchivoRecord[]) {
  return Promise.all(archivos.map(async (a) => ({ id: a.id, nombre: a.nombre, mime: a.mime, enlace: await enlaceDeDocumento(a.ruta, 3600) })));
}

export type LiceoDelProfesor = { id: string; nombre: string };

/** Los liceos donde da clase; el director puede anotar en cualquiera. */
export async function liceosParaPrecalificar(q: QuienPrecalifica): Promise<LiceoDelProfesor[]> {
  return consultar<LiceoDelProfesor>(
    `SELECT l.id, l.nombre FROM habitudes_liceo l
      WHERE l.activo AND ($1::boolean OR EXISTS (SELECT 1 FROM habitudes_liceo_profesor lp WHERE lp.liceo_id = l.id AND lp.profesor_id = $2::uuid AND lp.activo))
      ORDER BY l.nombre`,
    [q.esDirector, q.usuarioId],
  );
}

/** Mismas palabras sin tildes ni mayúsculas, en cualquier orden: los récords suelen poner primero los apellidos. */
const claveNombre = (nombre: string) => nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}]+/u).filter(Boolean).sort().join(" ");

export const mismoNombre = (a: string | null, b: string | null) => Boolean(a && b) && claveNombre(a!) === claveNombre(b!);

/**
 * El récord subido en una tanda y el nombre anotado antes en la lista son la misma persona: al ponerle nombre al récord,
 * la fila anotada y vacía sobra. Solo si hay UNA: con dos iguales pueden ser homónimos y no se toca ninguna.
 */
export async function absorberAnotado(c: PoolClient, id: string, nombre: string): Promise<{ grado: string | null; seccion: string | null } | null> {
  const { rows } = await c.query<{ id: string; nombre: string | null; grado: string | null; seccion: string | null }>(
    `SELECT o.id, o.nombre, o.grado, o.seccion
       FROM precalificacion p JOIN precalificacion o ON o.profesor_id = p.profesor_id AND o.liceo_id = p.liceo_id AND o.id <> p.id
      WHERE p.id = $1 AND o.estado = 'por_revisar' AND o.archivos = '[]'::jsonb AND o.grados = '[]'::jsonb
      FOR UPDATE OF o`,
    [id],
  );
  const iguales = rows.filter((r) => mismoNombre(r.nombre, nombre));

  if (iguales.length !== 1) return null;
  await c.query(`DELETE FROM precalificacion WHERE id = $1`, [iguales[0].id]);

  return iguales[0];
}

/** Lee los archivos que faltan de UN estudiante. Se reclama con un UPDATE para que dos pestañas no lo paguen dos veces. */
export async function leerPrecalificacion(
  q: QuienPrecalifica,
  id: string,
  /** Lo pide la persona cuando un intento falló: solo vuelve a mirar los archivos que no se leyeron. */
  releer = false,
  leer: typeof leerRecordDeArchivo = leerRecordDeArchivo,
): Promise<"leido" | "sin_leer" | "ocupado"> {
  const reclamo = await consultarUna<{ desde: string; archivos: ArchivoRecord[] }>(
    `UPDATE precalificacion p SET estado = 'leyendo', leyendo_desde = clock_timestamp()
      WHERE ${SQL_VISIBLE} AND p.id = $3 AND (p.estado = 'por_leer' OR (p.estado = 'leyendo' AND p.leyendo_desde < now() - ${LECTURA_ABANDONADA})
             OR ($4::boolean AND p.estado = 'por_revisar' AND p.archivos @> '[{"leido": false}]'::jsonb))
      RETURNING p.leyendo_desde::text AS desde, p.archivos`,
    [q.esDirector, q.usuarioId, id, releer],
  );

  if (!reclamo) return "ocupado";

  const nuevos = reclamo.archivos.filter((a) => !a.leido);
  const lecturas = await Promise.all(
    nuevos.map(async (a): Promise<LecturaRecord> => {
      try {
        const blob = await leerDocumentoGuardado(a.ruta);

        if (!blob) return { estado: "error" };
        const bytes = Buffer.from(await blob.arrayBuffer());

        return await leer({ mime: a.mime, base64: bytes.toString("base64"), bytes: bytes.length }, q.usuarioId);
      } catch (error) {
        console.error("[precalificacion] no se pudo leer el récord", error);

        return { estado: "error" };
      }
    }),
  );
  const buenas = lecturas.flatMap((l) => (l.estado === "ok" ? [l] : []));
  const leidos = new Set(nuevos.filter((_, i) => lecturas[i].estado === "ok").map((a) => a.id));
  const nombreLeido = buenas.find((l) => l.estudiante?.trim())?.estudiante?.replace(/\s+/g, " ").trim().slice(0, 160) ?? null;

  return enTransaccion(async (c) => {
    // La marca de tiempo es de ESTE intento: si otro lo retomó, el resultado viejo no se guarda.
    const { rows } = await c.query<{ nombre: string | null; grados: GradoLiceo[]; archivos: ArchivoRecord[] }>(
      `SELECT nombre, grados, archivos FROM precalificacion WHERE id = $1 AND estado = 'leyendo' AND leyendo_desde = $2::timestamptz FOR UPDATE`,
      [id, reclamo.desde],
    );
    const fila = rows[0];

    if (!fila) return "ocupado";

    const distinto = Boolean(fila.nombre && nombreLeido && !nombresParecidos(nombreLeido, fila.nombre));
    const primera = lecturas[0]?.estado;
    const motivo: MotivoPrecalificacion | null =
      buenas.length === 0
        ? primera === "sin_clave" ? "sin_clave" : primera === "ilegible" || primera === "sin_filas" ? "ilegible" : "error"
        : distinto ? "nombre_distinto" : buenas.length < lecturas.length ? "parcial" : null;

    const anotado = !fila.nombre && nombreLeido ? await absorberAnotado(c, id, nombreLeido) : null;

    await c.query(
      `UPDATE precalificacion SET estado = 'por_revisar', leyendo_desde = NULL, motivo = $2, nombre = coalesce(nombre, $3), grado = coalesce(grado, $6), seccion = coalesce(seccion, $7), grados = $4::jsonb, archivos = $5::jsonb, version = version + 1 WHERE id = $1`,
      [
        id, motivo, nombreLeido,
        JSON.stringify(buenas.reduce<GradoLiceo[]>((a, l) => fusionarGrados(a, l.grados), fila.grados)),
        JSON.stringify(fila.archivos.map((a) => (leidos.has(a.id) ? { ...a, leido: true } : a))),
        anotado?.grado ?? null, anotado?.seccion ?? null,
      ],
    );

    return buenas.length > 0 ? "leido" : "sin_leer";
  });
}

/**
 * No aprobado: se borra todo. Primero los archivos y después la fila, y la fila solo si salieron TODOS: si Storage falla,
 * sigue en la lista para reintentarlo, en vez de decir «borrado» con el récord de un menor todavía guardado.
 */
export async function eliminarPrecalificacion(q: QuienPrecalifica, id: string): Promise<"ok" | "no_encontrado" | "ocupado" | "archivos"> {
  if (!UUID.test(id)) return "no_encontrado";

  return enTransaccion(async (c) => {
    const { rows } = await c.query<{ estado: string; archivos: ArchivoRecord[]; vieja: boolean }>(
      `SELECT p.estado, p.archivos, coalesce(p.leyendo_desde < now() - ${LECTURA_ABANDONADA}, true) AS vieja FROM precalificacion p WHERE ${SQL_VISIBLE} AND p.id = $3 FOR UPDATE`,
      [q.esDirector, q.usuarioId, id],
    );

    if (!rows[0]) return "no_encontrado";
    if (rows[0].estado === "leyendo" && !rows[0].vieja) return "ocupado";
    if ((await Promise.all(rows[0].archivos.map((a) => borrarDocumento(a.ruta)))).some((bien) => !bien)) return "archivos";
    await c.query(`DELETE FROM precalificacion WHERE id = $1`, [id]);

    return "ok";
  });
}

/** Reserva la aprobada para convertirla en ficha, en la transacción de la entrevista: dos guardados no crean dos fichas. */
export async function tomarAprobada(c: PoolClient, q: QuienPrecalifica, id: string): Promise<Precalificacion | null> {
  if (!UUID.test(id)) return null;
  const { rows } = await c.query<Precalificacion>(`${SQL_PRECALIFICACION} WHERE ${SQL_VISIBLE} AND p.id = $3 AND p.estado = 'aprobado' FOR UPDATE OF p`, [
    q.esDirector, q.usuarioId, id,
  ]);

  return rows[0] ?? null;
}

/** El récord y sus archivos pasan al expediente recién creado y la precalificación desaparece: no queda una segunda copia. */
export async function traspasarAlExpediente(c: PoolClient, p: Precalificacion, estudianteId: string, usuarioId: string): Promise<void> {
  if (p.grados.length > 0) {
    const { id: recordId } = await escribirRecordConfirmado(c, estudianteId, usuarioId, p.grados);

    for (const a of p.archivos) {
      await c.query(
        `INSERT INTO archivo_academico (estudiante_id, tipo, ruta, nombre, tamano, subido_por, mime, record_liceo_id, pendiente)
         VALUES ($1, 'record_notas', $2, $3, $4, $5, $6, $7, false)`,
        [estudianteId, a.ruta, a.nombre, a.tamano, p.profesor_id, a.mime, recordId],
      );
    }
  }
  await c.query(`DELETE FROM precalificacion WHERE id = $1`, [p.id]);
}
