import { enTransaccion } from "@/lib/db";
import { FUNCIONES_POR_PERSONA, permisosQueCambia, type FuncionPersona, type ModoFuncion } from "@/lib/permisos-edicion";
import type { Permiso } from "@/lib/rbac";

/**
 * Escribe la función como cambios personales, para que cada permiso se pueda ajustar suelto después. No comprueba quién lo
 * pide: lo hace `guardarFuncionPersona`. `delRol` son los permisos que ya trae su rol en la base.
 */
export async function aplicarFuncion(usuarioId: string, funcion: FuncionPersona, modo: ModoFuncion, delRol: readonly Permiso[], autorId: string): Promise<void> {
  const suyos = FUNCIONES_POR_PERSONA[funcion];
  const { dar, retirar } = permisosQueCambia(funcion, modo, delRol);

  await enTransaccion(async (c) => {
    // Primero lo anterior de esta función: quitarla devuelve a la persona a lo que da su rol.
    await c.query(`DELETE FROM usuario_permiso WHERE usuario_id = $1 AND permiso_id IN (SELECT id FROM permiso WHERE codigo = ANY($2))`, [
      usuarioId,
      [...suyos, ...dar, ...retirar],
    ]);
    for (const [permisos, concedido] of [[dar, true], [retirar, false]] as const) {
      await c.query(
        `INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido, motivo, otorgado_por)
         SELECT $1, p.id, $3, $4, $5 FROM permiso p WHERE p.codigo = ANY($2)`,
        [usuarioId, permisos, concedido, `Función: ${funcion}`, autorId],
      );
    }
  });
}
