import { diaEnRD, fechaLarga, mesLargo } from "@/lib/fechas";
import { horaCorta } from "@/lib/parametros";
import { MES_SERVICIO } from "@/lib/servicio-mensual";
import { fechasDelMes } from "@/server/bienestar/evidencias";
import { listaDeReunion, situacionDeReunion } from "@/server/bienestar/reunion-mensual";

import type { Documento } from "../documento";

/** La lista de asistencia de una reunión mensual. De la excusa solo dice que existe: el motivo no sale. */
export async function documentoListaReunion(mes: string): Promise<Documento | null> {
  if (!MES_SERVICIO.test(mes)) return null;
  const [fechas, situacion, lista] = await Promise.all([fechasDelMes(mes), situacionDeReunion(mes), listaDeReunion(mes)]);

  if (situacion === "sin_reunion") return null;
  // Hasta el día siguiente nadie ha faltado todavía.
  const falta = situacion === "celebrada" ? "Ausente" : "Sin marcar";
  const [presentes, excusados] = [lista.filter((c) => c.asistio).length, lista.filter((c) => !c.asistio && c.excusado).length];

  return {
    titulo: `Reunión mensual de ${mesLargo(mes, "es")}`,
    subtitulo: "Lista de asistencia",
    bloques: [
      {
        tipo: "datos",
        filas: [
          ["Fecha", fechas?.reunion_fecha ? fechaLarga(fechas.reunion_fecha, "es") : null],
          ["Hora", fechas?.reunion_hora ? horaCorta(fechas.reunion_hora, "es") : null],
          ["Lugar", fechas?.reunion_lugar],
          ["Presentes", `${presentes} de ${lista.length}`],
          ["Con excusa", excusados],
          [falta === "Ausente" ? "Ausentes" : falta, lista.length - presentes - excusados],
        ],
      },
      {
        tipo: "tabla",
        nombreHoja: "Asistencia",
        columnas: ["N.º", "Nombre", "Grupo", "Estado", "Llegada", "Registró"],
        alinear: ["c", "l", "c", "l", "c", "l"],
        anchos: [5, 32, 7, 13, 9, 24],
        filas: lista.map((c, i) => [i + 1, c.nombre, c.grupo, c.asistio ? "Presente" : c.excusado ? "Con excusa" : falta, c.asistio ? c.hora : null, c.asistio ? c.por : null]),
      },
    ],
    nombreArchivo: `reunion-mensual-${mes}${situacion === "celebrada" ? "" : `-al-${diaEnRD()}`}`,
  };
}
