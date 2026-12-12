-- ================================================================
-- PORTAL GLOBALEFFECT — 0198 · La voz de Elly pasa a ElevenLabs Multilingual v2
-- ================================================================
-- Se deja Modal (VoxCPM2 en GPU) por ElevenLabs por API con Multilingual v2 y una
-- voz de su biblioteca: se cobra por carácter, así que el costo vuelve a medirse por
-- carácter (`voz.precio_caracter_usd`). `segundos_cobrados` se queda como historia
-- de las lecturas de Modal; las nuevas la dejan en 0. Los parámetros `voz.*` rigen
-- por su defecto en `parametros.ts` si no hay fila.
-- ================================================================

DELETE FROM public.parametro_institucional WHERE clave = 'voz.precio_segundo_usd';
