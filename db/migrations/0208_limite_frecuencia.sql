-- ================================================================
-- PORTAL GLOBALEFFECT — 0208 · Topes de frecuencia compartidos (21 dic 2026)
-- ================================================================
-- Los topes por IP (login, recuperar contraseña, segundo paso, formularios
-- públicos de transporte y comida, webhooks) vivían en la memoria de cada
-- instancia de Vercel: con varias instancias, cada una llevaba su cuenta y un
-- atacante multiplicaba su cupo. Ahora la cuenta vive aquí y la comparten todas.
--
-- `clave` es un hash SHA-256 (lleva IP y correo: no se guardan en claro).
-- Las filas vencidas se borran solas desde `src/lib/frecuencia.ts`.
-- Idempotente.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.limite_frecuencia (
  clave       text PRIMARY KEY,
  conteo      integer NOT NULL,
  reinicia_en timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS limite_frecuencia_reinicia_idx ON public.limite_frecuencia (reinicia_en);

ALTER TABLE public.limite_frecuencia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.limite_frecuencia FROM anon, authenticated, PUBLIC;
