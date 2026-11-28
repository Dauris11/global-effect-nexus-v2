-- 0150_fix_recibo_contabilizado_caja.sql
-- Permite contabilizar recibos originados en Caja General (`caja_id IS NOT NULL`)
-- sin exigir un `movimiento_id` bancario (ya que el movimiento físico vive en
-- `contabilidad.caja_movimiento`).

ALTER TABLE contabilidad.recibo
  DROP CONSTRAINT IF EXISTS recibo_contabilizado_completo;

ALTER TABLE contabilidad.recibo
  ADD CONSTRAINT recibo_contabilizado_completo CHECK (
    estado <> 'contabilizado'
    OR (
      contabilizado_por IS NOT NULL
      AND (movimiento_id IS NOT NULL OR caja_id IS NOT NULL)
      AND (asiento_id IS NOT NULL OR migrado_de IS NOT NULL)
    )
  );
