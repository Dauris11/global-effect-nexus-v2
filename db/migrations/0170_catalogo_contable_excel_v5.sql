-- ============================================================================
-- Migración 0170: Sincronización del catálogo contable desde Catalogo Contable.xlsx (v5)
-- ============================================================================
-- Consolida los gastos patronales TSS en 5.1.1.7 («Gastos de Tesorería de la
-- Seguridad Social») y renumera en sitio (conservando UUID, códigos de
-- transacción y cuentas de presupuesto):
--   - NOM_SFS_EMPLEADOR_GASTO, NOM_SRL_EMPLEADOR_GASTO, NOM_AFP_EMPLEADOR_GASTO → 5.1.1.7
--   - 5.1.1.10 (Servicios Contratados Fuera de Nómina) → 5.1.1.8
--   - 5.1.1.11 (INFOTEP) → 5.1.1.9
--   - Elimina las 2 cuentas retiradas (antiguas 5.1.1.8 RL y 5.1.1.9 AFP) sin
--     movimientos ni referencias, dejando exactamente las 130 cuentas activas
--     del Excel oficial (0 inactivas).
-- ============================================================================

DO $$
DECLARE
  v_actor_id  uuid;
  v_id_5117   uuid;
  v_id_old8   uuid;
  v_id_old9   uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Sincronización catálogo contable desde Catalogo Contable.xlsx (v5)', true);
  END IF;

  SELECT id INTO v_id_5117 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.7';
  SELECT id INTO v_id_old8 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.8' AND nombre ILIKE '%Riesgo%';
  SELECT id INTO v_id_old9 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.9' AND nombre ILIKE '%Pensiones%';

  -- 1) Renombrar 5.1.1.7 a Gastos de Tesorería de la Seguridad Social
  IF v_id_5117 IS NOT NULL THEN
    UPDATE contabilidad.cuenta_contable
       SET nombre = 'Gastos de Tesorería de la Seguridad Social',
           admite_movimiento = true,
           activa = true
     WHERE id = v_id_5117;

    -- Apuntar los 3 códigos de gasto patronal TSS hacia 5.1.1.7
    UPDATE contabilidad.codigo_transaccion
       SET cuenta_id = v_id_5117,
           actualizado_en = now()
     WHERE codigo IN (
       'NOM_SFS_EMPLEADOR_GASTO',
       'NOM_SRL_EMPLEADOR_GASTO',
       'NOM_AFP_EMPLEADOR_GASTO'
     );

    -- Migrar vínculos de presupuesto desde antiguas 5.1.1.8 / 5.1.1.9 hacia 5.1.1.7 sin duplicar
    IF v_id_old8 IS NOT NULL OR v_id_old9 IS NOT NULL THEN
      INSERT INTO contabilidad.presupuesto_tipo_cuenta (tipo_id, cuenta_id)
      SELECT DISTINCT ptc.tipo_id, v_id_5117
        FROM contabilidad.presupuesto_tipo_cuenta ptc
       WHERE ptc.cuenta_id IN (v_id_old8, v_id_old9)
      ON CONFLICT DO NOTHING;

      DELETE FROM contabilidad.presupuesto_tipo_cuenta
       WHERE cuenta_id IN (v_id_old8, v_id_old9);
    END IF;
  END IF;

  -- 2) Eliminar antiguas 5.1.1.8 (RL) y 5.1.1.9 (AFP) sin movimientos para liberar esos códigos
  IF v_id_old8 IS NOT NULL OR v_id_old9 IS NOT NULL THEN
    ALTER TABLE contabilidad.cuenta_contable DISABLE TRIGGER tg_proteger_contabilidad_cuenta_contable;

    DELETE FROM contabilidad.cuenta_contable c
     WHERE c.id IN (v_id_old8, v_id_old9)
       AND NOT EXISTS (SELECT 1 FROM contabilidad.asiento_linea al WHERE al.cuenta_id = c.id)
       AND NOT EXISTS (SELECT 1 FROM contabilidad.codigo_transaccion ct WHERE ct.cuenta_id = c.id)
       AND NOT EXISTS (SELECT 1 FROM contabilidad.presupuesto_tipo_cuenta ptc WHERE ptc.cuenta_id = c.id);

    ALTER TABLE contabilidad.cuenta_contable ENABLE TRIGGER tg_proteger_contabilidad_cuenta_contable;
  END IF;

  -- 3) Renumerar 5.1.1.10 → 5.1.1.8 y 5.1.1.11 → 5.1.1.9 conservando UUID, códigos y presupuesto
  IF EXISTS (SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.10')
     AND NOT EXISTS (SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.8') THEN
    UPDATE contabilidad.cuenta_contable
       SET codigo = '5.1.1.8',
           nombre = 'Servicios Contratados Fuera de Nómina',
           admite_movimiento = true,
           activa = true
     WHERE codigo = '5.1.1.10';
  END IF;

  IF EXISTS (SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.11')
     AND NOT EXISTS (SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.9') THEN
    UPDATE contabilidad.cuenta_contable
       SET codigo = '5.1.1.9',
           nombre = 'INFOTEP',
           admite_movimiento = true,
           activa = true
     WHERE codigo = '5.1.1.11';
  END IF;
END $$;
