-- 0149_pago_cxp_efectivo_caja.sql
-- Etapa #2 de Caja / Cuentas por Pagar:
-- Permite pagar facturas/CxP en efectivo directamente desde una Caja General
-- activa (excluyendo Cajas Chicas), vinculando el pago a `contabilidad.caja`
-- y `contabilidad.caja_movimiento`, generando el comprobante y el asiento
-- `Cuentas por Pagar (Débito) vs. Caja seleccionada (Crédito)` sin crear
-- movimientos bancarios.

-- 1) Extender contabilidad.pago para soportar salida por banco O por caja
ALTER TABLE contabilidad.pago
  ALTER COLUMN cuenta_bancaria_id DROP NOT NULL,
  ALTER COLUMN movimiento_id DROP NOT NULL;

ALTER TABLE contabilidad.pago
  ADD COLUMN IF NOT EXISTS caja_id uuid REFERENCES contabilidad.caja(id),
  ADD COLUMN IF NOT EXISTS caja_movimiento_id uuid REFERENCES contabilidad.caja_movimiento(id);

ALTER TABLE contabilidad.pago
  DROP CONSTRAINT IF EXISTS pago_origen_fondos;

ALTER TABLE contabilidad.pago
  ADD CONSTRAINT pago_origen_fondos CHECK (
    (cuenta_bancaria_id IS NOT NULL AND caja_id IS NULL)
    OR (cuenta_bancaria_id IS NULL AND caja_id IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS ix_pago_caja
  ON contabilidad.pago (caja_id)
  WHERE caja_id IS NOT NULL;

-- 2) Soportar caja_id en contabilidad.lineas_recibo
CREATE OR REPLACE FUNCTION contabilidad.lineas_recibo(p_recibo uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
  r                  contabilidad.recibo%ROWTYPE;
  v_cuenta_salida_id uuid;
  v_contra           uuid;
  v_monto_dop        numeric(14,2);
  v_lineas           jsonb;
  ic                 record;
  v_cargo_dop        numeric(14,2);
BEGIN
  SELECT * INTO r FROM contabilidad.recibo WHERE id = p_recibo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'contabilidad: recibo % no existe', p_recibo;
  END IF;

  IF r.caja_id IS NOT NULL THEN
    SELECT coalesce(
             c.cuenta_contable_id,
             (SELECT cuenta_id FROM contabilidad.codigo_transaccion WHERE codigo = 'CAJ_CAJA_CHICA')
           )
      INTO v_cuenta_salida_id
      FROM contabilidad.caja c
     WHERE c.id = r.caja_id;
  ELSE
    SELECT cb.cuenta_contable_id
      INTO v_cuenta_salida_id
      FROM contabilidad.cuenta_bancaria cb
     WHERE cb.id = r.cuenta_bancaria_id;
  END IF;

  IF v_cuenta_salida_id IS NULL THEN
    RAISE EXCEPTION 'contabilidad: la cuenta o caja del recibo no tiene cuenta contable asignada';
  END IF;

  v_contra := coalesce(
    r.cuenta_contrapartida_id,
    (SELECT cuenta_id FROM contabilidad.categoria WHERE id = r.categoria_id)
  );
  IF v_contra IS NULL THEN
    RAISE EXCEPTION 'contabilidad: la categoría del recibo no tiene cuenta contable asignada';
  END IF;

  v_monto_dop := CASE r.moneda WHEN 'DOP' THEN r.monto ELSE round(r.monto * r.tasa, 2) END;

  v_lineas := CASE r.tipo
    WHEN 'ingreso' THEN jsonb_build_array(
      jsonb_build_object('cuenta_id', v_cuenta_salida_id, 'debe', v_monto_dop),
      jsonb_build_object('cuenta_id', v_contra, 'haber', v_monto_dop))
    ELSE jsonb_build_array(
      jsonb_build_object('cuenta_id', v_contra, 'debe', v_monto_dop),
      jsonb_build_object('cuenta_id', v_cuenta_salida_id, 'haber', v_monto_dop))
  END;

  IF r.tipo = 'egreso'
     AND r.cuenta_por_pagar_id IS NOT NULL
     AND r.cuenta_bancaria_id IS NOT NULL
     AND r.forma_pago = 'transferencia' THEN
    FOR ic IN
      SELECT c.nombre, c.formato_valor, c.valor, c.cuenta_id
        FROM contabilidad.impuesto_cargo c
        JOIN contabilidad.cuenta_contable cc ON cc.id = c.cuenta_id
       WHERE c.activo = true
         AND c.tipo_valor = 'fijo'
         AND c.proposito = 'transferencia'
         AND c.valor IS NOT NULL
         AND c.valor > 0
         AND cc.admite_movimiento = true
         AND cc.activa = true
       ORDER BY c.creado_en, c.nombre
    LOOP
      v_cargo_dop := contabilidad._monto_impuesto_cargo(v_monto_dop, ic.formato_valor, ic.valor);
      IF v_cargo_dop > 0 THEN
        v_lineas := v_lineas || jsonb_build_array(
          jsonb_build_object('cuenta_id', ic.cuenta_id, 'debe', v_cargo_dop, 'descripcion', ic.nombre),
          jsonb_build_object('cuenta_id', v_cuenta_salida_id, 'haber', v_cargo_dop, 'descripcion', ic.nombre)
        );
      END IF;
    END LOOP;
  END IF;

  RETURN v_lineas;
END;
$function$;

-- 3) Soportar caja_id en contabilidad.contabilizar_recibo (sin movimiento bancario)
CREATE OR REPLACE FUNCTION contabilidad.contabilizar_recibo(p_recibo uuid)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  r              contabilidad.recibo%ROWTYPE;
  v_cuenta       contabilidad.cuenta_bancaria%ROWTYPE;
  v_caja         contabilidad.caja%ROWTYPE;
  v_contra       uuid;
  v_tipo_mov     text;
  v_monto_dop    numeric(14,2);
  v_mov          uuid;
  v_asiento      uuid;
  v_serie        text;
  ic             record;
  v_cargo_dop    numeric(14,2);
  v_cargo_moneda numeric(14,2);
BEGIN
  SELECT * INTO r FROM contabilidad.recibo WHERE id = p_recibo FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'contabilidad: recibo % no existe', p_recibo;
  END IF;
  IF r.estado <> 'borrador' THEN
    RAISE EXCEPTION 'contabilidad: solo se contabiliza un borrador (este está %)', r.estado;
  END IF;

  v_contra := coalesce(
    r.cuenta_contrapartida_id,
    (SELECT cuenta_id FROM contabilidad.categoria WHERE id = r.categoria_id)
  );
  IF v_contra IS NULL THEN
    RAISE EXCEPTION 'contabilidad: la categoría del recibo no tiene cuenta contable asignada';
  END IF;

  v_monto_dop := CASE r.moneda WHEN 'DOP' THEN r.monto ELSE round(r.monto * r.tasa, 2) END;
  v_serie := CASE r.tipo WHEN 'ingreso' THEN 'RI' ELSE 'CE' END;

  IF r.caja_id IS NOT NULL THEN
    SELECT * INTO v_caja FROM contabilidad.caja WHERE id = r.caja_id;
    IF NOT FOUND OR v_caja.eliminada_en IS NOT NULL OR v_caja.estado <> 'activa' THEN
      RAISE EXCEPTION 'contabilidad: la caja no está activa';
    END IF;
    IF coalesce(v_caja.abierta, true) = false THEN
      RAISE EXCEPTION 'contabilidad: la caja % está cerrada', v_caja.nombre;
    END IF;
    IF v_caja.moneda <> r.moneda THEN
      RAISE EXCEPTION 'contabilidad: el recibo es en % y la caja % lleva %',
        r.moneda, v_caja.nombre, v_caja.moneda;
    END IF;
    v_mov := NULL;
  ELSE
    SELECT * INTO v_cuenta FROM contabilidad.cuenta_bancaria WHERE id = r.cuenta_bancaria_id;
    IF v_cuenta.estado <> 'activa' THEN
      RAISE EXCEPTION 'contabilidad: la cuenta % está cerrada', v_cuenta.nombre;
    END IF;
    IF v_cuenta.moneda <> r.moneda THEN
      RAISE EXCEPTION 'contabilidad: el recibo es en % y la cuenta % lleva %',
        r.moneda, v_cuenta.nombre, v_cuenta.moneda;
    END IF;

    v_tipo_mov := CASE
      WHEN r.tipo = 'ingreso' AND r.forma_pago = 'transferencia' THEN 'transferencia_recibida'
      WHEN r.tipo = 'ingreso' THEN 'deposito'
      WHEN r.forma_pago = 'cheque' THEN 'cheque'
      WHEN r.forma_pago = 'transferencia' THEN 'transferencia_enviada'
      ELSE 'debito'
    END;

    INSERT INTO contabilidad.movimiento_bancario
           (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
            concepto, referencia, beneficiario, cheque_numero, estado_cheque,
            origen_tabla, origen_id, creado_por)
    VALUES (contabilidad.siguiente_numero('MB'), r.cuenta_bancaria_id, r.periodo_id, r.fecha,
            v_tipo_mov, r.monto, r.moneda, r.tasa, v_monto_dop,
            r.concepto, r.referencia, r.beneficiario,
            CASE WHEN v_tipo_mov = 'cheque' THEN contabilidad.siguiente_numero('CH') END,
            CASE WHEN v_tipo_mov = 'cheque' THEN 'emitido' END,
            'recibo', r.id, contabilidad._usuario_actual())
    RETURNING id INTO v_mov;

    IF r.tipo = 'egreso' AND r.cuenta_por_pagar_id IS NOT NULL AND r.forma_pago = 'transferencia' THEN
      FOR ic IN
        SELECT c.nombre, c.formato_valor, c.valor, c.cuenta_id
          FROM contabilidad.impuesto_cargo c
          JOIN contabilidad.cuenta_contable cc ON cc.id = c.cuenta_id
         WHERE c.activo = true
           AND c.tipo_valor = 'fijo'
           AND c.proposito = 'transferencia'
           AND c.valor IS NOT NULL
           AND c.valor > 0
           AND cc.admite_movimiento = true
           AND cc.activa = true
         ORDER BY c.creado_en, c.nombre
      LOOP
        v_cargo_dop := contabilidad._monto_impuesto_cargo(v_monto_dop, ic.formato_valor, ic.valor);
        IF v_cargo_dop > 0 THEN
          v_cargo_moneda := CASE r.moneda
            WHEN 'DOP' THEN v_cargo_dop
            ELSE CASE ic.formato_valor
              WHEN 'porcentaje' THEN round(r.monto * (ic.valor / 100.0), 2)
              ELSE round(v_cargo_dop / r.tasa, 2)
            END
          END;
          INSERT INTO contabilidad.movimiento_bancario
                 (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
                  concepto, referencia, beneficiario, origen_tabla, origen_id, creado_por)
          VALUES (contabilidad.siguiente_numero('MB'), r.cuenta_bancaria_id, r.periodo_id, r.fecha,
                  'debito', v_cargo_moneda, r.moneda, r.tasa, v_cargo_dop,
                  ic.nombre || ' · ' || r.concepto, r.referencia, r.beneficiario,
                  'recibo', r.id, contabilidad._usuario_actual());
        END IF;
      END LOOP;
    END IF;
  END IF;

  v_asiento := contabilidad.crear_asiento(
    r.fecha, v_serie || '-' || r.numero || ' ' || r.concepto, 'automatico', 'recibo', r.id,
    contabilidad.lineas_recibo(r.id));

  PERFORM set_config('app.accion', 'aprobar', true);
  UPDATE contabilidad.recibo
     SET estado = 'contabilizado', monto_dop = v_monto_dop,
         movimiento_id = v_mov, asiento_id = v_asiento,
         contabilizado_por = contabilidad._usuario_actual(), contabilizado_en = now()
   WHERE id = r.id;
  PERFORM set_config('app.accion', '', true);
END;
$function$;

-- 4) Soportar vista previa del asiento para pagos CxP en efectivo desde Caja General
CREATE OR REPLACE FUNCTION contabilidad.lineas_pago_cxp(
  p_cxp uuid,
  p_cuenta uuid,
  p_monto numeric,
  p_tasa numeric,
  p_previa boolean DEFAULT false,
  p_forma text DEFAULT 'transferencia'::text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
  c                  contabilidad.cuenta_por_pagar%ROWTYPE;
  v_cuenta_salida_id uuid;
  v_dop              numeric(14,2);
  v_contra           uuid;
  v_prob             text;
  v_lin              jsonb;
  ic                 record;
  v_cargo_dop        numeric(14,2);
BEGIN
  SELECT * INTO c FROM contabilidad.cuenta_por_pagar WHERE id = p_cxp;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'contabilidad: la cuenta por pagar no existe';
  END IF;

  IF coalesce(p_forma, 'transferencia') = 'efectivo' THEN
    SELECT coalesce(
             cj.cuenta_contable_id,
             (SELECT cuenta_id FROM contabilidad.codigo_transaccion WHERE codigo = 'CAJ_CAJA_CHICA')
           )
      INTO v_cuenta_salida_id
      FROM contabilidad.caja cj
     WHERE cj.id = p_cuenta;
  ELSE
    SELECT cb.cuenta_contable_id
      INTO v_cuenta_salida_id
      FROM contabilidad.cuenta_bancaria cb
     WHERE cb.id = p_cuenta;
  END IF;

  IF c.moneda = 'USD' AND p_tasa IS NULL THEN
    RAISE EXCEPTION 'contabilidad: falta la tasa de cambio del pago';
  END IF;
  v_dop := CASE c.moneda WHEN 'DOP' THEN p_monto ELSE round(p_monto * p_tasa, 2) END;

  IF c.origen = 'factura' THEN
    BEGIN
      v_contra := contabilidad._cuenta_de_codigo('PROV_PAGO_CXP');
    EXCEPTION WHEN OTHERS THEN
      IF NOT p_previa THEN RAISE; END IF;
      v_prob := CASE WHEN SQLERRM LIKE 'cuenta_no_valida:%' THEN 'cuenta_no_valida' ELSE 'codigo_sin_cuenta' END;
    END;
  ELSE
    SELECT cuenta_id INTO v_contra FROM contabilidad.categoria WHERE id = c.categoria_id;
    IF v_contra IS NULL THEN
      IF NOT p_previa THEN
        RAISE EXCEPTION 'contabilidad: la categoría del recibo no tiene cuenta contable asignada';
      END IF;
      v_prob := 'categoria_sin_cuenta';
    END IF;
  END IF;

  v_lin := jsonb_build_array(
    jsonb_build_object('cuenta_id', v_contra, 'debe', v_dop,
                       'codigo', CASE WHEN c.origen = 'factura' THEN 'PROV_PAGO_CXP' END,
                       'problema', v_prob),
    jsonb_build_object('cuenta_id', v_cuenta_salida_id, 'haber', v_dop));

  IF coalesce(p_forma, 'transferencia') = 'transferencia' THEN
    FOR ic IN
      SELECT x.nombre, x.formato_valor, x.valor, x.cuenta_id
        FROM contabilidad.impuesto_cargo x
        JOIN contabilidad.cuenta_contable cc ON cc.id = x.cuenta_id
       WHERE x.activo = true
         AND x.tipo_valor = 'fijo'
         AND x.proposito = 'transferencia'
         AND x.valor IS NOT NULL
         AND x.valor > 0
         AND cc.admite_movimiento = true
         AND cc.activa = true
       ORDER BY x.creado_en, x.nombre
    LOOP
      v_cargo_dop := contabilidad._monto_impuesto_cargo(v_dop, ic.formato_valor, ic.valor);
      IF v_cargo_dop > 0 THEN
        v_lin := v_lin || jsonb_build_array(
          jsonb_build_object('cuenta_id', ic.cuenta_id, 'debe', v_cargo_dop, 'descripcion', ic.nombre),
          jsonb_build_object('cuenta_id', v_cuenta_salida_id, 'haber', v_cargo_dop, 'descripcion', ic.nombre)
        );
      END IF;
    END LOOP;
  END IF;

  RETURN v_lin;
END;
$function$;
