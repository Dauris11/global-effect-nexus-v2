-- ================================================================
-- PORTAL GLOBALEFFECT — 0206 · Estados «entrevistado» y «no_calificado»
-- ================================================================
-- Reunión del 20 dic 2026: la primera fase es la ENTREVISTA, y no todo entrevistado
-- termina reclutado. El profesor de Habitudes guarda la ficha y el joven queda
-- «entrevistado»; el mismo reclutador decide:
--   · aprobado      → «reclutado», y le llega a Administración para el primer filtro;
--   · descalificado → «no_calificado», con motivo (índice académico o condición de
--                     vida) y una nota, porque al joven se le entrega un informe.
-- «no_calificado» no es «retirado»: retirado es un becado que dejó la beca; este
-- nunca entró. Así se filtra quién no calificó y por qué.
--
-- Los valores nuevos van en el orden del recorrido (el ORDER BY por estado de la
-- lista de expedientes sigue el del enum). Se añaden en esta transacción pero no se
-- usan en ella: Postgres no lo permite hasta el COMMIT.
-- ================================================================

ALTER TYPE public.estado_estudiante ADD VALUE IF NOT EXISTS 'entrevistado' BEFORE 'reclutado';
ALTER TYPE public.estado_estudiante ADD VALUE IF NOT EXISTS 'no_calificado' BEFORE 'reclutado';

ALTER TABLE public.estudiante
  ADD COLUMN IF NOT EXISTS descalificacion_motivo text
    CHECK (descalificacion_motivo IN ('indice_academico', 'condicion_vida')),
  ADD COLUMN IF NOT EXISTS descalificacion_nota text,
  ADD COLUMN IF NOT EXISTS entrevista_decidida_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS entrevista_decidida_en timestamptz;

COMMENT ON COLUMN public.estudiante.descalificacion_motivo IS
  'Por qué no calificó en la entrevista: indice_academico o condicion_vida. Solo en no_calificado.';
COMMENT ON COLUMN public.estudiante.descalificacion_nota IS
  'Nota del reclutador sobre la descalificación; sale en el informe que se entrega al joven.';
