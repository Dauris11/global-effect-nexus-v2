-- ================================================================
-- PORTAL GLOBALEFFECT — 0245 · Registro de estudiantes por grupo
-- ================================================================
-- Decisión del usuario (27 dic 2026): cada grupo tiene su enlace; el estudiante entra con Google, pone su nombre completo y
-- su cédula, y queda SIN acceso hasta que el personal lo apruebe. Al aprobar se elige su expediente, se crea uno
-- incompleto o se deja la cuenta sin expediente por ahora.
--
--   · `registro_enlace`: uno por grupo. El token es la única llave de la página pública; cerrarlo lo invalida.
--   · `registro_solicitud`: quién pide entrar. No es un usuario ni un estudiante hasta que se aprueba.
--
-- Solo agrega; idempotente.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.registro_enlace (
  grupo       smallint PRIMARY KEY CHECK (grupo > 0 AND grupo < 1000),
  token       text NOT NULL UNIQUE CHECK (length(token) >= 24),
  -- Con qué situación nace el expediente de quien no tenga uno.
  situacion   estado_estudiante NOT NULL CHECK (situacion IN ('academia_liderazgo', 'activo')),
  activo      boolean NOT NULL DEFAULT TRUE,
  creado_por  uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.registro_solicitud (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo          smallint NOT NULL CHECK (grupo > 0 AND grupo < 1000),
  -- La identidad de Google: una sola solicitud por cuenta.
  auth_user_id   uuid NOT NULL UNIQUE,
  email          citext NOT NULL,
  nombre         text NOT NULL CHECK (length(nombre) BETWEEN 3 AND 160),
  cedula         text NOT NULL CHECK (length(cedula) BETWEEN 5 AND 30),
  estado         text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  usuario_id     uuid REFERENCES public.usuario(id) ON DELETE CASCADE,
  resuelta_por   uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  resuelta_en    timestamptz,
  creado_en      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_registro_solicitud_pendiente ON public.registro_solicitud (creado_en) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS idx_registro_solicitud_usuario ON public.registro_solicitud (usuario_id);

-- Quien se registra ya tiene sesión de Supabase sin ser usuario del portal: no puede leer ni tocar estas tablas por su cuenta.
ALTER TABLE public.registro_enlace ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registro_solicitud ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registro_enlace, public.registro_solicitud FROM anon, authenticated;
