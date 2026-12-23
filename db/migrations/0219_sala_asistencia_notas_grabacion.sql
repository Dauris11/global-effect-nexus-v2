-- 0219 · Sala nativa (22 dic 2026): registro de asistencia, notas de Elly y grabación.
--
-- Asistencia: `reunion_entrada` guarda cada entrada a la sala (hora, último latido y salida). La escribe SOLO el
-- servidor, con la persona de la sesión. La lista (`reunion_participante.asistencia`) se marca sola a partir de ahí,
-- salvo que alguien la haya corregido a mano (`asistencia_manual`): lo que escribe una persona manda siempre.
--
-- Notas: cada navegador transcribe SU micrófono y manda frases sueltas; así se sabe quién dijo qué sin adivinar voces.
-- Solo se aceptan mientras `reunion.notas_desde` está puesta (la pone el organizador y todos ven el aviso).
--
-- Grabación: se sube por partes a un bucket privado, para no perderlo todo si se cierra el navegador y para no chocar
-- con el tope por archivo de Supabase. Se reproduce con enlaces firmados de vida corta.

ALTER TABLE reunion
  ADD COLUMN IF NOT EXISTS notas_desde timestamptz,
  ADD COLUMN IF NOT EXISTS minuta_borrador text;

COMMENT ON COLUMN reunion.notas_desde IS 'Elly está tomando notas desde esta hora; NULL = no se aceptan frases.';
COMMENT ON COLUMN reunion.minuta_borrador IS 'Minuta propuesta por Elly. No es la minuta: el organizador la revisa y la guarda en conclusiones_o_minuta.';

ALTER TABLE reunion_participante
  ADD COLUMN IF NOT EXISTS asistencia_manual boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS reunion_entrada (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reunion_id    uuid NOT NULL REFERENCES reunion(id) ON DELETE CASCADE,
  usuario_id    uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  sesion        text NOT NULL CHECK (length(sesion) BETWEEN 4 AND 40),
  entro_en      timestamptz NOT NULL DEFAULT now(),
  ultimo_latido timestamptz NOT NULL DEFAULT now(),
  salio_en      timestamptz,
  UNIQUE (reunion_id, usuario_id, sesion)
);
CREATE INDEX IF NOT EXISTS idx_reunion_entrada_usuario ON reunion_entrada (usuario_id);

CREATE TABLE IF NOT EXISTS reunion_transcripcion (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reunion_id uuid NOT NULL REFERENCES reunion(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  texto      text NOT NULL CHECK (length(texto) BETWEEN 1 AND 4000),
  dicho_en   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reunion_transcripcion_reunion ON reunion_transcripcion (reunion_id, id);
CREATE INDEX IF NOT EXISTS idx_reunion_transcripcion_usuario ON reunion_transcripcion (usuario_id);

CREATE TABLE IF NOT EXISTS reunion_grabacion (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reunion_id   uuid NOT NULL REFERENCES reunion(id) ON DELETE CASCADE,
  grabo_id     uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  tipo         text NOT NULL CHECK (tipo IN ('video', 'audio')),
  mime         text NOT NULL,
  partes       integer NOT NULL DEFAULT 0,
  bytes        bigint NOT NULL DEFAULT 0,
  iniciada_en  timestamptz NOT NULL DEFAULT now(),
  terminada_en timestamptz,
  borrada_en   timestamptz
);
CREATE INDEX IF NOT EXISTS idx_reunion_grabacion_reunion ON reunion_grabacion (reunion_id);
CREATE INDEX IF NOT EXISTS idx_reunion_grabacion_grabo ON reunion_grabacion (grabo_id);

-- Como el resto del esquema: nadie entra por la API de Supabase, solo el servidor.
ALTER TABLE reunion_entrada ENABLE ROW LEVEL SECURITY;
ALTER TABLE reunion_transcripcion ENABLE ROW LEVEL SECURITY;
ALTER TABLE reunion_grabacion ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON reunion_entrada, reunion_transcripcion, reunion_grabacion FROM anon, authenticated;
  END IF;
END $$;

-- Minutos dentro de la sala por persona, contando solo la ventana de la reunión (desde 10 min antes hasta una hora
-- después de la hora de fin): abrir la sala el día anterior no es asistir. Las entradas que se solapan (dos pestañas,
-- o el teléfono y la computadora) se unen, para no contar dos veces el mismo minuto.
CREATE OR REPLACE VIEW v_reunion_presencia WITH (security_invoker = true) AS
WITH ventana AS (
  SELECT id AS reunion_id,
         ((fecha + hora_inicio) AT TIME ZONE 'America/Santo_Domingo') - interval '10 minutes' AS desde,
         ((fecha + hora_fin) AT TIME ZONE 'America/Santo_Domingo') + interval '60 minutes' AS hasta
    FROM reunion
),
tramos AS (
  SELECT e.reunion_id, e.usuario_id,
         range_agg(tstzrange(greatest(e.entro_en, v.desde), least(coalesce(e.salio_en, e.ultimo_latido), v.hasta), '[)')) AS dentro
    FROM reunion_entrada e
    JOIN ventana v USING (reunion_id)
   WHERE greatest(e.entro_en, v.desde) < least(coalesce(e.salio_en, e.ultimo_latido), v.hasta)
   GROUP BY 1, 2
)
SELECT t.reunion_id, t.usuario_id,
       lower(t.dentro) AS entro_en,
       upper(t.dentro) AS salio_en,
       (SELECT sum(extract(epoch FROM upper(r) - lower(r))) FROM unnest(t.dentro) AS r)::int AS segundos
  FROM tramos t;

REVOKE ALL ON v_reunion_presencia FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON v_reunion_presencia FROM anon, authenticated;
  END IF;
END $$;

-- 5 MB por parte: a la calidad que se graba, una parte de 20 s ronda 1 MB.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('grabaciones', 'grabaciones', false, 5242880, ARRAY['video/webm', 'video/mp4', 'audio/webm', 'audio/mp4'])
    ON CONFLICT (id) DO UPDATE
      SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
END $$;
