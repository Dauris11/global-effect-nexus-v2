-- Elly usa solo Claude en su uso final (22 dic 2026). Sin precio por modelo, `ai_uso.costo_usd` queda vacío y
-- Reportes › Uso de IA no puede decir cuánto se gasta. Precios por millón de tokens de platform.claude.com.
INSERT INTO public.ai_precio_modelo (modelo, usd_entrada_mtok, usd_salida_mtok, usd_cache_lectura_mtok) VALUES
  ('claude-opus-5-5', 4, 20, 0.20),
  ('claude-sonnet-5-5', 2, 10, 0.10)
ON CONFLICT (modelo) DO NOTHING;
