-- Migración 0158: Trazabilidad completa de cartas a patrocinadores (buzón receptor,
-- snapshot de destinatario, idempotencia de webhook Resend y estado de entrega).
--
-- Nota de secuencia: la migración 0157 ya fue aplicada para el logotipo PNG y la
-- tipografía de correos, por lo que esta actualización continúa en 0158.

ALTER TABLE public.correo_patrocinador
  ADD COLUMN IF NOT EXISTS buzon_destino TEXT,
  ADD COLUMN IF NOT EXISTS patrocinador_correo TEXT,
  ADD COLUMN IF NOT EXISTS resend_email_id TEXT,
  ADD COLUMN IF NOT EXISTS estado_entrega TEXT
    CHECK (estado_entrega IN ('enviado', 'entregado', 'rebotado')),
  ADD COLUMN IF NOT EXISTS entrega_detalle TEXT,
  ADD COLUMN IF NOT EXISTS entrega_en TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_correo_patrocinador_resend_email_id
  ON public.correo_patrocinador (resend_email_id)
  WHERE resend_email_id IS NOT NULL;

-- Salida por Resend: guarda el `id` devuelto por POST /emails para empatar los
-- webhooks `email.delivered` y `email.bounced`, además de permitir fijar
-- `Idempotency-Key` por carta al reenviar.
ALTER TABLE public.correo_cola
  ADD COLUMN IF NOT EXISTS resend_id TEXT,
  ADD COLUMN IF NOT EXISTS clave_idempotencia TEXT;

CREATE INDEX IF NOT EXISTS idx_correo_cola_resend_id
  ON public.correo_cola (resend_id)
  WHERE resend_id IS NOT NULL;
