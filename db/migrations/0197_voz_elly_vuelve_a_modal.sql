-- ================================================================
-- PORTAL GLOBALEFFECT — 0197 · La voz de Elly vuelve a Modal
-- ================================================================
-- El usuario prefirió Modal (VoxCPM2 en GPU, voz B) a ElevenLabs: el costo vuelve
-- a medirse por segundo encendido. Regresa la columna que quitó la 0194. Los
-- parámetros `voz.*` rigen por su defecto en `parametros.ts` si no hay fila.
-- ================================================================

ALTER TABLE public.ai_uso_voz ADD COLUMN IF NOT EXISTS segundos_cobrados NUMERIC(10, 2) NOT NULL DEFAULT 0;

DELETE FROM public.parametro_institucional WHERE clave = 'voz.precio_caracter_usd';
