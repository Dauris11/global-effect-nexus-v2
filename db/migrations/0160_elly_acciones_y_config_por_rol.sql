-- ============================================================================
-- PORTAL GLOBALEFFECT — 0160 · Permiso ia.acciones y parámetros de Elly AI
-- ============================================================================
-- 1. Agrega el permiso RBAC `ia.acciones` (configurable por rol y por persona
--    en /configuracion/permisos) para separar consultas (`ia.usar`) de la
--    ejecución/propuesta de acciones reales con Elly AI.
-- 2. Extiende `ai_agente` con parámetros configurables por agente/rol:
--      · `permite_acciones`: habilita el modo Acciones para ese agente
--      · `max_pasos_accion`: tope de pasos en vivo por turno (1..20)
--      · `estilo_respuesta`: conciso | normal | detallado
-- Idempotente.
-- ============================================================================

INSERT INTO public.permiso (codigo, descripcion)
VALUES (
  'ia.acciones',
  'Ejecutar y proponer acciones del sistema con Elly AI dentro de los permisos propios.'
)
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO public.rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id
  FROM public.rol r
 CROSS JOIN public.permiso p
 WHERE p.codigo = 'ia.acciones'
   AND r.nombre IN (
     'owner',
     'developer',
     'admin',
     'contabilidad',
     'docente',
     'habitudes',
     'dir_habitudes',
     'chofer'
   )
ON CONFLICT DO NOTHING;

ALTER TABLE public.ai_agente
  ADD COLUMN IF NOT EXISTS permite_acciones BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS max_pasos_accion INTEGER NOT NULL DEFAULT 8
    CHECK (max_pasos_accion BETWEEN 1 AND 20),
  ADD COLUMN IF NOT EXISTS estilo_respuesta TEXT NOT NULL DEFAULT 'normal'
    CHECK (estilo_respuesta IN ('conciso', 'normal', 'detallado'));

UPDATE public.ai_agente
   SET permite_acciones = false
 WHERE clave = 'agente_estudiante';
