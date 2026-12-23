import { consultar } from "@/lib/db";
import { PERMISOS_QUE_NO_TIENE_EL_ASISTENTE } from "@/lib/permisos-edicion";

/** Escribe o retira las negaciones del asistente. No comprueba permisos: lo hace `guardarAsistenteContable`. */
export async function aplicarAsistente(usuarioId: string, asistente: boolean, autorId: string): Promise<void> {
  const permisos = [...PERMISOS_QUE_NO_TIENE_EL_ASISTENTE];

  if (asistente) {
    await consultar(
      `INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido, motivo, otorgado_por)
       SELECT $1, p.id, false, 'Asistente del contable', $3 FROM permiso p WHERE p.codigo = ANY($2)
       ON CONFLICT (usuario_id, permiso_id)
       DO UPDATE SET concedido = false, motivo = EXCLUDED.motivo, otorgado_por = EXCLUDED.otorgado_por, creado_en = now()`,
      [usuarioId, permisos, autorId],
    );
    return;
  }

  await consultar(
    `DELETE FROM usuario_permiso
      WHERE usuario_id = $1 AND NOT concedido AND permiso_id IN (SELECT id FROM permiso WHERE codigo = ANY($2))`,
    [usuarioId, permisos],
  );
}
