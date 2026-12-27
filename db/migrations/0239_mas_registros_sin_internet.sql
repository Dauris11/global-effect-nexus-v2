-- ============================================================
-- 0239 · Más registros desde la app sin internet (27 dic 2026)
--
-- `sync_operacion.tipo` admite cinco clases nuevas: solicitud de pago, donación recibida, combustible, proveedor nuevo y
-- asiento en borrador. No toca ninguna fila: solo amplía la lista permitida, y las cuatro de antes siguen valiendo.
-- ============================================================

ALTER TABLE public.sync_operacion DROP CONSTRAINT IF EXISTS sync_operacion_tipo_check;
ALTER TABLE public.sync_operacion ADD CONSTRAINT sync_operacion_tipo_check CHECK (tipo IN (
  'caja_ingreso', 'caja_egreso', 'caja_chica_gasto', 'factura_borrador',
  'solicitud_pago', 'donacion', 'combustible', 'proveedor', 'asiento_borrador'));
