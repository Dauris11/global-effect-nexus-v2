-- 0221 · La sala nativa para clases, y grabaciones que caducan al mes (22 dic 2026, decisión de la Fundación).
--
-- Una clase en línea es una `reunion` de tipo «clase» ligada a su materia y período: así reusa la sala, la asistencia,
-- las notas y la grabación. La inicia el docente desde su clase; una por clase y día (si se corta, se reabre la misma).
-- La reunión mensual NO pasa por aquí: es presencial.
ALTER TABLE reunion DROP CONSTRAINT IF EXISTS reunion_tipo_check;
ALTER TABLE reunion ADD CONSTRAINT reunion_tipo_check
  CHECK (tipo IN ('coordinacion', 'seguimiento_estudiante', 'departamental', 'direccion', 'tutoria', 'general', 'clase'));

ALTER TABLE reunion
  ADD COLUMN IF NOT EXISTS clase_origen text CHECK (clase_origen IN ('g360', 'universidad')),
  ADD COLUMN IF NOT EXISTS clase_id uuid,
  ADD COLUMN IF NOT EXISTS clase_periodo_id uuid REFERENCES periodo(id) ON DELETE SET NULL;

ALTER TABLE reunion DROP CONSTRAINT IF EXISTS reunion_clase_check;
ALTER TABLE reunion ADD CONSTRAINT reunion_clase_check CHECK ((tipo = 'clase') = (clase_origen IS NOT NULL AND clase_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS uq_reunion_clase_dia ON reunion (clase_origen, clase_id, fecha) WHERE tipo = 'clase';
CREATE INDEX IF NOT EXISTS idx_reunion_clase_periodo ON reunion (clase_periodo_id) WHERE clase_periodo_id IS NOT NULL;

COMMENT ON COLUMN reunion.clase_id IS 'materia_360.id o materia.id según clase_origen (dos tablas: por eso sin clave foránea).';

-- Quién puso la marca: la sala puede corregir lo que marcó la sala, nunca lo que marcó el docente a mano.
ALTER TABLE asistencia_360 ADD COLUMN IF NOT EXISTS desde_sala boolean NOT NULL DEFAULT false;
ALTER TABLE asistencia_materia ADD COLUMN IF NOT EXISTS desde_sala boolean NOT NULL DEFAULT false;

-- Para el barrido diario de lo que cumplió 30 días.
CREATE INDEX IF NOT EXISTS idx_reunion_grabacion_vivas ON reunion_grabacion (iniciada_en) WHERE borrada_en IS NULL;
