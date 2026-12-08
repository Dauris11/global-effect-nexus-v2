-- ============================================================
-- 0189 · Exámenes: respuesta escrita, cómo se muestran las preguntas y plantillas (8 dic 2026)
--
-- 1. Tipo `respuesta_escrita`: el estudiante redacta y el docente califica a mano. Antes había que usar
--    «Ejercicio» sin número, y ningún docente lo encontraba con ese nombre.
-- 2. `examen_config.presentacion`: «una» pregunta por pantalla (paso a paso) o «todas» en una página.
--    Va aparte de `navegacion` (si se puede volver atrás); «todas» solo vale con navegación libre.
-- 3. `examen_plantilla`: una COPIA de las preguntas (con su clave) y de los ajustes que no son fechas,
--    del usuario que la guardó, para repetir el examen en otra clase o en otro cuatrimestre. Es copia y
--    no referencia: corregir el examen de esta clase no cambia la plantilla ni los exámenes hechos con ella.
-- 4. `examen_origen`: los ajustes que trajo la plantilla mientras el examen sigue en borrador. No se
--    escriben en `examen_config` porque esa fila ES la publicación (y el aviso a los estudiantes).
-- ============================================================

ALTER TABLE public.examen_pregunta DROP CONSTRAINT IF EXISTS examen_pregunta_tipo_check;
ALTER TABLE public.examen_pregunta ADD CONSTRAINT examen_pregunta_tipo_check CHECK (tipo IN (
  'verdadero_falso', 'seleccion_unica', 'seleccion_multiple', 'respuesta_escrita',
  'completar', 'llenar_frase', 'ejercicio', 'archivo'));

ALTER TABLE public.examen_config
  ADD COLUMN IF NOT EXISTS presentacion text NOT NULL DEFAULT 'una';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'examen_config_presentacion_check') THEN
    ALTER TABLE public.examen_config ADD CONSTRAINT examen_config_presentacion_check
      CHECK (presentacion IN ('una', 'todas') AND (presentacion = 'una' OR navegacion = 'libre'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.examen_plantilla (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id   uuid NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  titulo       text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 160),
  -- duracion_min, intentos_max, cuenta_intento, navegacion, presentacion, revision, mostrar_*, barajar_*
  config       jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- [{ tipo, enunciado, puntos, datos, clave, explicacion }] en orden
  preguntas    jsonb NOT NULL CHECK (jsonb_typeof(preguntas) = 'array' AND jsonb_array_length(preguntas) BETWEEN 1 AND 100),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_examen_plantilla_usuario ON public.examen_plantilla (usuario_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.examen_origen (
  asignacion_id  uuid PRIMARY KEY REFERENCES public.asignacion(id) ON DELETE CASCADE,
  plantilla_id   uuid REFERENCES public.examen_plantilla(id) ON DELETE SET NULL,
  config         jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_examen_plantilla_updated') THEN
    CREATE TRIGGER trg_examen_plantilla_updated BEFORE UPDATE ON public.examen_plantilla
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

ALTER TABLE public.examen_plantilla ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examen_origen    ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.examen_plantilla, public.examen_origen FROM anon, authenticated, PUBLIC;
