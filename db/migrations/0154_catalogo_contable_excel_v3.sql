-- 0154_catalogo_contable_excel_v3.sql
-- Sincroniza `contabilidad.cuenta_contable` con la versión nueva de
-- `Catalogo Contable.xlsx` (134 cuentas; antes 113 de la 0148).
--
-- El Excel RENUMERA cuentas que ya existen (p. ej. «Gastos de Programa de Becas»
-- pasa de 5.2.3.2 a 5.2.4.2 y «Comisiones Bancarios» toma el 5.2.3.2). Por eso no
-- se hace upsert por código, como la 0148: renombraría la fila de un código viejo
-- con el nombre de otra cuenta y los asientos, códigos de transacción y áreas de
-- presupuesto que apuntan a ese id cambiarían de significado en silencio. Aquí se
-- cambia el `codigo` de la MISMA fila (mismo id), así todas las referencias la
-- siguen. Como el mapa es una permutación, se hace en dos fases (código temporal
-- y luego definitivo) para no chocar con `cuenta_contable_codigo_key`.
--
-- Las filas 14-15 del Excel vuelven a decir 1.1.2.1/1.1.2.2 bajo «Inventario»;
-- se mantiene la corrección de la 0148 (1.1.3.1 / 1.1.3.2).
--
-- `5.2.3.10 Otros Gastos` no está en el Excel, pero los códigos de transacción
-- CALC_FACTURA_GASTO y CAJ_ARQUEO_FALTANTE la usan: desactivarla dejaría de
-- generar esos asientos automáticos. Se conserva activa hasta que contabilidad
-- decida a qué cuenta del catálogo nuevo se mueven (docs/estado/por-entregar.md).

DO $migracion$
DECLARE
  v_actor_id text;
  v_choque   text;
BEGIN
  IF COALESCE(NULLIF(current_setting('app.usuario_id', true), ''), '') = '' THEN
    SELECT id::text INTO v_actor_id FROM public.usuario ORDER BY id ASC LIMIT 1;
    PERFORM set_config(
      'app.usuario_id',
      COALESCE(v_actor_id, '00000000-0000-0000-0000-000000000000'),
      true
    );
  END IF;

  CREATE TEMP TABLE _catalogo_oficial (
    codigo            text PRIMARY KEY,
    nombre            text NOT NULL,
    tipo              text NOT NULL,
    naturaleza        text NOT NULL,
    admite_movimiento boolean NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _catalogo_oficial (codigo, nombre, tipo, naturaleza, admite_movimiento) VALUES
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
    ('3',          'Patrimonio',                                             'patrimonio', 'acreedora', false),
    ('3.1',        'Resultados de Ejercicios',                               'patrimonio', 'acreedora', false),
    ('3.1.1',      'Beneficios (Perdidas) de Ejercicios Anteriores',         'patrimonio', 'acreedora', true),
    ('3.1.2',      'Beneficio (Perdida) de Ejercicio Actual',                'patrimonio', 'acreedora', true),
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
    ('5.2.1.7',    'Sueldos y Remuneraciones Fuera de Nómina',               'gasto',      'deudora',   true),
    ('5.2.2',      'Gastos de Materiales Gastables',                         'gasto',      'deudora',   false),
    ('5.2.2.1',    'Papelería y Suministros',                                'gasto',      'deudora',   true),
    ('5.2.3',      'Otros Gastos Administrativos',                           'gasto',      'deudora',   false),
    ('5.2.3.1',    'Alquiler de Locales',                                    'gasto',      'deudora',   false),
    ('5.2.3.1.1',  'Oficina Principal',                                      'gasto',      'deudora',   true),
    ('5.2.3.1.2',  'Instituto Tecnico',                                      'gasto',      'deudora',   true),
    ('5.2.3.1.3',  'Oficinas Administrativas',                               'gasto',      'deudora',   true),
    ('5.2.3.2',    'Comisiones Bancarios',                                   'gasto',      'deudora',   false),
    ('5.2.3.2.1',  'Impuesto Sobre Transferencia (0.20%)',                   'gasto',      'deudora',   true),
    ('5.2.3.2.2',  'Comisiones por Servicios Bancarios',                     'gasto',      'deudora',   true),
    ('5.2.3.3',    'Eventos o Campañas',                                     'gasto',      'deudora',   true),
    ('5.2.3.4',    'Gastos de Viajes y Agenda',                              'gasto',      'deudora',   true),
    ('5.2.3.5',    'Donaciones y Aportes a Iglesias',                        'gasto',      'deudora',   true),
    ('5.2.3.6',    'Almuerzo Estudiantil',                                   'gasto',      'deudora',   true),
    ('5.2.3.7',    'Reunión Mensual',                                        'gasto',      'deudora',   false),
    ('5.2.3.7.1',  'Merienda Reunión Mensual',                               'gasto',      'deudora',   true),
    ('5.2.3.7.2',  'Decoración Reunión Mensual',                             'gasto',      'deudora',   true),
    ('5.2.3.7.3',  'Alquileres Reunión Mensual',                             'gasto',      'deudora',   true),
    ('5.2.4',      'Gastos de Programas',                                    'gasto',      'deudora',   false),
    ('5.2.4.2',    'Gastos de Programa de Becas',                            'gasto',      'deudora',   false),
    ('5.2.4.2.1',  'Inscripción de Estudiantes',                             'gasto',      'deudora',   true),
    ('5.2.4.2.2',  'Periodo Universitario',                                  'gasto',      'deudora',   true),
    ('5.2.4.2.3',  'Libros y Materiales',                                    'gasto',      'deudora',   true),
    ('5.2.4.2.4',  'Transporte de Estudiantes',                              'gasto',      'deudora',   true),
    ('5.2.4.3',    'Gastos de Programa de Alojamiento',                      'gasto',      'deudora',   false),
    ('5.2.4.3.1',  'Transporte de Programa de Alojamiento',                  'gasto',      'deudora',   true),
    ('5.2.4.3.2',  'Manutención de Programa de Alojamiento',                 'gasto',      'deudora',   true),
    ('5.2.4.4',    'Gastos de Programa Juan Bosch',                          'gasto',      'deudora',   false),
    ('5.2.4.4.1',  'Merienda de Programa Juan Bosch',                        'gasto',      'deudora',   true),
    ('5.2.4.4.2',  'Donaciones para la Comunidad',                           'gasto',      'deudora',   true),
    ('5.2.4.4.3',  'Compra de Programa Juan Bosch',                          'gasto',      'deudora',   true),
    ('5.2.4.4.4',  'Actividades de Programa Juan Bosch',                     'gasto',      'deudora',   true),
    ('5.2.4.4.5',  'Materiales Gastables de Programa Juan Bosch',            'gasto',      'deudora',   true),
    ('5.2.4.4.6',  'Otros Gastos de Programa Juan Bosch',                    'gasto',      'deudora',   true),
    ('5.2.4.5',    'Gastos de Programa Habitudes',                           'gasto',      'deudora',   false),
    ('5.2.4.5.1',  'Gastos de Agenda Programa Habitudes',                    'gasto',      'deudora',   true),
    ('5.2.4.5.2',  'Otros Gastos Programa Habitudes',                        'gasto',      'deudora',   true),
    ('5.2.4.6',    'Gastos de Programa Misiones',                            'gasto',      'deudora',   false),
    ('5.2.4.6.1',  'Gastos de Agenda Programa Misiones',                     'gasto',      'deudora',   true),
    ('5.2.4.6.2',  'Gastos de Actividades Programa Misiones',                'gasto',      'deudora',   true),
    ('5.2.4.6.3',  'Otros Gastos Programa Misiones',                         'gasto',      'deudora',   true),
    ('5.2.4.7',    'Gastos de Programa 360',                                 'gasto',      'deudora',   true),
    ('5.3',        'Otros Gastos',                                           'gasto',      'deudora',   false),
    ('5.3.1',      'Gasto por Cambio de Divisas',                            'gasto',      'deudora',   true),
    ('5.3.2',      'Gastos de Proyectos Temporales',                         'gasto',      'deudora',   false),
    ('5.3.2.1',    'Arreglo de Casas',                                       'gasto',      'deudora',   true),
    ('5.3.2.2',    'Actividades Deportivas',                                 'gasto',      'deudora',   true),
    ('5.3.2.3',    'Otros Proyectos Temporales',                             'gasto',      'deudora',   true);

  -- 1) Renumeración: código viejo -> código nuevo sobre la misma fila
  CREATE TEMP TABLE _renumeracion (
    origen  text PRIMARY KEY,
    destino text NOT NULL UNIQUE
  ) ON COMMIT DROP;

  INSERT INTO _renumeracion (origen, destino) VALUES
    ('5.2.3.2',   '5.2.4.2'),
    ('5.2.3.2.1', '5.2.4.2.1'),
    ('5.2.3.2.2', '5.2.4.2.2'),
    ('5.2.3.2.3', '5.2.4.2.3'),
    ('5.2.3.2.4', '5.2.4.2.4'),
    ('5.2.3.3',   '5.2.4.3'),
    ('5.2.3.3.1', '5.2.4.3.1'),
    ('5.2.3.3.2', '5.2.4.3.2'),
    ('5.2.3.4',   '5.2.3.2'),
    ('5.2.3.4.1', '5.2.3.2.1'),
    ('5.2.3.4.2', '5.2.3.2.2'),
    ('5.2.3.5',   '5.2.3.3'),
    ('5.2.3.6',   '5.2.3.4'),
    ('5.2.3.7',   '5.2.3.5'),
    ('5.2.3.8',   '5.2.3.6'),
    ('5.2.3.9',   '5.2.3.7'),
    ('5.2.3.9.1', '5.2.3.7.1'),
    ('5.2.3.9.2', '5.2.3.7.2'),
    ('5.2.3.9.3', '5.2.3.7.3'),
    ('5.2.3.11',  '5.3.1');

  -- Solo se mueven las filas que todavía tienen el código viejo Y el nombre que
  -- tenía en la 0148; así, si la migración corre en una base ya renumerada a mano
  -- o con otro contenido, no mueve una cuenta equivocada.
  CREATE TEMP TABLE _a_mover ON COMMIT DROP AS
  SELECT c.id, r.origen, r.destino
    FROM _renumeracion r
    JOIN contabilidad.cuenta_contable c ON c.codigo = r.origen
    JOIN _catalogo_oficial o ON o.codigo = r.destino
   WHERE lower(trim(c.nombre)) = lower(trim(o.nombre));

  -- Un destino ocupado por una fila que no se mueve sería otra cuenta: se aborta.
  SELECT string_agg(c.codigo, ', ') INTO v_choque
    FROM contabilidad.cuenta_contable c
    JOIN _a_mover m ON m.destino = c.codigo
   WHERE c.id NOT IN (SELECT id FROM _a_mover);
  IF v_choque IS NOT NULL THEN
    RAISE EXCEPTION 'contabilidad: códigos destino ocupados por otra cuenta: %', v_choque;
  END IF;

  UPDATE contabilidad.cuenta_contable c
     SET codigo = '~' || m.origen
    FROM _a_mover m
   WHERE c.id = m.id;

  UPDATE contabilidad.cuenta_contable c
     SET codigo = m.destino
    FROM _a_mover m
   WHERE c.id = m.id;

  -- 2) Altas y nombres oficiales (tras renumerar, solo crea las cuentas nuevas)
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

  -- Las agrupadoras no aparecen en los selectores de movimiento
  UPDATE contabilidad.cuenta_contable
     SET agregar_a_facturas = false,
         agregar_a_caja_chica = false,
         agregar_a_caja_ingreso = false,
         agregar_a_caja_egreso = false
   WHERE admite_movimiento = false;

  -- 3) Jerarquía: el padre es el código sin su último segmento
  UPDATE contabilidad.cuenta_contable c
     SET padre_id = (
       SELECT p.id
         FROM contabilidad.cuenta_contable p
        WHERE p.codigo = regexp_replace(c.codigo, '\.[^.]+$', '')
     )
   WHERE c.codigo LIKE '%.%';

  UPDATE contabilidad.cuenta_contable
     SET padre_id = NULL
   WHERE codigo NOT LIKE '%.%';

  -- 4) Lo que quede fuera del Excel se desactiva (en contabilidad nada se borra),
  --    salvo 5.2.3.10, que sostiene dos códigos de transacción (ver arriba).
  UPDATE contabilidad.cuenta_contable
     SET activa = false
   WHERE codigo NOT IN (SELECT codigo FROM _catalogo_oficial)
     AND codigo <> '5.2.3.10';
END
$migracion$;
