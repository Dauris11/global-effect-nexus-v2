-- Enlace automático de `usuario` con su identidad de Supabase: solo en la primera entrada con Google.
--
-- Las altas del portal (personal y estudiantes) crean la identidad con el servicio de administración y guardan su id a
-- mano, así que no dependen de esto. Lo que sí depende es quien administración dio de alta y entra por primera vez con
-- «Continuar con Google»: ahí Google responde de que el correo es suyo.
--
-- También al actualizar: Supabase puede crear la fila y anotar el proveedor y la confirmación en pasos aparte.
SET LOCAL lock_timeout = '3s';

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND coalesce(NEW.encrypted_password, '') = ''
     AND coalesce(NEW.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
  THEN
    UPDATE public.usuario u
       SET auth_user_id = NEW.id
     WHERE u.auth_user_id IS NULL
       AND lower(u.email::text) = lower(NEW.email)
       AND NOT EXISTS (SELECT 1 FROM public.usuario x WHERE x.auth_user_id = NEW.id);
  END IF;

  RETURN NEW;
END;
$$;

-- `OR REPLACE` y no borrar antes: borrar pide un bloqueo que también espera a quien solo está leyendo la tabla.
CREATE OR REPLACE TRIGGER trg_auth_user_google
  AFTER UPDATE OF email_confirmed_at, raw_app_meta_data, encrypted_password ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
