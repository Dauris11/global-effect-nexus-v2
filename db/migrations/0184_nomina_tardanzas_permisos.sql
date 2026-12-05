-- 0184_nomina_tardanzas_permisos.sql
-- Formulario «Tardanzas o Permisos» en Nómina:
--   1. Secuencia 'FT' para numerar formularios FT-000001...
--   2. Tabla contabilidad.nomina_tardanza_permiso (sin asiento inmediato; se descuenta al generar nómina)
--   3. Columnas tardanzas_horas y tardanzas_descuento en contabilidad.nomina_linea

-- 1) Secuencia para numeración FT-000001...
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
    PERFORM set_config('app.motivo', 'Migración 0184: secuencia FT para Tardanzas o Permisos', true);
  END IF;

  INSERT INTO contabilidad.secuencia (clave, siguiente)
  VALUES ('FT', 1)
  ON CONFLICT (clave) DO NOTHING;
END $$;

-- 2) Tabla de Formularios de Tardanzas o Permisos
CREATE TABLE IF NOT EXISTS contabilidad.nomina_tardanza_permiso (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero                BIGINT NOT NULL UNIQUE,
  empleado_id           UUID NOT NULL REFERENCES contabilidad.empleado(id),
  salario_mensual_base  NUMERIC(14,2) NOT NULL CHECK (salario_mensual_base > 0),
  salario_diario        NUMERIC(14,2) NOT NULL CHECK (salario_diario > 0),
  valor_hora_ordinaria  NUMERIC(14,2) NOT NULL CHECK (valor_hora_ordinaria > 0),
  fecha_evento          DATE NOT NULL,
  hora_salida           TIME NOT NULL,
  hora_entrada          TIME NOT NULL,
  horas_descontar       NUMERIC(6,2) NOT NULL CHECK (horas_descontar > 0 AND horas_descontar <= 240),
  periodo_anio          SMALLINT NOT NULL CHECK (periodo_anio BETWEEN 2020 AND 2100),
  periodo_mes           SMALLINT NOT NULL CHECK (periodo_mes BETWEEN 1 AND 12),
  periodo_quincena      SMALLINT CHECK (periodo_quincena IS NULL OR periodo_quincena IN (1, 2)),
  monto_descuento       NUMERIC(14,2) NOT NULL CHECK (monto_descuento > 0),
  motivo                TEXT,
  estado                TEXT NOT NULL DEFAULT 'pendiente_aplicar'
                        CHECK (estado IN ('pendiente_aplicar', 'aplicado', 'anulado')),
  nomina_id             UUID REFERENCES contabilidad.nomina(id),
  aplicado_en           TIMESTAMPTZ,
  motivo_anulacion      TEXT,
  anulado_por           UUID REFERENCES public.usuario(id),
  anulado_en            TIMESTAMPTZ,
  creado_por            UUID NOT NULL REFERENCES public.usuario(id),
  creado_en             TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE contabilidad.nomina_tardanza_permiso ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_nomina_tardanza_periodo_estado
  ON contabilidad.nomina_tardanza_permiso (periodo_anio, periodo_mes, estado);

CREATE INDEX IF NOT EXISTS idx_nomina_tardanza_empleado_estado
  ON contabilidad.nomina_tardanza_permiso (empleado_id, estado);

-- 3) Columnas de tardanzas/permisos aplicados en contabilidad.nomina_linea
ALTER TABLE contabilidad.nomina_linea
  ADD COLUMN IF NOT EXISTS tardanzas_horas     NUMERIC(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tardanzas_descuento NUMERIC(14,2) NOT NULL DEFAULT 0;
