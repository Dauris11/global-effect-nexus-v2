-- ============================================================================
-- Migración 0172: Asignar NOM_ISR_X_PAGAR a la cuenta 2.3.5 (ISR de Empleado por Pagar)
-- ============================================================================

DO $$
DECLARE
  v_actor_id  uuid;
  v_cuenta_id uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Migración 0172: mover NOM_ISR_X_PAGAR a cuenta 2.3.5', true);
  END IF;

  SELECT id INTO v_cuenta_id
    FROM contabilidad.cuenta_contable
   WHERE codigo = '2.3.5'
     AND activa = true
     AND admite_movimiento = true
   LIMIT 1;

  IF v_cuenta_id IS NOT NULL THEN
    INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id, actualizado_por, actualizado_en)
    VALUES ('NOM_ISR_X_PAGAR', 'credito', v_cuenta_id, v_actor_id, now())
    ON CONFLICT (codigo) DO UPDATE
      SET cuenta_id       = EXCLUDED.cuenta_id,
          actualizado_por = EXCLUDED.actualizado_por,
          actualizado_en  = now();
  END IF;
END $$;
