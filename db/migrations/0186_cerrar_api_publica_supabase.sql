-- ============================================================
-- 0186 · Cerrar la API pública de Supabase (8 dic 2026, revisión de seguridad)
--
-- El portal lee y escribe SOLO desde el servidor, con el rol `postgres` (que salta RLS) y
-- `src/lib/db.ts`. El navegador usa Supabase únicamente para la sesión (Auth). Pero la clave
-- pública viaja en el navegador y, con ella, la API REST de Supabase (PostgREST) servía lo que los
-- roles `anon` y `authenticated` pudieran leer:
--   · 37 tablas sin RLS se leían SIN iniciar sesión (calificaciones en `resultado_materia`, récord
--     del liceo, etapas del expediente, adjuntos de Elly…), y unas 50 sin RLS en total.
--   · `contabilidad.centro_costo` y `contabilidad.fondo_liberacion` tenían políticas `ALL … true`
--     para `authenticated`: cualquier cuenta (un estudiante) podía modificarlas por la API.
--   · Las funciones de `public` y `contabilidad` se podían invocar por `/rest/v1/rpc`.
--
-- Arreglo: RLS en TODAS las tablas (sin políticas = nadie de la API entra), fuera las cuatro
-- políticas abiertas, y sin privilegios para `anon`/`authenticated` en tablas, secuencias y
-- funciones, también en las que se creen después (privilegios por defecto). `service_role` y
-- `postgres` no cambian. Si algún día el navegador necesita leer una tabla (Realtime, p. ej.),
-- se le da una política concreta en su propia migración, nunca se quita esto.
-- ============================================================

DROP POLICY IF EXISTS centro_costo_lectura ON contabilidad.centro_costo;
DROP POLICY IF EXISTS centro_costo_escritura ON contabilidad.centro_costo;
DROP POLICY IF EXISTS fondo_liberacion_lectura ON contabilidad.fondo_liberacion;
DROP POLICY IF EXISTS fondo_liberacion_escritura ON contabilidad.fondo_liberacion;

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT n.nspname AS esquema, c.relname AS tabla
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r', 'p')
       AND n.nspname IN ('public', 'contabilidad')
       AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', t.esquema, t.tabla);
  END LOOP;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA public, contabilidad FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public, contabilidad FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public, contabilidad FROM anon, authenticated, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public, contabilidad REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public, contabilidad REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public, contabilidad REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, PUBLIC;
