-- Configurable por cuatrimestre: cuántas clases debe tomar el estudiante y si un cuatrimestre no se dará.
ALTER TABLE periodo
  ADD COLUMN IF NOT EXISTS clases_requeridas INTEGER NOT NULL DEFAULT 0
    CHECK (clases_requeridas >= 0 AND clases_requeridas <= 20),
  ADD COLUMN IF NOT EXISTS no_se_dara BOOLEAN NOT NULL DEFAULT FALSE;
