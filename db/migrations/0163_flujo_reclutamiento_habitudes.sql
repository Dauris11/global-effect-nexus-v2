-- ================================================================
-- PORTAL GLOBALEFFECT — 0163 · Flujo de reclutamiento Habitudes → Admin → Academia → Becado
-- ================================================================
-- Trazabilidad completa de las 4 etapas de ingreso de un estudiante:
--   1. Profesor de Habitudes (reclutador + docente en el liceo) recolecta
--      información de vida, familia, economía y vivienda en estado `reclutado`.
--   2. Director de Habitudes aplica el primer filtro (`reclutado` → `postulado`).
--   3. Administración completa/valida el expediente y lo pasa a Academia de
--      Liderazgo (`postulado` → `academia_liderazgo`).
--   4. Al aprobar la Academia, Administración activa al becado eligiendo su
--      universidad y carrera (`academia_liderazgo` → `activo`).
-- ================================================================

ALTER TABLE estudiante
  ADD COLUMN IF NOT EXISTS reclutado_por        UUID REFERENCES usuario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS liceo_id             UUID REFERENCES habitudes_liceo(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS filtro_habitudes_por UUID REFERENCES usuario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS filtro_habitudes_en  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS validado_admin_por   UUID REFERENCES usuario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS validado_admin_en    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS academia_id          UUID REFERENCES academia(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_estudiante_reclutado_por ON estudiante(reclutado_por) WHERE reclutado_por IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_estudiante_liceo_id      ON estudiante(liceo_id)      WHERE liceo_id IS NOT NULL;

-- Enlaza candidatos que ya estaban vinculados a un liceo desde `habitudes_liceo_estudiante`.
UPDATE estudiante e
   SET liceo_id      = le.liceo_id,
       reclutado_por = COALESCE(e.reclutado_por, le.registrado_por),
       centro_educativo = COALESCE(NULLIF(e.centro_educativo, ''), l.nombre),
       director_centro  = COALESCE(NULLIF(e.director_centro, ''), l.director_nombre)
  FROM habitudes_liceo_estudiante le
  JOIN habitudes_liceo l ON l.id = le.liceo_id
 WHERE le.estudiante_id = e.id
   AND le.activo = true
   AND e.liceo_id IS NULL;
