-- ================================================================
-- PORTAL GLOBALEFFECT — 0194 · Voz de Elly en ElevenLabs
-- ================================================================
-- La voz se movió de Modal (GPU por segundo) a ElevenLabs (por carácter): el
-- costo ya no depende del tiempo encendido, así que sobra `segundos_cobrados`.
-- `costo_usd` pasa a ser caracteres × `voz.precio_caracter_usd`.
-- El parámetro viejo `voz.precio_segundo_usd` ya no lo lee el código.
-- ================================================================

ALTER TABLE public.ai_uso_voz DROP COLUMN IF EXISTS segundos_cobrados;

DELETE FROM public.parametro_institucional WHERE clave = 'voz.precio_segundo_usd';
