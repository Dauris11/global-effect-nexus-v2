-- ================================================================
-- PORTAL GLOBALEFFECT — 0236 · Contabilidad: solo el contable y el owner
-- ================================================================
-- Decisión del usuario (26 dic 2026): nadie más que el contable y el owner ve datos de contabilidad. El developer la
-- ve «desde arriba» (mapa del módulo y comprobaciones de sí o no), sin datos reales.
--
-- `usuarioTienePermiso` (src/lib/rbac.ts) ya lo niega en el código. Las filas se quitan también porque hay SQL que
-- lee las tablas directamente: `otrosConPermiso` («quien registra no aprueba») contaría a un developer como alguien
-- que puede aprobar y le rechazaría al contable sus propias aprobaciones.
--
-- Idempotente.
-- ================================================================

INSERT INTO public.permiso (codigo, descripcion) VALUES
  ('tecnico.contabilidad', 'Contabilidad desde arriba: mapa del módulo y comprobaciones, sin datos reales (solo developer).')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO public.rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM public.rol r CROSS JOIN public.permiso p
 WHERE r.nombre = 'developer' AND p.codigo = 'tecnico.contabilidad'
ON CONFLICT DO NOTHING;

DELETE FROM public.rol_permiso rp
 USING public.rol r, public.permiso p
 WHERE rp.rol_id = r.id AND rp.permiso_id = p.id
   AND r.nombre NOT IN ('contabilidad', 'owner')
   AND (p.codigo LIKE 'contabilidad.%' OR p.codigo LIKE 'finanzas.%' OR p.codigo = 'expedientes.costos.leer');

-- Concesiones personales a gente de otros roles: queda constancia de cada una antes de quitarla.
WITH fuera AS (
  DELETE FROM public.usuario_permiso up
   USING public.permiso p, public.usuario u, public.rol r
   WHERE up.permiso_id = p.id AND u.id = up.usuario_id AND r.id = u.rol_id
     AND r.nombre NOT IN ('contabilidad', 'owner')
     AND (p.codigo LIKE 'contabilidad.%' OR p.codigo LIKE 'finanzas.%' OR p.codigo = 'expedientes.costos.leer')
  RETURNING up.usuario_id, p.codigo, up.concedido, up.motivo
)
INSERT INTO public.audit_log (accion, entidad, entidad_id, datos)
SELECT 'permiso.excepcion_revertida', 'usuario_permiso', usuario_id,
       jsonb_build_object('permiso', codigo, 'concedido', concedido, 'motivo', motivo, 'migracion', '0236')
  FROM fuera;

UPDATE public.rol
   SET descripcion = 'Equipo de desarrollo: todo el negocio menos los datos de contabilidad, más las herramientas técnicas (tecnico.*). No cuenta como personal de la Fundación.',
       updated_at = now()
 WHERE nombre = 'developer';
