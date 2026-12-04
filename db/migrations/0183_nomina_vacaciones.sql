-- 0183_nomina_vacaciones.sql
-- Formulario de Vacaciones en Nómina:
--   1. Cuentas contables 5.1.2.2 (Vacaciones) y 1.1.2.7 (CxC Puente TSS Patronal)
--   2. Códigos de transacción NOM_VACACIONES_GASTO y NOM_PUENTE_TSS_PATRONAL
--   3. Secuencia 'FV' para numerar formularios de vacaciones
--   4. Tabla contabilidad.nomina_vacacion (con estado pendiente_aplicar / aplicado / anulado)
--   5. Columnas de vacaciones aplicadas en contabilidad.nomina_linea

DO $$
DECLARE
  v_actor_id     uuid;
  v_padre_retrib uuid;
  v_padre_cxc    uuid;
  v_cta_vac      uuid;
  v_cta_puente   uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Migración 0183: cuentas y códigos contables para Formulario de Vacaciones', true);
  END IF;

  SELECT id INTO v_padre_retrib FROM contabilidad.cuenta_contable WHERE codigo = '5.1.2' LIMIT 1;
  SELECT id INTO v_padre_cxc    FROM contabilidad.cuenta_contable WHERE codigo = '1.1.2' LIMIT 1;

  -- 1) Cuenta 5.1.2.2 — Vacaciones (Gasto)
  SELECT id INTO v_cta_vac FROM contabilidad.cuenta_contable WHERE codigo = '5.1.2.2' LIMIT 1;
  IF v_cta_vac IS NULL THEN
    INSERT INTO contabilidad.cuenta_contable
      (codigo, nombre, tipo, naturaleza, padre_id, admite_movimiento, activa)
    VALUES
      ('5.1.2.2', 'Vacaciones', 'gasto', 'deudora', v_padre_retrib, true, true)
    RETURNING id INTO v_cta_vac;
  ELSE
    UPDATE contabilidad.cuenta_contable
       SET activa = true, admite_movimiento = true
     WHERE id = v_cta_vac;
  END IF;

  -- 2) Cuenta 1.1.2.7 — CxC Puente TSS Patronal (Activo / cuenta puente)
  SELECT id INTO v_cta_puente FROM contabilidad.cuenta_contable WHERE codigo = '1.1.2.7' LIMIT 1;
  IF v_cta_puente IS NULL THEN
    INSERT INTO contabilidad.cuenta_contable
      (codigo, nombre, tipo, naturaleza, padre_id, admite_movimiento, activa)
    VALUES
      ('1.1.2.7', 'CxC Puente TSS Patronal', 'activo', 'deudora', v_padre_cxc, true, true)
    RETURNING id INTO v_cta_puente;
  ELSE
    UPDATE contabilidad.cuenta_contable
       SET activa = true, admite_movimiento = true
     WHERE id = v_cta_puente;
  END IF;

  -- 3) Códigos de transacción de vacaciones
  INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id, efecto)
  VALUES ('NOM_VACACIONES_GASTO', 'debito', v_cta_vac, 'aumenta')
  ON CONFLICT (codigo) DO UPDATE
    SET cuenta_id = COALESCE(contabilidad.codigo_transaccion.cuenta_id, EXCLUDED.cuenta_id);

  INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id, efecto)
  VALUES ('NOM_PUENTE_TSS_PATRONAL', 'debito', v_cta_puente, 'aumenta')
  ON CONFLICT (codigo) DO UPDATE
    SET cuenta_id = COALESCE(contabilidad.codigo_transaccion.cuenta_id, EXCLUDED.cuenta_id);
END $$;

-- 4) Secuencia para numeración FV-000001...
INSERT INTO contabilidad.secuencia (clave, siguiente)
VALUES ('FV', 1)
ON CONFLICT (clave) DO NOTHING;

-- 5) Tabla de Formularios de Vacaciones
CREATE TABLE IF NOT EXISTS contabilidad.nomina_vacacion (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero                BIGINT NOT NULL UNIQUE,
  empleado_id           UUID NOT NULL REFERENCES contabilidad.empleado(id),
  salario_mensual_base  NUMERIC(14,2) NOT NULL CHECK (salario_mensual_base > 0),
  salario_diario        NUMERIC(14,2) NOT NULL CHECK (salario_diario > 0),
  fecha_salida          DATE NOT NULL,
  fecha_entrada         DATE NOT NULL CHECK (fecha_entrada >= fecha_salida),
  dias_habiles          SMALLINT NOT NULL CHECK (dias_habiles > 0),
  periodo_anio          SMALLINT NOT NULL CHECK (periodo_anio BETWEEN 2020 AND 2100),
  periodo_mes           SMALLINT NOT NULL CHECK (periodo_mes BETWEEN 1 AND 12),
  cuenta_bancaria_id    UUID NOT NULL REFERENCES contabilidad.cuenta_bancaria(id),
  monto_bruto           NUMERIC(14,2) NOT NULL CHECK (monto_bruto > 0),
  deduccion_afp         NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (deduccion_afp >= 0),
  deduccion_sfs         NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (deduccion_sfs >= 0),
  total_tss_empleado    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_tss_empleado >= 0),
  neto_pagar            NUMERIC(14,2) NOT NULL CHECK (neto_pagar >= 0),
  aporte_afp_patronal   NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (aporte_afp_patronal >= 0),
  aporte_sfs_patronal   NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (aporte_sfs_patronal >= 0),
  aporte_srl_patronal   NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (aporte_srl_patronal >= 0),
  total_tss_patronal    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_tss_patronal >= 0),
  estado                TEXT NOT NULL DEFAULT 'pendiente_aplicar'
                        CHECK (estado IN ('pendiente_aplicar', 'aplicado', 'anulado')),
  asiento_id            UUID REFERENCES contabilidad.asiento(id),
  asiento_reverso_id    UUID REFERENCES contabilidad.asiento(id),
  movimiento_id         UUID REFERENCES contabilidad.movimiento_bancario(id),
  nomina_id             UUID REFERENCES contabilidad.nomina(id),
  aplicado_en           TIMESTAMPTZ,
  motivo_anulacion      TEXT,
  anulado_por           UUID REFERENCES public.usuario(id),
  anulado_en            TIMESTAMPTZ,
  creado_por            UUID NOT NULL REFERENCES public.usuario(id),
  creado_en             TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE contabilidad.nomina_vacacion ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_nomina_vacacion_periodo_estado
  ON contabilidad.nomina_vacacion (periodo_anio, periodo_mes, estado);

CREATE INDEX IF NOT EXISTS idx_nomina_vacacion_empleado_estado
  ON contabilidad.nomina_vacacion (empleado_id, estado);

-- 6) Columnas de vacaciones aplicadas en contabilidad.nomina_linea
ALTER TABLE contabilidad.nomina_linea
  ADD COLUMN IF NOT EXISTS vacaciones_bruto          NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vacaciones_dias           SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vacaciones_afp_descontado NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vacaciones_sfs_descontado NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vacaciones_tss_patronal   NUMERIC(14,2) NOT NULL DEFAULT 0;
