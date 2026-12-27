-- ================================================================
-- PORTAL GLOBALEFFECT — 0246 · Precalificación por récord de notas y nivel de la entrevista
-- ================================================================
-- 1. `precalificacion`: el estudiante de liceo del que se mira el récord ANTES de entrevistarlo. Una fila por
--    estudiante, con sus archivos y sus notas dentro. No es un expediente: si se aprueba, la entrevista se lleva todo a
--    la ficha nueva y la fila desaparece; si no, se borra con sus archivos. Por eso no pasa por ninguna bitácora de filas.
-- 2. En `perfil_socioeconomico`: el ingreso de los padres y el nivel B1/B2/B3, que elige una persona al cerrar la
--    entrevista. Van ahí y no en `estudiante` para que ninguna consulta general ni el portal del estudiante los arrastre.
--
-- Idempotente. No cambia ninguna fila existente: las fichas anteriores quedan sin nivel.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.precalificacion (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profesor_id    uuid NOT NULL REFERENCES public.usuario(id) ON DELETE RESTRICT,
  liceo_id       uuid NOT NULL REFERENCES public.habitudes_liceo(id) ON DELETE RESTRICT,
  visita_id      uuid REFERENCES public.habitudes_visita_evidencia(id) ON DELETE SET NULL,
  -- Vacío mientras no se lea el récord o alguien lo escriba.
  nombre         text CHECK (length(nombre) <= 160),
  grado          text CHECK (length(grado) <= 40),
  seccion        text CHECK (length(seccion) <= 20),
  estado         text NOT NULL DEFAULT 'por_revisar' CHECK (estado IN ('por_leer', 'leyendo', 'por_revisar', 'aprobado')),
  leyendo_desde  timestamptz,
  -- Por qué la lectura no salió entera; las notas se pueden escribir a mano igual.
  motivo         text CHECK (motivo IN ('sin_clave', 'ilegible', 'parcial', 'error', 'nombre_distinto')),
  -- GradoLiceo[] de src/lib/record-liceo.ts.
  grados         jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(grados) = 'array'),
  -- [{ id, ruta, nombre, mime, tamano, leido }]
  archivos       jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(archivos) = 'array'),
  -- Sube con cada guardado: el profesor y el director no se pisan.
  version        integer NOT NULL DEFAULT 0,
  decidido_por   uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  decidido_en    timestamptz,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  CHECK (estado <> 'aprobado' OR nombre IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_precalificacion_profesor ON public.precalificacion (profesor_id, estado);
CREATE INDEX IF NOT EXISTS idx_precalificacion_liceo ON public.precalificacion (liceo_id);

ALTER TABLE public.precalificacion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.precalificacion FROM anon, authenticated;

ALTER TABLE public.perfil_socioeconomico
  ADD COLUMN IF NOT EXISTS ingreso_padres text
    CHECK (ingreso_padres IN ('menos_5', '5_10', '10_20', '20_30', '30_40', 'mas_40')),
  ADD COLUMN IF NOT EXISTS nivel text CHECK (nivel IN ('B1', 'B2', 'B3')),
  ADD COLUMN IF NOT EXISTS nivel_motivo text CHECK (length(nivel_motivo) <= 1000),
  ADD COLUMN IF NOT EXISTS nivel_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS nivel_en timestamptz;

COMMENT ON COLUMN public.perfil_socioeconomico.nivel IS
  'Nivel B1/B2/B3 según las condiciones de vida, elegido por una persona al cerrar la entrevista. No se enseña al estudiante ni sale en listas o impresos.';
