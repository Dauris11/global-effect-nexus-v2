/**
 * La cuenta del portal sigue a la situación del estudiante. Aparte de las acciones para poder probarlo contra la base
 * (`scripts/probar-cuenta-suspendida-bd.ts`).
 */
export type ClienteSql = { query: (texto: string, valores?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }> };

/**
 * Soltar el vínculo no basta: la persona seguiría pudiendo entrar con su cuenta. Al salir de
 * «activo» se desactiva también la cuenta del portal, pero SOLO si es de rol estudiante (una
 * cuenta de personal vinculada por error no se toca). Va ANTES de limpiar `usuario_id`.
 */
export async function desactivarCuentaDelEstudiante(cliente: ClienteSql, estudianteId: string): Promise<void> {
  await cliente.query(
    `UPDATE usuario SET activo = FALSE
      WHERE id = (SELECT usuario_id FROM estudiante WHERE id = $1)
        AND rol_id = (SELECT id FROM rol WHERE nombre = 'estudiante')`,
    [estudianteId],
  );
}

/**
 * Al volver a «activo» se recupera la cuenta que tuvo: la de rol estudiante con el mismo
 * correo que no esté ligada a otro expediente. Así no hay que crear otra ni cambiar de
 * contraseña; si no existe, el botón «Crear cuenta e invitar» sigue siendo el camino.
 *
 * Una cuenta suspendida con motivo desde Usuarios se enlaza pero sigue suspendida: solo se levanta allí.
 */
export async function recuperarCuentaDelEstudiante(cliente: ClienteSql, estudianteId: string): Promise<{ suspendida: boolean }> {
  const { rows } = await cliente.query(
    `WITH cuenta AS (
       UPDATE usuario u SET activo = (u.suspendido_en IS NULL)
         FROM estudiante e
        WHERE e.id = $1 AND e.usuario_id IS NULL AND e.email IS NOT NULL AND u.email = e.email
          AND u.rol_id = (SELECT id FROM rol WHERE nombre = 'estudiante')
          AND NOT EXISTS (SELECT 1 FROM estudiante o WHERE o.usuario_id = u.id)
        RETURNING u.id, u.activo)
     UPDATE estudiante SET usuario_id = (SELECT id FROM cuenta) WHERE id = $1 AND EXISTS (SELECT 1 FROM cuenta)
     RETURNING (SELECT NOT activo FROM cuenta) AS suspendida`,
    [estudianteId],
  );

  return { suspendida: rows[0]?.suspendida === true };
}
