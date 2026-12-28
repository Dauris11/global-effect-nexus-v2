-- ================================================================
-- PORTAL GLOBALEFFECT — 0250 · Qué se hace con el patrocinio de quien sale
-- ================================================================
-- Decisión del usuario (28 dic 2026): el patrocinio de un estudiante suspendido no se cierra solo; lo decide el owner.
-- Retirado, graduado o inactivo sí se cierran solos. Cada situación se ajusta en Configuración › Parámetros.
--
-- Lo pendiente NO se guarda: es «beca activa de alguien que ya salió, sin una decisión de mantenerla para esa salida». Así
-- entran también los patrocinios que quedaron abiertos antes de la regla, sin tocar ningún dato.
--
--   · `patrocinio_decision`: qué se decidió, quién, cuándo y por qué.
--   · Permiso `patrocinios.decidir`: owner (y developer, que copia su reparto; la acción no lo deja decidir).
--   · Tres funciones propias dejan de poder ejecutarse sin sesión desde la API pública. El portal no las usa por ahí.
--
-- Solo añade; idempotente.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.patrocinio_decision (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asignacion_beca_id uuid NOT NULL REFERENCES public.asignacion_beca(id) ON DELETE CASCADE,
  situacion          text NOT NULL,
  decision           text NOT NULL CHECK (decision IN ('mantener', 'cerrar')),
  nota               text CHECK (length(nota) <= 500),
  decidida_por       uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  decidida_en        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patrocinio_decision_beca_idx ON public.patrocinio_decision (asignacion_beca_id, decidida_en DESC);
ALTER TABLE public.patrocinio_decision ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.patrocinio_decision FROM anon, authenticated;

INSERT INTO permiso (codigo, descripcion) VALUES
  ('patrocinios.decidir', 'Decidir si se mantiene o se cierra el patrocinio de quien sale de la Fundación.')
ON CONFLICT (codigo) DO UPDATE SET descripcion = EXCLUDED.descripcion;

INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM rol r JOIN permiso p ON p.codigo = 'patrocinios.decidir'
 WHERE r.nombre IN ('owner', 'developer')
ON CONFLICT DO NOTHING;

REVOKE EXECUTE ON FUNCTION public.normalizar_busqueda(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.coincide_nombre(text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.indice_efectivo(uuid) FROM PUBLIC, anon, authenticated;
