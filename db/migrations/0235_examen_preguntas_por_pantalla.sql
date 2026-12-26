-- ============================================================
-- 0235 · Exámenes: cuántas preguntas por pantalla (26 dic 2026)
--
-- Había «una» o «todas». `presentacion = 'varias'` muestra `por_pagina` preguntas en cada pantalla (2 a 20).
-- A diferencia de «todas», vale con «solo hacia adelante»: se avanza por página y no se vuelve a la anterior.
-- Solo agrega: los exámenes que ya existen conservan su forma.
-- ============================================================

ALTER TABLE public.examen_config ADD COLUMN IF NOT EXISTS por_pagina int;

ALTER TABLE public.examen_config DROP CONSTRAINT IF EXISTS examen_config_presentacion_check;
ALTER TABLE public.examen_config ADD CONSTRAINT examen_config_presentacion_check
  CHECK (presentacion IN ('una', 'varias', 'todas') AND (presentacion <> 'todas' OR navegacion = 'libre'));

ALTER TABLE public.examen_config DROP CONSTRAINT IF EXISTS examen_config_por_pagina_check;
ALTER TABLE public.examen_config ADD CONSTRAINT examen_config_por_pagina_check
  CHECK ((por_pagina IS NULL OR por_pagina BETWEEN 2 AND 20) AND (presentacion <> 'varias' OR por_pagina IS NOT NULL));
