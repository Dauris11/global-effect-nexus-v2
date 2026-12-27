"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { MAXIMO_ARCHIVOS_RECORD, MAXIMO_MB_RECORD, nombresDeLista } from "@/lib/precalificacion";
import { usuarioTienePermiso } from "@/lib/rbac";
import { borradorDeEntrada, validarRecord, type ErrorRecord } from "@/lib/record-liceo";
import { borrarDocumento, subirOriginal } from "@/lib/supabase/almacen";
import { tipoPorFirma } from "@/lib/tipo-por-firma";
import { visitaDelReclutador } from "@/server/habitudes/reclutamiento-nucleo";
import { leerArchivos } from "@/server/subidas/leer";

import { absorberAnotado, eliminarPrecalificacion, liceosParaPrecalificar, mismoNombre, precalificacionPorId, type ArchivoRecord } from "./precalificacion";

/** Precalificar por el récord de notas (0246). Todo pide `expedientes.postular` y trabaja solo sobre lo que esa persona ve. */

const RUTA = "/[locale]/habitudes/visitas/precalificacion";

async function quien() {
  const usuario = await requerirPermiso("expedientes.postular");

  return { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar"), leeConIA: usuarioTienePermiso(usuario, "ia.usar") };
}

const refrescar = () => {
  revalidatePath(RUTA, "page");
  revalidatePath(`${RUTA}/[id]`, "page");
};

const linea = (v: unknown, maximo: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, maximo) || null;

type ErrorArchivo = "sin_archivo" | "demasiados_archivos" | "tipo_no_admitido" | "demasiado_grande" | "error";
type Fallo = { estado: "no_permitido" | "invalido" | "cambio" | ErrorArchivo };

/** El liceo sale de la visita si viene de una; si no, tiene que ser uno de los suyos. */
async function dondeEs(q: Awaited<ReturnType<typeof quien>>, datos: FormData): Promise<{ liceoId: string; visitaId: string | null } | null> {
  const visitaId = String(datos.get("visita_id") ?? "").trim();

  if (visitaId) {
    const visita = await visitaDelReclutador(q, visitaId);

    return visita && { liceoId: visita.liceo_id, visitaId };
  }
  const liceoId = String(datos.get("liceo_id") ?? "");

  return (await liceosParaPrecalificar(q)).some((l) => l.id === liceoId) ? { liceoId, visitaId: null } : null;
}

async function guardarArchivos(datos: FormData, usuarioId: string): Promise<{ estado: "ok"; archivos: ArchivoRecord[]; soltar: () => Promise<void> } | { estado: ErrorArchivo }> {
  if (datos.getAll("fotos").length > MAXIMO_ARCHIVOS_RECORD) return { estado: "demasiados_archivos" };
  const { archivos, invalido, soltar } = await leerArchivos(datos, "fotos", usuarioId);

  if (invalido) return { estado: "error" };
  if (archivos.length === 0) return { estado: "sin_archivo" };
  if (archivos.some((a) => a.size > MAXIMO_MB_RECORD * 1024 * 1024)) return { estado: "demasiado_grande" };

  const listos: { archivo: File; dato: ArchivoRecord }[] = [];

  for (const a of archivos) {
    const bytes = new Uint8Array(await a.arrayBuffer());
    const tipo = tipoPorFirma(bytes);

    if (!tipo) return { estado: "tipo_no_admitido" };
    const id = randomUUID();

    // La ruta no dice de quién es: ni nombre ni liceo.
    listos.push({
      archivo: new File([bytes as BlobPart], `record.${tipo.ext}`, { type: tipo.mime }),
      dato: { id, ruta: `precalificacion/${id}.${tipo.ext}`, nombre: a.name.slice(0, 160) || `record.${tipo.ext}`, mime: tipo.mime, tamano: bytes.length, leido: false },
    });
  }

  const subidas = await Promise.all(listos.map((l) => subirOriginal(l.dato.ruta, l.archivo)));

  if (subidas.some((s) => !s.ok)) {
    await Promise.all(listos.map((l) => borrarDocumento(l.dato.ruta)));

    return { estado: "error" };
  }

  return { estado: "ok", archivos: listos.map((l) => l.dato), soltar };
}

/** Anotar a los estudiantes de una clase, un nombre por línea. El récord se sube después, en cada uno. */
export async function anotarEstudiantes(datos: FormData): Promise<{ estado: "ok"; cuantos: number; repetidos: number } | Fallo> {
  const q = await quien();
  const nombres = nombresDeLista(String(datos.get("nombres") ?? ""));
  const donde = await dondeEs(q, datos);

  if (!donde) return { estado: "no_permitido" };
  if (nombres.length === 0) return { estado: "invalido" };

  try {
    // Quien ya está anotado en ese liceo no se repite: la lista se puede pegar otra vez con los que faltaban.
    const nuevas = await consultar<{ id: string }>(
      `INSERT INTO precalificacion (profesor_id, liceo_id, visita_id, nombre, grado, seccion)
       SELECT $1, $2, $3, n, $5, $6 FROM unnest($4::text[]) n
        WHERE NOT EXISTS (SELECT 1 FROM precalificacion p WHERE p.profesor_id = $1 AND p.liceo_id = $2 AND lower(p.nombre) = lower(n))
       RETURNING id`,
      [q.usuarioId, donde.liceoId, donde.visitaId, nombres, linea(datos.get("grado"), 40), linea(datos.get("seccion"), 20)],
    );

    await registrar({ usuarioId: q.usuarioId, accion: "precalificacion.anotada", entidad: "habitudes_liceo", entidadId: donde.liceoId, datos: { cuantos: nuevas.length } });
    refrescar();

    return { estado: "ok", cuantos: nuevas.length, repetidos: nombres.length - nuevas.length };
  } catch (error) {
    console.error("[precalificacion] no se pudo anotar", error);

    return { estado: "error" };
  }
}

/** El récord de UN estudiante a la cola: uno nuevo, o el de quien ya estaba anotado (`id`). */
export async function subirRecord(datos: FormData): Promise<{ estado: "ok"; id: string } | Fallo> {
  const q = await quien();
  const id = String(datos.get("id") ?? "").trim();
  const actual = id ? await precalificacionPorId(q, id) : null;
  const donde = id ? null : await dondeEs(q, datos);

  if (id ? !actual : !donde) return { estado: "no_permitido" };
  if (actual && actual.estado !== "por_revisar") return { estado: "cambio" };
  if (actual && actual.archivos.length + datos.getAll("fotos").length > MAXIMO_ARCHIVOS_RECORD) return { estado: "demasiados_archivos" };

  const r = await guardarArchivos(datos, q.usuarioId);

  if (r.estado !== "ok") return r;

  // Sin permiso para usar la IA no espera una lectura que no va a llegar: las notas se escriben a mano.
  const estado = q.leeConIA ? "por_leer" : "por_revisar";
  let fila: { id: string } | null;

  try {
    fila = actual
      ? await consultarUna<{ id: string }>(
          `UPDATE precalificacion SET archivos = archivos || $3::jsonb, estado = $4, motivo = NULL, version = version + 1 WHERE id = $1 AND version = $2 AND estado = 'por_revisar' RETURNING id`,
          [id, actual.version, JSON.stringify(r.archivos), estado],
        )
      : await consultarUna<{ id: string }>(
          `INSERT INTO precalificacion (profesor_id, liceo_id, visita_id, grado, seccion, archivos, estado) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7) RETURNING id`,
          [q.usuarioId, donde!.liceoId, donde!.visitaId, linea(datos.get("grado"), 40), linea(datos.get("seccion"), 20), JSON.stringify(r.archivos), estado],
        );
  } catch (error) {
    console.error("[precalificacion] no se pudo guardar el récord", error);
    await Promise.all(r.archivos.map((a) => borrarDocumento(a.ruta)));

    return { estado: "error" };
  }
  if (!fila) {
    await Promise.all(r.archivos.map((a) => borrarDocumento(a.ruta)));

    return { estado: "cambio" };
  }

  // La fila ya apunta a estos archivos: lo que falle desde aquí no puede borrarlos.
  try {
    await r.soltar();
    await registrar({ usuarioId: q.usuarioId, accion: "precalificacion.record_subido", entidad: "precalificacion", entidadId: fila.id, datos: { archivos: r.archivos.length } });
  } catch (error) {
    console.error("[precalificacion] el récord se guardó, pero falló lo de después", error);
  }
  refrescar();

  return { estado: "ok", id: fila.id };
}

export type CambiosPrecalificacion = { nombre: string; grado: string; seccion: string; grados: unknown };
export type ResultadoRevision = { estado: "ok"; version: number } | { estado: "sin_nombre" | ErrorRecord } | Fallo;

/**
 * Guardar lo corregido, o guardar y aprobar. Para aprobar, el récord tiene que estar completo: con él se decide y con él
 * nace el expediente. Estar por debajo del mínimo avisa en pantalla pero no lo impide: decide la persona.
 */
export async function revisarPrecalificacion(id: string, version: number, cambios: CambiosPrecalificacion, aprobar = false): Promise<ResultadoRevision> {
  const q = await quien();
  const nombre = linea(cambios?.nombre, 160);

  const actual = Number.isInteger(version) ? await precalificacionPorId(q, id) : null;

  if (!actual) return { estado: "no_permitido" };
  if (aprobar && !nombre) return { estado: "sin_nombre" };

  const validado = aprobar ? validarRecord(cambios.grados) : null;

  if (validado && !validado.ok) return { estado: validado.error };
  const grados = validado?.ok ? validado.grados : borradorDeEntrada(cambios?.grados);

  try {
    const fila = await enTransaccion(async (c) => {
      const { rows } = await c.query<{ version: number }>(
        `UPDATE precalificacion
          SET nombre = $3, grado = $4, seccion = $5, grados = $6::jsonb, version = version + 1, motivo = CASE WHEN $7 THEN NULL ELSE motivo END,
              estado = CASE WHEN $7 THEN 'aprobado' ELSE estado END,
              decidido_por = CASE WHEN $7 THEN $8::uuid ELSE decidido_por END, decidido_en = CASE WHEN $7 THEN now() ELSE decidido_en END
        WHERE id = $1 AND version = $2 AND estado = 'por_revisar' RETURNING version`,
        [id, version, nombre, linea(cambios.grado, 40), linea(cambios.seccion, 20), JSON.stringify(grados), aprobar, q.usuarioId],
      );

      // Solo al ponerle o cambiarle el nombre: después, otra fila igual ya es otra persona.
      if (rows[0] && nombre && (actual.archivos.length > 0 || grados.length > 0) && !mismoNombre(actual.nombre, nombre)) await absorberAnotado(c, id, nombre);

      return rows[0];
    });

    if (!fila) return { estado: "cambio" };
    if (aprobar) await registrar({ usuarioId: q.usuarioId, accion: "precalificacion.aprobada", entidad: "precalificacion", entidadId: id, datos: {} });
    // Al solo guardar no se revalida: repintaría la revisión abierta y se perdería lo que se está escribiendo.
    if (aprobar) refrescar();

    return { estado: "ok", version: fila.version };
  } catch (error) {
    console.error("[precalificacion] no se pudo guardar la revisión", error);

    return { estado: "error" };
  }
}

/** No aprobado: desaparecen sus datos y su récord. La bitácora dice que ocurrió, sin decir de quién. */
export async function noAprobarPrecalificacion(id: string): Promise<{ estado: "ok" | "no_encontrado" | "ocupado" | "archivos" | "error" }> {
  const q = await quien();

  try {
    const r = await eliminarPrecalificacion(q, id);

    if (r === "ok") {
      await registrar({ usuarioId: q.usuarioId, accion: "precalificacion.no_aprobada", entidad: "precalificacion", entidadId: id, datos: {} });
      refrescar();
    }

    return { estado: r };
  } catch (error) {
    console.error("[precalificacion] no se pudo borrar", error);

    return { estado: "error" };
  }
}
