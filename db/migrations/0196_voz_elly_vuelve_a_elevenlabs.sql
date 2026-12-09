-- ================================================================
-- PORTAL GLOBALEFFECT — 0196 · La voz de Elly vuelve a ElevenLabs
-- ================================================================
-- La voz generada en el navegador (Piper, 0195) no convenció: se vuelve a la voz
-- B clonada en ElevenLabs, que se paga por carácter. Vuelve su medidor propio,
-- con la forma que dejó la 0194 (sin `segundos_cobrados`). Los parámetros
-- `voz.*` no hace falta sembrarlos: sin fila, rige el defecto de `parametros.ts`.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.ai_uso_voz (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  rol         TEXT,
  caracteres  INTEGER NOT NULL CHECK (caracteres >= 0),
  latencia_ms INTEGER NOT NULL CHECK (latencia_ms >= 0),
  costo_usd   NUMERIC(12, 6) NOT NULL DEFAULT 0,
  ok          BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_ai_uso_voz_fecha ON public.ai_uso_voz (created_at DESC);
CREATE INDEX IF NOT EXISTS ix_ai_uso_voz_usuario ON public.ai_uso_voz (usuario_id, created_at DESC);

ALTER TABLE public.ai_uso_voz ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_uso_voz FROM anon, authenticated;
