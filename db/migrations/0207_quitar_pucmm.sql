-- ================================================================
-- PORTAL GLOBALEFFECT — 0207 · PUCMM sale del catálogo (decisión del usuario, 20 dic 2026)
-- ================================================================
-- La Fundación no trabaja con la PUCMM. Se borra del catálogo (no se desactiva:
-- así lo pidió el usuario) y sus becados quedan SIN universidad para asignarles
-- otra a mano desde el expediente. No tenía carreras, cargas ni archivos.
--
-- Se limpia también el texto antiguo `estudiante.universidad`: la lista de
-- expedientes cae a él cuando no hay catálogo, y seguiría diciendo «PUCMM».
-- Idempotente: si PUCMM ya no existe, no hace nada.
-- ================================================================

UPDATE public.estudiante e
   SET universidad_id = NULL,
       carrera_id = NULL,
       pensum_id = NULL,
       universidad = NULL
  FROM public.universidad u
 WHERE u.id = e.universidad_id
   AND u.siglas = 'PUCMM';

-- Fichas viejas que solo tenían el texto, sin catálogo.
UPDATE public.estudiante
   SET universidad = NULL
 WHERE universidad_id IS NULL
   AND (universidad ILIKE 'PUCMM' OR universidad ILIKE '%Madre y Maestra%');

DELETE FROM public.universidad WHERE siglas = 'PUCMM';
