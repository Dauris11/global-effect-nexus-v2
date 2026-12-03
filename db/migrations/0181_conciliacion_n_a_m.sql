-- 0181: Permite conciliación bancaria N-a-M (varias líneas de banco contra
-- varias líneas del libro diario bajo el mismo `grupo_id`), manteniendo la
-- unicidad del par vivo (extracto_linea_id, asiento_linea_id) para impedir
-- duplicados y dejando intacta la anulación atómica por grupo.

DROP INDEX IF EXISTS contabilidad.idx_partida_asiento_viva;

CREATE UNIQUE INDEX IF NOT EXISTS idx_partida_par_vivo
  ON contabilidad.conciliacion_partida (extracto_linea_id, asiento_linea_id)
  WHERE anulado_en IS NULL AND asiento_linea_id IS NOT NULL;
