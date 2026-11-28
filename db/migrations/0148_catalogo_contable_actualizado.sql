-- 0148_catalogo_contable_actualizado.sql
-- Sincroniza el catálogo contable (`contabilidad.cuenta_contable`) con la
-- versión actualizada de `Catalogo Contable.xlsx` (113 cuentas).
--
-- Cambios principales respecto a la estructura anterior:
--   1) Reorganización de `1.1.1 Cajas y Bancos` en dos subgrupos:
--      - `1.1.1.1 Cajas` (agrupadora, NO):
--          · `1.1.1.1.1 Caja General` (SI)
--          · `1.1.1.1.2 Caja Chica` (SI)
--      - `1.1.1.2 Bancos` (agrupadora, NO):
--          · `1.1.1.2.1 Banco Santa Cruz DOP (11332000011197)` (SI)
--          · `1.1.1.2.2 Banco Santa Cruz USD` (SI)
--   2) Remapeo atómico de referencias activas (`cuenta_bancaria`, `caja`,
--      `codigo_transaccion`, `asiento_linea`, etc.) desde `1.1.1.1` → `1.1.1.1.1`,
--      `1.1.1.2` → `1.1.1.1.2`, `1.1.1.3` → `1.1.1.2.1` y `1.1.1.4` → `1.1.1.2.2`.
--   3) Corrección de nombres y jerarquía oficial de todas las cuentas del Excel
--      (corrigiendo las filas 14-15 bajo `1.1.3 Inventario` a `1.1.3.1` y `1.1.3.2`
--      para evitar duplicidad con `1.1.2.1 Anticipos a Empleados y Fondos a Rendir`).
--   4) Retiro limpio de cuentas obsoletas fuera del catálogo oficial (p. ej. restos
--      del catálogo 0107 como `1.3.*`, `1.4.*`, `1.5.*`, `5.2.4`, `5.3.*`, `5.4.*`,
--      más las reubicadas `1.1.1.3` y `1.1.1.4`).

DO $migracion$
DECLARE
  v_reemplazo RECORD;
  v_origen_id uuid;
  v_destino_id uuid;
  v_actor_id text;
BEGIN
  -- Asegurar contexto de bitácora contable si la migración corre fuera de sesión app
  IF COALESCE(NULLIF(current_setting('app.usuario_id', true), ''), '') = '' THEN
    SELECT id::text INTO v_actor_id
      FROM public.usuario
     ORDER BY id ASC
     LIMIT 1;
    PERFORM set_config(
      'app.usuario_id',
      COALESCE(v_actor_id, '00000000-0000-0000-0000-000000000000'),
      true
    );
  END IF;

  -- 1) Tabla temporal con las 113 cuentas oficiales del Excel
  CREATE TEMP TABLE _catalogo_oficial (
    codigo text PRIMARY KEY,
    nombre text NOT NULL,
    tipo text NOT NULL,
    naturaleza text NOT NULL,
    admite_movimiento boolean NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _catalogo_oficial (codigo, nombre, tipo, naturaleza, admite_movimiento) VALUES
    -- 1. ACTIVOS
    ('1',          'Activos',                                                'activo',     'deudora',   false),
    ('1.1',        'Activos Corrientes',                                     'activo',     'deudora',   false),
    ('1.1.1',      'Cajas y Bancos',                                         'activo',     'deudora',   false),
    ('1.1.1.1',    'Cajas',                                                  'activo',     'deudora',   false),
    ('1.1.1.1.1',  'Caja General',                                           'activo',     'deudora',   true),
    ('1.1.1.1.2',  'Caja Chica',                                             'activo',     'deudora',   true),
    ('1.1.1.2',    'Bancos',                                                 'activo',     'deudora',   false),
    ('1.1.1.2.1',  'Banco Santa Cruz DOP (11332000011197)',                  'activo',     'deudora',   true),
    ('1.1.1.2.2',  'Banco Santa Cruz USD',                                   'activo',     'deudora',   true),
    ('1.1.2',      'Cuentas por Cobrar',                                     'activo',     'deudora',   false),
    ('1.1.2.1',    'Anticipos a Empleados y Fondos a Rendir',                'activo',     'deudora',   true),
    ('1.1.3',      'Inventario',                                             'activo',     'deudora',   false),
    ('1.1.3.1',    'Inventario de Almacen',                                  'activo',     'deudora',   true),
    ('1.1.3.2',    'Inventario de Suministro',                               'activo',     'deudora',   true),
    ('1.2',        'Activos Fijos',                                          'activo',     'deudora',   false),
    ('1.2.1',      'Edificaciones',                                          'activo',     'deudora',   false),
    ('1.2.1.1',    'Edificaciones',                                          'activo',     'deudora',   true),
    ('1.2.2',      'Mobiliario y Equipo de Oficina',                         'activo',     'deudora',   false),
    ('1.2.2.1',    'Mobiliario',                                             'activo',     'deudora',   true),
    ('1.2.2.2',    'Computadoras',                                           'activo',     'deudora',   true),
    ('1.2.2.3',    'Vehículos',                                              'activo',     'deudora',   true),
    ('1.2.3',      'Otros Activos',                                          'activo',     'deudora',   false),
    ('1.2.3.1',    'Otros Activos',                                          'activo',     'deudora',   true),

    -- 2. PASIVOS
    ('2',          'Pasivos',                                                'pasivo',     'acreedora', false),
    ('2.1',        'Cuentas por Pagar',                                      'pasivo',     'acreedora', false),
    ('2.1.1',      'Cuentas por Pagar Proveedores',                          'pasivo',     'acreedora', true),
    ('2.1.2',      'Cuentas por Pagar Universidades',                        'pasivo',     'acreedora', false),
    ('2.1.2.1',    'Cuentas por Pagar UCATECI',                              'pasivo',     'acreedora', true),
    ('2.1.2.2',    'Cuentas por Pagar UNPHU',                                'pasivo',     'acreedora', true),
    ('2.1.2.3',    'Cuentas por Pagar UASD',                                 'pasivo',     'acreedora', true),
    ('2.1.2.4',    'Cuentas por Pagar UAPA',                                 'pasivo',     'acreedora', true),
    ('2.1.2.5',    'Cuentas por Pagar UTESA',                                'pasivo',     'acreedora', true),
    ('2.1.3',      'Otras Cuentas por Pagar',                                'pasivo',     'acreedora', true),
    ('2.2',        'Prestamos',                                              'pasivo',     'acreedora', false),
    ('2.2.1',      'Prestamos en Entidades Financieras',                     'pasivo',     'acreedora', true),
    ('2.3',        'Retenciones por Pagar',                                  'pasivo',     'acreedora', false),
    ('2.3.1',      'Impuesto Sobre la Renta Empleados por Pagar (ISR)',      'pasivo',     'acreedora', true),
    ('2.3.2',      'Administradoras de Fondos de Pensiones por Pagar (AFP)', 'pasivo',     'acreedora', true),
    ('2.3.3',      'Seguro Familiar de Salud por Pagar (SFS)',               'pasivo',     'acreedora', true),
    ('2.3.4',      'Riesgo Laboral por Pagar',                               'pasivo',     'acreedora', true),
    ('2.3.5',      'INFOTEP por Pagar',                                      'pasivo',     'acreedora', true),
    ('2.3.6',      'ITBIS Retenido a Terceros por Pagar',                    'pasivo',     'acreedora', true),
    ('2.3.7',      'ISR Retenido a Terceros por Pagar',                      'pasivo',     'acreedora', true),

    -- 3. PATRIMONIO
    ('3',          'Patrimonio',                                             'patrimonio', 'acreedora', false),
    ('3.1',        'Resultados de Ejercicios',                               'patrimonio', 'acreedora', false),
    ('3.1.1',      'Beneficios (Perdidas) de Ejercicios Anteriores',         'patrimonio', 'acreedora', true),
    ('3.1.2',      'Beneficio (Perdida) de Ejercicio Actual',                'patrimonio', 'acreedora', true),

    -- 4. INGRESOS
    ('4',          'Ingresos',                                               'ingreso',    'acreedora', false),
    ('4.1',        'Donaciones Recibidas',                                   'ingreso',    'acreedora', false),
    ('4.1.1',      'Donaciones Nacionales en Bancos',                        'ingreso',    'acreedora', true),
    ('4.1.2',      'Donaciones Nacionales en Efectivo',                      'ingreso',    'acreedora', true),
    ('4.1.3',      'Donaciones Internacionales en Bancos',                   'ingreso',    'acreedora', true),
    ('4.1.4',      'Donaciones Internacionales en Efectivo',                 'ingreso',    'acreedora', true),
    ('4.2',        'Ingresos por Actividades Propias',                       'ingreso',    'acreedora', false),
    ('4.2.1',      'Ingresos por Eventos',                                   'ingreso',    'acreedora', true),
    ('4.3',        'Otros Ingresos',                                         'ingreso',    'acreedora', false),
    ('4.3.1',      'Ingresos por Dividendos o Rendimiento Bancario',         'ingreso',    'acreedora', true),
    ('4.3.2',      'Ingresos por Cambio de Divisas',                         'ingreso',    'acreedora', true),
    ('4.3.3',      'Sobrantes de Caja Chica',                                'ingreso',    'acreedora', true),

    -- 5. GASTOS
    ('5',          'Gastos',                                                 'gasto',      'deudora',   false),
    ('5.1',        'Gastos de Personal',                                     'gasto',      'deudora',   false),
    ('5.1.1',      'Sueldos y Salarios',                                     'gasto',      'deudora',   false),
    ('5.1.1.1',    'Salario de Programa de Habitudes',                       'gasto',      'deudora',   true),
    ('5.1.1.2',    'Salario de Programa de Alojamiento',                     'gasto',      'deudora',   true),
    ('5.1.1.3',    'Salario de Programa 360',                                'gasto',      'deudora',   true),
    ('5.1.1.4',    'Salario de Programa de Becas',                           'gasto',      'deudora',   true),
    ('5.1.1.5',    'Salario de Personal Administrativo',                     'gasto',      'deudora',   true),
    ('5.1.1.6',    'Salario de Programa Juan Bosch',                         'gasto',      'deudora',   true),
    ('5.1.2',      'Retribuciones Complementarias',                          'gasto',      'deudora',   false),
    ('5.1.2.1',    'Regalia Pascual',                                        'gasto',      'deudora',   true),
    ('5.1.3',      'Seguros',                                                'gasto',      'deudora',   false),
    ('5.1.3.1',    'Seguro Familiar de Salud Empleador (SFS)',               'gasto',      'deudora',   true),
    ('5.1.3.2',    'Riesgo Laboral Empleador',                               'gasto',      'deudora',   true),
    ('5.1.4',      'Aportaciones Planes de Pensiones',                       'gasto',      'deudora',   false),
    ('5.1.4.1',    'Administradoras de Fondos de Pensiones Empleador (AFP)', 'gasto',      'deudora',   true),
    ('5.1.5',      'Otros Gastos de Personal',                               'gasto',      'deudora',   false),
    ('5.1.5.1',    'INFOTEP Empleador',                                      'gasto',      'deudora',   true),
    ('5.2',        'Gastos Administrativos',                                 'gasto',      'deudora',   false),
    ('5.2.1',      'Gastos de Agua, Luz y Telefono',                         'gasto',      'deudora',   false),
    ('5.2.1.1',    'Electricidad de Oficina Principal',                      'gasto',      'deudora',   true),
    ('5.2.1.2',    'Electricidad de Instituto Técnico',                      'gasto',      'deudora',   true),
    ('5.2.1.3',    'Electricidad de Otras Oficinas',                         'gasto',      'deudora',   true),
    ('5.2.1.4',    'Electricidad Programa de Alojamiento',                   'gasto',      'deudora',   true),
    ('5.2.1.5',    'Comunicación e Internet Programa de Alojamiento',        'gasto',      'deudora',   true),
    ('5.2.1.6',    'Comunicación e Internet Oficinas',                       'gasto',      'deudora',   true),
    ('5.2.2',      'Gastos de Materiales Gastables',                         'gasto',      'deudora',   false),
    ('5.2.2.1',    'Papelería y Suministros',                                'gasto',      'deudora',   true),
    ('5.2.3',      'Otros Gastos Administrativos',                           'gasto',      'deudora',   false),
    ('5.2.3.1',    'Alquiler de Locales',                                    'gasto',      'deudora',   false),
    ('5.2.3.1.1',  'Oficina Principal',                                      'gasto',      'deudora',   true),
    ('5.2.3.1.2',  'Instituto Tecnico',                                      'gasto',      'deudora',   true),
    ('5.2.3.1.3',  'Oficinas Administrativas',                               'gasto',      'deudora',   true),
    ('5.2.3.2',    'Gastos de Programa de Becas',                            'gasto',      'deudora',   false),
    ('5.2.3.2.1',  'Inscripción de Estudiantes',                             'gasto',      'deudora',   true),
    ('5.2.3.2.2',  'Periodo Universitario',                                  'gasto',      'deudora',   true),
    ('5.2.3.2.3',  'Libros y Materiales',                                    'gasto',      'deudora',   true),
    ('5.2.3.2.4',  'Transporte de Estudiantes',                              'gasto',      'deudora',   true),
    ('5.2.3.3',    'Gastos de Programa de Alojamiento',                      'gasto',      'deudora',   false),
    ('5.2.3.3.1',  'Transporte de Programa de Alojamiento',                  'gasto',      'deudora',   true),
    ('5.2.3.3.2',  'Manutención de Programa de Alojamiento',                 'gasto',      'deudora',   true),
    ('5.2.3.4',    'Comisiones Bancarios',                                   'gasto',      'deudora',   false),
    ('5.2.3.4.1',  'Impuesto Sobre Transferencia (0.20%)',                   'gasto',      'deudora',   true),
    ('5.2.3.4.2',  'Comisiones por Servicios Bancarios',                     'gasto',      'deudora',   true),
    ('5.2.3.5',    'Eventos o Campañas',                                     'gasto',      'deudora',   true),
    ('5.2.3.6',    'Gastos de Viajes y Agenda',                              'gasto',      'deudora',   true),
    ('5.2.3.7',    'Donaciones y Aportes a Iglesias',                        'gasto',      'deudora',   true),
    ('5.2.3.8',    'Almuerzo Estudiantil',                                   'gasto',      'deudora',   true),
    ('5.2.3.9',    'Reunión Mensual',                                        'gasto',      'deudora',   false),
    ('5.2.3.9.1',  'Merienda Reunión Mensual',                               'gasto',      'deudora',   true),
    ('5.2.3.9.2',  'Decoración Reunión Mensual',                             'gasto',      'deudora',   true),
    ('5.2.3.9.3',  'Alquileres Reunión Mensual',                             'gasto',      'deudora',   true),
    ('5.2.3.10',   'Otros Gastos',                                           'gasto',      'deudora',   true),
    ('5.2.3.11',   'Gasto por Cambio de Divisas',                            'gasto',      'deudora',   true);

  -- 2) Insertar o actualizar las 113 cuentas oficiales
  INSERT INTO contabilidad.cuenta_contable (
    codigo, nombre, tipo, naturaleza, admite_movimiento, activa
  )
  SELECT codigo, nombre, tipo, naturaleza, admite_movimiento, true
    FROM _catalogo_oficial
  ON CONFLICT (codigo) DO UPDATE
     SET nombre            = EXCLUDED.nombre,
         tipo              = EXCLUDED.tipo,
         naturaleza        = EXCLUDED.naturaleza,
         admite_movimiento = EXCLUDED.admite_movimiento,
         activa            = true;

  -- 3) Conservar banderas operativas de las 4 cuentas reubicadas y limpiarlas en agrupadoras
  FOR v_reemplazo IN
    SELECT * FROM (VALUES
      ('1.1.1.1', '1.1.1.1.1'),
      ('1.1.1.2', '1.1.1.1.2'),
      ('1.1.1.3', '1.1.1.2.1'),
      ('1.1.1.4', '1.1.1.2.2')
    ) AS m(origen, destino)
  LOOP
    SELECT id INTO v_origen_id  FROM contabilidad.cuenta_contable WHERE codigo = v_reemplazo.origen;
    SELECT id INTO v_destino_id FROM contabilidad.cuenta_contable WHERE codigo = v_reemplazo.destino;

    IF v_origen_id IS NOT NULL AND v_destino_id IS NOT NULL THEN
      UPDATE contabilidad.cuenta_contable dst
         SET agregar_a_facturas     = dst.agregar_a_facturas     OR src.agregar_a_facturas,
             agregar_a_caja_chica   = dst.agregar_a_caja_chica   OR src.agregar_a_caja_chica,
             agregar_a_caja_ingreso = dst.agregar_a_caja_ingreso OR src.agregar_a_caja_ingreso,
             agregar_a_caja_egreso  = dst.agregar_a_caja_egreso  OR src.agregar_a_caja_egreso
        FROM contabilidad.cuenta_contable src
       WHERE dst.id = v_destino_id
         AND src.id = v_origen_id;

      -- Remapear referencias activas en todas las tablas dependientes
      UPDATE contabilidad.cuenta_bancaria
         SET cuenta_contable_id = v_destino_id
       WHERE cuenta_contable_id = v_origen_id;

      UPDATE contabilidad.solicitud_cambio_cuenta_bancaria
         SET cuenta_contable_id = v_destino_id
       WHERE cuenta_contable_id = v_origen_id;

      UPDATE contabilidad.caja
         SET cuenta_contable_id = v_destino_id
       WHERE cuenta_contable_id = v_origen_id;

      UPDATE contabilidad.caja_movimiento
         SET cuenta_contrapartida_id = v_destino_id
       WHERE cuenta_contrapartida_id = v_origen_id;

      UPDATE contabilidad.caja_movimiento
         SET cuenta_gasto_id = v_destino_id
       WHERE cuenta_gasto_id = v_origen_id;

      UPDATE contabilidad.codigo_transaccion
         SET cuenta_id = v_destino_id,
             actualizado_en = now()
       WHERE cuenta_id = v_origen_id;

      UPDATE contabilidad.asiento_linea
         SET cuenta_id = v_destino_id
       WHERE cuenta_id = v_origen_id;

      UPDATE contabilidad.categoria
         SET cuenta_id = v_destino_id
       WHERE cuenta_id = v_origen_id;

      UPDATE contabilidad.articulo
         SET cuenta_gasto_id = v_destino_id
       WHERE cuenta_gasto_id = v_origen_id;

      UPDATE contabilidad.articulo
         SET cuenta_inventario_id = v_destino_id
       WHERE cuenta_inventario_id = v_origen_id;

      UPDATE contabilidad.activo_categoria
         SET cuenta_activo_id = v_destino_id
       WHERE cuenta_activo_id = v_origen_id;

      UPDATE contabilidad.activo_categoria
         SET cuenta_depreciacion_acumulada_id = v_destino_id
       WHERE cuenta_depreciacion_acumulada_id = v_origen_id;

      UPDATE contabilidad.activo_categoria
         SET cuenta_gasto_depreciacion_id = v_destino_id
       WHERE cuenta_gasto_depreciacion_id = v_origen_id;

      UPDATE contabilidad.factura_proveedor
         SET cuenta_gasto_id = v_destino_id
       WHERE cuenta_gasto_id = v_origen_id;

      UPDATE contabilidad.impuesto_cargo
         SET cuenta_id = v_destino_id
       WHERE cuenta_id = v_origen_id;

      UPDATE contabilidad.presupuesto_linea
         SET cuenta_id = v_destino_id
       WHERE cuenta_id = v_origen_id;

      UPDATE contabilidad.recibo
         SET cuenta_contrapartida_id = v_destino_id
       WHERE cuenta_contrapartida_id = v_origen_id;
    END IF;
  END LOOP;

  -- Las cuentas agrupadoras no participan en selectores de movimiento
  UPDATE contabilidad.cuenta_contable
     SET agregar_a_facturas = false,
         agregar_a_caja_chica = false,
         agregar_a_caja_ingreso = false,
         agregar_a_caja_egreso = false
   WHERE admite_movimiento = false;

  -- 4) Reconstruir jerarquía `padre_id` exacta para las 113 cuentas oficiales
  UPDATE contabilidad.cuenta_contable c
     SET padre_id = CASE
       WHEN c.codigo LIKE '%.%' THEN (
         SELECT p.id
           FROM contabilidad.cuenta_contable p
          WHERE p.codigo = regexp_replace(c.codigo, '\.[^.]+$', '')
          LIMIT 1
       )
       ELSE NULL
     END
   WHERE c.codigo IN (SELECT codigo FROM _catalogo_oficial);

  -- 5) Retirar cuentas obsoletas fuera del catálogo oficial (si no tienen referencias vivas)
  CREATE TEMP TABLE _cuentas_obsoletas ON COMMIT DROP AS
  SELECT c.id, c.codigo
    FROM contabilidad.cuenta_contable c
   WHERE c.codigo NOT IN (SELECT codigo FROM _catalogo_oficial)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.asiento_linea x WHERE x.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.cuenta_bancaria x WHERE x.cuenta_contable_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.solicitud_cambio_cuenta_bancaria x WHERE x.cuenta_contable_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.caja x WHERE x.cuenta_contable_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.caja_movimiento x WHERE x.cuenta_contrapartida_id = c.id OR x.cuenta_gasto_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.codigo_transaccion x WHERE x.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.categoria x WHERE x.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.articulo x WHERE x.cuenta_gasto_id = c.id OR x.cuenta_inventario_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.activo_categoria x WHERE x.cuenta_activo_id = c.id OR x.cuenta_depreciacion_acumulada_id = c.id OR x.cuenta_gasto_depreciacion_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.factura_proveedor x WHERE x.cuenta_gasto_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.impuesto_cargo x WHERE x.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.presupuesto_linea x WHERE x.cuenta_id = c.id)
     AND NOT EXISTS (SELECT 1 FROM contabilidad.recibo x WHERE x.cuenta_contrapartida_id = c.id);

  -- Si alguna cuenta obsoleta estuviera referenciada en otro entorno, se desactiva en vez de fallar
  UPDATE contabilidad.cuenta_contable
     SET activa = false
   WHERE codigo NOT IN (SELECT codigo FROM _catalogo_oficial)
     AND id NOT IN (SELECT id FROM _cuentas_obsoletas);

  ALTER TABLE contabilidad.cuenta_contable DISABLE TRIGGER tg_proteger_contabilidad_cuenta_contable;
  UPDATE contabilidad.cuenta_contable
     SET padre_id = NULL
   WHERE id IN (SELECT id FROM _cuentas_obsoletas);
  DELETE FROM contabilidad.cuenta_contable
   WHERE id IN (SELECT id FROM _cuentas_obsoletas);
  ALTER TABLE contabilidad.cuenta_contable ENABLE TRIGGER tg_proteger_contabilidad_cuenta_contable;
END
$migracion$;
