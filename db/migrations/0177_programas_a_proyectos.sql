-- ================================================================
-- PORTAL GLOBALEFFECT — 0177 · Los programas pasan a ser proyectos
-- ================================================================
-- La pantalla Programas (`academia`) solo listaba: no se podía hacer nada con
-- ellos. La Fundación decidió (dic 2026) que cada programa anual (Academia de
-- Liderazgo, Reyes, Verano…) sea un PROYECTO del tablero, con sus tareas,
-- fechas y responsable. La pantalla Programas desaparece.
--
-- `academia` NO se borra: los materiales (`material.academia_id`) se siguen
-- agrupando por ella en Materiales. Solo deja de tener pantalla propia.
--
-- Idempotente: no crea el proyecto si ya hay uno con el mismo nombre.
-- ================================================================

INSERT INTO proyecto (nombre, descripcion, responsable, estado, fecha_inicio, fecha_fin)
SELECT a.nombre,
       a.descripcion,
       a.facilitador,
       CASE a.estado
         WHEN 'activa' THEN 'en_curso'
         WHEN 'planificada' THEN 'planificacion'
         ELSE 'completado'
       END,
       a.fecha_inicio,
       a.fecha_fin
  FROM academia a
 WHERE NOT EXISTS (SELECT 1 FROM proyecto p WHERE lower(btrim(p.nombre)) = lower(btrim(a.nombre)));
