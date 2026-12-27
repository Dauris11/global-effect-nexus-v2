"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario, type UsuarioSesion } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { MAXIMO_DESCRIPCION_TAREA, esModoEntrega, formatosDeGrupos } from "@/lib/tareas-entrega";
import { usuarioTienePermiso } from "@/lib/rbac";
import { cerrarVencidos, reajustarPlazos, recalificarExamen } from "@/server/examenes/motor";
import { revisarAdjunto, subirArchivoDeTarea, type ErrorAdjunto } from "@/server/profesor/adjunto-tarea";
import { EXAMEN_PUBLICADO } from "@/server/compartidos/archivo-entrega";
import { avisar } from "@/server/compartidos/avisar";

/**
 * Corregir una tarea ya publicada y guardarla como plantilla. Igual que al publicar: con
 * `academico.escribir` sobre cualquier clase, con `docencia.impartir` solo sobre las suyas, y la condición
 * va DENTRO del SQL (con el id de una tarea ajena no hay fila). El tipo no cambia: un examen con preguntas
 * no puede volverse tarea ni al revés.
 */

export type EstadoTarea =
  | "ok"
  | "no_permitido"
  | "no_encontrado"
  | "nombre_vacio"
  | "invalido"
  /** El examen se revisa «al cerrar» y se quedaría sin fecha de cierre. */
  | "sin_cierre"
  | "cierre_antes_de_abrir"
  /** Ya hay notas sobre el puntaje actual. */
  | "puntaje_con_notas"
  | "subida"
  | "error"
  | ErrorAdjunto;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/** `a` = asignacion, `$2` = id del docente o null con permiso general. */
const TAREA_DEL_DOCENTE = `(
  $2::uuid IS NULL
  OR EXISTS (SELECT 1 FROM materia_360 m3 WHERE m3.id = a.materia_360_id AND m3.docente_id = $2)
  OR EXISTS (SELECT 1 FROM materia m WHERE m.id = a.materia_id AND m.profesor_usuario_id = $2)
)`;

function alcance(usuario: UsuarioSesion): string | null | false {
  if (usuarioTienePermiso(usuario, "academico.escribir")) return null;
  if (usuarioTienePermiso(usuario, "docencia.impartir")) return usuario.id;
  return false;
}

function refrescar() {
  revalidatePath("/[locale]/portal/profesor", "layout");
  revalidatePath("/[locale]/portal/estudiante", "layout");
}

/** A quienes la tienen y aún no la entregan. Un examen que no está listo o una tarea sin publicar todavía no existen para ellos. */
async function avisarCambioDeFecha(id: string, titulo: string, vence: string, examen: boolean, excepto: string): Promise<void> {
  const alumnos = await consultar<{ id: string }>(
    `SELECT DISTINCT e.usuario_id AS id
       FROM asignacion a
       JOIN estudiante e ON e.estado = 'activo' AND e.usuario_id IS NOT NULL AND (
              EXISTS (SELECT 1 FROM inscripcion i WHERE i.materia_id = a.materia_id AND i.estudiante_id = e.id AND i.estado = 'activa')
              OR EXISTS (SELECT 1 FROM inscripcion_360 i WHERE i.materia_id = a.materia_360_id AND i.estudiante_id = e.id
                            AND i.estado IN ('cursando', 'prematriculada') AND (a.periodo_id IS NULL OR a.periodo_id = i.periodo_id)))
      WHERE a.id = $1 AND ${EXAMEN_PUBLICADO} AND (a.fecha_publicacion IS NULL OR a.fecha_publicacion <= now())
        AND NOT EXISTS (SELECT 1 FROM entrega_estudiante x WHERE x.asignacion_id = a.id AND x.estudiante_id = e.id AND x.estado::text <> 'pendiente')`,
    [id],
  ).catch((error) => (console.error("[tareas] a quién avisar", error), []));
  const [dia, hora] = vence.split("T");

  await avisar(alumnos.map((a) => a.id), {
    clave: vence ? "tareaNuevaFecha" : "tareaSinFecha",
    valores: { titulo, fecha: vence ? `${dia.split("-").reverse().join("/")} ${hora.slice(0, 5)}` : "" },
    tipo: "tarea", enlace: examen ? "/portal/estudiante/examenes" : "/portal/estudiante/tareas", excepto,
  });
}

export async function editarTareaClase(datos: FormData): Promise<{ estado: EstadoTarea }> {
  const usuario = await requerirUsuario();
  const docenteId = alcance(usuario);
  if (docenteId === false) return { estado: "no_permitido" };

  const id = String(datos.get("id") ?? "");
  const titulo = String(datos.get("titulo") ?? "").trim().slice(0, 160);
  const descripcion = String(datos.get("descripcion") ?? "").trim().slice(0, MAXIMO_DESCRIPCION_TAREA);
  const vence = String(datos.get("vence") ?? "").trim();
  const puntaje = Number(datos.get("puntaje_maximo") || 100);
  const modo = String(datos.get("modo_entrega") ?? "ambos");
  const formatos = formatosDeGrupos(datos.getAll("formato").map(String));
  const quitarArchivo = datos.get("quitar_adjunto") === "on" || datos.get("quitar_adjunto") === "true";

  if (!UUID.test(id)) return { estado: "invalido" };
  if (!titulo) return { estado: "nombre_vacio" };
  if (vence && !FECHA_LOCAL.test(vence)) return { estado: "invalido" };
  if (!(Number.isFinite(puntaje) && puntaje >= 1 && puntaje <= 1000)) return { estado: "invalido" };
  if (!esModoEntrega(modo)) return { estado: "invalido" };

  const adjunto = await revisarAdjunto(datos, usuario.id);
  if (adjunto && "error" in adjunto) return { estado: adjunto.error };

  try {
    // Suya ANTES de subir nada al bucket.
    const previa = await consultarUna<{ tipo: string; sin_cierre: boolean; cierra_antes: boolean; con_notas: boolean }>(
      `SELECT a.tipo::text AS tipo,
              -- Las dos reglas de fechas de \`guardarConfigExamen\`: aquí también se cambia el cierre.
              coalesce(c.revision = 'al_cerrar' AND $3 = '', false) AS sin_cierre,
              coalesce(c.abre_en >= NULLIF($3, '')::timestamp AT TIME ZONE 'America/Santo_Domingo', false) AS cierra_antes,
              -- La nota de un examen con preguntas se rehace sola; las puestas a mano quedarían en otra escala.
              (a.puntaje_maximo <> $4::numeric
               AND NOT EXISTS (SELECT 1 FROM examen_pregunta q WHERE q.asignacion_id = a.id)
               AND EXISTS (SELECT 1 FROM entrega_estudiante e WHERE e.asignacion_id = a.id AND e.calificacion IS NOT NULL)) AS con_notas
         FROM asignacion a
         LEFT JOIN examen_config c ON c.asignacion_id = a.id
        WHERE a.id = $1 AND a.tipo IN ('tarea', 'examen') AND ${TAREA_DEL_DOCENTE}`,
      [id, docenteId, vence, puntaje],
    );
    if (!previa) return { estado: "no_encontrado" };
    if (previa.sin_cierre) return { estado: "sin_cierre" };
    if (previa.cierra_antes) return { estado: "cierre_antes_de_abrir" };
    if (previa.con_notas) return { estado: "puntaje_con_notas" };

    let ruta: string | null = null;
    if (adjunto) {
      ruta = await subirArchivoDeTarea(id, adjunto);
      if (!ruta) return { estado: "subida" };
    }

    const r = await enTransaccion(async (cliente) => {
      if (previa.tipo === "examen") await cerrarVencidos(cliente, { asignacionId: id });
      const { rows } = await cliente.query<{ puntaje_cambio: boolean; fecha_cambio: boolean }>(
        `UPDATE asignacion a
            SET titulo = $3,
                descripcion = NULLIF($4, ''),
                fecha_vencimiento = NULLIF($5, '')::timestamp AT TIME ZONE 'America/Santo_Domingo',
                puntaje_maximo = $6,
                -- Cómo se entrega solo se corrige en una tarea: el examen se contesta en su pantalla.
                modo_entrega = CASE WHEN a.tipo = 'tarea' THEN $7 ELSE a.modo_entrega END,
                formatos_permitidos = CASE WHEN a.tipo = 'tarea' AND cardinality($8::text[]) > 0 THEN $8 ELSE a.formatos_permitidos END,
                archivo_url = CASE WHEN $9::text IS NOT NULL THEN $9 WHEN $10 THEN NULL ELSE a.archivo_url END
           FROM (SELECT puntaje_maximo AS antes, fecha_vencimiento AS vencia FROM asignacion WHERE id = $1) v
          WHERE a.id = $1 AND ${TAREA_DEL_DOCENTE}
          RETURNING a.puntaje_maximo <> v.antes AS puntaje_cambio, a.fecha_vencimiento IS DISTINCT FROM v.vencia AS fecha_cambio`,
        [id, docenteId, titulo, descripcion, vence, puntaje, modo, formatos, ruta, quitarArchivo],
      );
      if (!rows[0]) return null;
      if (previa.tipo === "examen") await reajustarPlazos(cliente, id);
      // La nota de un examen con preguntas se escala al puntaje de la tarea: cambiarlo cambia las notas.
      if (previa.tipo === "examen" && rows[0].puntaje_cambio) await recalificarExamen(cliente, id);
      return { fechaCambio: rows[0].fecha_cambio };
    });
    if (!r) return { estado: "no_encontrado" };

    if (r.fechaCambio) await avisarCambioDeFecha(id, titulo, vence, previa.tipo === "examen", usuario.id);
    await adjunto?.soltar();
    await registrar({ usuarioId: usuario.id, accion: "tarea.editada", entidad: "asignacion", entidadId: id, datos: { titulo, archivo: ruta ? "nuevo" : quitarArchivo ? "quitado" : "igual" } });
  } catch (error) {
    console.error("[tareas] no se pudo editar la tarea", error);
    return { estado: "error" };
  }

  refrescar();
  return { estado: "ok" };
}

/** Copia la tarea (sin fechas ni entregas) como plantilla de quien la guarda. */
export async function guardarPlantillaTarea(id: string): Promise<{ estado: EstadoTarea }> {
  const usuario = await requerirUsuario();
  const docenteId = alcance(usuario);
  if (docenteId === false) return { estado: "no_permitido" };
  if (!UUID.test(id)) return { estado: "invalido" };

  try {
    const creada = await consultarUna<{ id: string }>(
      `INSERT INTO tarea_plantilla (usuario_id, titulo, descripcion, puntaje_maximo, modo_entrega, formatos, archivo_ruta)
       SELECT $3, a.titulo, a.descripcion, coalesce(a.puntaje_maximo, 100), coalesce(a.modo_entrega, 'ambos'),
              coalesce(a.formatos_permitidos, '{}'),
              -- Un enlace web no es un archivo del bucket: se queda fuera.
              CASE WHEN a.archivo_url LIKE 'http%' THEN NULL ELSE a.archivo_url END
         FROM asignacion a
        WHERE a.id = $1 AND a.tipo = 'tarea' AND ${TAREA_DEL_DOCENTE}
       RETURNING id`,
      [id, docenteId, usuario.id],
    );
    if (!creada) return { estado: "no_encontrado" };
    await registrar({ usuarioId: usuario.id, accion: "tarea.plantilla_guardada", entidad: "tarea_plantilla", entidadId: creada.id, datos: { asignacionId: id } });
  } catch (error) {
    console.error("[tareas] no se pudo guardar la plantilla", error);
    return { estado: "error" };
  }
  refrescar();
  return { estado: "ok" };
}

export async function borrarPlantillaTarea(id: string): Promise<{ estado: EstadoTarea }> {
  const usuario = await requerirUsuario();
  if (alcance(usuario) === false) return { estado: "no_permitido" };
  if (!UUID.test(id)) return { estado: "invalido" };
  try {
    const borrada = await consultarUna<{ id: string }>(
      `DELETE FROM tarea_plantilla WHERE id = $1 AND usuario_id = $2 RETURNING id`,
      [id, usuario.id],
    );
    if (!borrada) return { estado: "no_encontrado" };
    await registrar({ usuarioId: usuario.id, accion: "tarea.plantilla_borrada", entidad: "tarea_plantilla", entidadId: id });
  } catch (error) {
    console.error("[tareas] no se pudo borrar la plantilla", error);
    return { estado: "error" };
  }
  refrescar();
  return { estado: "ok" };
}
