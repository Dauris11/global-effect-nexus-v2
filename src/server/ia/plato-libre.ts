import { consultar } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { resumenDelComedor } from "@/server/comida/consultas";
import { configDelAgente } from "@/server/ia/agente";
import { registrarAccion } from "@/server/ia/cadena";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";
import { guardarRecordatorios } from "@/server/push/recordatorios";

/**
 * Alguien se quitó del almuerzo y hay gente esperando: Elly se lo deja listo a Administración en ese momento, por orden
 * de llegada. No espera al turno de las 8:00, cuando la lista de espera todavía ni ha abierto. A todos los de
 * Administración, porque el almuerzo no espera a que uno se conecte: en cuanto uno aprueba, a los demás se les quita.
 */
export async function proponerPlatoLibre({ soloA }: { soloA?: string[] } = {}): Promise<number> {
  const { cupos, en_espera } = await resumenDelComedor(null);
  if (cupos === 0 || en_espera === 0) return 0;

  const hoy = diaEnRD();
  const [esperan, admins] = await Promise.all([
    consultar<{ id: string; nombre: string }>("SELECT id, nombre FROM inscripcion_comida WHERE fecha = $1::date AND estado = 'espera' ORDER BY hora_inscripcion, nombre LIMIT $2", [hoy, cupos]),
    consultar<{ id: string }>("SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre = 'admin' AND ($1::uuid[] IS NULL OR u.id = ANY($1::uuid[]))", [soloA ?? null]),
  ]);
  let nuevas = 0;

  for (const { id } of admins) {
    const usuario = await usuarioSesionDe(id, { soloActivo: true });
    if (!usuario || !usuarioTienePermiso(usuario, "operaciones.escribir") || !usuarioTienePermiso(usuario, "ia.acciones")) continue;
    const config = await configDelAgente(usuario.rol);
    if (!config.activo || !config.permiteAcciones) continue;

    for (const e of esperan) {
      const en = usuario.idioma === "en";
      // La clave del aviso es también lo que impide proponerlo dos veces a la misma persona.
      const primero = await guardarRecordatorios([{
        clave: `elly:plato:${e.id}:${id}`, usuario_id: id, tipo: "recordatorio", enlace: "/inicio",
        titulo: en ? "A lunch is free" : "Quedó un plato libre", mensaje: en ? `${e.nombre} is next in line. Approve it on Home.` : `Le toca a ${e.nombre}. Apruébalo en Inicio.`,
      }]);
      if (primero === 0) continue;
      await registrarAccion({ usuarioId: id, agente: config.clave, herramienta: "dar_plato_libre", argumentos: { inscripcion_id: e.id, turno: hoy }, estado: "propuesta" });
      nuevas++;
    }
  }

  return nuevas;
}
