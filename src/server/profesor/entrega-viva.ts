/**
 * Entregas que siguen contando para el docente: las ya calificadas, que son historial, y las pendientes de quien sigue en
 * la clase. La de quien se retiró o salió de la Fundación no espera nota: sin esto llenaba «Por calificar» y bloqueaba el
 * cierre de notas de todo el grupo.
 *
 * `d` y `a` son los alias de `entrega_estudiante` y `asignacion` en la consulta, nunca valores.
 */
export const sqlEntregaViva = (d: string, a: string) =>
  `(${d}.estado = 'calificado'
    OR EXISTS (SELECT 1 FROM inscripcion_360 vi WHERE vi.materia_id = ${a}.materia_360_id AND vi.estudiante_id = ${d}.estudiante_id
                  AND (${a}.periodo_id IS NULL OR vi.periodo_id = ${a}.periodo_id) AND vi.estado <> 'retirada')
    OR EXISTS (SELECT 1 FROM inscripcion vi WHERE vi.materia_id = ${a}.materia_id AND vi.estudiante_id = ${d}.estudiante_id
                  AND (${a}.periodo_id IS NULL OR vi.periodo_id = ${a}.periodo_id) AND vi.estado <> 'retirada'))`;
