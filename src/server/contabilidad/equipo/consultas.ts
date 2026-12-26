import { consultar } from "@/lib/db";
import { ACCESOS_DEL_EQUIPO } from "@/lib/equipo-contable";
import { PERMISOS_QUE_NO_TIENE_EL_ASISTENTE } from "@/lib/permisos-edicion";
import type { Permiso } from "@/lib/rbac";
import { fotoDeUsuario } from "@/server/personas/foto";

export type MiembroContable = {
  id: string;
  nombre: string;
  email: string;
  foto: string | null;
  activo: boolean;
  /** Los accesos que de verdad tiene hoy: los del rol, con sus cambios personales. */
  accesos: Permiso[];
  /** Le falta algo de lo que tiene un contable pleno: lo puede manejar el contable. */
  limitado: boolean;
};

/** Las cuentas de contabilidad con sus accesos efectivos. */
export async function equipoContable(soloId?: string): Promise<MiembroContable[]> {
  const filas = await consultar<Omit<MiembroContable, "limitado">>(
    `SELECT u.id, u.nombre, u.email::text AS email, ${fotoDeUsuario("u")} AS foto, u.activo,
            ARRAY(SELECT p.codigo FROM permiso p
                   WHERE p.codigo = ANY($1::text[])
                     AND coalesce((SELECT up.concedido FROM usuario_permiso up WHERE up.usuario_id = u.id AND up.permiso_id = p.id),
                                  EXISTS (SELECT 1 FROM rol_permiso rp WHERE rp.rol_id = u.rol_id AND rp.permiso_id = p.id))) AS accesos
       FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE r.nombre = 'contabilidad' AND ($2::uuid IS NULL OR u.id = $2::uuid)
      ORDER BY u.activo DESC, u.nombre`,
    [[...ACCESOS_DEL_EQUIPO], soloId ?? null],
  );

  return filas.map((f) => ({ ...f, limitado: !PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.every((p) => f.accesos.includes(p)) }));
}
