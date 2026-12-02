-- ============================================================================
-- Migración 0166: Sincronización del catálogo contable desde Catalogo Contable.xlsx (v4)
-- ============================================================================
-- Aplica de forma idempotente los cambios más recientes del archivo Excel
-- (132 cuentas activas):
--   1. Renumera en sitio (conservando UUID, asientos, códigos de transacción y
--      cuentas de presupuesto) las cuentas que cambiaron de código:
--        * 1.1.1.1.2 ↔ 1.1.1.1.3 (Caja General USD ↔ Caja Chica)
--        * 1.1.2.2 → 1.1.2.4 (Faltantes de Caja; libera 1.1.2.2 para Fondo #2)
--        * 2.3.5 → 2.3.2 (INFOTEP por Pagar)
--        * 2.3.6 → 2.3.3 (ITBIS Retenido a Terceros por Pagar)
--        * 2.3.7 → 2.3.4 (ISR Retenido a Terceros por Pagar)
--        * NOM_AFP_*, NOM_SFS_*, NOM_SRL_* → 2.3.1 (TSS por Pagar)
--        * 5.1.1.7 → 5.2.4.8 (Gastos de Programa de Academia)
--        * 5.1.3.1 → 5.1.1.7 (SFS Empleador)
--        * 5.1.3.2 → 5.1.1.8 (Riesgo Laboral Empleador)
--        * 5.1.4.1 → 5.1.1.9 (AFP Empleador)
--        * 5.2.1.7 → 5.1.1.10 (Servicios Contratados Fuera de Nómina)
--        * 5.1.5.1 → 5.1.1.11 (INFOTEP)
--        * 5.1.5   → 5.1.3 (Otros Gastos de Personal)
--        * 5.2.1.4 → 5.2.4.3.3 (Electricidad Programa de Casa Mike)
--        * 5.2.1.5 → 5.2.4.3.4 (Comunicación e Internet Programa de Casa Mike)
--        * 5.2.1.6 → 5.2.1.4 (Comunicación e Internet Oficinas)
--   2. Inserta/actualiza las 132 cuentas del Excel (nombre, jerarquía, tipo,
--      naturaleza, admite_movimiento y activa = true).
--   3. Desactiva (sin borrar) las cuentas que ya no figuran en el Excel.
-- ============================================================================

DO $$
DECLARE
  v_actor_id uuid;
  v_tss_id   uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Sincronización catálogo contable desde Catalogo Contable.xlsx (v4)', true);
  END IF;

  -- 1) Intercambio 1.1.1.1.2 (Caja Chica) ↔ 1.1.1.1.3 (Caja General USD)
  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable
     WHERE codigo = '1.1.1.1.2' AND nombre ILIKE '%Caja Chica%'
  ) AND EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable
     WHERE codigo = '1.1.1.1.3' AND nombre ILIKE '%Caja General USD%'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '__TMP_11112' WHERE codigo = '1.1.1.1.2';
    UPDATE contabilidad.cuenta_contable SET codigo = '1.1.1.1.2'   WHERE codigo = '1.1.1.1.3';
    UPDATE contabilidad.cuenta_contable SET codigo = '1.1.1.1.3'   WHERE codigo = '__TMP_11112';
  END IF;

  -- 2) Renumerar 1.1.2.2 (Faltantes de Caja) → 1.1.2.4 si todavía no existe 1.1.2.4
  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable
     WHERE codigo = '1.1.2.2' AND nombre ILIKE '%Faltante%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '1.1.2.4'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '1.1.2.4' WHERE codigo = '1.1.2.2';
  END IF;

  -- 3) Consolidación 2.3.x (TSS por Pagar en 2.3.1; INFOTEP/ITBIS/ISR retenidos en 2.3.2..4)
  SELECT id INTO v_tss_id FROM contabilidad.cuenta_contable WHERE codigo = '2.3.1';
  IF v_tss_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '2.3.5' AND nombre ILIKE '%INFOTEP%'
  ) THEN
    -- Apuntar códigos de retenciones/aportes TSS a 2.3.1 (Tesorería de la Seguridad Social por Pagar)
    UPDATE contabilidad.codigo_transaccion
       SET cuenta_id = v_tss_id,
           actualizado_en = now()
     WHERE codigo IN (
       'NOM_ISR_X_PAGAR',
       'NOM_AFP_EMPLEADO_X_PAGAR',
       'NOM_AFP_EMPLEADOR_X_PAGAR',
       'NOM_SFS_EMPLEADO_X_PAGAR',
       'NOM_SFS_EMPLEADOR_X_PAGAR',
       'NOM_SRL_EMPLEADOR_X_PAGAR'
     );

    -- Retirar los códigos anteriores 2.3.2..2.3.4 (AFP/SFS/SRL individuales) a códigos históricos inactivos
    UPDATE contabilidad.cuenta_contable SET codigo = '2.3.2.OLD_V3', activa = false WHERE codigo = '2.3.2';
    UPDATE contabilidad.cuenta_contable SET codigo = '2.3.3.OLD_V3', activa = false WHERE codigo = '2.3.3';
    UPDATE contabilidad.cuenta_contable SET codigo = '2.3.4.OLD_V3', activa = false WHERE codigo = '2.3.4';

    -- Renumerar 2.3.5..2.3.7 → 2.3.2..2.3.4 conservando UUID y códigos de transacción
    UPDATE contabilidad.cuenta_contable SET codigo = '2.3.2' WHERE codigo = '2.3.5';
    UPDATE contabilidad.cuenta_contable SET codigo = '2.3.3' WHERE codigo = '2.3.6';
    UPDATE contabilidad.cuenta_contable SET codigo = '2.3.4' WHERE codigo = '2.3.7';
  END IF;

  -- 4) Renumeraciones de cuentas de personal y gastos (5.1.x y 5.2.x) conservando UUID
  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.7' AND nombre ILIKE '%Academia%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.4.8'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.2.4.8' WHERE codigo = '5.1.1.7';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.3.1' AND nombre ILIKE '%SFS%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.7'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.1.1.7' WHERE codigo = '5.1.3.1';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.3.2' AND nombre ILIKE '%Riesgo%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.8'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.1.1.8' WHERE codigo = '5.1.3.2';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.4.1' AND nombre ILIKE '%AFP%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.9'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.1.1.9' WHERE codigo = '5.1.4.1';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.1.7' AND nombre ILIKE '%Servicios Contratados%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.10'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.1.1.10' WHERE codigo = '5.2.1.7';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.5.1' AND nombre ILIKE '%INFOTEP%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.1.11'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.1.1.11' WHERE codigo = '5.1.5.1';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.5' AND nombre ILIKE '%Otros Gastos de Personal%'
  ) AND EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.1.3' AND nombre ILIKE '%Seguros%'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.1.3.OLD_V3', activa = false WHERE codigo = '5.1.3';
    UPDATE contabilidad.cuenta_contable SET codigo = '5.1.3' WHERE codigo = '5.1.5';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.1.4' AND nombre ILIKE '%Electricidad%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.4.3.3'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.2.4.3.3' WHERE codigo = '5.2.1.4';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.1.5' AND nombre ILIKE '%Comunicaci%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.4.3.4'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.2.4.3.4' WHERE codigo = '5.2.1.5';
  END IF;

  IF EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.1.6' AND nombre ILIKE '%Oficinas%'
  ) AND NOT EXISTS (
    SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = '5.2.1.4'
  ) THEN
    UPDATE contabilidad.cuenta_contable SET codigo = '5.2.1.4' WHERE codigo = '5.2.1.6';
  END IF;

  -- 5) Tabla temporal con el catálogo oficial de Catalogo Contable.xlsx (132 cuentas)
  CREATE TEMP TABLE _catalogo_v4 (
    codigo            text PRIMARY KEY,
    nombre            text NOT NULL,
    padre_codigo      text,
    tipo              text NOT NULL,
    naturaleza        text NOT NULL,
    admite_movimiento boolean NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO _catalogo_v4 (codigo, nombre, padre_codigo, tipo, naturaleza, admite_movimiento) VALUES
  ('1', 'Activos', NULL, 'activo', 'deudora', false),
  ('1.1', 'Activos Corrientes', '1', 'activo', 'deudora', false),
  ('1.1.1', 'Cajas y Bancos', '1.1', 'activo', 'deudora', false),
  ('1.1.1.1', 'Cajas', '1.1.1', 'activo', 'deudora', false),
  ('1.1.1.1.1', 'Caja General DOP', '1.1.1.1', 'activo', 'deudora', true),
  ('1.1.1.1.2', 'Caja General USD', '1.1.1.1', 'activo', 'deudora', true),
  ('1.1.1.1.3', 'Caja Chica', '1.1.1.1', 'activo', 'deudora', true),
  ('1.1.1.2', 'Bancos', '1.1.1', 'activo', 'deudora', false),
  ('1.1.1.2.1', 'Banco Santa Cruz DOP (11332000011197)', '1.1.1.2', 'activo', 'deudora', true),
  ('1.1.1.2.2', 'Banco Santa Cruz USD', '1.1.1.2', 'activo', 'deudora', true),
  ('1.1.2', 'Cuentas por Cobrar', '1.1', 'activo', 'deudora', false),
  ('1.1.2.1', 'Fondo #1', '1.1.2', 'activo', 'deudora', true),
  ('1.1.2.2', 'Fondo #2', '1.1.2', 'activo', 'deudora', true),
  ('1.1.2.3', 'Fondo #3', '1.1.2', 'activo', 'deudora', true),
  ('1.1.2.4', 'Faltantes de Caja', '1.1.2', 'activo', 'deudora', true),
  ('1.1.2.5', 'Faltantes de Caja Chica', '1.1.2', 'activo', 'deudora', true),
  ('1.1.2.6', 'Cuentas por Cobrar Empleados', '1.1.2', 'activo', 'deudora', true),
  ('1.1.3', 'Inventario', '1.1', 'activo', 'deudora', false),
  ('1.1.3.1', 'Inventario de Almacen', '1.1.3', 'activo', 'deudora', true),
  ('1.1.3.2', 'Inventario de Suministro', '1.1.3', 'activo', 'deudora', true),
  ('1.2', 'Activos Fijos', '1', 'activo', 'deudora', false),
  ('1.2.1', 'Edificaciones', '1.2', 'activo', 'deudora', false),
  ('1.2.1.1', 'Edificaciones', '1.2.1', 'activo', 'deudora', true),
  ('1.2.2', 'Mobiliario y Equipo de Oficina', '1.2', 'activo', 'deudora', false),
  ('1.2.2.1', 'Mobiliario', '1.2.2', 'activo', 'deudora', true),
  ('1.2.2.2', 'Computadoras', '1.2.2', 'activo', 'deudora', true),
  ('1.2.2.3', 'Vehículos', '1.2.2', 'activo', 'deudora', true),
  ('1.2.3', 'Otros Activos', '1.2', 'activo', 'deudora', false),
  ('1.2.3.1', 'Otros Activos', '1.2.3', 'activo', 'deudora', true),
  ('2', 'Pasivos', NULL, 'pasivo', 'acreedora', false),
  ('2.1', 'Cuentas por Pagar', '2', 'pasivo', 'acreedora', false),
  ('2.1.1', 'Cuentas por Pagar Proveedores', '2.1', 'pasivo', 'acreedora', true),
  ('2.1.2', 'Otras Cuentas por Pagar', '2.1', 'pasivo', 'acreedora', true),
  ('2.2', 'Prestamos', '2', 'pasivo', 'acreedora', false),
  ('2.2.1', 'Prestamos en Entidades Financieras', '2.2', 'pasivo', 'acreedora', true),
  ('2.3', 'Retenciones por Pagar', '2', 'pasivo', 'acreedora', false),
  ('2.3.1', 'Tesorería de la Seguridad Social por Pagar', '2.3', 'pasivo', 'acreedora', true),
  ('2.3.2', 'INFOTEP por Pagar', '2.3', 'pasivo', 'acreedora', true),
  ('2.3.3', 'ITBIS Retenido a Terceros por Pagar', '2.3', 'pasivo', 'acreedora', true),
  ('2.3.4', 'ISR Retenido a Terceros por Pagar', '2.3', 'pasivo', 'acreedora', true),
  ('3', 'Patrimonio', NULL, 'patrimonio', 'acreedora', false),
  ('3.1', 'Resultados de Ejercicios', '3', 'patrimonio', 'acreedora', false),
  ('3.1.1', 'Beneficios (Perdidas) de Ejercicios Anteriores', '3.1', 'patrimonio', 'acreedora', true),
  ('3.1.2', 'Beneficio (Perdida) de Ejercicio Actual', '3.1', 'patrimonio', 'acreedora', true),
  ('4', 'Ingresos', NULL, 'ingreso', 'acreedora', false),
  ('4.1', 'Donaciones Recibidas', '4', 'ingreso', 'acreedora', false),
  ('4.1.1', 'Donaciones Nacionales en Bancos', '4.1', 'ingreso', 'acreedora', true),
  ('4.1.2', 'Donaciones Nacionales en Efectivo', '4.1', 'ingreso', 'acreedora', true),
  ('4.1.3', 'Donaciones Internacionales en Bancos', '4.1', 'ingreso', 'acreedora', true),
  ('4.1.4', 'Donaciones Internacionales en Efectivo', '4.1', 'ingreso', 'acreedora', true),
  ('4.2', 'Ingresos por Actividades Propias', '4', 'ingreso', 'acreedora', false),
  ('4.2.1', 'Ingresos por Eventos', '4.2', 'ingreso', 'acreedora', true),
  ('4.3', 'Otros Ingresos', '4', 'ingreso', 'acreedora', false),
  ('4.3.1', 'Ingresos por Dividendos o Rendimiento Bancario', '4.3', 'ingreso', 'acreedora', true),
  ('4.3.2', 'Ingresos por Cambio de Divisas', '4.3', 'ingreso', 'acreedora', true),
  ('4.3.3', 'Sobrantes de Caja Chica', '4.3', 'ingreso', 'acreedora', true),
  ('4.3.4', 'Sobrantes de Caja', '4.3', 'ingreso', 'acreedora', true),
  ('5', 'Gastos', NULL, 'gasto', 'deudora', false),
  ('5.1', 'Gastos de Personal', '5', 'gasto', 'deudora', false),
  ('5.1.1', 'Sueldos y Salarios', '5.1', 'gasto', 'deudora', false),
  ('5.1.1.1', 'Salario de Programa de Habitudes', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.2', 'Salario de Programa de Alojamiento', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.3', 'Salario de Programa 360', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.4', 'Salario de Programa de Becas', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.5', 'Salario de Personal Administrativo', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.6', 'Salario de Programa Juan Bosch', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.7', 'Seguro Familiar de Salud Empleador (SFS)', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.8', 'Riesgo Laboral Empleador', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.9', 'Administradoras de Fondos de Pensiones Empleador (AFP)', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.10', 'Servicios Contratados Fuera de Nómina', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.1.11', 'INFOTEP', '5.1.1', 'gasto', 'deudora', true),
  ('5.1.2', 'Retribuciones Complementarias', '5.1', 'gasto', 'deudora', false),
  ('5.1.2.1', 'Regalia Pascual', '5.1.2', 'gasto', 'deudora', true),
  ('5.1.3', 'Otros Gastos de Personal', '5.1', 'gasto', 'deudora', false),
  ('5.2', 'Gastos Administrativos', '5', 'gasto', 'deudora', false),
  ('5.2.1', 'Gastos de Agua, Luz y Telefono', '5.2', 'gasto', 'deudora', false),
  ('5.2.1.1', 'Electricidad de Oficina Principal', '5.2.1', 'gasto', 'deudora', true),
  ('5.2.1.2', 'Electricidad de Instituto Técnico', '5.2.1', 'gasto', 'deudora', true),
  ('5.2.1.3', 'Electricidad de Otras Oficinas', '5.2.1', 'gasto', 'deudora', true),
  ('5.2.1.4', 'Comunicación e Internet Oficinas', '5.2.1', 'gasto', 'deudora', true),
  ('5.2.2', 'Gastos de Materiales Gastables', '5.2', 'gasto', 'deudora', false),
  ('5.2.2.1', 'Papelería y Suministros', '5.2.2', 'gasto', 'deudora', true),
  ('5.2.3', 'Otros Gastos Administrativos', '5.2', 'gasto', 'deudora', false),
  ('5.2.3.1', 'Alquiler de Locales', '5.2.3', 'gasto', 'deudora', false),
  ('5.2.3.1.1', 'Oficina Principal', '5.2.3.1', 'gasto', 'deudora', true),
  ('5.2.3.1.2', 'Instituto Tecnico', '5.2.3.1', 'gasto', 'deudora', true),
  ('5.2.3.1.3', 'Oficinas Administrativas', '5.2.3.1', 'gasto', 'deudora', true),
  ('5.2.3.2', 'Comisiones Bancarios', '5.2.3', 'gasto', 'deudora', false),
  ('5.2.3.2.1', 'Impuesto Sobre Transferencia (0.20%)', '5.2.3.2', 'gasto', 'deudora', true),
  ('5.2.3.2.2', 'Comisiones por Servicios Bancarios', '5.2.3.2', 'gasto', 'deudora', true),
  ('5.2.3.3', 'Eventos o Campañas', '5.2.3', 'gasto', 'deudora', true),
  ('5.2.3.4', 'Gastos de Viajes y Agenda', '5.2.3', 'gasto', 'deudora', true),
  ('5.2.3.5', 'Donaciones y Aportes a Iglesias', '5.2.3', 'gasto', 'deudora', true),
  ('5.2.3.6', 'Almuerzo Estudiantil', '5.2.3', 'gasto', 'deudora', true),
  ('5.2.3.7', 'Reunión Mensual', '5.2.3', 'gasto', 'deudora', false),
  ('5.2.3.7.1', 'Merienda Reunión Mensual', '5.2.3.7', 'gasto', 'deudora', true),
  ('5.2.3.7.2', 'Decoración Reunión Mensual', '5.2.3.7', 'gasto', 'deudora', true),
  ('5.2.3.7.3', 'Alquileres Reunión Mensual', '5.2.3.7', 'gasto', 'deudora', true),
  ('5.2.4', 'Gastos de Programas', '5.2', 'gasto', 'deudora', false),
  ('5.2.4.2', 'Gastos de Programa de Educación', '5.2.4', 'gasto', 'deudora', false),
  ('5.2.4.2.1', 'Inscripción de Estudiantes', '5.2.4.2', 'gasto', 'deudora', true),
  ('5.2.4.2.2', 'Periodo Universitario', '5.2.4.2', 'gasto', 'deudora', true),
  ('5.2.4.2.3', 'Libros y Materiales (Ayuda a Estudiantes)', '5.2.4.2', 'gasto', 'deudora', true),
  ('5.2.4.2.4', 'Transporte de Estudiantes', '5.2.4.2', 'gasto', 'deudora', true),
  ('5.2.4.3', 'Gastos de Programa de Casa Mike', '5.2.4', 'gasto', 'deudora', false),
  ('5.2.4.3.1', 'Transporte de Programa de Casa Mike', '5.2.4.3', 'gasto', 'deudora', true),
  ('5.2.4.3.2', 'Manutención de Programa de Casa Mike', '5.2.4.3', 'gasto', 'deudora', true),
  ('5.2.4.3.3', 'Electricidad Programa de Casa Mike', '5.2.4.3', 'gasto', 'deudora', true),
  ('5.2.4.3.4', 'Comunicación e Internet Programa de Casa Mike', '5.2.4.3', 'gasto', 'deudora', true),
  ('5.2.4.4', 'Gastos de Programa Juan Bosch', '5.2.4', 'gasto', 'deudora', false),
  ('5.2.4.4.1', 'Merienda de Programa Juan Bosch', '5.2.4.4', 'gasto', 'deudora', true),
  ('5.2.4.4.2', 'Donaciones para la Comunidad', '5.2.4.4', 'gasto', 'deudora', true),
  ('5.2.4.4.3', 'Compra de Programa Juan Bosch', '5.2.4.4', 'gasto', 'deudora', true),
  ('5.2.4.4.4', 'Actividades de Programa Juan Bosch', '5.2.4.4', 'gasto', 'deudora', true),
  ('5.2.4.4.5', 'Materiales Gastables de Programa Juan Bosch', '5.2.4.4', 'gasto', 'deudora', true),
  ('5.2.4.4.6', 'Otros Gastos de Programa Juan Bosch', '5.2.4.4', 'gasto', 'deudora', true),
  ('5.2.4.5', 'Gastos de Programa Habitudes', '5.2.4', 'gasto', 'deudora', false),
  ('5.2.4.5.1', 'Gastos de Agenda Programa Habitudes', '5.2.4.5', 'gasto', 'deudora', true),
  ('5.2.4.5.2', 'Otros Gastos Programa Habitudes', '5.2.4.5', 'gasto', 'deudora', true),
  ('5.2.4.6', 'Gastos de Programa Misiones', '5.2.4', 'gasto', 'deudora', false),
  ('5.2.4.6.1', 'Gastos de Agenda Programa Misiones', '5.2.4.6', 'gasto', 'deudora', true),
  ('5.2.4.6.2', 'Gastos de Actividades Programa Misiones', '5.2.4.6', 'gasto', 'deudora', true),
  ('5.2.4.6.3', 'Otros Gastos Programa Misiones', '5.2.4.6', 'gasto', 'deudora', true),
  ('5.2.4.7', 'Gastos de Programa 360', '5.2.4', 'gasto', 'deudora', true),
  ('5.2.4.8', 'Gastos de Programa de Academia', '5.2.4', 'gasto', 'deudora', true),
  ('5.3', 'Otros Gastos', '5', 'gasto', 'deudora', false),
  ('5.3.1', 'Gasto por Cambio de Divisas', '5.3', 'gasto', 'deudora', true),
  ('5.3.2', 'Gastos de Proyectos Temporales', '5.3', 'gasto', 'deudora', false),
  ('5.3.2.1', 'Arreglo de Casas', '5.3.2', 'gasto', 'deudora', true),
  ('5.3.2.2', 'Actividades Deportivas', '5.3.2', 'gasto', 'deudora', true),
  ('5.3.2.3', 'Otros Proyectos Temporales', '5.3.2', 'gasto', 'deudora', true),
  ('5.3.3', 'Otros Gastos', '5.3', 'gasto', 'deudora', true);

  -- 6) Insertar/actualizar todas las cuentas del Excel (sin padre primero para evitar orden de FK)
  INSERT INTO contabilidad.cuenta_contable
    (codigo, nombre, tipo, naturaleza, admite_movimiento, activa)
  SELECT codigo, nombre, tipo, naturaleza, admite_movimiento, true
    FROM _catalogo_v4
  ON CONFLICT (codigo) DO UPDATE
    SET nombre            = EXCLUDED.nombre,
        tipo              = EXCLUDED.tipo,
        naturaleza        = EXCLUDED.naturaleza,
        admite_movimiento = EXCLUDED.admite_movimiento,
        activa            = true;

  -- 7) Sincronizar jerarquía padre_id según el Excel
  UPDATE contabilidad.cuenta_contable c
     SET padre_id = p.id
    FROM _catalogo_v4 v
LEFT JOIN contabilidad.cuenta_contable p ON p.codigo = v.padre_codigo
   WHERE c.codigo = v.codigo
     AND c.padre_id IS DISTINCT FROM p.id;

  -- 8) Desactivar cuentas que ya no figuran en el Excel (sin eliminar histórico)
  UPDATE contabilidad.cuenta_contable c
     SET activa = false
   WHERE c.activa = true
     AND NOT EXISTS (
       SELECT 1 FROM _catalogo_v4 v WHERE v.codigo = c.codigo
     );
END $$;
