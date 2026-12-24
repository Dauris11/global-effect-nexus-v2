import { consultar } from "@/lib/db";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { fotoDeUsuario, fotoPorNombre } from "@/server/personas/foto";

/** Una persona con la URL de su foto ya armada; `foto: null` → avatar por defecto. */
export type PersonaFoto = { nombre: string; foto: string | null };

/** Pasa las rutas del bucket a URL; el cliente no puede llamar a `urlDeAvatar`. */
const conUrls = (personas: PersonaFoto[] | null): PersonaFoto[] =>
  (personas ?? []).map((p) => ({ nombre: p.nombre, foto: urlDeAvatar(p.foto) }));

/**
 * Operaciones: el tablero de tareas y los proyectos que las agrupan.
 *
 * QUIÉN VE QUÉ TAREA. Aquí es donde `tarea.visibilidad` empieza a significar
 * algo. La columna existe desde la 0009 y hasta ahora no la miraba ninguna
 * pantalla: el calendario enseña las tareas ASIGNADAS a quien mira y punto, sin
 * consultarla. En un tablero de equipo esa regla no sirve —un tablero donde
 * cada uno ve solo lo suyo no es un tablero—, así que:
 *
 *   · `visibilidad = 'todos'`    → la ve cualquiera con `operaciones.leer`.
 *   · `visibilidad = 'asignados'` → solo quien la tiene asignada.
 *   · Con `operaciones.escribir` se ven todas: coordinación gestiona el
 *     conjunto, y un tablero con huecos no se puede coordinar.
 *
 * La condición va en el WHERE y no en el cliente. Filtrar en el navegador
 * significaría mandarle las tareas que no debe ver y confiar en que no mire.
 */

/*
 * Las columnas viven en `@/lib/operaciones` y no aquí: el tablero es cliente y
 * necesita ese valor, y de este archivo solo puede importar tipos —importar un
 * valor le metería el driver `pg` en el navegador—. Ahí está explicado.
 */

export type TareaTablero = {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: string;
  prioridad: string;
  visibilidad: string;
  fecha_limite: string | null;
  proyecto_id: string | null;
  proyecto: string | null;
  actividad_id: string | null;
  actividad: string | null;
  /** Hoy y esta semana, ya calculados en el día de la Fundación. */
  es_hoy: boolean;
  esta_semana: boolean;
  /** Nombres de quienes la llevan, ya unidos. Vacío si no hay nadie. */
  asignados: string | null;
  /** Los mismos asignados, cada uno con su foto. */
  asignados_personas: PersonaFoto[];
  /** Si la fecha límite ya pasó y la tarea sigue abierta. Lo decide la base. */
  vencida: boolean;
};

/**
 * Las tareas del tablero.
 *
 * `cancelada` no entra: el tablero tiene tres columnas y una tarea cancelada no
 * está en ninguna de ellas. Sigue en la base y se ve en el calendario y en los
 * informes; lo que no hace es ocupar sitio en el trabajo del día.
 *
 * Los asignados se agregan con `string_agg` y no con un JOIN suelto: una tarea
 * con tres personas saldría tres veces, y una tarjeta repetida en un tablero es
 * peor que una sin nombres.
 */
export async function tareasDelTablero({
  usuarioId,
  puedeTodo,
  soloMias = false,
  asignadasPorMi = false,
  proyectoId = null,
}: {
  usuarioId: string;
  /** `operaciones.escribir`: ve el tablero completo. */
  puedeTodo: boolean;
  /** «Mis tareas»: solo las que tengo asignadas, sea cual sea mi permiso. */
  soloMias?: boolean;
  /** «Las que asigné»: las que repartí a otras personas y no tengo yo. */
  asignadasPorMi?: boolean;
  /** Solo las de un proyecto (detalle del proyecto, agrupadas por actividad). Con las mismas reglas de visibilidad. */
  proyectoId?: string | null;
}): Promise<TareaTablero[]> {
  const filas = await consultar<TareaTablero>(
    `SELECT t.id,
            t.titulo,
            t.descripcion,
            t.estado,
            coalesce(t.prioridad, 'media') AS prioridad,
            t.visibilidad,
            t.fecha_limite::text AS fecha_limite,
            t.proyecto_id,
            p.nombre AS proyecto,
            t.actividad_id,
            a.nombre AS actividad,
            (t.fecha_limite = (now() AT TIME ZONE 'America/Santo_Domingo')::date) AS es_hoy,
            (t.fecha_limite BETWEEN (now() AT TIME ZONE 'America/Santo_Domingo')::date
                                AND (now() AT TIME ZONE 'America/Santo_Domingo')::date + 6) AS esta_semana,
            (SELECT string_agg(u.nombre, ', ' ORDER BY u.nombre)
               FROM tarea_asignado ta
               JOIN usuario u ON u.id = ta.usuario_id
              WHERE ta.tarea_id = t.id) AS asignados,
            (SELECT json_agg(json_build_object('nombre', u.nombre, 'foto', ${fotoDeUsuario("u")})
                             ORDER BY u.nombre)
               FROM tarea_asignado ta
               JOIN usuario u ON u.id = ta.usuario_id
              WHERE ta.tarea_id = t.id) AS asignados_personas,
            (t.fecha_limite IS NOT NULL
             AND t.fecha_limite < (now() AT TIME ZONE 'America/Santo_Domingo')::date
             AND t.estado IN ('por_hacer', 'pendiente', 'en_progreso', 'en_revision')) AS vencida
       FROM tarea t
       LEFT JOIN proyecto p ON p.id = t.proyecto_id
       LEFT JOIN actividad a ON a.id = t.actividad_id
      WHERE t.estado IN ('por_hacer', 'pendiente', 'en_progreso', 'en_revision', 'completada')
        AND (CASE WHEN $5::boolean
                  THEN EXISTS (SELECT 1 FROM tarea_asignado ta
                                WHERE ta.tarea_id = t.id AND ta.asignado_por = $1)
                       AND NOT EXISTS (SELECT 1 FROM tarea_asignado ta
                                        WHERE ta.tarea_id = t.id AND ta.usuario_id = $1)
                  WHEN $3::boolean
                  THEN EXISTS (SELECT 1 FROM tarea_asignado ta
                                WHERE ta.tarea_id = t.id AND ta.usuario_id = $1)
                  ELSE ($2::boolean
             OR t.visibilidad = 'todos'
             OR EXISTS (SELECT 1 FROM tarea_asignado ta
                         WHERE ta.tarea_id = t.id
                           AND ta.usuario_id = $1))
             END)
        AND ($4::uuid IS NULL OR t.proyecto_id = $4::uuid)
      ORDER BY CASE coalesce(t.prioridad, 'media')
                 WHEN 'urgente' THEN 0
                 WHEN 'alta'    THEN 1
                 WHEN 'media'   THEN 2
                 ELSE 3
               END,
               t.fecha_limite NULLS LAST,
               t.created_at`,
    [usuarioId, puedeTodo, soloMias, proyectoId, asignadasPorMi],
  );
  return filas.map((f) => ({ ...f, asignados_personas: conUrls(f.asignados_personas) }));
}

export type ProyectoConAvance = {
  id: string;
  nombre: string;
  descripcion: string | null;
  responsable: string | null;
  /** URL de la foto del responsable; `null` → avatar por defecto. */
  responsable_foto: string | null;
  estado: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  /** Tareas del proyecto que no están canceladas, y cuántas están hechas. */
  tareas: number;
  hechas: number;
};

/**
 * Los proyectos con su avance REAL.
 *
 * `proyecto.progreso` existe en la tabla y no se usa para esto: es un número
 * que alguien escribió a mano y que se queda viejo en cuanto el equipo cierra
 * una tarea. El avance que se enseña se cuenta —tareas completadas sobre
 * tareas vivas—, que es lo que `admin.newProject.progressHint` ya promete:
 * "el avance se calcula solo".
 *
 * Las canceladas no cuentan en el denominador: si contaran, cancelar una tarea
 * haría BAJAR el avance del proyecto, que es exactamente al revés de lo que
 * significa cancelarla.
 */
export async function proyectosConAvance(): Promise<ProyectoConAvance[]> {
  // `proyecto.responsable` es TEXTO (lo que se escribió en el formulario); si hay
  // `responsable_id` manda la cuenta, si no se busca una cuenta con ese nombre.
  const filas = await consultar<ProyectoConAvance>(
    `SELECT p.id,
            p.nombre,
            p.descripcion,
            p.responsable,
            COALESCE((SELECT ${fotoDeUsuario("ur")} FROM usuario ur WHERE ur.id = p.responsable_id),
                     ${fotoPorNombre("p.responsable")}) AS responsable_foto,
            p.estado,
            p.fecha_inicio::text AS fecha_inicio,
            p.fecha_fin::text    AS fecha_fin,
            (SELECT count(*)::int FROM tarea t
              WHERE t.proyecto_id = p.id AND t.estado <> 'cancelada') AS tareas,
            (SELECT count(*)::int FROM tarea t
              WHERE t.proyecto_id = p.id AND t.estado = 'completada') AS hechas
       FROM proyecto p
      ORDER BY p.estado, p.fecha_fin NULLS LAST, p.nombre`,
  );
  return filas.map((f) => ({ ...f, responsable_foto: urlDeAvatar(f.responsable_foto) }));
}

export type OpcionOperaciones = { id: string; nombre: string };

/** Los proyectos, para el desplegable del formulario de tarea. */
export async function proyectosSimples(): Promise<OpcionOperaciones[]> {
  return consultar<OpcionOperaciones>(
    `SELECT id, nombre
       FROM proyecto
      WHERE estado <> 'completado'
      ORDER BY nombre`,
  );
}

/**
 * A quién se le puede asignar una tarea.
 *
 * Solo cuentas activas, y sin estudiantes: una tarea de operaciones es trabajo
 * del equipo de la Fundación. Un estudiante tiene sus entregas en el aula
 * virtual, que es otra cosa y otra tabla.
 */
export async function usuariosAsignables(): Promise<OpcionOperaciones[]> {
  return consultar<OpcionOperaciones>(
    `SELECT u.id, u.nombre
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
      WHERE u.activo
        AND r.nombre NOT IN ('estudiante', 'developer')
      ORDER BY u.nombre`,
  );
}

export type ActividadProyecto = {
  id: string;
  proyecto_id: string;
  nombre: string;
  estado: string;
  prioridad: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  responsable_id: string | null;
  responsable: string | null;
  responsable_foto: string | null;
  tareas: number;
  hechas: number;
};

/** Las actividades de un proyecto con el conteo de sus tareas (sin canceladas). */
export async function actividadesDeProyecto(proyectoId: string): Promise<ActividadProyecto[]> {
  const filas = await consultar<ActividadProyecto>(
    `SELECT a.id, a.proyecto_id, a.nombre, a.estado, a.prioridad,
            a.fecha_inicio::text AS fecha_inicio,
            a.fecha_fin::text    AS fecha_fin,
            a.responsable_id,
            u.nombre AS responsable,
            ${fotoDeUsuario("u")} AS responsable_foto,
            (SELECT count(*)::int FROM tarea t
              WHERE t.actividad_id = a.id AND t.estado <> 'cancelada') AS tareas,
            (SELECT count(*)::int FROM tarea t
              WHERE t.actividad_id = a.id AND t.estado = 'completada') AS hechas
       FROM actividad a
       LEFT JOIN usuario u ON u.id = a.responsable_id
      WHERE a.proyecto_id = $1
      ORDER BY a.fecha_inicio NULLS LAST, a.created_at`,
    [proyectoId],
  );
  return filas.map((f) => ({ ...f, responsable_foto: urlDeAvatar(f.responsable_foto) }));
}

export type OpcionActividad = { id: string; nombre: string; proyecto_id: string };

/** Las actividades vivas, para el desplegable del formulario de tarea. */
export async function actividadesSimples(): Promise<OpcionActividad[]> {
  return consultar<OpcionActividad>(
    `SELECT id, nombre, proyecto_id
       FROM actividad
      WHERE estado <> 'completado'
      ORDER BY nombre`,
  );
}
