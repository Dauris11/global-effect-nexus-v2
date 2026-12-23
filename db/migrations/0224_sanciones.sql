-- ================================================================
-- PORTAL GLOBALEFFECT — 0224 · Sanciones a los becados
-- ================================================================
-- Pedido de la Fundación (22 dic 2026): una sanción es una NOTA que le llega al
-- estudiante, por uno de tres motivos: sus calificaciones, incumplir sus
-- responsabilidades de servicio o romper el contrato de la beca.
--
--   · No cambia la situación del estudiante ni su beca: eso lo sigue decidiendo una
--     persona en su expediente.
--   · No se borra: se anula con motivo, y queda en el historial.
--   · `enterado_en` lo marca el propio estudiante; mientras esté vacío, administración
--     sabe que todavía no la ha leído.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.sancion (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estudiante_id  uuid NOT NULL REFERENCES public.estudiante(id) ON DELETE CASCADE,
  motivo         text NOT NULL CHECK (motivo IN ('calificaciones', 'servicio', 'contrato')),
  nota           text NOT NULL CHECK (length(btrim(nota)) BETWEEN 1 AND 1000),
  creada_por     uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  creada_en      timestamptz NOT NULL DEFAULT now(),
  enterado_en    timestamptz,
  anulada_en     timestamptz,
  anulada_por    uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  anulada_motivo text,
  CONSTRAINT sancion_anulada_con_motivo CHECK (anulada_en IS NULL OR length(btrim(coalesce(anulada_motivo, ''))) > 0)
);

CREATE INDEX IF NOT EXISTS idx_sancion_estudiante ON public.sancion (estudiante_id, creada_en DESC);

COMMENT ON TABLE public.sancion IS 'Notas de sanción a los becados. Se anulan con motivo, nunca se borran (0224).';

-- Solo el servidor la toca; nada por la API pública de Supabase.
ALTER TABLE public.sancion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sancion FROM anon, authenticated;
