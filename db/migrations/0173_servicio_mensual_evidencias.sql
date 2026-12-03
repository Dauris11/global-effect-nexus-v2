-- ================================================================
-- PORTAL GLOBALEFFECT — 0173 · Servicio mensual: fechas y evidencias
-- ================================================================
-- Dos piezas nuevas alrededor de `registro_servicio` (0009):
--
-- 1. `servicio_mensual_fecha`: lo que administración fija para cada mes, la
--    fecha y hora de la reunión mensual y el día límite del servicio. Es una
--    fila por mes (`mes` YYYY-MM, igual que `registro_servicio.mes`) y no un
--    `evento` ni una `reunion`: la reunión mensual es de TODOS los becados y
--    no tiene participantes uno a uno. La asistencia con QR que viene después
--    se cuelga de esta misma fila.
--
-- 2. `evidencia_servicio`: la foto o PDF que sube el estudiante para probar
--    su servicio. Alguien con `operaciones.escribir` la aprueba o la rechaza;
--    aprobar marca `registro_servicio.hizo_servicio`. Puede haber varias por
--    mes (si le rechazan una sube otra); la historia queda.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.servicio_mensual_fecha (
  mes              TEXT PRIMARY KEY CHECK (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  reunion_fecha    DATE,
  reunion_hora     TIME,
  reunion_lugar    TEXT,
  servicio_limite  DATE,
  actualizado_por  UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.evidencia_servicio (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estudiante_id  UUID NOT NULL REFERENCES public.estudiante(id) ON DELETE CASCADE,
  mes            TEXT NOT NULL CHECK (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  archivo_ruta   TEXT NOT NULL,
  archivo_tipo   TEXT NOT NULL,
  descripcion    TEXT,
  estado         TEXT NOT NULL DEFAULT 'pendiente'
                 CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  motivo         TEXT,
  revisado_por   UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  revisado_en    TIMESTAMPTZ,
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Un rechazo sin motivo no le dice al estudiante qué corregir.
  CHECK (estado <> 'rechazada' OR coalesce(btrim(motivo), '') <> '')
);

CREATE INDEX IF NOT EXISTS idx_evidencia_servicio_mes
  ON public.evidencia_servicio (mes, estado);
CREATE INDEX IF NOT EXISTS idx_evidencia_servicio_estudiante
  ON public.evidencia_servicio (estudiante_id, mes);
