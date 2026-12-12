-- Entrevista de ingreso con Elly (12 dic 2026): Elly escucha la entrevista a un estudiante nuevo, la transcribe y
-- propone los datos de la ficha. La transcripción queda como historial de la entrevista (quién, cuándo, qué se dijo);
-- los datos propuestos solo se guardan en el expediente cuando una persona los revisa y guarda.
-- No se borra: es parte del expediente de ingreso.

CREATE TABLE IF NOT EXISTS public.entrevista_ingreso (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estudiante_id uuid NOT NULL REFERENCES public.estudiante(id) ON DELETE CASCADE,
  transcripcion text NOT NULL CHECK (length(transcripcion) BETWEEN 1 AND 60000),
  -- Lo que la IA propuso (ExpedienteLeido), para saber de dónde salió cada dato.
  datos         jsonb,
  realizada_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entrevista_ingreso_estudiante_idx ON public.entrevista_ingreso (estudiante_id, created_at DESC);

ALTER TABLE public.entrevista_ingreso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.entrevista_ingreso FROM anon, authenticated, PUBLIC;
