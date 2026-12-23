-- ================================================================
-- PORTAL GLOBALEFFECT — 0226 · Reportes que llegan solos al correo
-- ================================================================
-- Una fila = una persona recibe un reporte cada día, semana o mes. Solo cuentas del portal:
-- el permiso se vuelve a comprobar al enviar, y quien lo perdió deja de recibirlo.
-- `proximo` es la fecha (La Vega) del próximo envío; el cron de la mañana la adelanta al
-- reclamar la fila, así dos ejecuciones no mandan el mismo reporte dos veces.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.reporte_envio (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  reporte        text NOT NULL,
  formato        text NOT NULL DEFAULT 'pdf' CHECK (formato IN ('pdf', 'xlsx')),
  frecuencia     text NOT NULL CHECK (frecuencia IN ('diario', 'semanal', 'mensual')),
  proximo        date NOT NULL,
  creado_por     uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  ultimo_en      timestamptz,
  ultimo_estado  text CHECK (ultimo_estado IN ('enviado', 'sin_permiso', 'error')),
  UNIQUE (usuario_id, reporte)
);

CREATE INDEX IF NOT EXISTS idx_reporte_envio_proximo ON public.reporte_envio (proximo);

ALTER TABLE public.reporte_envio ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reporte_envio FROM anon, authenticated;
