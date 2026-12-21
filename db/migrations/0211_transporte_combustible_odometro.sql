-- 0211 · Combustible y odómetro de la guagua (21 dic 2026).
--
-- Solo registro para control (decisión del usuario): cada carga con galones, monto, odómetro y foto del
-- recibo, y el odómetro al iniciar y al terminar cada viaje. NO paga nada ni crea rendiciones ni asientos:
-- el pago sigue por donde va hoy. Sirve para el rendimiento por mes (km por galón) y, más adelante, para el
-- prorrateo del transporte.

CREATE TABLE IF NOT EXISTS public.transporte_carga_combustible (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chofer_id    uuid NOT NULL REFERENCES public.usuario(id) ON DELETE RESTRICT,
  fecha        date NOT NULL,
  galones      numeric(7,2) NOT NULL CHECK (galones > 0 AND galones < 200),
  monto        numeric(12,2) NOT NULL CHECK (monto >= 0),
  odometro     integer NOT NULL CHECK (odometro >= 0),
  estacion     text,
  recibo_ruta  text,
  recibo_nombre text,
  nota         text,
  anulada_en   timestamptz,
  anulada_por  uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  motivo_anulacion text,
  creado_en    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_carga_combustible_fecha ON public.transporte_carga_combustible (fecha DESC);

ALTER TABLE public.transporte_viaje
  ADD COLUMN IF NOT EXISTS odometro_inicio integer CHECK (odometro_inicio >= 0),
  ADD COLUMN IF NOT EXISTS odometro_fin integer CHECK (odometro_fin >= 0);

ALTER TABLE public.transporte_carga_combustible ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transporte_carga_combustible FROM anon, authenticated, PUBLIC;
