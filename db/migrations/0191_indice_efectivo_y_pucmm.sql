-- Una sola definición del índice que ven TODAS las pantallas (revisión de UX, 8 dic 2026).
--
-- Hasta aquí Expedientes usaba `coalesce(indice_estudiante(id), promedio del historial)`, mientras
-- «En riesgo» y el promedio de Reportes usaban solo `indice_estudiante` (las materias cargadas en
-- `resultado_materia`). Quien solo tenía historial salía con índice 1.77 en Expedientes pero no contaba
-- como en riesgo, y el promedio de Reportes era el de una sola persona. `indice_estudiante` se queda
-- como está: el récord y la carga del núcleo necesitan el índice «solo de materias».
CREATE OR REPLACE FUNCTION indice_efectivo(p_estudiante UUID) RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    indice_estudiante(p_estudiante),
    (SELECT round(avg(h.gpa), 2) FROM historial_calificacion h WHERE h.estudiante_id = p_estudiante)
  )
$$;

-- PUCMM faltaba en el catálogo y tres estudiantes la tienen escrita. Sin umbrales propios: usa el
-- mínimo global hasta que la Fundación confirme los suyos (`reglas_confirmadas` en falso lo avisa).
INSERT INTO universidad (siglas, nombre)
SELECT 'PUCMM', 'Pontificia Universidad Católica Madre y Maestra'
 WHERE NOT EXISTS (SELECT 1 FROM universidad WHERE upper(siglas) = 'PUCMM');

-- Estudiantes con la universidad solo en el texto antiguo: se enlazan al catálogo por siglas, para que
-- los conteos por universidad (que cuentan por `universidad_id`) los incluyan.
UPDATE estudiante e
   SET universidad_id = u.id
  FROM universidad u
 WHERE e.universidad_id IS NULL
   AND e.universidad IS NOT NULL
   AND upper(btrim(e.universidad)) = upper(u.siglas);
