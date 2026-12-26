-- ================================================================
-- PORTAL GLOBALEFFECT — 0237 · Comedor: un plato por persona, no por nombre
-- ================================================================
-- `UNIQUE (nombre, fecha)` (0010) impedía que dos estudiantes con el mismo nombre comieran el mismo día. Quién es quién
-- lo dice el expediente; el nombre solo identifica a los visitantes de la página pública, que no tienen expediente.
--
-- No cambia ni borra ninguna fila. Idempotente.
-- ================================================================

CREATE UNIQUE INDEX IF NOT EXISTS uq_comida_estudiante_fecha
  ON public.inscripcion_comida (estudiante_id, fecha) WHERE estudiante_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_comida_visitante_fecha
  ON public.inscripcion_comida (lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')), fecha) WHERE estudiante_id IS NULL;

ALTER TABLE public.inscripcion_comida DROP CONSTRAINT IF EXISTS inscripcion_comida_nombre_fecha_key;
