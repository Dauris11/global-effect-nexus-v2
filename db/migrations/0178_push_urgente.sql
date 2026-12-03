-- ================================================================
-- PORTAL GLOBALEFFECT — 0178 · Notificaciones push de lo urgente
-- ================================================================
-- La Fundación pidió push en el teléfono SOLO para lo urgente (dic 2026):
--   · avisos de solicitudes/rendiciones (aprobar o decisión) y de reuniones;
--   · una reunión que empieza en 15 minutos;
--   · las tareas que vencen hoy (un resumen por la mañana).
--
-- `usuario_push_subscription` ya existía; aquí:
--   · notificacion.push_enviado_en: el aviso ya salió por push (o se descartó).
--   · push_recordatorio: lo que no es una notificación (reunión por empezar,
--     resumen del día) se anota con una clave para no mandarlo dos veces.
--   · push_despacho: una sola fila con la hora del último despacho, para que
--     el despacho (que dispara la actividad del portal) corra como mucho una
--     vez por minuto aunque entren cien personas a la vez.
-- ================================================================

ALTER TABLE public.notificacion ADD COLUMN IF NOT EXISTS push_enviado_en TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_notificacion_push_pendiente
  ON public.notificacion (created_at) WHERE push_enviado_en IS NULL;

CREATE TABLE IF NOT EXISTS public.push_recordatorio (
  clave       TEXT PRIMARY KEY,
  enviado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.push_despacho (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  ultimo  TIMESTAMPTZ NOT NULL DEFAULT '-infinity'
);
INSERT INTO public.push_despacho (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Los avisos que ya existían no se mandan por push de golpe al activar esto.
UPDATE public.notificacion SET push_enviado_en = now() WHERE push_enviado_en IS NULL;

ALTER TABLE public.push_recordatorio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_despacho ENABLE ROW LEVEL SECURITY;
