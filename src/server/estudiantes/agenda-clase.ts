import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { enlaceSeguro } from "@/lib/enlaces-llamada";
import { diaEnRD, horaEnRD } from "@/lib/fechas";
import { proyectarClasesEnRango } from "@/lib/horarios";
import type { ClaseDelEstudiante } from "@/server/estudiantes/clases";
import { claseEnVivo } from "@/server/reuniones/clase-en-linea";
import { puedeEntrar } from "@/server/reuniones/sala";

/**
 * La agenda de UNA clase para su estudiante: las próximas sesiones según el horario y las reuniones con su docente.
 * Las sesiones no están guardadas en ninguna tabla hasta que se pasa lista, así que se proyectan del horario escrito.
 */
export type EntradaAgenda = {
  id: string;
  tipo: "clase" | "reunion";
  /** Solo las reuniones traen título propio; una sesión es la clase misma. */
  titulo: string | null;
  dia: string;
  hora: string | null;
  horaFin: string | null;
  lugar: string | null;
  enLinea: boolean;
  esHoy: boolean;
  /** Sala del portal abierta ahora y a la que está convocado. */
  sala: string | null;
  /** Enlace de fuera (Meet, Zoom…), solo el día que toca. */
  enlace: string | null;
  enVivo: boolean;
};

export type AgendaDeClase = { entradas: EntradaAgenda[]; /** La sala abierta ahora, o null. */ enVivo: string | null };

const SESIONES = 5;
/** Bastante para juntar cinco sesiones de una clase semanal. */
const DIAS_VISTA = 45;

export async function agendaDeClase(clase: ClaseDelEstudiante, estudianteId: string, usuarioId: string, ahora: Date = new Date()): Promise<AgendaDeClase> {
  const [hoy, hora] = [diaEnRD(ahora), horaEnRD(ahora)];
  if (clase.cerrada || !clase.periodo_id) return { entradas: [], enVivo: null };

  const g = clase.origen === "g360";
  const [periodo, abierta, reuniones] = await Promise.all([
    consultarUna<{ inicio: string; fin: string }>("SELECT fecha_inicio::text AS inicio, fecha_fin::text AS fin FROM periodo WHERE id = $1 AND NOT coalesce(no_se_dara, false)", [clase.periodo_id]),
    claseEnVivo(clase.origen, clase.id),
    // Una reunión no dice de qué materia es: son de esta clase las que convoca su docente.
    consultar<{ id: string; titulo: string; dia: string; hora: string; fin: string; modalidad: string; nativa: boolean; lugar: string | null; estado: string }>(
      `SELECT r.id, r.titulo, r.fecha::text AS dia, to_char(r.hora_inicio, 'HH24:MI') AS hora, to_char(r.hora_fin, 'HH24:MI') AS fin, r.modalidad,
              coalesce(r.plataforma = 'nativa', false) AS nativa, nullif(btrim(r.lugar_o_enlace), '') AS lugar, r.estado
         FROM reunion r
        WHERE r.tipo <> 'clase' AND r.estado IN ('programada', 'reprogramada', 'en_curso')
          AND (r.fecha > ${SQL_HOY_RD} OR (r.fecha = ${SQL_HOY_RD} AND (r.estado = 'en_curso' OR r.hora_fin >= (now() AT TIME ZONE 'America/Santo_Domingo')::time)))
          AND r.organizador_usuario_id = (SELECT ${g ? "docente_id FROM materia_360" : "profesor_usuario_id FROM materia"} WHERE id = $1)
          AND EXISTS (SELECT 1 FROM reunion_participante rp WHERE rp.reunion_id = r.id AND (rp.estudiante_id = $2 OR rp.usuario_id = $3))
        ORDER BY r.fecha, r.hora_inicio LIMIT 5`,
      [clase.id, estudianteId, usuarioId],
    ),
  ]);
  // Quien se inscribió después de abrirla entra cuando el docente la reabra.
  const enVivo = abierta && (await puedeEntrar(abierta, usuarioId)) ? abierta : null;

  const sesiones = periodo
    ? proyectarClasesEnRango({
        clases: [{ id: clase.id, nombre: clase.nombre, horario: clase.horario, aula: clase.aula, fechaInicio: periodo.inicio, fechaFin: periodo.fin }],
        desde: hoy, hasta: new Date(Date.parse(`${hoy}T12:00:00Z`) + DIAS_VISTA * 86_400_000).toISOString().slice(0, 10),
      })
        // La de hoy se queda mientras no termine, o mientras siga abierta aunque pase de hora.
        .filter((s) => s.dia > hoy || enVivo !== null || (s.horaFin ?? s.hora ?? "23:59") >= hora)
        .slice(0, SESIONES)
    : [];

  const clases = sesiones.map((s): EntradaAgenda => {
    const esHoy = s.dia === hoy;
    return {
      id: s.id, tipo: "clase", titulo: null, dia: s.dia, hora: s.hora, horaFin: s.horaFin, lugar: clase.aula, esHoy,
      enLinea: Boolean(clase.enlace_virtual) || (esHoy && enVivo !== null),
      sala: esHoy ? enVivo : null, enlace: esHoy ? enlaceSeguro(clase.enlace_virtual) : null, enVivo: esHoy && enVivo !== null,
    };
  });
  // El docente la abrió un día que no toca: también tiene que salir.
  if (enVivo && !clases.some((c) => c.esHoy)) {
    clases.unshift({ id: enVivo, tipo: "clase", titulo: null, dia: hoy, hora: null, horaFin: null, lugar: null, enLinea: true, esHoy: true, sala: enVivo, enlace: null, enVivo: true });
  }

  const otras = reuniones.map((r): EntradaAgenda => {
    const esHoy = r.dia === hoy;
    const enlace = enlaceSeguro(r.lugar);
    return {
      id: r.id, tipo: "reunion", titulo: r.titulo, dia: r.dia, hora: r.hora, horaFin: r.fin, lugar: enlace ? null : r.lugar, esHoy,
      enLinea: r.nativa || enlace !== null || r.modalidad === "virtual", sala: esHoy && r.nativa ? r.id : null, enlace: esHoy && !r.nativa ? enlace : null, enVivo: r.estado === "en_curso",
    };
  });

  return { entradas: [...clases, ...otras].sort((a, b) => Number(b.enVivo) - Number(a.enVivo) || a.dia.localeCompare(b.dia) || (a.hora ?? "").localeCompare(b.hora ?? "")), enVivo };
}
