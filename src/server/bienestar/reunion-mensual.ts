import { sqlEntradaAcademia } from "@/server/expedientes/entrada-academia";
import { sqlEstadoEnFecha } from "@/server/expedientes/estado-en-fecha";
import { randomBytes } from "node:crypto";

import { consultar, consultarUna } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import type { ReunionMensual, SituacionReunion } from "@/lib/servicio-mensual";
import { urlDePortada } from "@/lib/supabase/almacen";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";

/**
 * La reunión mensual (0243). Cuándo es lo dice SIEMPRE `fecha_reunion_mensual(mes)`: la de diciembre puede caer en
 * enero, así que nada de aquí supone que el mes de la reunión es el mes en curso.
 */

const HOY = `(now() AT TIME ZONE 'America/Santo_Domingo')::date`;

/** A quiénes les toca asistir: becados activos y quienes cursan la Academia (aún sin cuenta). Los demás, si quieren. */
export const CONVOCADO = `e.tipo = 'becado' AND e.estado::text IN ('activo', 'academia_liderazgo')`;

/** El día al que cuenta la reunión de un mes; sin fecha guardada (antes de la 0243), el último del mes. */
const DIA_DE_REUNION = `(SELECT coalesce(public.fecha_reunion_mensual(m.mes), (to_date(m.mes, 'YYYY-MM') + interval '1 month - 1 day')::date) AS dia FROM (SELECT $1::text AS mes) m)`;

/**
 * Convocado a la reunión `d.dia`: en una ya celebrada manda la situación de ESE día, para que quien se graduó después no
 * desaparezca de la lista y quien entró después no salga como ausente.
 */
const CONVOCADO_ESE_DIA = `CASE WHEN d.dia < ${HOY}
  THEN e.tipo = 'becado' AND ${sqlEstadoEnFecha("e.id", "d.dia")} IN ('activo', 'academia_liderazgo')
       -- fecha_ingreso es la de la universidad en cuanto se activa: a la Academia pudo entrar meses antes.
       AND least(coalesce(e.fecha_ingreso, (e.created_at AT TIME ZONE 'America/Santo_Domingo')::date), ${sqlEntradaAcademia("e.id")}) <= d.dia
  ELSE ${CONVOCADO} END`;

type Fila = Omit<ReunionMensual, "flyer"> & { flyer_ruta: string | null };

const aReunion = ({ flyer_ruta, ...f }: Fila): ReunionMensual => ({ ...f, flyer: urlDePortada(flyer_ruta) });

/** Las reuniones cuya FECHA cae entre dos días. Mira un mes antes porque la de un mes puede celebrarse en el siguiente. */
export async function reunionesEntre(desde: string, hasta: string): Promise<ReunionMensual[]> {
  const filas = await consultar<Fila>(
    `SELECT m.mes, d.fecha::text AS fecha, to_char(f.reunion_hora, 'HH24:MI') AS hora, f.reunion_lugar AS lugar,
            f.reunion_descripcion AS descripcion, f.flyer_ruta, f.flyer_alt
       FROM (SELECT to_char(x, 'YYYY-MM') AS mes
               FROM generate_series(date_trunc('month', $1::date) - interval '1 month', date_trunc('month', $2::date), interval '1 month') x) m
      CROSS JOIN LATERAL (SELECT public.fecha_reunion_mensual(m.mes) AS fecha) d
       LEFT JOIN servicio_mensual_fecha f ON f.mes = m.mes
      WHERE d.fecha BETWEEN $1::date AND $2::date
      ORDER BY d.fecha, m.mes`,
    [desde, hasta],
  );

  return filas.map(aReunion);
}

export const masDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T00:00:00Z`);

  d.setUTCDate(d.getUTCDate() + n);

  return d.toISOString().slice(0, 10);
};

/** La que viene, contando la de hoy. Cuatro meses bastan aunque se salten un par. */
export async function proximaReunion(hoy: string): Promise<ReunionMensual | null> {
  return (await reunionesEntre(hoy, masDias(hoy, 124)))[0] ?? null;
}

/** La que le importa a un estudiante ahora: la de hoy o de la última semana, para ver cómo quedó; si no, la próxima. */
export async function reunionEnFoco(hoy: string): Promise<ReunionMensual | null> {
  return (await reunionesEntre(masDias(hoy, -7), hoy)).at(-1) ?? proximaReunion(hoy);
}

export async function situacionDeReunion(mes: string): Promise<SituacionReunion> {
  return (await consultarUna<{ s: SituacionReunion }>(`SELECT public.situacion_reunion_mensual($1) AS s`, [mes]))?.s ?? "sin_reunion";
}

/** Si la cuenta es de un estudiante convocado: para quien no, la reunión es opcional. */
export async function esConvocado(usuarioId: string): Promise<boolean> {
  return Boolean(await consultarUna(`SELECT 1 FROM estudiante e WHERE e.usuario_id = $1 AND ${CONVOCADO}`, [usuarioId]));
}

/** Cómo sale en cualquier agenda. El título es el dato; la pantalla lo traduce por su origen. */
export function entradaDeReunionMensual(r: ReunionMensual, obligatoria: boolean) {
  return {
    origen: "reunion_mensual" as const,
    id: r.mes,
    titulo: "Reunión mensual",
    detalle: obligatoria ? "obligatoria" : "opcional",
    dia: r.fecha,
    hora: r.hora,
    estado: r.fecha < diaEnRD() ? "realizada" : "programada",
    ubicacion: r.lugar,
  };
}

export type Convocado = {
  id: string;
  nombre: string;
  grupo: number | null;
  asistio: boolean;
  /** Hora de llegada `HH:MM` y quién lo registró. */
  hora: string | null;
  por: string | null;
  excusado: boolean;
};

/** La lista de asistencia de una reunión. El motivo de la excusa NO viaja: esta pantalla la abre todo el personal. */
export async function listaDeReunion(mes: string): Promise<Convocado[]> {
  return consultar<Convocado>(
    `SELECT e.id, ${nombreDistinguible("e")} AS nombre, e.grupo::int AS grupo,
            coalesce(r.asistio_reunion, false) AS asistio,
            to_char(r.reunion_marcada_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS hora, u.nombre AS por,
            coalesce(c.reunion_excusada, false) AS excusado
       FROM estudiante e
      CROSS JOIN ${DIA_DE_REUNION} d
       LEFT JOIN registro_servicio r ON r.estudiante_id = e.id AND r.mes = $1
       LEFT JOIN cumplimiento_mensual c ON c.estudiante_id = e.id AND c.mes = $1
       LEFT JOIN usuario u ON u.id = r.reunion_marcada_por
      WHERE (${CONVOCADO_ESE_DIA}) OR coalesce(r.asistio_reunion, false)
      ORDER BY e.grupo NULLS LAST, e.nombre`,
    [mes],
  );
}

/** Quiénes faltaron sin excusa a la última reunión celebrada, si fue hace un mes o menos. */
export async function faltasDeLaUltima(hoy: string): Promise<{ mes: string; fecha: string; faltas: number } | null> {
  const f = await consultarUna<{ mes: string; fecha: string }>(
    `SELECT m.mes, coalesce(public.fecha_reunion_mensual(m.mes), (to_date(m.mes, 'YYYY-MM') + interval '1 month - 1 day')::date)::text AS fecha
       FROM (SELECT to_char(date_trunc('month', $1::date) - n * interval '1 month', 'YYYY-MM') AS mes FROM generate_series(0, 2) n) m
      WHERE public.situacion_reunion_mensual(m.mes) = 'celebrada'
        AND coalesce(public.fecha_reunion_mensual(m.mes), (to_date(m.mes, 'YYYY-MM') + interval '1 month - 1 day')::date) BETWEEN $1::date - 31 AND $1::date - 1
      ORDER BY 2 DESC LIMIT 1`,
    [hoy],
  );

  return f ? { ...f, faltas: (await listaDeReunion(f.mes)).filter((c) => !c.asistio && !c.excusado).length } : null;
}

/** El pase de un estudiante para una reunión: siempre el mismo. `null` si no está convocado. */
export async function paseDe(estudianteId: string, mes: string): Promise<string | null> {
  await consultar(
    `INSERT INTO pase_reunion (codigo, estudiante_id, mes) SELECT $1, e.id, $3 FROM estudiante e WHERE e.id = $2 AND ${CONVOCADO}
     ON CONFLICT (estudiante_id, mes) DO NOTHING`,
    [randomBytes(18).toString("base64url"), estudianteId, mes],
  );

  return (await consultarUna<{ codigo: string }>(`SELECT p.codigo FROM pase_reunion p JOIN estudiante e ON e.id = p.estudiante_id WHERE p.estudiante_id = $1 AND p.mes = $2 AND ${CONVOCADO}`, [estudianteId, mes]))?.codigo ?? null;
}

const HORA_LLEGADA = `to_char(reunion_marcada_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS hora`;

type Marca = { estado: "ok" | "ya"; hora: string } | { estado: "no_convocado" };

/** Anota la llegada. Si ya estaba, se conserva la primera: quién y a qué hora. */
async function anotar(estudianteId: string, mes: string, via: "qr" | "lista", autorId: string): Promise<Marca> {
  const nueva = await consultarUna<{ hora: string }>(
    `INSERT INTO registro_servicio (estudiante_id, mes, asistio_reunion, reunion_via, reunion_marcada_en, reunion_marcada_por)
     SELECT e.id, $1, TRUE, $3, now(), $4 FROM estudiante e CROSS JOIN ${DIA_DE_REUNION} d WHERE e.id = $2 AND (${CONVOCADO_ESE_DIA})
     ON CONFLICT (estudiante_id, mes) DO UPDATE
        SET asistio_reunion = TRUE, reunion_via = EXCLUDED.reunion_via, reunion_marcada_en = EXCLUDED.reunion_marcada_en, reunion_marcada_por = EXCLUDED.reunion_marcada_por
      WHERE NOT registro_servicio.asistio_reunion
     RETURNING ${HORA_LLEGADA}`,
    [mes, estudianteId, via, autorId],
  );

  if (nueva) return { estado: "ok", hora: nueva.hora };
  const previa = await consultarUna<{ hora: string | null }>(`SELECT ${HORA_LLEGADA} FROM registro_servicio WHERE estudiante_id = $1 AND mes = $2 AND asistio_reunion`, [estudianteId, mes]);

  return previa ? { estado: "ya", hora: previa.hora ?? "" } : { estado: "no_convocado" };
}

export type ResultadoEscaneo =
  | { estado: "ok" | "ya"; estudianteId: string; nombre: string; grupo: number | null; hora: string; mes: string }
  | { estado: "desconocido" | "no_convocado" | "sin_reunion" }
  | { estado: "otro_dia"; fecha: string };

/** Escanear un pase. Solo vale el día de SU reunión: el de otro mes, o el de una cancelada, no marca nada. */
export async function registrarPase(codigo: string, autorId: string): Promise<ResultadoEscaneo> {
  const p = await consultarUna<{ estudiante_id: string; nombre: string; grupo: number | null; mes: string; fecha: string | null; hoy: boolean }>(
    `SELECT p.estudiante_id, ${nombreDistinguible("e")} AS nombre, e.grupo::int AS grupo, p.mes, d.fecha::text AS fecha, coalesce(d.fecha = ${HOY}, false) AS hoy
       FROM pase_reunion p JOIN estudiante e ON e.id = p.estudiante_id
      CROSS JOIN LATERAL (SELECT public.fecha_reunion_mensual(p.mes) AS fecha) d
      WHERE p.codigo = $1`,
    [codigo],
  );

  if (!p) return { estado: "desconocido" };
  if (!p.fecha) return { estado: "sin_reunion" };
  if (!p.hoy) return { estado: "otro_dia", fecha: p.fecha };
  const marca = await anotar(p.estudiante_id, p.mes, "qr", autorId);

  return marca.estado === "no_convocado" ? marca : { ...marca, estudianteId: p.estudiante_id, nombre: p.nombre, grupo: p.grupo, mes: p.mes };
}

/** Marcar o quitar a mano, el día de la reunión o después (para corregir). Nunca antes, ni en un mes sin reunión. */
export async function marcarEnLista(estudianteId: string, mes: string, asistio: boolean, autorId: string): Promise<"ok" | "no_convocado" | "aun_no"> {
  const puede = await consultarUna<{ si: boolean }>(
    `SELECT CASE WHEN d.fecha IS NOT NULL THEN d.fecha <= ${HOY}
                 -- Un mes sin fecha guardada y no cancelado: la planilla de antes de la 0243.
                 ELSE NOT coalesce((SELECT sin_reunion FROM servicio_mensual_fecha WHERE mes = $1), false) AND $1 <= to_char(${HOY}, 'YYYY-MM') END AS si
       FROM (SELECT public.fecha_reunion_mensual($1) AS fecha) d`,
    [mes],
  );

  if (!puede?.si) return "aun_no";
  if (asistio) return (await anotar(estudianteId, mes, "lista", autorId)).estado === "no_convocado" ? "no_convocado" : "ok";
  await consultar(
    `UPDATE registro_servicio SET asistio_reunion = FALSE, reunion_via = NULL, reunion_marcada_en = NULL, reunion_marcada_por = NULL WHERE estudiante_id = $1 AND mes = $2 AND asistio_reunion`,
    [estudianteId, mes],
  );

  return "ok";
}

/** Los meses que se pueden configurar o revisar: del pasado al año que viene. */
export async function mesesDeReunion(antes = 6, despues = 12): Promise<string[]> {
  return (await consultar<{ mes: string }>(`SELECT to_char(date_trunc('month', ${HOY}) + n * interval '1 month', 'YYYY-MM') AS mes FROM generate_series(-$1::int, $2::int) n ORDER BY n`, [antes, despues])).map((f) => f.mes);
}
