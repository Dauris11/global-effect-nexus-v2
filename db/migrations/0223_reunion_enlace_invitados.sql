-- 0223 · Enlace para compartir una reunión de la sala nativa, con sala de espera (22 dic 2026).
--
-- Quien no está convocado abre el enlace y PIDE entrar: con su cuenta del portal (al admitirlo pasa a ser un convocado
-- más) o como invitado, solo con su nombre. Alguien de la reunión lo admite. El enlace solo no abre nada.
--
-- El canal de la sala es privado y Realtime exige una identidad: al ADMITIR a un invitado el servidor le crea una
-- identidad de acceso temporal, que no está ligada a ningún `usuario` y no abre nada del portal, y la borra al terminar.
ALTER TABLE reunion ADD COLUMN IF NOT EXISTS enlace_token text;
CREATE UNIQUE INDEX IF NOT EXISTS uq_reunion_enlace_token ON reunion (enlace_token) WHERE enlace_token IS NOT NULL;
COMMENT ON COLUMN reunion.enlace_token IS 'Lo secreto del enlace compartido. NULL = nadie lo ha pedido todavía.';

CREATE TABLE IF NOT EXISTS reunion_invitado (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reunion_id    uuid NOT NULL REFERENCES reunion(id) ON DELETE CASCADE,
  nombre        text NOT NULL CHECK (length(nombre) BETWEEN 2 AND 60),
  -- Con cuenta del portal: `usuario_id`. Sin cuenta: el hash del secreto que guarda su navegador en una cookie.
  usuario_id    uuid REFERENCES usuario(id) ON DELETE CASCADE,
  secreto_hash  text,
  auth_user_id  uuid UNIQUE,
  estado        text NOT NULL DEFAULT 'espera' CHECK (estado IN ('espera', 'admitido', 'rechazado', 'retirado')),
  pedido_en     timestamptz NOT NULL DEFAULT now(),
  -- Última vez que su pantalla de espera preguntó: quien cerró la pestaña deja de salir en la lista.
  visto_en      timestamptz NOT NULL DEFAULT now(),
  atendido_por  uuid REFERENCES usuario(id) ON DELETE SET NULL,
  atendido_en   timestamptz,
  entro_en      timestamptz,
  ultimo_latido timestamptz,
  salio_en      timestamptz,
  CHECK ((usuario_id IS NULL) <> (secreto_hash IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_reunion_invitado_reunion ON reunion_invitado (reunion_id, estado);
CREATE INDEX IF NOT EXISTS idx_reunion_invitado_usuario ON reunion_invitado (usuario_id) WHERE usuario_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_reunion_invitado_atendio ON reunion_invitado (atendido_por) WHERE atendido_por IS NOT NULL;

ALTER TABLE reunion_invitado ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON reunion_invitado FROM anon, authenticated;
  END IF;
END $$;

-- Lo que dice un invitado también va a la transcripción.
ALTER TABLE reunion_transcripcion ALTER COLUMN usuario_id DROP NOT NULL;
ALTER TABLE reunion_transcripcion ADD COLUMN IF NOT EXISTS invitado_id uuid REFERENCES reunion_invitado(id) ON DELETE CASCADE;
ALTER TABLE reunion_transcripcion DROP CONSTRAINT IF EXISTS reunion_transcripcion_quien_check;
ALTER TABLE reunion_transcripcion ADD CONSTRAINT reunion_transcripcion_quien_check CHECK (num_nonnulls(usuario_id, invitado_id) = 1);
CREATE INDEX IF NOT EXISTS idx_reunion_transcripcion_invitado ON reunion_transcripcion (invitado_id) WHERE invitado_id IS NOT NULL;

-- La misma puerta de siempre, más el invitado ADMITIDO en ESA reunión y solo mientras no haya terminado.
CREATE OR REPLACE FUNCTION public.puede_entrar_sala(topico text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN topico ~ '^sala:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN EXISTS (
      SELECT 1
        FROM reunion r
        JOIN usuario u ON u.auth_user_id = auth.uid() AND u.activo
       WHERE r.id = substr(topico, 6)::uuid
         AND r.plataforma = 'nativa'
         AND r.estado <> 'cancelada'
         AND (
           r.organizador_usuario_id = u.id
           OR EXISTS (
             SELECT 1
               FROM reunion_participante rp
               LEFT JOIN estudiante e ON e.id = rp.estudiante_id
              WHERE rp.reunion_id = r.id
                AND coalesce(rp.usuario_id, e.usuario_id) = u.id
           )
         )
    ) OR EXISTS (
      SELECT 1
        FROM reunion_invitado i
        JOIN reunion r ON r.id = i.reunion_id
       WHERE i.auth_user_id = auth.uid()
         AND i.estado = 'admitido'
         AND r.id = substr(topico, 6)::uuid
         AND r.plataforma = 'nativa'
         AND r.estado NOT IN ('cancelada', 'realizada')
    )
    ELSE false
  END
$$;

REVOKE ALL ON FUNCTION public.puede_entrar_sala(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_entrar_sala(text) TO authenticated;
