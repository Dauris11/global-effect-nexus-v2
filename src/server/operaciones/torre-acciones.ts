"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario, type UsuarioSesion } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";

/**
 * Acciones de la torre de control.
 *
 * DOS NIVELES DE MANO. Quien tiene la tarea asignada puede moverla (estado,
 * avance, comentarios): es su trabajo y tiene que poder decir cómo va sin
 * pedírselo a nadie. Lo que cambia el REPARTO —a quién, cuándo, con qué
 * prioridad— es de `operaciones.escribir`, porque reasignarse una tarea o
 * correrse la fecha uno mismo es justo lo que una torre de control vigila.
 */

export type ResultadoTorre = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function puedeCoordinar(usuario: UsuarioSesion): boolean {
  return usuarioTienePermiso(usuario, "operaciones.escribir");
}

/**
 * Responsable y miembros de un proyecto.
 *
 * El texto `proyecto.responsable` se reescribe con el nombre de la cuenta
 * elegida: lo siguen leyendo el listado de proyectos y los informes, y no
 * debe quedarse diciendo otro nombre.
 */
export async function guardarEquipoProyecto(datos: FormData): Promise<ResultadoTorre> {
  const usuario = await requerirUsuario();
  if (!puedeCoordinar(usuario)) return { ok: false, error: "no_permitido" };

  const proyectoId = String(datos.get("proyecto") ?? "");
  const responsable = String(datos.get("responsable") ?? "");
  const miembros = datos.getAll("miembro").map(String).filter((v) => UUID.test(v));

  if (!UUID.test(proyectoId)) return { ok: false, error: "no_encontrado" };
  if (responsable && !UUID.test(responsable)) return { ok: false, error: "invalido" };
  if (responsable && !miembros.includes(responsable)) miembros.push(responsable);

  try {
    const existe = await enTransaccion(async (cliente) => {
      const { rowCount } = await cliente.query(
        `UPDATE proyecto
            SET responsable_id = NULLIF($2, '')::uuid,
                responsable = CASE WHEN $2 = '' THEN NULL ELSE coalesce(
                  (SELECT nombre FROM usuario WHERE id = NULLIF($2, '')::uuid), responsable) END
          WHERE id = $1`,
        [proyectoId, responsable],
      );
      if (!rowCount) return false;

      const { rows: nuevos } = await cliente.query<{ usuario_id: string }>(
        `INSERT INTO proyecto_miembro (proyecto_id, usuario_id, asignado_por)
         SELECT $1, u.id, $3 FROM usuario u
          WHERE u.id = ANY($2::uuid[]) AND u.activo
         ON CONFLICT DO NOTHING
         RETURNING usuario_id`,
        [proyectoId, miembros, usuario.id],
      );
      await cliente.query(
        `DELETE FROM proyecto_miembro
          WHERE proyecto_id = $1 AND NOT (usuario_id = ANY($2::uuid[]))`,
        [proyectoId, miembros],
      );
      if (nuevos.length > 0) {
        await cliente.query(
          `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
           SELECT unnest($1::uuid[]), p.nombre, p.nombre, 'proyecto',
                  '/proyectos/tablero/' || p.id
             FROM proyecto p WHERE p.id = $2`,
          [nuevos.map((n) => n.usuario_id), proyectoId],
        );
      }
      return true;
    });

    if (!existe) return { ok: false, error: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "proyecto.equipo",
      entidad: "proyecto",
      entidadId: proyectoId,
      datos: { responsable: responsable || null, miembros: miembros.length },
    });
  } catch (error) {
    console.error("[torre] no se pudo guardar el equipo del proyecto", error);
    return { ok: false, error: "error" };
  }

  refrescar();
  revalidatePath(`/[locale]/proyectos/tablero/${proyectoId}`, "page");
  return { ok: true };
}

function refrescar() {
  programarDespachoCorreo();
  revalidatePath("/[locale]/bandeja", "page");
  revalidatePath("/[locale]/proyectos/tablero", "page");
  revalidatePath("/[locale]/calendario", "page");
}
