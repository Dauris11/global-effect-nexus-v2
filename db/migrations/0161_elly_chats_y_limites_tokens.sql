-- ================================================================
-- PORTAL GLOBALEFFECT — 0161 · Multi-chat en Elly AI y cuotas por rol/usuario
-- ================================================================
-- 1. Índice para listar rápidamente el historial de conversaciones por
--    usuario y ámbito ordenado por actividad reciente.
-- 2. Cuotas mensuales por defecto para los 9 roles del sistema (`ON CONFLICT
--    DO NOTHING` para respetar cualquier cuota ya ajustada manualmente), de
--    modo que todo usuario tenga un límite configurable y vea su barra de
--    consumo desde el primer día. Las cuotas individuales por `usuario_id`
--    siguen teniendo prioridad sobre la de su rol.
-- ================================================================

CREATE INDEX IF NOT EXISTS idx_conversacion_ia_usuario_ambito_fecha
  ON conversacion_ia(usuario_id, ambito, updated_at DESC);

INSERT INTO ai_cuota (rol, tokens_mes, aviso_pct) VALUES
  ('owner',         1000000, 80),
  ('developer',     1000000, 80),
  ('admin',          500000, 80),
  ('contabilidad',   500000, 80),
  ('dir_habitudes',  300000, 80),
  ('docente',        250000, 80),
  ('habitudes',      200000, 80),
  ('chofer',         100000, 80),
  ('estudiante',     150000, 80)
ON CONFLICT (rol) WHERE rol IS NOT NULL DO NOTHING;
