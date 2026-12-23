import { consultarUna } from "@/lib/db";
import { fechaLarga } from "@/lib/fechas";
import { invitadosDeReunion } from "@/server/reuniones/invitados";
import { asistenciaDeReunion, transcripcionDeReunion } from "@/server/reuniones/sala";

import { nombreSeguro, type Documento } from "../documento";

const ASISTENCIA: Record<string, string> = { asistio: "Asistió", ausente: "Ausente", justificada: "Justificada", pendiente: "Sin marcar", confirmada: "Sin marcar" };
const ROL: Record<string, string> = { anfitrion: "Organiza", participante: "Participante", invitado: "Invitado", secretario: "Secretaría" };

/** El acta: datos, agenda, asistencia con sus horas, minuta y firmas. El borrador de Elly NO sale: no lo aprobó nadie. */
export async function documentoActaReunion(id: string): Promise<Documento | null> {
  const [r, filas, invitados] = await Promise.all([
    consultarUna<{ folio: number; titulo: string; fecha: string; inicio: string; fin: string; organizador: string; lugar: string | null; plataforma: string | null; agenda: string | null; minuta: string | null }>(
      `SELECT r.folio, r.titulo, to_char(r.fecha, 'YYYY-MM-DD') AS fecha, to_char(r.hora_inicio, 'HH24:MI') AS inicio, to_char(r.hora_fin, 'HH24:MI') AS fin,
              u.nombre AS organizador, r.lugar_o_enlace AS lugar, r.plataforma, r.agenda, r.conclusiones_o_minuta AS minuta
         FROM reunion r JOIN usuario u ON u.id = r.organizador_usuario_id WHERE r.id = $1`,
      [id],
    ),
    asistenciaDeReunion(id),
    invitadosDeReunion(id),
  ]);

  if (!r) return null;
  const asistieron = filas.filter((f) => f.asistencia === "asistio").length;

  return {
    titulo: "Acta de reunión",
    subtitulo: r.titulo,
    nombreArchivo: nombreSeguro(`acta-${r.folio}-${r.titulo}`),
    bloques: [
      {
        tipo: "datos",
        filas: [
          ["Folio", r.folio],
          ["Fecha", fechaLarga(r.fecha, "es")],
          ["Horario", `${r.inicio} a ${r.fin}`],
          ["Organiza", r.organizador],
          ["Lugar", r.plataforma === "nativa" ? "Sala del Portal GlobalEffect" : r.lugar],
          ["Asistencia", `${asistieron} de ${filas.length}`],
        ],
      },
      ...(r.agenda ? ([{ tipo: "seccion", titulo: "Agenda" }, { tipo: "parrafo", texto: r.agenda }] as const) : []),
      { tipo: "seccion", titulo: "Asistencia" },
      {
        tipo: "tabla",
        nombreHoja: "Asistencia",
        columnas: ["Nombre", "Rol", "Asistencia", "Entró", "Salió", "Minutos"],
        alinear: ["l", "l", "l", "c", "c", "r"],
        filas: [
          ...filas.map((f) => [f.nombre, ROL[f.rol_en_reunion] ?? f.rol_en_reunion, ASISTENCIA[f.asistencia] ?? f.asistencia, f.entro, f.salio, f.minutos || null]),
          ...invitados.map((i) => [i.nombre, "Invitado sin cuenta", "Asistió", i.entro, i.salio, i.minutos || null]),
        ],
      },
      { tipo: "seccion", titulo: "Minuta y acuerdos" },
      { tipo: "parrafo", texto: r.minuta ?? "Todavía no se ha escrito la minuta." },
    ],
  };
}

/** Lo que Elly transcribió, palabra por palabra. Dura un mes en el portal: este documento es la copia que se guarda. */
export async function documentoTranscripcionReunion(id: string): Promise<Documento | null> {
  const [r, frases] = await Promise.all([
    consultarUna<{ folio: number; titulo: string; fecha: string; organizador: string }>(
      `SELECT r.folio, r.titulo, to_char(r.fecha, 'YYYY-MM-DD') AS fecha, u.nombre AS organizador
         FROM reunion r JOIN usuario u ON u.id = r.organizador_usuario_id WHERE r.id = $1`,
      [id],
    ),
    transcripcionDeReunion(id),
  ]);

  if (!r || frases.length === 0) return null;

  return {
    titulo: "Transcripción de reunión",
    subtitulo: r.titulo,
    nombreArchivo: nombreSeguro(`transcripcion-${r.folio}-${r.titulo}`),
    bloques: [
      { tipo: "datos", filas: [["Folio", r.folio], ["Fecha", fechaLarga(r.fecha, "es")], ["Organiza", r.organizador]] },
      { tipo: "parrafo", texto: "Transcripción automática de Elly AI. Puede tener errores: el documento oficial es el acta." },
      { tipo: "tabla", nombreHoja: "Transcripción", columnas: ["Hora", "Persona", "Lo que dijo"], alinear: ["c", "l", "l"], filas: frases.map((f) => [f.hora, f.nombre, f.texto]) },
    ],
  };
}
