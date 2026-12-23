import { consultarUna } from "@/lib/db";
import { fechaLarga } from "@/lib/fechas";
import { asistenciaDeReunion } from "@/server/reuniones/sala";

import { nombreSeguro, type Documento } from "../documento";

const ASISTENCIA: Record<string, string> = { asistio: "Asistió", ausente: "Ausente", justificada: "Justificada", pendiente: "Sin marcar", confirmada: "Sin marcar" };
const ROL: Record<string, string> = { anfitrion: "Organiza", participante: "Participante", invitado: "Invitado", secretario: "Secretaría" };

/** El acta: datos, agenda, asistencia con sus horas, minuta y firmas. El borrador de Elly NO sale: no lo aprobó nadie. */
export async function documentoActaReunion(id: string): Promise<Documento | null> {
  const [r, filas] = await Promise.all([
    consultarUna<{ folio: number; titulo: string; fecha: string; inicio: string; fin: string; organizador: string; lugar: string | null; plataforma: string | null; agenda: string | null; minuta: string | null }>(
      `SELECT r.folio, r.titulo, to_char(r.fecha, 'YYYY-MM-DD') AS fecha, to_char(r.hora_inicio, 'HH24:MI') AS inicio, to_char(r.hora_fin, 'HH24:MI') AS fin,
              u.nombre AS organizador, r.lugar_o_enlace AS lugar, r.plataforma, r.agenda, r.conclusiones_o_minuta AS minuta
         FROM reunion r JOIN usuario u ON u.id = r.organizador_usuario_id WHERE r.id = $1`,
      [id],
    ),
    asistenciaDeReunion(id),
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
        filas: filas.map((f) => [f.nombre, ROL[f.rol_en_reunion] ?? f.rol_en_reunion, ASISTENCIA[f.asistencia] ?? f.asistencia, f.entro, f.salio, f.minutos || null]),
      },
      { tipo: "seccion", titulo: "Minuta y acuerdos" },
      { tipo: "parrafo", texto: r.minuta ?? "Todavía no se ha escrito la minuta." },
    ],
  };
}
