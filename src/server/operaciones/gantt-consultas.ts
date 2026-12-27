import { consultar, consultarUna } from "@/lib/db";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { fotoDeUsuario, fotoPorNombre } from "@/server/personas/foto";

export type FaseProyecto = {
  id: string;
  proyecto_id: string;
  nombre: string;
  orden: number;
  color: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
};

export type HitoProyecto = {
  id: string;
  proyecto_id: string;
  nombre: string;
  descripcion: string | null;
  fecha: string;
  alcanzado: boolean;
};

export type TareaGantt = {
  id: string;
  proyecto_id: string;
  fase_id: string | null;
  fase_nombre: string | null;
  tarea_padre_id: string | null;
  titulo: string;
  descripcion: string | null;
  estado: string;
  prioridad: string;
  fecha_inicio: string;
  fecha_limite: string;
  progreso: number;
  horas_estimadas: number;
  horas_reales: number;
  es_hito: boolean;
  asignados: string | null;
  dependencias_ids: string[];
};

export type ProyectoDetalleGantt = {
  id: string;
  nombre: string;
  descripcion: string | null;
  responsable: string | null;
  /** La cuenta del líder, si el responsable está vinculado a una (si solo es texto, no hay vista rápida). */
  responsable_id: string | null;
  /** URL de la foto del líder; `null` → avatar por defecto. */
  responsable_foto: string | null;
  estado: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  fases: FaseProyecto[];
  hitos: HitoProyecto[];
  tareas: TareaGantt[];
};

/** Quién mira las tareas de un diagrama: su cuenta y si tiene `operaciones.escribir`. */
export type QuienMiraTareas = { usuarioId: string; puedeTodo: boolean };

/**
 * La regla de visibilidad del tablero (ver `consultas.ts`), para que un diagrama enseñe las mismas tareas que su lista:
 * las de todos, las que uno tiene asignadas y, con `operaciones.escribir`, el conjunto. Espera `t` = tarea, `$1` =
 * `puedeTodo` y `$2` = `usuarioId`.
 */
export const TAREA_VISIBLE = `($1::boolean OR t.visibilidad = 'todos'
  OR EXISTS (SELECT 1 FROM public.tarea_asignado tv WHERE tv.tarea_id = t.id AND tv.usuario_id = $2::uuid))`;

/**
 * Obtiene el detalle completo de un proyecto estructurado para Gantt.
 */
export async function proyectoParaGantt(proyectoId: string, quien: QuienMiraTareas): Promise<ProyectoDetalleGantt | null> {
  const proyecto = await consultarUna<{
    id: string;
    nombre: string;
    descripcion: string | null;
    responsable: string | null;
    responsable_id: string | null;
    responsable_foto: string | null;
    estado: string;
    fecha_inicio: string | null;
    fecha_fin: string | null;
  }>(
    // `responsable` es texto: la cuenta de `responsable_id` manda y, si no hay, se busca por nombre.
    `SELECT p.id, p.nombre, p.descripcion, p.responsable, p.responsable_id, p.estado,
            COALESCE((SELECT ${fotoDeUsuario("ur")} FROM usuario ur WHERE ur.id = p.responsable_id),
                     ${fotoPorNombre("p.responsable")}) AS responsable_foto,
            p.fecha_inicio::text, p.fecha_fin::text
       FROM public.proyecto p
      WHERE p.id = $1`,
    [proyectoId],
  );

  if (!proyecto) return null;

  const [fases, hitos, tareas, dependencias] = await Promise.all([
    consultar<FaseProyecto>(
      `SELECT id, proyecto_id, nombre, orden, color,
              fecha_inicio::text, fecha_fin::text
         FROM public.proyecto_fase
        WHERE proyecto_id = $1
        ORDER BY orden ASC`,
      [proyectoId],
    ),
    consultar<HitoProyecto>(
      `SELECT id, proyecto_id, nombre, descripcion,
              fecha::text, alcanzado
         FROM public.proyecto_hito
        WHERE proyecto_id = $1
        ORDER BY fecha ASC`,
      [proyectoId],
    ),
    consultar<{
      id: string;
      proyecto_id: string;
      fase_id: string | null;
      fase_nombre: string | null;
      tarea_padre_id: string | null;
      titulo: string;
      descripcion: string | null;
      estado: string;
      prioridad: string;
      fecha_inicio: string | null;
      fecha_limite: string | null;
      progreso: number;
      horas_estimadas: number;
      horas_reales: number;
      es_hito: boolean;
      created_at: string;
      asignados: string | null;
    }>(
      `SELECT t.id,
              t.proyecto_id,
              t.fase_id,
              pf.nombre AS fase_nombre,
              t.tarea_padre_id,
              t.titulo,
              t.descripcion,
              t.estado,
              coalesce(t.prioridad, 'media') AS prioridad,
              coalesce(t.fecha_inicio::text, t.created_at::date::text) AS fecha_inicio,
              coalesce(t.fecha_limite::text, (coalesce(t.fecha_inicio, t.created_at::date) + interval '7 days')::date::text) AS fecha_limite,
              coalesce(t.progreso, 0) AS progreso,
              coalesce(t.horas_estimadas, 0)::float AS horas_estimadas,
              coalesce(t.horas_reales, 0)::float AS horas_reales,
              t.es_hito,
              t.created_at::text AS created_at,
              (
                SELECT string_agg(u.nombre, ', ')
                  FROM public.tarea_asignado ta
                  JOIN public.usuario u ON u.id = ta.usuario_id
                 WHERE ta.tarea_id = t.id
              ) AS asignados
         FROM public.tarea t
         LEFT JOIN public.proyecto_fase pf ON pf.id = t.fase_id
        WHERE t.proyecto_id = $3
          AND t.estado <> 'cancelada'
          AND ${TAREA_VISIBLE}
        ORDER BY pf.orden ASC NULLS LAST, t.fecha_inicio ASC NULLS LAST, t.created_at ASC`,
      [quien.puedeTodo, quien.usuarioId, proyectoId],
    ),
    consultar<{ tarea_destino_id: string; tarea_origen_id: string }>(
      `SELECT td.tarea_destino_id, td.tarea_origen_id
         FROM public.tarea_dependencia td
         JOIN public.tarea t ON t.id = td.tarea_destino_id
        WHERE t.proyecto_id = $1`,
      [proyectoId],
    ),
  ]);

  // Mapear dependencias a cada tarea
  const visibles = new Set(tareas.map((t) => t.id));
  const depMap = new Map<string, string[]>();
  for (const dep of dependencias) {
    if (!visibles.has(dep.tarea_origen_id)) continue;
    const arr = depMap.get(dep.tarea_destino_id) ?? [];
    arr.push(dep.tarea_origen_id);
    depMap.set(dep.tarea_destino_id, arr);
  }

  const tareasGantt: TareaGantt[] = tareas.map((t) => ({
    id: t.id,
    proyecto_id: t.proyecto_id,
    fase_id: t.fase_id,
    fase_nombre: t.fase_nombre,
    tarea_padre_id: t.tarea_padre_id,
    titulo: t.titulo,
    descripcion: t.descripcion,
    estado: t.estado,
    prioridad: t.prioridad,
    fecha_inicio: t.fecha_inicio ?? new Date().toISOString().slice(0, 10),
    fecha_limite: t.fecha_limite ?? new Date().toISOString().slice(0, 10),
    progreso: t.progreso,
    horas_estimadas: t.horas_estimadas,
    horas_reales: t.horas_reales,
    es_hito: t.es_hito,
    asignados: t.asignados,
    dependencias_ids: depMap.get(t.id) ?? [],
  }));

  return {
    id: proyecto.id,
    nombre: proyecto.nombre,
    descripcion: proyecto.descripcion,
    responsable: proyecto.responsable,
    responsable_id: proyecto.responsable_id,
    responsable_foto: urlDeAvatar(proyecto.responsable_foto),
    estado: proyecto.estado,
    fecha_inicio: proyecto.fecha_inicio,
    fecha_fin: proyecto.fecha_fin,
    fases,
    hitos,
    tareas: tareasGantt,
  };
}
