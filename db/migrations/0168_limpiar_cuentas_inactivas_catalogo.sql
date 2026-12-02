-- ============================================================================
-- Migración 0168: Limpieza de cuentas inactivas / *.OLD_V3 del catálogo contable
-- ============================================================================
-- 1. Reapunta las referencias heredadas de `contabilidad.activo_categoria` que
--    aún apuntaban a la cuenta retirada `5.2.3.10` hacia `5.3.3` (Otros Gastos),
--    su equivalente activo en Catalogo Contable.xlsx.
-- 2. Elimina únicamente las cuentas inactivas (incluyendo `*.OLD_V3`) que NO
--    tienen ningún movimiento ni referencia en asientos, códigos de transacción,
--    presupuesto, cajas, bancos ni categorías, dejando el catálogo limpio con
--    exclusivamente las 132 cuentas activas del Excel oficial.
-- ============================================================================

DO $$
DECLARE
  v_actor_id     uuid;
  v_otros_gastos uuid;
  v_vieja_52310  uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Limpieza de cuentas inactivas y *.OLD_V3 del catálogo contable', true);
  END IF;

  -- 1) Reapuntar activo_categoria de 5.2.3.10 (retirada) a 5.3.3 (Otros Gastos)
  SELECT id INTO v_otros_gastos FROM contabilidad.cuenta_contable WHERE codigo = '5.3.3' AND activa = true LIMIT 1;
  SELECT id INTO v_vieja_52310  FROM contabilidad.cuenta_contable WHERE codigo = '5.2.3.10' LIMIT 1;

  IF v_otros_gastos IS NOT NULL AND v_vieja_52310 IS NOT NULL THEN
    UPDATE contabilidad.activo_categoria
       SET cuenta_depreciacion_acumulada_id = v_otros_gastos
     WHERE cuenta_depreciacion_acumulada_id = v_vieja_52310;

    UPDATE contabilidad.activo_categoria
       SET cuenta_gasto_depreciacion_id = v_otros_gastos
     WHERE cuenta_gasto_depreciacion_id = v_vieja_52310;
  END IF;

  -- 2) Desvincular padre_id entre cuentas inactivas para poder eliminarlas sin choque de FK
  UPDATE contabilidad.cuenta_contable
     SET padre_id = NULL
   WHERE activa = false;

  -- 3) Eliminar cuentas inactivas o *.OLD_V3 sin ninguna referencia histórica ni activa
  --    (mismo patrón que 0121 y 0148: desactivar y reactivar el trigger dentro de la transacción)
  ALTER TABLE contabilidad.cuenta_contable DISABLE TRIGGER tg_proteger_contabilidad_cuenta_contable;

  DELETE FROM contabilidad.cuenta_contable c
   WHERE (c.activa = false OR c.codigo LIKE '%OLD%')
     AND NOT EXISTS (SELECT 1 FROM contabilidad.asiento_linea al WHERE al.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.codigo_transaccion ct WHERE ct.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.presupuesto_tipo_cuenta ptc WHERE ptc.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.caja cj WHERE cj.cuenta_contable_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.cuenta_bancaria cb WHERE cb.cuenta_contable_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.cuenta_contable ch WHERE ch.padre_id = c.id)
     AND NOT EXISTS (
       SELECT 1 FROM contabilidad.activo_categoria ac
        WHERE ac.cuenta_activo_id = c.id
           OR ac.cuenta_depreciacion_acumulada_id = c.id
           OR ac.cuenta_gasto_depreciacion_id = c.id
     )
     AND NOT EXISTS (
       SELECT 1 FROM contabilidad.articulo ar
        WHERE ar.cuenta_gasto_id = c.id OR ar.cuenta_inventario_id = c.id
     )
     AND NOT EXISTS (
       SELECT 1 FROM contabilidad.caja_movimiento cm
        WHERE cm.cuenta_contrapartida_id = c.id OR cm.cuenta_gasto_id = c.id
     )
     AND NOT EXISTS (SELECT 1 FROM contabilidad.categoria cat WHERE cat.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.factura_proveedor fp WHERE fp.cuenta_gasto_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.impuesto_cargo ic WHERE ic.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.recibo r WHERE r.cuenta_contrapartida_id = c.id)
     AND NOT EXISTS (
       SELECT 1 FROM contabilidad.solicitud_cambio_cuenta_bancaria sc
        WHERE sc.cuenta_contable_id = c.id
     );

  ALTER TABLE contabilidad.cuenta_contable ENABLE TRIGGER tg_proteger_contabilidad_cuenta_contable;
END $$;
