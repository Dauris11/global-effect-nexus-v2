import { claveDia } from "@/lib/fechas";
import { claveMes } from "@/lib/fechas";
import { estadoReunion, estadoServicio } from "@/lib/servicio-mensual";
import { ventanaVigente } from "@/server/global360/consultas";
import { consultar } from "@/lib/db";
import { asignacionesDelEstudiante } from "@/server/estudiantes/aula";
import { evidenciasDelEstudiante, fechasDelMes } from "@/server/bienestar/evidencias";
import { mesesParaSubir } from "@/server/bienestar/evidencias-nucleo";
import { condicionEnLaFundacion, estudianteDeUsuario, reunionesEstudiante } from "@/server/estudiantes/portal";

import { sancionesSinLeer } from "@/server/sanciones/consultas";

import { diaComoFecha, type ItemCrudo, type Proveedor } from "../tipos";

/** Último día del mes de una clave `YYYY-MM-DD`. */
const finDeMes = (dia: string) => {
  const [a, m] = dia.split("-").map(Number);

  return `${a}-${String(m).padStart(2, "0")}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

/**
 * Estudiante: tareas por entregar, la materia por elegir mientras la prematrícula está abierta y
 * lo que le falta del mes para conservar la beca (servicio y reunión).
 */
export const proveedorEstudiante: Proveedor = {
  nombre: "estudiante",
  tipos: ["tarea_por_entregar", "materia_por_elegir", "servicio_del_mes", "reunion_del_mes", "sancion_por_leer"],
  async getItems({ usuario, userId, hoy }) {
    const estudiante = await estudianteDeUsuario(usuario.id);
    if (!estudiante) return [];

    const mes = claveMes();
    const [filas, condicion, reuniones, ventana, fechas, evidencias] = await Promise.all([
      asignacionesDelEstudiante(estudiante.id),
      condicionEnLaFundacion(estudiante.id, 3),
      reunionesEstudiante(usuario.id, estudiante.id),
      ventanaVigente(),
      fechasDelMes(mes),
      evidenciasDelEstudiante(estudiante.id),
    ]);
    const items: ItemCrudo[] = [];

    for (const f of filas) {
      if ((f.tipo !== "tarea" && f.tipo !== "examen") || f.estado_entrega !== "pendiente" || f.clase_cerrada) continue;
      items.push({
        id: `tarea_por_entregar:${f.id}`,
        tipo: "tarea_por_entregar",
        titulo: `Entregar «${f.titulo}»`,
        contexto: f.materia,
        modulo: "estudiante",
        href: "/portal/estudiante/tareas",
        venceEn: f.fecha_vencimiento ?? undefined,
        responsableId: userId,
        accion: { label: "Entregar", kind: "link" },
      });
    }

    // La prematrícula está abierta y todavía no tiene materia en ese período.
    if (ventana?.abierta) {
      const [ya] = await consultar<{ n: number }>(
        `SELECT (SELECT count(*) FROM inscripcion_360 WHERE estudiante_id = $1 AND periodo_id = $2 AND estado <> 'retirada')::int
              + (SELECT count(*) FROM inscripcion WHERE estudiante_id = $1 AND periodo_id = $2 AND estado <> 'retirada')::int AS n`,
        [estudiante.id, ventana.periodo_id],
      );
      if ((ya?.n ?? 0) === 0) {
        items.push({
          id: `materia_por_elegir:${ventana.id}`,
          tipo: "materia_por_elegir",
          titulo: `Elegir tus materias de ${ventana.periodo}`,
          contexto: "Prematrícula abierta",
          modulo: "estudiante",
          href: "/portal/estudiante/prematricula",
          venceEn: diaComoFecha(ventana.cierra.slice(0, 10)),
          responsableId: userId,
          accion: { label: "Elegir ahora", kind: "link" },
        });
      }
    }

    // Servicio y reunión del mes son de la beca: el externo de 360 solo ve tareas y prematrícula.
    if (estudiante.tipo !== "becado") return items;

    if (estudiante.id) {
      for (const s of await sancionesSinLeer(estudiante.id)) {
        items.push({
          id: `sancion_por_leer:${s.id}`,
          tipo: "sancion_por_leer",
          titulo: "Leer una sanción que te pusieron",
          contexto: "Nota de administración",
          modulo: "estudiante",
          href: "/portal/estudiante/sanciones",
          // Sin fecha caería en «Más adelante», plegado: una sanción se lee hoy.
          venceEn: diaComoFecha(claveDia()),
          responsableId: userId,
          accion: { label: "Leer", kind: "link" },
        });
      }
    }

    const delMes = condicion.find((m) => m.mes === mes);
    const fin = diaComoFecha(finDeMes(hoy));
    // La última evidencia del mes decide el aviso: rechazada pide corregir; pendiente ya está en
    // manos de administración y no se le recuerda nada.
    const evidencia = evidencias.find((e) => e.mes === mes);
    const limite = fechas?.servicio_limite ? diaComoFecha(fechas.servicio_limite) : fin;
    if (estadoServicio(delMes) === "pendiente" && evidencia?.estado !== "pendiente") {
      const rechazada = evidencia?.estado === "rechazada";
      items.push({
        id: `servicio_del_mes:${estudiante.id}`,
        tipo: "servicio_del_mes",
        titulo: rechazada ? "Corregir la evidencia de tu servicio" : "Subir la evidencia de tu servicio del mes",
        contexto: rechazada && evidencia?.motivo ? evidencia.motivo : "Requisito de la beca",
        modulo: "estudiante",
        href: "/portal/estudiante/servicio-mensual",
        venceEn: limite,
        responsableId: userId,
        accion: { label: rechazada ? "Corregir" : "Subir evidencia", kind: "link" },
      });
    }
    // Le rechazaron la del mes pasado cuando ya había cambiado el mes: todavía puede corregirla.
    const anterior = estudiante.id ? (await mesesParaSubir(estudiante.id)).find((m) => m !== mes) : undefined;
    if (anterior) {
      items.push({
        id: `servicio_del_mes:${estudiante.id}:${anterior}`,
        tipo: "servicio_del_mes",
        titulo: "Corregir la evidencia de tu servicio del mes pasado",
        contexto: evidencias.find((e) => e.mes === anterior)?.motivo ?? "Requisito de la beca",
        modulo: "estudiante",
        href: "/portal/estudiante/servicio-mensual",
        venceEn: diaComoFecha(hoy),
        responsableId: userId,
        accion: { label: "Corregir", kind: "link" },
      });
    }
    if (estadoReunion(delMes) === "pendiente") {
      // La fecha que fijó administración manda; si no hay, la reunión agendada que tenga este mes.
      const fijada = fechas?.reunion_fecha && fechas.reunion_fecha >= hoy ? fechas.reunion_fecha : null;
      const programada = fijada ?? reuniones.find((r) => r.fecha.startsWith(mes) && r.fecha >= hoy)?.fecha.slice(0, 10) ?? null;
      items.push({
        id: `reunion_del_mes:${estudiante.id}`,
        tipo: "reunion_del_mes",
        titulo: programada ? "Asistir a la reunión del mes" : "Reunión del mes sin programar",
        contexto: fechas?.reunion_lugar ?? "Requisito de la beca",
        modulo: "estudiante",
        href: "/portal/estudiante/servicio-mensual",
        venceEn: programada ? diaComoFecha(programada) : fin,
        responsableId: userId,
        accion: { label: "Ver detalles", kind: "link" },
      });
    }

    return items;
  },
};

