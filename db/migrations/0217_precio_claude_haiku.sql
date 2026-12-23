-- Elly usará Claude Haiku en su uso final (22 dic 2026). Precio con peticiones de hasta 100 000 tokens, que son
-- todas las de Elly; por encima, Anthropic cobra cinco veces más.
INSERT INTO public.ai_precio_modelo (modelo, usd_entrada_mtok, usd_salida_mtok, usd_cache_lectura_mtok) VALUES
  ('claude-haiku-5-5', 0.10, 0.50, 0.01)
ON CONFLICT (modelo) DO NOTHING;
