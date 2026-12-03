-- ================================================================
-- PORTAL GLOBALEFFECT — 0176 · Verificación en dos pasos y dispositivos de confianza
-- ================================================================
-- Owner, developer y contabilidad entran con un segundo paso (decisión de la
-- Fundación, dic 2026): un código de una app de autenticación (TOTP, el secreto
-- lo guarda Supabase Auth en sus `mfa_factors`) o un código enviado al correo.
--
--  · segundo_factor: qué método eligió cada cuenta. Sin fila, la primera vez
--    que entra se le pide configurarlo.
--  · codigo_verificacion: los códigos por correo, guardados como HASH (nunca el
--    código), con caducidad corta e intentos contados.
--  · dispositivo_confiable: «Confiar en este dispositivo». El navegador guarda
--    un token aleatorio y aquí solo su hash; vale hasta que se cierra sesión en
--    ese dispositivo o se revoca desde Mi perfil.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.segundo_factor (
  usuario_id    UUID PRIMARY KEY REFERENCES public.usuario(id) ON DELETE CASCADE,
  metodo        TEXT NOT NULL CHECK (metodo IN ('totp', 'correo')),
  activado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.codigo_verificacion (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id   UUID NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  codigo_hash  TEXT NOT NULL,
  expira_en    TIMESTAMPTZ NOT NULL,
  intentos     INTEGER NOT NULL DEFAULT 0,
  usado_en     TIMESTAMPTZ,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_codigo_verificacion_usuario ON public.codigo_verificacion (usuario_id, creado_en DESC);

CREATE TABLE IF NOT EXISTS public.dispositivo_confiable (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id    UUID NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL UNIQUE,
  nombre        TEXT,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_uso    TIMESTAMPTZ NOT NULL DEFAULT now(),
  revocado_en   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_dispositivo_confiable_usuario ON public.dispositivo_confiable (usuario_id) WHERE revocado_en IS NULL;

-- Solo el servidor (rol postgres) toca estas tablas: nada de acceso desde el navegador.
ALTER TABLE public.segundo_factor ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.codigo_verificacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispositivo_confiable ENABLE ROW LEVEL SECURITY;
