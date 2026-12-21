-- 0213 · Sala nativa de reuniones (21 dic 2026): videollamada WebRTC dentro del portal.
--
-- El video va de navegador a navegador; lo único que pasa por Supabase es la señal (ofertas, respuestas y
-- candidatos ICE) por un canal PRIVADO de Realtime llamado `sala:<id de la reunión>`. Este canal solo lo pueden
-- abrir el organizador y los convocados (también el estudiante convocado, por su cuenta), igual que la página de la
-- sala, y solo mientras la reunión es de la sala nativa y no está cancelada.
--
-- La política corre como `authenticated`, que en este proyecto no lee las tablas de public: por eso la regla vive
-- en una función SECURITY DEFINER con search_path fijo. `auth.uid()` es el usuario de Supabase Auth, que se enlaza
-- con `usuario.auth_user_id` (no con `usuario.id`).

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
    )
    ELSE false
  END
$$;

REVOKE ALL ON FUNCTION public.puede_entrar_sala(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.puede_entrar_sala(text) TO authenticated;

DROP POLICY IF EXISTS sala_reunion_leer ON realtime.messages;
CREATE POLICY sala_reunion_leer ON realtime.messages
  FOR SELECT TO authenticated
  USING (realtime.messages.extension IN ('broadcast', 'presence') AND public.puede_entrar_sala(realtime.topic()));

DROP POLICY IF EXISTS sala_reunion_escribir ON realtime.messages;
CREATE POLICY sala_reunion_escribir ON realtime.messages
  FOR INSERT TO authenticated
  WITH CHECK (realtime.messages.extension IN ('broadcast', 'presence') AND public.puede_entrar_sala(realtime.topic()));
