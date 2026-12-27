import { claveDeClase, type OrigenClase } from "@/lib/clases";
import { consultar } from "@/lib/db";
import { EXAMEN_PUBLICADO } from "@/server/compartidos/archivo-entrega";
import { proyectarClasesEnRango } from "@/lib/horarios";
import { parametros } from "@/server/parametros/consultas";

/**
 * Los recordatorios que nadie escribe a mano: clase que empieza, tarea por vencer, reunión y servicio del mes, carta al
 * patrocinador y prematrícula. Cada uno se deja en la campana y de ahí sale al teléfono como cualquier otro aviso
 * (`despacho.ts`): un solo camino, y el número del icono cuadra con lo que hay en la campana.
 *
 * La clave de cada recordatorio lleva la fecha a la que se refiere: no se repite, y si algo se reprograma se avisa otra
 * vez. Clave y aviso se guardan en la misma sentencia para que un corte no deje la clave gastada sin aviso.
 */
export type Recordatorio = { clave: string; usuario_id: string; titulo: string; mensaje: string; tipo: "clase" | "tarea" | "reunion" | "recordatorio"; enlace: string };

const AHORA = "(now() AT TIME ZONE 'America/Santo_Domingo')";
const HOY = `${AHORA}::date`;
const MINUTOS_CLASE = 30;
/** Lo que no depende de una hora concreta no despierta a nadie. */
const HORA_DESDE = 7;
const HORA_HASTA = 21;
/** Días que faltan para la fecha límite en los que se recuerda. */
const DIAS_SERVICIO = [7, 2, 0];
const DIAS_CARTA = [5, 2, 0];

const cuando = (dias: number) => (dias === 0 ? "hoy" : dias === 1 ? "mañana" : `en ${dias} días`);

/** Guarda los que no se habían mandado. Devuelve cuántos son nuevos. */
export async function guardarRecordatorios(lista: readonly Recordatorio[]): Promise<number> {
  if (lista.length === 0) return 0;
  const filas = await consultar(
    `WITH r AS (
       SELECT DISTINCT ON (clave) * FROM jsonb_to_recordset($1::jsonb)
         AS x(clave text, usuario_id uuid, titulo text, mensaje text, tipo text, enlace text)
     ), nuevas AS (
       INSERT INTO push_recordatorio (clave) SELECT clave FROM r ON CONFLICT DO NOTHING RETURNING clave
     )
     INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
     SELECT r.usuario_id, r.titulo, r.mensaje, r.tipo, r.enlace FROM r JOIN nuevas USING (clave) JOIN usuario u ON u.id = r.usuario_id AND u.activo
     RETURNING id`,
    [JSON.stringify(lista)],
  );

  return filas.length;
}

/** Reunión, a los minutos que eligió quien la agendó (0212). Fecha y hora juntas: el aviso puede cruzar la medianoche. */
async function deReuniones(): Promise<Recordatorio[]> {
  const filas = await consultar<{ id: string; usuario_id: string; titulo: string; fecha: string; hora: string; es_hoy: boolean; nativa: boolean; lee: boolean }>(
    `SELECT DISTINCT r.id, u.usuario_id, r.titulo, to_char(r.fecha, 'YYYY-MM-DD') AS fecha, to_char(r.hora_inicio, 'HH24:MI') AS hora,
            r.fecha = ${HOY} AS es_hoy, coalesce(r.plataforma = 'nativa', false) AS nativa,
            EXISTS (SELECT 1 FROM usuario us JOIN rol_permiso rp ON rp.rol_id = us.rol_id JOIN permiso p ON p.id = rp.permiso_id
                     WHERE us.id = u.usuario_id AND p.codigo = 'reuniones.leer') AS lee
       FROM reunion r
       JOIN LATERAL (
              SELECT r.organizador_usuario_id AS usuario_id
              UNION SELECT coalesce(rp.usuario_id, e.usuario_id)
                      FROM reunion_participante rp LEFT JOIN estudiante e ON e.id = rp.estudiante_id
                     WHERE rp.reunion_id = r.id
            ) u ON u.usuario_id IS NOT NULL
      WHERE r.estado IN ('programada', 'reprogramada') AND r.recordatorio_min IS NOT NULL
        AND r.fecha BETWEEN ${HOY} AND ${HOY} + 1
        AND (r.fecha + r.hora_inicio) BETWEEN ${AHORA} AND ${AHORA} + make_interval(mins => r.recordatorio_min)`,
  );

  return filas.map((r) => ({
    clave: `reunion:${r.id}:${r.fecha}T${r.hora}:${r.usuario_id}`,
    usuario_id: r.usuario_id,
    titulo: `Recordatorio: ${r.titulo}`,
    mensaje: `Empieza ${r.es_hoy ? "hoy" : "mañana"} a las ${r.hora}`,
    tipo: "reunion",
    // La sala nativa la abre cualquier convocado; si no, a la lista de reuniones o al calendario según su rol.
    enlace: r.nativa ? `/calendario/reuniones/sala/${r.id}` : r.lee ? "/calendario/reuniones" : "/calendario",
  }));
}

/** Clases que empiezan en la próxima media hora, para quien las toma y para quien las da. Mismas reglas que su calendario. */
async function deClases(hoy: string, minutoDelDia: number): Promise<Recordatorio[]> {
  const filas = await consultar<{ id: string; origen: OrigenClase; usuario_id: string; docente: boolean; nombre: string; horario: string; aula: string | null; desde: string; hasta: string }>(
    `SELECT m.id, 'universidad' AS origen, e.usuario_id, false AS docente, m.nombre, m.horario, m.aula, p.fecha_inicio::text AS desde, p.fecha_fin::text AS hasta
       FROM inscripcion i JOIN materia m ON m.id = i.materia_id JOIN periodo p ON p.id = i.periodo_id JOIN estudiante e ON e.id = i.estudiante_id
      WHERE i.estado = 'activa' AND e.estado = 'activo' AND e.usuario_id IS NOT NULL AND m.horario IS NOT NULL AND NOT coalesce(p.no_se_dara, false) AND ${HOY} BETWEEN p.fecha_inicio AND p.fecha_fin
     UNION ALL
     SELECT m.id, 'g360', e.usuario_id, false, m.nombre, m.horario, m.aula, p.fecha_inicio::text, p.fecha_fin::text
       FROM inscripcion_360 i JOIN materia_360 m ON m.id = i.materia_id JOIN periodo p ON p.id = i.periodo_id JOIN estudiante e ON e.id = i.estudiante_id
      WHERE i.estado IN ('cursando', 'prematriculada') AND e.estado = 'activo' AND e.usuario_id IS NOT NULL AND m.horario IS NOT NULL AND NOT coalesce(p.no_se_dara, false) AND ${HOY} BETWEEN p.fecha_inicio AND p.fecha_fin
     UNION ALL
     SELECT m.id, 'universidad', m.profesor_usuario_id, true, m.nombre, m.horario, m.aula, p.fecha_inicio::text, p.fecha_fin::text
       FROM materia m JOIN periodo p ON p.id = m.periodo_id
      WHERE m.profesor_usuario_id IS NOT NULL AND m.estado = 'activa' AND m.horario IS NOT NULL AND NOT coalesce(p.no_se_dara, false) AND ${HOY} BETWEEN p.fecha_inicio AND p.fecha_fin
     UNION ALL
     SELECT m.id, 'g360', m.docente_id, true, m.nombre, m.horario, m.aula, p.fecha_inicio::text, p.fecha_fin::text
       FROM materia_360 m CROSS JOIN periodo p
      WHERE m.docente_id IS NOT NULL AND m.activa AND m.horario IS NOT NULL AND NOT coalesce(p.no_se_dara, false) AND ${HOY} BETWEEN p.fecha_inicio AND p.fecha_fin
        AND EXISTS (SELECT 1 FROM inscripcion_360 i WHERE i.materia_id = m.id AND i.periodo_id = p.id AND i.estado IN ('cursando', 'prematriculada'))`,
  );

  return filas.flatMap((f) =>
    proyectarClasesEnRango({ clases: [{ id: f.id, nombre: f.nombre, horario: f.horario, aula: f.aula, fechaInicio: f.desde, fechaFin: f.hasta }], desde: hoy, hasta: hoy }).flatMap((c): Recordatorio[] => {
      const [h, m] = (c.hora ?? "").split(":").map(Number);
      const faltan = h * 60 + m - minutoDelDia;

      // Sin hora escrita en el horario, `faltan` es NaN y tampoco pasa.
      if (!(faltan > 0 && faltan <= MINUTOS_CLASE)) return [];

      return [{
        clave: `clase:${f.id}:${hoy}T${c.hora}:${f.usuario_id}`,
        usuario_id: f.usuario_id,
        titulo: `Clase a las ${c.hora}: ${f.nombre}`,
        mensaje: f.aula ? `Aula ${f.aula.replace(/^aula\s+/i, "")}` : "Empieza en menos de media hora",
        tipo: "clase",
        enlace: `${f.docente ? "/portal/profesor/clases" : "/portal/estudiante/clases"}/${claveDeClase(f.origen, f.id)}`,
      }];
    }),
  );
}

/** Tareas y exámenes sin entregar: el día antes y otra vez a tres horas. Misma regla de período que el aula. */
async function deEntregas(): Promise<Recordatorio[]> {
  const filas = await consultar<{ id: string; usuario_id: string; titulo: string; materia: string | null; examen: boolean; dia: string; hora: string; es_hoy: boolean; tramo: string }>(
    `SELECT DISTINCT a.id, e.usuario_id, a.titulo, coalesce(m.nombre, m360.nombre) AS materia, a.tipo::text = 'examen' AS examen,
            to_char(a.fecha_vencimiento AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS dia,
            to_char(a.fecha_vencimiento AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS hora,
            (a.fecha_vencimiento AT TIME ZONE 'America/Santo_Domingo')::date = ${HOY} AS es_hoy,
            CASE WHEN a.fecha_vencimiento <= now() + interval '3 hours' THEN '3h' ELSE '24h' END AS tramo
       FROM asignacion a
       LEFT JOIN materia m ON m.id = a.materia_id
       LEFT JOIN materia_360 m360 ON m360.id = a.materia_360_id
       JOIN estudiante e ON e.estado = 'activo' AND e.usuario_id IS NOT NULL AND (
              EXISTS (SELECT 1 FROM inscripcion i WHERE i.materia_id = a.materia_id AND i.estudiante_id = e.id AND i.estado = 'activa')
              OR EXISTS (SELECT 1 FROM inscripcion_360 i WHERE i.materia_id = a.materia_360_id AND i.estudiante_id = e.id
                            AND i.estado IN ('cursando', 'prematriculada') AND (a.periodo_id IS NULL OR a.periodo_id = i.periodo_id)))
      WHERE a.tipo::text IN ('tarea', 'examen') AND ${EXAMEN_PUBLICADO} AND a.fecha_vencimiento > now() AND a.fecha_vencimiento <= now() + interval '24 hours'
        AND (a.fecha_publicacion IS NULL OR a.fecha_publicacion <= now())
        AND NOT EXISTS (SELECT 1 FROM entrega_estudiante x WHERE x.asignacion_id = a.id AND x.estudiante_id = e.id AND x.estado::text <> 'pendiente')`,
  );

  return filas.map((f) => ({
    clave: `entrega:${f.id}:${f.dia}T${f.hora}:${f.tramo}:${f.usuario_id}`,
    usuario_id: f.usuario_id,
    titulo: `${f.examen ? "Examen" : "Tarea"} por vencer: ${f.titulo}`,
    mensaje: `${f.materia ? `${f.materia}. ` : ""}Vence ${f.es_hoy ? "hoy" : "mañana"} a las ${f.hora}`,
    tipo: "tarea",
    enlace: "/portal/estudiante/tareas",
  }));
}

/** Tareas de trabajo que vencen hoy o mañana: un resumen por persona y día. */
async function deTareasDeTrabajo(): Promise<Recordatorio[]> {
  const filas = await consultar<{ usuario_id: string; n: number; dia: string; es_hoy: boolean; primera: string }>(
    `SELECT ta.usuario_id, count(*)::int AS n, t.fecha_limite::text AS dia, t.fecha_limite = ${HOY} AS es_hoy, min(t.titulo) AS primera
       FROM tarea t JOIN tarea_asignado ta ON ta.tarea_id = t.id
      WHERE t.fecha_limite BETWEEN ${HOY} AND ${HOY} + 1 AND t.estado NOT IN ('completada', 'cancelada')
      GROUP BY ta.usuario_id, t.fecha_limite`,
  );

  return filas.map((f) => {
    const dia = f.es_hoy ? "hoy" : "mañana";

    return {
      clave: `tareas${f.es_hoy ? "" : "-vispera"}:${f.dia}:${f.usuario_id}`,
      usuario_id: f.usuario_id,
      titulo: f.n === 1 ? `Una tarea vence ${dia}` : `${f.n} tareas vencen ${dia}`,
      mensaje: f.n === 1 ? f.primera : "Ábrelas en tu inicio.",
      tipo: "tarea" as const,
      enlace: "/inicio",
    };
  });
}

/** Reunión del mes (la víspera y el mismo día), servicio y carta al patrocinador: requisitos de la beca, solo becados. */
async function deLaBeca(): Promise<Recordatorio[]> {
  const limiteCarta = Number((await parametros())["correos.dia_limite"]);
  const filas = await consultar<{
    usuario_id: string; mes: string; faltan_reunion: number | null; hora: string | null; lugar: string | null; reunion_pasada: boolean; reunion_dia: string | null;
    faltan_servicio: number; hizo: boolean; asistio: boolean; evidencia: string | null; faltan_carta: number; debe_carta: boolean;
  }>(
    `WITH d AS (SELECT ${HOY} AS hoy, to_char(${AHORA}, 'YYYY-MM') AS mes, date_trunc('month', ${AHORA})::date AS primero)
     SELECT e.usuario_id, d.mes, re.reunion_fecha - d.hoy AS faltan_reunion, to_char(re.reunion_hora, 'HH24:MI') AS hora, re.reunion_lugar AS lugar,
            coalesce(re.reunion_fecha + re.reunion_hora < ${AHORA}, false) AS reunion_pasada, re.reunion_fecha::text AS reunion_dia,
            coalesce(f.servicio_limite, (d.primero + interval '1 month - 1 day')::date) - d.hoy AS faltan_servicio,
            coalesce(r.hizo_servicio OR r.servicio_excusado, false) AS hizo,
            EXISTS (SELECT 1 FROM cumplimiento_mensual x WHERE x.estudiante_id = e.id AND x.mes = re.mes AND (x.asistio_reunion OR x.reunion_excusada)) AS asistio,
            (SELECT v.estado FROM evidencia_servicio v WHERE v.estudiante_id = e.id AND v.mes = d.mes ORDER BY v.creado_en DESC LIMIT 1) AS evidencia,
            d.primero + $1::int - 1 - d.hoy AS faltan_carta,
            EXISTS (SELECT 1 FROM asignacion_beca a WHERE a.estudiante_id = e.id AND a.estado = 'activo')
              AND NOT EXISTS (SELECT 1 FROM correo_patrocinador c WHERE c.estudiante_id = e.id AND c.mes = d.mes AND c.estado IN ('reenviado', 'retenido')) AS debe_carta
       FROM d CROSS JOIN estudiante e
       LEFT JOIN cumplimiento_mensual r ON r.estudiante_id = e.id AND r.mes = d.mes
       LEFT JOIN servicio_mensual_fecha f ON f.mes = d.mes
       -- Por fecha y no por mes: la víspera de una reunión del día 1 cae en el mes anterior.
       LEFT JOIN LATERAL (
              SELECT m.mes, public.fecha_reunion_mensual(m.mes) AS reunion_fecha, s.reunion_hora, s.reunion_lugar
                FROM (SELECT to_char(d.primero + n * interval '1 month', 'YYYY-MM') AS mes FROM generate_series(-1, 1) n) m
                LEFT JOIN servicio_mensual_fecha s ON s.mes = m.mes
               WHERE public.fecha_reunion_mensual(m.mes) BETWEEN d.hoy AND d.hoy + 1
               ORDER BY 2 LIMIT 1) re ON true
      WHERE e.estado = 'activo' AND e.tipo = 'becado' AND e.usuario_id IS NOT NULL`,
    [limiteCarta],
  );

  return filas.flatMap((f): Recordatorio[] => {
    const base = { usuario_id: f.usuario_id, enlace: "/portal/estudiante/servicio-mensual" };
    const lista: Recordatorio[] = [];

    if ((f.faltan_reunion === 0 || f.faltan_reunion === 1) && !f.asistio && !f.reunion_pasada) {
      lista.push({
        ...base,
        clave: `reunion-mes:${f.reunion_dia}T${f.hora ?? ""}:${f.faltan_reunion}:${f.usuario_id}`,
        titulo: `La reunión mensual es ${cuando(f.faltan_reunion)}`,
        mensaje: [f.hora && `A las ${f.hora}`, f.lugar].filter(Boolean).join(" · ") || "Es un requisito de tu beca",
        tipo: "reunion",
      });
    }
    // Con la evidencia en revisión o aprobada ya no le toca hacer nada.
    if (DIAS_SERVICIO.includes(f.faltan_servicio) && !f.hizo && (f.evidencia === null || f.evidencia === "rechazada")) {
      lista.push({
        ...base,
        clave: `servicio-mes:${f.mes}:${f.faltan_servicio}:${f.usuario_id}`,
        titulo: f.evidencia ? "Corrige la evidencia de tu servicio" : "Te falta el servicio de este mes",
        mensaje: `La fecha límite es ${cuando(f.faltan_servicio)}. Sube la evidencia en el portal.`,
        tipo: "recordatorio",
      });
    }
    if (DIAS_CARTA.includes(f.faltan_carta) && f.debe_carta) {
      lista.push({
        ...base,
        clave: `carta-mes:${f.mes}:${f.faltan_carta}:${f.usuario_id}`,
        titulo: "Te falta el correo a tu patrocinador",
        mensaje: `La fecha límite es ${cuando(f.faltan_carta)}.`,
        tipo: "recordatorio",
      });
    }

    return lista;
  });
}

/** Prematrícula a punto de cerrar, para quien todavía no eligió nada en ese período. */
async function dePrematricula(): Promise<Recordatorio[]> {
  const filas = await consultar<{ id: string; usuario_id: string; periodo: string; cierra: string }>(
    `SELECT v.id, e.usuario_id, p.nombre AS periodo, to_char(v.cierra AT TIME ZONE 'America/Santo_Domingo', 'DD/MM a las HH24:MI') AS cierra
       FROM ventana_prematricula v JOIN periodo p ON p.id = v.periodo_id
       JOIN estudiante e ON e.estado = 'activo' AND e.usuario_id IS NOT NULL
      WHERE v.activa AND v.abre <= now() AND v.cierra > now() AND v.cierra <= now() + interval '2 days'
        AND NOT EXISTS (SELECT 1 FROM inscripcion_360 i WHERE i.estudiante_id = e.id AND i.periodo_id = v.periodo_id AND i.estado <> 'retirada')
        AND NOT EXISTS (SELECT 1 FROM inscripcion i WHERE i.estudiante_id = e.id AND i.periodo_id = v.periodo_id AND i.estado <> 'retirada')`,
  );

  return filas.map((f) => ({
    clave: `prematricula:${f.id}:${f.cierra}:${f.usuario_id}`,
    usuario_id: f.usuario_id,
    titulo: "La prematrícula está por cerrar",
    mensaje: `Elige tus materias de ${f.periodo} antes del ${f.cierra}.`,
    tipo: "recordatorio",
    enlace: "/portal/estudiante/prematricula",
  }));
}

/** La prematrícula acaba de abrir: se avisa el día que abre, no el que se programó. */
async function deAperturaDePrematricula(): Promise<Recordatorio[]> {
  const filas = await consultar<{ id: string; usuario_id: string; periodo: string; cierra: string }>(
    `SELECT v.id, e.usuario_id, p.nombre AS periodo, to_char(v.cierra AT TIME ZONE 'America/Santo_Domingo', 'DD/MM a las HH24:MI') AS cierra
       FROM ventana_prematricula v JOIN periodo p ON p.id = v.periodo_id
       JOIN estudiante e ON e.estado = 'activo' AND e.usuario_id IS NOT NULL
      WHERE v.activa AND v.abre BETWEEN now() - interval '1 day' AND now() AND v.cierra > now() + interval '2 days'`,
  );

  return filas.map((f) => ({
    clave: `prematricula-abre:${f.id}:${f.usuario_id}`, usuario_id: f.usuario_id, titulo: `Abrió la prematrícula de ${f.periodo}`,
    mensaje: `Elige tus materias antes del ${f.cierra}.`, tipo: "recordatorio", enlace: "/portal/estudiante/prematricula",
  }));
}

/** Lo prestado con fecha de vuelta: la víspera y el mismo día. */
async function deDevoluciones(): Promise<Recordatorio[]> {
  const filas = await consultar<{ id: string; usuario_id: string; nombre: string; fecha: string; faltan: number }>(
    `SELECT id, responsable_id AS usuario_id, nombre, fecha_devolucion::text AS fecha, fecha_devolucion - ${HOY} AS faltan
       FROM inventario_activo WHERE estado = 'prestado' AND responsable_id IS NOT NULL AND fecha_devolucion BETWEEN ${HOY} AND ${HOY} + 1`,
  );

  return filas.map((f) => ({
    clave: `devolucion:${f.id}:${f.fecha}:${f.faltan}:${f.usuario_id}`, usuario_id: f.usuario_id, titulo: `Te toca devolver: ${f.nombre}`,
    mensaje: `La fecha de devolución es ${cuando(f.faltan)}.`, tipo: "recordatorio", enlace: "/inicio",
  }));
}

/** Todo lo que toca recordar en este momento, se haya mandado ya o no. `minutoFijo`: solo para las pruebas, que no pueden esperar a la hora. */
export async function recordatoriosDeAhora(minutoFijo?: number): Promise<Recordatorio[]> {
  const [reloj] = await consultar<{ hoy: string; minuto: number }>(`SELECT ${HOY}::text AS hoy, (extract(hour FROM ${AHORA}) * 60 + extract(minute FROM ${AHORA}))::int AS minuto`);
  const minuto = minutoFijo ?? reloj.minuto;
  const hora = Math.floor(minuto / 60);
  const deDia = hora >= HORA_DESDE && hora <= HORA_HASTA;
  const fuentes: [string, () => Promise<Recordatorio[]>][] = [
    ["reuniones", deReuniones],
    ["clases", () => deClases(reloj.hoy, minuto)],
    ...(deDia ? ([["entregas", deEntregas], ["tareas", deTareasDeTrabajo], ["beca", deLaBeca], ["prematrícula", dePrematricula], ["apertura de prematrícula", deAperturaDePrematricula], ["devoluciones", deDevoluciones]] as [string, () => Promise<Recordatorio[]>][]) : []),
  ];
  // Que falle una fuente no puede dejar sin aviso a las demás.
  const listas = await Promise.all(fuentes.map(([nombre, leer]) => leer().catch((error) => (console.error(`[recordatorios] ${nombre}`, error), []))));

  return listas.flat();
}
