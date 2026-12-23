-- ================================================================
-- PORTAL GLOBALEFFECT — 0225 · Servicio y reunión mensual: excusas y asistencia por QR
-- ================================================================
--   · `excusa_mensual`: un becado pide que se le excuse del servicio o de la reunión de un mes
--     (o administración la registra). Aprobada, ese requisito deja de contar como incumplido.
--     NUNCA se escribe `hizo_servicio = true` por una excusa: no lo hizo, está excusado.
--   · `asistencia_reunion`: la reunión de un mes abierta para pasar lista. `secreto` firma el
--     código que rota en la pantalla; al cerrarla, ningún código vale.
--   · `registro_servicio.reunion_via`: cómo se marcó (el QR del estudiante o la lista del equipo).
--   · `cumplimiento_mensual`: la lectura única de lo hecho y lo excusado.
-- Los grupos ya existen (`estudiante.grupo`, 0094).
-- ================================================================

CREATE TABLE IF NOT EXISTS public.excusa_mensual (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estudiante_id uuid NOT NULL REFERENCES public.estudiante(id) ON DELETE CASCADE,
  mes           text NOT NULL CHECK (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  tipo          text NOT NULL CHECK (tipo IN ('servicio', 'reunion')),
  motivo        text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 1 AND 500),
  estado        text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  creada_por    uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  creada_en     timestamptz NOT NULL DEFAULT now(),
  decidida_por  uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  decidida_en   timestamptz,
  respuesta     text
);

-- Una viva por estudiante, mes y requisito; rechazada, puede pedir otra.
CREATE UNIQUE INDEX IF NOT EXISTS uq_excusa_mensual_viva ON public.excusa_mensual (estudiante_id, mes, tipo) WHERE estado <> 'rechazada';
CREATE INDEX IF NOT EXISTS idx_excusa_mensual_mes ON public.excusa_mensual (mes, estado);

CREATE TABLE IF NOT EXISTS public.asistencia_reunion (
  mes         text PRIMARY KEY CHECK (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  secreto     text NOT NULL,
  abierta_en  timestamptz NOT NULL DEFAULT now(),
  abierta_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  cerrada_en  timestamptz
);

ALTER TABLE public.registro_servicio
  ADD COLUMN IF NOT EXISTS reunion_via text CHECK (reunion_via IN ('qr', 'lista')),
  ADD COLUMN IF NOT EXISTS reunion_marcada_en timestamptz;

CREATE OR REPLACE VIEW public.cumplimiento_mensual WITH (security_invoker = true) AS
  SELECT estudiante_id, mes,
         coalesce(r.hizo_servicio, false)   AS hizo_servicio,
         coalesce(r.asistio_reunion, false) AS asistio_reunion,
         coalesce(x.servicio, false)        AS servicio_excusado,
         coalesce(x.reunion, false)         AS reunion_excusada
    FROM public.registro_servicio r
    FULL JOIN (SELECT estudiante_id, mes, bool_or(tipo = 'servicio') AS servicio, bool_or(tipo = 'reunion') AS reunion
                 FROM public.excusa_mensual WHERE estado = 'aprobada' GROUP BY estudiante_id, mes) x
   USING (estudiante_id, mes);

ALTER TABLE public.excusa_mensual ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asistencia_reunion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.excusa_mensual, public.asistencia_reunion, public.cumplimiento_mensual FROM anon, authenticated;
