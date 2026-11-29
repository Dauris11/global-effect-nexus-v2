-- 0155_diferencias_caja_general.sql
-- Catálogo según la última versión de `Catalogo Contable.xlsx` (137 cuentas) y
-- códigos de transacción para la diferencia del cuadre de Caja General.
--
-- 1) Cuentas nuevas del Excel: 1.1.2.2 «Faltantes de Caja» (el faltante queda
--    como cuenta por cobrar a quien custodia la caja, no como gasto) y 4.3.4
--    «Sobrantes de Caja».
-- 2) El Excel trae ahora 5.3.3 «Otros Gastos»: es la misma cuenta que la 0154 dejó
--    fuera del Excel en 5.2.3.10. Se le cambia el código sobre la MISMA fila para
--    que CALC_FACTURA_GASTO y CAJ_ARQUEO_FALTANTE (y lo que ya se haya asentado)
--    la sigan sin tocar nada.
-- 3) CAJ_GENERAL_FALTANTE / CAJ_GENERAL_SOBRANTE: el cuadre de Caja General arma
--    su asiento con estos códigos (regla 18), separados de CAJ_ARQUEO_* para no
--    cambiar el arqueo de caja chica.

DO $migracion$
DECLARE
  v_actor_id text;
BEGIN
  IF COALESCE(NULLIF(current_setting('app.usuario_id', true), ''), '') = '' THEN
    SELECT id::text INTO v_actor_id FROM public.usuario ORDER BY id ASC LIMIT 1;
    PERFORM set_config(
      'app.usuario_id',
      COALESCE(v_actor_id, '00000000-0000-0000-0000-000000000000'),
      true
    );
  END IF;

  -- 2) 5.2.3.10 → 5.3.3. Si 5.3.3 aún no existe se cambia el código de la fila.
  --    En la base compartida ya la habían creado a mano desde Configuración, vacía:
  --    entonces lo que apuntaba a 5.2.3.10 (códigos de transacción, categorías)
  --    pasa a 5.3.3 y la vieja se desactiva (en contabilidad nada se borra).
  UPDATE contabilidad.cuenta_contable
     SET codigo = '5.3.3', nombre = 'Otros Gastos', activa = true
   WHERE codigo = '5.2.3.10'
     AND lower(trim(nombre)) = 'otros gastos'
     AND NOT EXISTS (SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.3.3');

  UPDATE contabilidad.codigo_transaccion t
     SET cuenta_id = n.id, actualizado_en = now()
    FROM contabilidad.cuenta_contable v, contabilidad.cuenta_contable n
   WHERE v.codigo = '5.2.3.10' AND n.codigo = '5.3.3' AND t.cuenta_id = v.id;

  UPDATE contabilidad.categoria k
     SET cuenta_id = n.id
    FROM contabilidad.cuenta_contable v, contabilidad.cuenta_contable n
   WHERE v.codigo = '5.2.3.10' AND n.codigo = '5.3.3' AND k.cuenta_id = v.id;

  UPDATE contabilidad.cuenta_contable
     SET activa = false
   WHERE codigo = '5.2.3.10';

  -- 1) Altas (y 5.3.3 por si la base no traía la 5.2.3.10)
  INSERT INTO contabilidad.cuenta_contable (codigo, nombre, tipo, naturaleza, admite_movimiento, activa)
  VALUES
    ('1.1.2.2', 'Faltantes de Caja', 'activo',  'deudora',   true, true),
    ('4.3.4',   'Sobrantes de Caja', 'ingreso', 'acreedora', true, true),
    ('5.3.3',   'Otros Gastos',      'gasto',   'deudora',   true, true)
  ON CONFLICT (codigo) DO UPDATE
     SET nombre            = EXCLUDED.nombre,
         tipo              = EXCLUDED.tipo,
         naturaleza        = EXCLUDED.naturaleza,
         admite_movimiento = EXCLUDED.admite_movimiento,
         activa            = true;

  UPDATE contabilidad.cuenta_contable c
     SET padre_id = (
       SELECT p.id FROM contabilidad.cuenta_contable p
        WHERE p.codigo = regexp_replace(c.codigo, '\.[^.]+$', '')
     )
   WHERE c.codigo IN ('1.1.2.2', '4.3.4', '5.3.3');

  -- 3) Códigos de Caja General. Si alguien ya les asignó cuenta, se respeta.
  INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id, actualizado_en)
  SELECT s.codigo, s.naturaleza, c.id, now()
    FROM (VALUES
      ('CAJ_GENERAL_FALTANTE', 'debito',  '1.1.2.2'),
      ('CAJ_GENERAL_SOBRANTE', 'credito', '4.3.4')
    ) AS s(codigo, naturaleza, cuenta_codigo)
    JOIN contabilidad.cuenta_contable c
      ON c.codigo = s.cuenta_codigo AND c.admite_movimiento AND c.activa
  ON CONFLICT (codigo) DO UPDATE
     SET cuenta_id = COALESCE(contabilidad.codigo_transaccion.cuenta_id, EXCLUDED.cuenta_id),
         actualizado_en = now();
END
$migracion$;
