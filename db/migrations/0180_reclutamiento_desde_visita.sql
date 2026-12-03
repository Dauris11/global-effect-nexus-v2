-- 0180_reclutamiento_desde_visita.sql
-- El reclutamiento de Habitudes nace de una visita al liceo: el profesor registra la visita y,
-- desde ella, recluta al estudiante. Se guarda de QUÉ visita salió para que el director vea en
-- la ficha dónde y cuándo se conoció al candidato y la evidencia (fotos) de esa visita.
--
-- ON DELETE SET NULL: borrar una visita mal registrada no puede llevarse por delante el futuro
-- expediente del estudiante; solo pierde el enlace.

ALTER TABLE public.estudiante
  ADD COLUMN IF NOT EXISTS visita_reclutamiento_id UUID
    REFERENCES public.habitudes_visita_evidencia(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_estudiante_visita_reclutamiento
  ON public.estudiante(visita_reclutamiento_id)
  WHERE visita_reclutamiento_id IS NOT NULL;

COMMENT ON COLUMN public.estudiante.visita_reclutamiento_id IS
  'Visita de Habitudes (habitudes_visita_evidencia) en la que el profesor reclutó al estudiante. NULL si se reclutó sin visita registrada.';
