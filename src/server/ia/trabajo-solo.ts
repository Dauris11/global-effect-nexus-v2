import { registrar } from "@/lib/auditoria";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";
import { guardarMensajeEnConversacion } from "@/server/ia/conversaciones";
import { laborableTras } from "@/server/ia/preparar";
import { guardarRecordatorios } from "@/server/push/recordatorios";

/**
 * Lo que Elly hace SIN pedir permiso (nivel «lo hace y avisa», aprobado el 26 dic 2026): crear tareas internas, tenerlas
 * al día, cerrarlas cuando ya no hacen falta, y el reporte de la semana. Nunca toca expedientes, notas ni dinero.
 */

type TareaElly = { clave: string; para: string; titulo: string; descripcion: string; entidad?: { tipo: "proyecto"; id: string }; unaVez?: true };

/** Una sola tarea por persona con toda la lista dentro: once tareas iguales no ayudan a nadie. */
async function tareasQueHacenFalta(): Promise<TareaElly[]> {
  const [evidencias, expedientes, proyectos, averias] = await Promise.all([
    consultar<{ usuario_id: string; n: number; lista: string }>(
      `SELECT v.facilitador_id AS usuario_id, count(*)::int AS n, string_agg('• ' || l.nombre || ' · ' || to_char(v.fecha_visita, 'DD/MM/YYYY'), E'\\n' ORDER BY v.fecha_visita) AS lista
         FROM habitudes_visita_evidencia v JOIN habitudes_liceo l ON l.id = v.liceo_id JOIN usuario u ON u.id = v.facilitador_id AND u.activo
        WHERE v.estado <> 'borrador' AND coalesce(array_length(v.fotos_urls, 1), 0) = 0 GROUP BY 1`,
    ),
    // Lo que nadie puede resolver desde el portal: hay que llamar al estudiante.
    consultar<{ usuario_id: string; n: number; lista: string }>(
      `SELECT quien.id AS usuario_id, x.n, x.lista
         FROM (SELECT count(*)::int AS n, string_agg('• ' || nombre || ': ' || concat_ws(', ', CASE WHEN universidad_id IS NULL THEN 'universidad' END, CASE WHEN nullif(email::text, '') IS NULL THEN 'correo' END), E'\\n' ORDER BY nombre) AS lista
                 FROM estudiante WHERE estado IN ('activo', 'postulado', 'academia_liderazgo') AND (universidad_id IS NULL OR (usuario_id IS NULL AND nullif(email::text, '') IS NULL))) x
         CROSS JOIN LATERAL (SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre = 'admin' ORDER BY u.created_at LIMIT 1) quien
        WHERE x.n > 0`,
    ),
    consultar<{ id: string; nombre: string; usuario_id: string }>(
      `SELECT p.id, p.nombre, p.responsable_id AS usuario_id FROM proyecto p JOIN usuario u ON u.id = p.responsable_id AND u.activo
        WHERE p.fecha_fin < (now() AT TIME ZONE 'America/Santo_Domingo')::date AND coalesce(p.progreso, 0) < 100 AND p.estado NOT IN ('completado', 'cancelado')
          AND NOT EXISTS (SELECT 1 FROM tarea t WHERE t.proyecto_id = p.id AND t.estado NOT IN ('completada', 'cancelada') AND NOT coalesce(t.metadata, '{}'::jsonb) ? 'elly')`,
    ),
    // Una avería no se resuelve sola en la base: la tarea la cierra quien mandó la guagua al taller.
    consultar<{ id: string; usuario_id: string; tipo: string; descripcion: string; chofer: string; fecha: string }>(
      `SELECT i.id, quien.id AS usuario_id, i.tipo, i.descripcion, u.nombre AS chofer, to_char(i.creado_en AT TIME ZONE 'America/Santo_Domingo', 'DD/MM/YYYY') AS fecha
         FROM transporte_incidencia i JOIN usuario u ON u.id = i.chofer_id
         CROSS JOIN LATERAL (SELECT a.id FROM usuario a JOIN rol r ON r.id = a.rol_id WHERE a.activo AND r.nombre = 'admin' ORDER BY a.created_at LIMIT 1) quien
        WHERE i.tipo IN ('averia_mecanica', 'accidente') AND i.creado_en > now() - interval '7 days'`,
    ),
  ]);

  return [
    ...evidencias.map((e) => ({ clave: `evidencias:${e.usuario_id}`, para: e.usuario_id, titulo: `Subir las fotos de ${e.n} ${e.n === 1 ? "visita" : "visitas"}`, descripcion: `Estas visitas no tienen fotos:\n${e.lista}` })),
    ...expedientes.map((e) => ({ clave: "expedientes", para: e.usuario_id, titulo: `Llamar a ${e.n} ${e.n === 1 ? "estudiante" : "estudiantes"} para completar su expediente`, descripcion: `Lo que falta de cada uno:\n${e.lista}` })),
    ...proyectos.map((p) => ({ clave: `proyecto:${p.id}`, para: p.usuario_id, titulo: `Definir el próximo paso de «${p.nombre}»`.slice(0, 160), descripcion: "El proyecto pasó su fecha y no tiene ninguna tarea abierta.", entidad: { tipo: "proyecto" as const, id: p.id } })),
    ...averias.map((a) => ({ clave: `guagua:${a.id}`, para: a.usuario_id, titulo: a.tipo === "accidente" ? "Dar seguimiento al accidente de la guagua" : "Mandar a revisar la guagua", descripcion: `${a.chofer} lo reportó el ${a.fecha}: ${a.descripcion}`, unaVez: true as const })),
  ];
}

/** Crea las que faltan, actualiza la lista de las que siguen y cierra las que ya se resolvieron. Devuelve cuántas nuevas por persona. */
export async function tareasDeElly(hoy: string, soloA?: string[]): Promise<Map<string, number>> {
  const quiere = (await tareasQueHacenFalta()).filter((t) => !soloA || soloA.includes(t.para));
  const abiertas = await consultar<{ id: string; clave: string; titulo: string; descripcion: string | null; para: string | null; asignados: string[]; activos: string[] }>(
    `SELECT t.id, t.metadata->>'elly' AS clave, t.titulo, t.descripcion, t.metadata->>'para' AS para,
            ARRAY(SELECT ta.usuario_id::text FROM tarea_asignado ta WHERE ta.tarea_id = t.id) AS asignados,
            ARRAY(SELECT ta.usuario_id::text FROM tarea_asignado ta JOIN usuario u ON u.id = ta.usuario_id WHERE ta.tarea_id = t.id AND u.activo) AS activos
       FROM tarea t
      WHERE t.metadata ? 'elly' AND t.estado NOT IN ('completada', 'cancelada')
        AND ($1::uuid[] IS NULL OR EXISTS (SELECT 1 FROM tarea_asignado ta WHERE ta.tarea_id = t.id AND ta.usuario_id = ANY($1::uuid[])))`,
    [soloA ?? null],
  );
  const nuevas = new Map<string, number>();

  for (const t of quiere) {
    const ya = abiertas.find((a) => a.clave === t.clave);
    const descripcion = t.descripcion.slice(0, 900);

    if (ya) {
      if (ya.titulo !== t.titulo || ya.descripcion !== descripcion) await consultar("UPDATE tarea SET titulo = $2, descripcion = $3 WHERE id = $1", [ya.id, t.titulo, descripcion]);
      // Pasa a otra persona si quien la tenía ya no está, o si ahora le toca a otra y sigue en manos de la de antes.
      // Si alguien del equipo la reasignó a mano, se respeta.
      if (ya.activos.length === 0 || (ya.para !== null && ya.para !== t.para && ya.activos.includes(ya.para))) {
        await enTransaccion(async (c) => {
          await c.query("DELETE FROM tarea_asignado WHERE tarea_id = $1 AND (usuario_id = $2 OR usuario_id IN (SELECT id FROM usuario WHERE NOT activo))", [ya.id, ya.para]);
          await c.query("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [ya.id, t.para]);
          await c.query("UPDATE tarea SET metadata = metadata || jsonb_build_object('para', $2::text) WHERE id = $1", [ya.id, t.para]);
        });
        await registrar({ usuarioId: null, accion: "tarea.reasignada", entidad: "tarea", entidadId: ya.id, datos: { por: "elly", clave: t.clave, a: t.para } });
        if (!ya.asignados.includes(t.para)) nuevas.set(t.para, (nuevas.get(t.para) ?? 0) + 1);
      }
      continue;
    }
    // Si alguien la canceló o la dio por hecha sin resolverla, se le da una semana antes de volver a pedirla.
    if (await consultarUna("SELECT 1 FROM tarea WHERE metadata->>'elly' = $1 AND ($2::boolean OR updated_at > now() - interval '7 days')", [t.clave, t.unaVez ?? false])) continue;

    const id = await enTransaccion(async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO tarea (titulo, descripcion, visibilidad, prioridad, fecha_limite, estado, entidad_tipo, entidad_id, metadata)
         VALUES ($1, $2, 'asignados', 'media', $3::date, 'por_hacer', $4, $5::uuid, jsonb_build_object('elly', $6::text, 'para', $7::text)) RETURNING id`,
        [t.titulo, descripcion, laborableTras(hoy, 3), t.entidad?.tipo ?? null, t.entidad?.id ?? null, t.clave, t.para],
      );
      await c.query("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2)", [rows[0].id, t.para]);
      return rows[0].id;
    });
    await registrar({ usuarioId: null, accion: "tarea.creada", entidad: "tarea", entidadId: id, datos: { por: "elly", clave: t.clave } });
    nuevas.set(t.para, (nuevas.get(t.para) ?? 0) + 1);
  }

  for (const a of abiertas.filter((x) => !x.clave.startsWith("guagua:") && !quiere.some((t) => t.clave === x.clave))) {
    await consultar("UPDATE tarea SET estado = 'completada', progreso = 100 WHERE id = $1", [a.id]);
    await registrar({ usuarioId: null, accion: "tarea.completada", entidad: "tarea", entidadId: a.id, datos: { por: "elly", clave: a.clave } });
  }

  return nuevas;
}

type Cifras = {
  desde: string; hasta: string; cerradas: number; vencidas: number; quienes: string | null; recibidas: number; resueltas: number; esperando: number; vieja: number | null;
  expedientes: number; visitas: number; impactados: number; elly: number; sola: number; platos: number; viajes: number; incidencias: number; cartas: number; sin_carta: number; proyectos: string | null;
};

const cifrasDeLaSemana = (hoy: string) =>
  consultarUna<Cifras>(
    `WITH s AS (SELECT $1::date - 7 AS desde, $1::date - 1 AS hasta, ($1::date - 7)::timestamp AT TIME ZONE 'America/Santo_Domingo' AS ini, $1::date::timestamp AT TIME ZONE 'America/Santo_Domingo' AS fin),
     venc AS (SELECT t.id, u.nombre FROM tarea t LEFT JOIN tarea_asignado ta ON ta.tarea_id = t.id LEFT JOIN usuario u ON u.id = ta.usuario_id
               WHERE t.estado NOT IN ('completada', 'cancelada') AND t.fecha_limite < $1::date)
     SELECT s.desde::text, s.hasta::text,
       (SELECT count(*)::int FROM tarea WHERE estado = 'completada' AND updated_at >= s.ini AND updated_at < s.fin) AS cerradas,
       (SELECT count(DISTINCT id)::int FROM venc) AS vencidas,
       (SELECT string_agg(nombre || ' ' || n, ', ' ORDER BY n DESC, nombre) FROM (SELECT nombre, count(*) AS n FROM venc WHERE nombre IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 5) x) AS quienes,
       (SELECT count(*)::int FROM solicitud WHERE created_at >= s.ini AND created_at < s.fin) AS recibidas,
       (SELECT count(*)::int FROM solicitud WHERE resuelta_en >= s.ini AND resuelta_en < s.fin) AS resueltas,
       (SELECT count(*)::int FROM solicitud WHERE estado IN ('solicitado', 'enviada', 'en_revision', 'pendiente_direccion')) AS esperando,
       (SELECT max($1::date - created_at::date)::int FROM solicitud WHERE estado IN ('solicitado', 'enviada', 'en_revision', 'pendiente_direccion')) AS vieja,
       (SELECT count(*)::int FROM estudiante WHERE created_at >= s.ini AND created_at < s.fin) AS expedientes,
       (SELECT count(*)::int FROM habitudes_visita_evidencia WHERE estado <> 'borrador' AND fecha_visita BETWEEN s.desde AND s.hasta) AS visitas,
       (SELECT coalesce(sum(estudiantes_impactados), 0)::int FROM habitudes_visita_evidencia WHERE estado <> 'borrador' AND fecha_visita BETWEEN s.desde AND s.hasta) AS impactados,
       (SELECT count(*)::int FROM ai_accion WHERE estado = 'ejecutada' AND aprobador_id IS NOT NULL AND updated_at >= s.ini AND updated_at < s.fin) AS elly,
       (SELECT count(*)::int FROM tarea WHERE metadata ? 'elly' AND created_at >= s.ini AND created_at < s.fin) AS sola,
       (SELECT count(*)::int FROM inscripcion_comida WHERE estado = 'inscrito' AND fecha BETWEEN s.desde AND s.hasta) AS platos,
       (SELECT count(*)::int FROM transporte_viaje WHERE estado = 'completado' AND fecha BETWEEN s.desde AND s.hasta) AS viajes,
       (SELECT count(*)::int FROM transporte_incidencia WHERE creado_en >= s.ini AND creado_en < s.fin) AS incidencias,
       (SELECT count(*)::int FROM correo_patrocinador WHERE estado = 'reenviado' AND coalesce(revisado_en, creado_en) >= s.ini AND coalesce(revisado_en, creado_en) < s.fin) AS cartas,
       (SELECT count(DISTINCT e.id)::int FROM estudiante e JOIN asignacion_beca b ON b.estudiante_id = e.id AND b.estado = 'activo'
         WHERE e.estado = 'activo' AND NOT EXISTS (SELECT 1 FROM correo_patrocinador c WHERE c.estudiante_id = e.id AND c.mes = to_char(s.hasta, 'YYYY-MM') AND c.estado IN ('reenviado', 'retenido'))) AS sin_carta,
       (SELECT string_agg(nombre || ' (' || coalesce(progreso, 0) || ' %)', ', ' ORDER BY fecha_fin) FROM proyecto WHERE fecha_fin < $1::date AND coalesce(progreso, 0) < 100 AND estado NOT IN ('completado', 'cancelado')) AS proyectos
     FROM s`,
    [hoy],
  );

function redactar(c: Cifras, en: boolean): string {
  const L = (es: string, ing: string) => (en ? ing : es);
  return [
    `**${L("Tareas", "Tasks")}**`,
    `- ${L("Cerradas", "Closed")}: ${c.cerradas}`,
    `- ${L("Vencidas sin cerrar", "Overdue and open")}: ${c.vencidas}${c.quienes ? ` (${c.quienes})` : ""}`,
    "", `**${L("Solicitudes", "Requests")}**`,
    `- ${L("Recibidas", "Received")}: ${c.recibidas} · ${L("resueltas", "resolved")}: ${c.resueltas}`,
    `- ${L("Esperando", "Waiting")}: ${c.esperando}${c.vieja ? L(`, la más vieja desde hace ${c.vieja} días`, `, the oldest for ${c.vieja} days`) : ""}`,
    "", `**${L("Estudiantes y liceos", "Students and schools")}**`,
    `- ${L("Expedientes nuevos", "New student files")}: ${c.expedientes}`,
    `- ${L("Visitas de Habitudes", "Habitudes visits")}: ${c.visitas} (${c.impactados} ${L("estudiantes", "students")})`,
    "", `**${L("Patrocinadores", "Sponsors")}**`,
    `- ${L("Cartas enviadas", "Letters sent")}: ${c.cartas} · ${L("becados sin carta este mes", "students with no letter this month")}: ${c.sin_carta}`,
    "", `**${L("Comedor y transporte", "Lunch and transport")}**`,
    `- ${L("Almuerzos", "Lunches")}: ${c.platos}`,
    `- ${L("Viajes", "Trips")}: ${c.viajes} · ${L("incidencias", "incidents")}: ${c.incidencias}`,
    "", `**${L("Proyectos atrasados", "Late projects")}**`, `- ${c.proyectos ?? L("Ninguno", "None")}`,
    "", `**${L("Lo que hice yo", "What I did")}**`,
    `- ${L("Con aprobación", "With approval")}: ${c.elly}`, `- ${L("Tareas que creé", "Tasks I created")}: ${c.sola}`,
  ].join("\n");
}

/** Cada lunes, a dirección y administración: la semana que cerró, como un chat de Elly al que se le puede preguntar. */
export async function reporteSemanal(hoy: string, soloA?: string[]): Promise<number> {
  if (new Date(`${hoy}T12:00:00Z`).getUTCDay() !== 1) return 0;

  const personas = await consultar<{ id: string; idioma: string }>(
    `SELECT u.id, u.idioma FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.activo AND r.nombre IN ('owner', 'admin') AND ($1::uuid[] IS NULL OR u.id = ANY($1::uuid[]))
        AND NOT EXISTS (SELECT 1 FROM push_recordatorio p WHERE p.clave = 'elly:semana:' || $2 || ':' || u.id::text)`,
    [soloA ?? null, hoy],
  );
  const cifras = personas.length > 0 ? await cifrasDeLaSemana(hoy) : null;
  if (!cifras) return 0;
  let enviados = 0;

  for (const p of personas) {
    const en = p.idioma === "en";
    const rango = `${fechaCorta(cifras.desde, en ? "en" : "es")} – ${fechaCorta(cifras.hasta, en ? "en" : "es")}`;
    const titulo = `${en ? "Week report" : "Reporte de la semana"} · ${rango}`;
    const chat = await consultarUna<{ id: string }>("INSERT INTO conversacion_ia (usuario_id, ambito, titulo) VALUES ($1, 'interno', $2) RETURNING id", [p.id, titulo]);
    await guardarMensajeEnConversacion(chat!.id, "assistant", redactar(cifras, en));
    enviados += await guardarRecordatorios([
      { clave: `elly:semana:${hoy}:${p.id}`, usuario_id: p.id, titulo: en ? "Your week report is ready" : "Tu reporte de la semana está listo", mensaje: rango, tipo: "recordatorio", enlace: `/chat-ia?chat=${chat!.id}` },
    ]);
  }

  return enviados;
}
