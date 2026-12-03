-- ============================================================================
-- Migración 0171: Códigos de transacción de nómina (Juan Bosch + TSS consolidado)
-- ============================================================================
-- 1. Agrega el programa «Juan Bosch» en `contabilidad.nomina_programa` y su
--    código de transacción `NOM_SUELDO_JUAN_BOSCH` → 5.1.1.6.
-- 2. Crea los códigos consolidados de TSS para nómina:
--      - `NOM_TSS_GASTO`   (debito  → 5.1.1.7 Gastos de Tesorería de la Seguridad Social)
--      - `NOM_TSS_X_PAGAR` (credito → 2.3.1   Tesorería de la Seguridad Social por Pagar)
-- 3. Retira los códigos individuales anteriores de AFP/SFS/SRL que ahora quedan
--    consolidados en `NOM_TSS_GASTO` y `NOM_TSS_X_PAGAR`.
-- ============================================================================

DO $$
DECLARE
  v_actor_id uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Migración 0171: códigos de transacción de nómina (Juan Bosch y TSS consolidado)', true);
  END IF;

  -- 1) Sembrar programa Juan Bosch en nomina_programa
  INSERT INTO contabilidad.nomina_programa (nombre, descripcion, activo, orden)
  VALUES ('Juan Bosch', 'Programa Juan Bosch', true, 8)
  ON CONFLICT (lower(trim(nombre))) DO NOTHING;

  -- 2) Insertar/asegurar códigos nuevos de nómina
  INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id, actualizado_en)
  SELECT s.codigo, s.naturaleza, c.id, now()
    FROM (VALUES
      ('NOM_SUELDO_JUAN_BOSCH', 'debito',  '5.1.1.6'),
      ('NOM_TSS_GASTO',         'debito',  '5.1.1.7'),
      ('NOM_TSS_X_PAGAR',       'credito', '2.3.1')
    ) AS s(codigo, naturaleza, cuenta_codigo)
    JOIN contabilidad.cuenta_contable c
      ON c.codigo = s.cuenta_codigo AND c.admite_movimiento AND c.activa
  ON CONFLICT (codigo) DO UPDATE
     SET cuenta_id      = COALESCE(contabilidad.codigo_transaccion.cuenta_id, EXCLUDED.cuenta_id),
         actualizado_en = now();

  -- 3) Retirar los 8 códigos individuales anteriores de AFP/SFS/SRL
  ALTER TABLE contabilidad.codigo_transaccion DISABLE TRIGGER tg_proteger_contabilidad_codigo_transaccion;

  DELETE FROM contabilidad.codigo_transaccion
   WHERE codigo IN (
     'NOM_AFP_EMPLEADOR_GASTO',
     'NOM_SFS_EMPLEADOR_GASTO',
     'NOM_SRL_EMPLEADOR_GASTO',
     'NOM_AFP_EMPLEADO_X_PAGAR',
     'NOM_SFS_EMPLEADO_X_PAGAR',
     'NOM_AFP_EMPLEADOR_X_PAGAR',
     'NOM_SFS_EMPLEADOR_X_PAGAR',
     'NOM_SRL_EMPLEADOR_X_PAGAR'
   );

  ALTER TABLE contabilidad.codigo_transaccion ENABLE TRIGGER tg_proteger_contabilidad_codigo_transaccion;
END $$;
