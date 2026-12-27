import type { UsuarioSesion } from "@/lib/auth";
import type { Entrada } from "@/lib/calendario";
import { usuarioTienePermiso } from "@/lib/rbac";
import { calendarioDelMes } from "@/server/calendario/consultas";

/**
 * Las entradas del calendario de una persona para un mes, con quién puede moverlas.
 *
 * La usan `/calendario` y las vistas Día y Semana de la línea de tiempo: el mismo dato y las mismas
 * reglas en las dos pantallas.
 *
 * Qué puede mover cada quien:
 *   · un evento, si tiene `operaciones.escribir`
 *   · una cita con administración, si tiene `solicitudes.gestionar`
 *   · una reunión que está por hacerse, si la organizó o tiene `reuniones.gestionar`. Aquí basta ese permiso porque la
 *     consulta ya trae solo las que esta persona puede ver; `moverEntrada` lo comprueba con `reunionDeSala`
 *   · la reunión mensual, nunca arrastrando: se configura en su formulario, que avisa a todos
 *   · una tarea, nunca: su fecha límite la fija quien la asignó
 */
export async function entradasDelCalendario(usuario: UsuarioSesion, mes: string): Promise<Entrada[]> {
  const filas = await calendarioDelMes({
    usuarioId: usuario.id,
    rol: usuario.rol,
    imparteDocencia: usuarioTienePermiso(usuario, "docencia.impartir"),
    verReuniones: usuarioTienePermiso(usuario, "reuniones.ver_todas"),
    atiendeCitas: usuarioTienePermiso(usuario, "solicitudes.gestionar"),
    mes,
  });
  const puedeCrear = usuarioTienePermiso(usuario, "operaciones.escribir");
  const puedeMoverCitas = usuarioTienePermiso(usuario, "solicitudes.gestionar");
  const gestionaReuniones = usuarioTienePermiso(usuario, "reuniones.gestionar");

  return filas.map((fila) => ({
    origen: fila.origen,
    id: fila.id,
    titulo: fila.titulo,
    detalle: fila.detalle,
    dia: fila.dia,
    hora: fila.hora,
    horaFin: fila.hora_fin,
    descripcion: fila.descripcion,
    ubicacion: fila.ubicacion,
    estado: fila.estado,
    prioridad: fila.prioridad ?? "media",
    href: fila.origen === "reunion_mensual" && usuarioTienePermiso(usuario, "reuniones.pasar_lista") ? `/calendario/reunion-mensual?mes=${fila.id}` : fila.href,
    flyer: fila.flyer,
    editable:
      fila.origen === "evento"
        ? puedeCrear
        : fila.origen === "cita"
          ? puedeMoverCitas
          : fila.origen === "reunion"
            ? (gestionaReuniones || fila.organizador_id === usuario.id) && (fila.estado === "programada" || fila.estado === "reprogramada")
            : false,
  }));
}
