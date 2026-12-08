-- ============================================================
-- 0190 · Plantillas de tarea (8 dic 2026)
--
-- Como las de examen (0189): una COPIA de la tarea (título, instrucciones, puntos, cómo se entrega y qué
-- archivos acepta) de quien la guardó, para publicarla otra vez en otra clase o en otro cuatrimestre.
-- `archivo_ruta` apunta al mismo objeto del bucket que la tarea original: borrar una tarea no borra su
-- archivo del bucket, así que la plantilla no se queda sin él.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.tarea_plantilla (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id      uuid NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  titulo          text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 160),
  descripcion     text,
  puntaje_maximo  numeric(7,2) NOT NULL DEFAULT 100 CHECK (puntaje_maximo > 0 AND puntaje_maximo <= 1000),
  modo_entrega    text NOT NULL DEFAULT 'ambos' CHECK (modo_entrega IN ('texto', 'archivo', 'ambos')),
  formatos        text[] NOT NULL DEFAULT '{}',
  archivo_ruta    text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tarea_plantilla_usuario ON public.tarea_plantilla (usuario_id, updated_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_tarea_plantilla_updated') THEN
    CREATE TRIGGER trg_tarea_plantilla_updated BEFORE UPDATE ON public.tarea_plantilla
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

ALTER TABLE public.tarea_plantilla ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tarea_plantilla FROM anon, authenticated, PUBLIC;
