-- 0228 · El combustible descuenta el dinero (23 dic 2026).
--
-- Decisión del usuario: contabilidad elige en cada carga de dónde sale el dinero (caja chica, caja general o banco).
-- La carga guarda el origen, el movimiento que la pagó y su asiento, para poder deshacerlo todo al anular.
-- Las columnas admiten nulo: las cargas anteriores solo eran un registro.

ALTER TABLE public.transporte_carga_combustible
  ADD COLUMN IF NOT EXISTS caja_id uuid REFERENCES contabilidad.caja(id),
  ADD COLUMN IF NOT EXISTS cuenta_bancaria_id uuid REFERENCES contabilidad.cuenta_bancaria(id),
  ADD COLUMN IF NOT EXISTS caja_movimiento_id uuid REFERENCES contabilidad.caja_movimiento(id),
  ADD COLUMN IF NOT EXISTS movimiento_bancario_id uuid REFERENCES contabilidad.movimiento_bancario(id),
  ADD COLUMN IF NOT EXISTS asiento_id uuid REFERENCES contabilidad.asiento(id),
  ADD COLUMN IF NOT EXISTS contra_asiento_id uuid REFERENCES contabilidad.asiento(id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'carga_combustible_un_origen') THEN
    ALTER TABLE public.transporte_carga_combustible
      ADD CONSTRAINT carga_combustible_un_origen CHECK (caja_id IS NULL OR cuenta_bancaria_id IS NULL);
  END IF;
END $$;

-- Código de transacción del gasto. El catálogo no tiene una cuenta de combustible: por defecto va a «Transporte de
-- Estudiantes», y contabilidad puede asignarle otra en Configuración contable.
DO $$
BEGIN
  IF COALESCE(NULLIF(current_setting('app.usuario_id', true), ''), '') = '' THEN
    PERFORM set_config('app.usuario_id',
      (SELECT u.id::text FROM public.usuario u JOIN public.rol r ON r.id = u.rol_id
        WHERE r.nombre = 'developer' AND u.activo ORDER BY u.id LIMIT 1), true);
  END IF;

  INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id, actualizado_en)
  SELECT 'PAS_GASTO_COMBUSTIBLE', 'debito', c.id, now()
    FROM contabilidad.cuenta_contable c
   WHERE c.codigo = '5.2.4.2.4' AND c.admite_movimiento AND c.activa
  ON CONFLICT (codigo) DO NOTHING;
END $$;

-- El reverso llevaba la fecha del servidor (UTC): anulado de noche en La Vega salía con la fecha de mañana.
CREATE OR REPLACE FUNCTION contabilidad.revertir_asiento(p_asiento uuid, p_concepto text)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_original contabilidad.asiento%ROWTYPE;
BEGIN
  SELECT * INTO v_original FROM contabilidad.asiento WHERE id = p_asiento;
  RETURN contabilidad.crear_asiento(
    (now() AT TIME ZONE 'America/Santo_Domingo')::date, p_concepto, 'ajuste',
    v_original.origen_tabla, v_original.origen_id,
    (SELECT jsonb_agg(jsonb_build_object(
              'cuenta_id', l.cuenta_id, 'debe', l.haber, 'haber', l.debe,
              'descripcion', l.descripcion))
       FROM contabilidad.asiento_linea l WHERE l.asiento_id = p_asiento));
END;
$$;
