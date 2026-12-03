-- ================================================================
-- PORTAL GLOBALEFFECT — 0174 · Comedor: quitarse de la lista y lista de espera
-- ================================================================
-- Hasta ahora una inscripción era «está en la lista» y nada más. La Fundación
-- pide tres cosas:
--
--  1. Quitarse: quien no va a comer se quita y en la lista impresa sale
--     TACHADO (no desaparece: la cocina ya contó su plato).
--  2. Lista de espera: después del cierre (`comedor.cierre`, 8:30) se puede
--     apuntar igual, pero queda en espera, sin plato asegurado.
--  3. Aprobación: alguien de administración aprueba a los de la espera, y solo
--     si alguien de la lista del cierre se quitó y dejó su plato libre.
--
-- La cifra que se manda a cocina es la del cierre: quienes se apuntaron ANTES
-- de la hora de cierre, se quiten o no después. Sale de `hora_inscripcion`, que
-- nunca se reescribe, así que no hace falta otra columna para congelarla.
-- ================================================================

ALTER TABLE public.inscripcion_comida
  ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT 'inscrito'
    CHECK (estado IN ('inscrito', 'espera', 'retirado', 'rechazado')),
  -- Quien se apuntó desde el portal (la puerta pública no tiene sesión y lo deja vacío).
  ADD COLUMN IF NOT EXISTS estudiante_id UUID REFERENCES public.estudiante(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS retirado_en TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revisado_por UUID REFERENCES public.usuario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revisado_en TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_comida_fecha_estado ON public.inscripcion_comida (fecha, estado);

COMMENT ON COLUMN public.inscripcion_comida.estado IS
  'inscrito: come hoy · espera: apuntado después del cierre, sin plato asegurado · retirado: se quitó (sale tachado) · rechazado: espera no aprobada';
