-- ============================================================
-- 0185 · Tareas vinculadas a una entidad y quién asignó (ronda 4, dic 2026)
--
-- 1. Una tarea puede ser SOBRE algo: un becado, un activo, un patrocinador, un liceo…
--    (`entidad_tipo`, `entidad_id`). Así la vista rápida de esa entidad muestra sus tareas
--    y «Crear tarea» desde el expediente deja el vínculo. Es polimórfico a propósito (no
--    una FK por tipo): el tipo lo valida la aplicación con su catálogo (`TIPOS_ENTIDAD`).
-- 2. `tarea_asignado.asignado_por`: hasta ahora no se sabía quién delegó una tarea.
-- Aditiva: las tareas existentes quedan sin vínculo y sin «asignado por».
-- ============================================================

ALTER TABLE public.tarea
  ADD COLUMN IF NOT EXISTS entidad_tipo TEXT
    CHECK (entidad_tipo IS NULL OR entidad_tipo IN
      ('estudiante', 'patrocinador', 'activo', 'persona', 'proyecto', 'solicitud', 'liceo')),
  ADD COLUMN IF NOT EXISTS entidad_id UUID;

ALTER TABLE public.tarea
  DROP CONSTRAINT IF EXISTS tarea_entidad_completa;
ALTER TABLE public.tarea
  ADD CONSTRAINT tarea_entidad_completa CHECK ((entidad_tipo IS NULL) = (entidad_id IS NULL));

CREATE INDEX IF NOT EXISTS idx_tarea_entidad ON public.tarea (entidad_tipo, entidad_id) WHERE entidad_id IS NOT NULL;

ALTER TABLE public.tarea_asignado
  ADD COLUMN IF NOT EXISTS asignado_por UUID REFERENCES public.usuario(id) ON DELETE SET NULL;
