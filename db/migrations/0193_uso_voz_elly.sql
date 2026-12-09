-- ================================================================
-- PORTAL GLOBALEFFECT — 0193 · Uso de la voz de Elly AI
-- ================================================================
-- La voz propia de Elly (VoxCPM2 en Modal, ver docs/referencia/voz-elly/) se
-- paga por segundo de GPU, no por tokens: va en su propio medidor, aparte de
-- `ai_uso`, con su propio presupuesto mensual (`voz.presupuesto_mensual_usd`).
--
-- Solo se usa al LEER una respuesta (botón o conversación por voz); el dictado
-- es del navegador y no pasa por aquí. No se guarda el texto, solo su largo.
--
-- `costo_usd` es una ESTIMACIÓN: Modal cobra el tiempo que el contenedor está
-- encendido (la petición, el arranque en frío y la ventana en que espera la
-- siguiente). La cifra exacta es la del panel de Modal.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.ai_uso_voz (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  rol         TEXT,
  caracteres  INTEGER NOT NULL CHECK (caracteres >= 0),
  latencia_ms INTEGER NOT NULL CHECK (latencia_ms >= 0),
  segundos_cobrados NUMERIC(10, 2) NOT NULL DEFAULT 0,
  costo_usd   NUMERIC(12, 6) NOT NULL DEFAULT 0,
  ok          BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ai_uso_voz_fecha ON public.ai_uso_voz (created_at DESC);
CREATE INDEX IF NOT EXISTS ix_ai_uso_voz_usuario ON public.ai_uso_voz (usuario_id, created_at DESC);

-- Como todas las tablas desde la 0186: la API pública de Supabase no la ve; el portal lee como `postgres`.
ALTER TABLE public.ai_uso_voz ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_uso_voz FROM anon, authenticated;
