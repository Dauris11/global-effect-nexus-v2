-- 0151_fondos_pasaje_etapa3.sql
-- Etapa #3: Flujo completo de Fondos de Pasaje integrado con Caja General,
-- Bancos, Desglose de Efectivo y Asientos Contables automáticos.
--
-- 1) Tabla `contabilidad.fondo_pasaje` con restricción de fondo único activo
--    (`uq_fondo_pasaje_uno_activo` WHERE estado = 'en_fondo').
-- 2) Tabla `contabilidad.fondo_pasaje_desglose` para llevar el inventario físico
--    de billetes y monedas del fondo activo de pasaje.
-- 3) Columnas en `public.solicitud` para vincular cada entrega de pasaje al
--    fondo utilizado y guardar su desglose de efectivo.
-- 4) Códigos de transacción `PAS_FONDO_ANTICIPO` (1.1.2.1) y
--    `PAS_GASTO_TRANSPORTE` (5.2.3.2.4) para asientos automáticos.

CREATE SEQUENCE IF NOT EXISTS contabilidad.seq_fondo_pasaje START 1;

CREATE TABLE IF NOT EXISTS contabilidad.fondo_pasaje (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero                     bigint NOT NULL UNIQUE DEFAULT nextval('contabilidad.seq_fondo_pasaje'),
  fecha                      date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Santo_Domingo')::date,
  solicitado_por             uuid NOT NULL REFERENCES public.usuario(id),
  origen                     text NOT NULL CHECK (origen IN ('caja', 'banco')),
  caja_id                    uuid REFERENCES contabilidad.caja(id),
  cuenta_bancaria_id         uuid REFERENCES contabilidad.cuenta_bancaria(id),
  moneda                     text NOT NULL DEFAULT 'DOP' CHECK (moneda IN ('DOP', 'USD')),
  monto                      numeric(14,2) NOT NULL CHECK (monto > 0),
  utilizado                  numeric(14,2) NOT NULL DEFAULT 0 CHECK (utilizado >= 0),
  estado                     text NOT NULL DEFAULT 'solicitado'
                               CHECK (estado IN ('solicitado', 'en_fondo', 'cerrado', 'rechazado')),
  aprobado_por               uuid REFERENCES public.usuario(id),
  aprobado_en                timestamptz,
  rechazado_por              uuid REFERENCES public.usuario(id),
  rechazado_en               timestamptz,
  cerrado_por                uuid REFERENCES public.usuario(id),
  cerrado_en                 timestamptz,
  caja_cierre_id             uuid REFERENCES contabilidad.caja(id),
  asiento_apertura_id        uuid REFERENCES contabilidad.asiento(id),
  asiento_cierre_id          uuid REFERENCES contabilidad.asiento(id),
  caja_movimiento_egreso_id  uuid REFERENCES contabilidad.caja_movimiento(id),
  caja_movimiento_ingreso_id uuid REFERENCES contabilidad.caja_movimiento(id),
  movimiento_bancario_id     uuid REFERENCES contabilidad.movimiento_bancario(id),
  creado_en                  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fondo_pasaje_origen_fk CHECK (
    (origen = 'caja' AND caja_id IS NOT NULL AND cuenta_bancaria_id IS NULL)
    OR (origen = 'banco' AND cuenta_bancaria_id IS NOT NULL AND caja_id IS NULL)
  ),
  CONSTRAINT fondo_pasaje_utilizado_limite CHECK (utilizado <= monto)
);

-- Regla dura: nunca puede haber más de un fondo activo ("en_fondo") a la vez.
CREATE UNIQUE INDEX IF NOT EXISTS uq_fondo_pasaje_uno_activo
  ON contabilidad.fondo_pasaje ((true))
  WHERE estado = 'en_fondo';

CREATE INDEX IF NOT EXISTS ix_fondo_pasaje_estado_fecha
  ON contabilidad.fondo_pasaje (estado, fecha DESC, numero DESC);

CREATE TABLE IF NOT EXISTS contabilidad.fondo_pasaje_desglose (
  fondo_pasaje_id uuid NOT NULL REFERENCES contabilidad.fondo_pasaje(id) ON DELETE CASCADE,
  denominacion    numeric(10,2) NOT NULL CHECK (denominacion > 0),
  tipo            text NOT NULL CHECK (tipo IN ('billete', 'moneda')),
  cantidad        integer NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (fondo_pasaje_id, denominacion)
);

ALTER TABLE public.solicitud
  ADD COLUMN IF NOT EXISTS fondo_pasaje_id uuid REFERENCES contabilidad.fondo_pasaje(id),
  ADD COLUMN IF NOT EXISTS desglose_entrega jsonb;

-- Sembrar códigos de transacción de Pasaje apuntando a 1.1.2.1 y 5.2.3.2.4
DO $seed_codigos$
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

  INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id, actualizado_en)
  SELECT s.codigo, s.naturaleza, c.id, now()
    FROM (VALUES
      ('PAS_FONDO_ANTICIPO',   'debito', '1.1.2.1'),
      ('PAS_GASTO_TRANSPORTE', 'debito', '5.2.3.2.4')
    ) AS s(codigo, naturaleza, cuenta_codigo)
    JOIN contabilidad.cuenta_contable c
      ON c.codigo = s.cuenta_codigo AND c.admite_movimiento AND c.activa
  ON CONFLICT (codigo) DO UPDATE
     SET cuenta_id = COALESCE(contabilidad.codigo_transaccion.cuenta_id, EXCLUDED.cuenta_id),
         actualizado_en = now();
END
$seed_codigos$;
