-- Revisión de UX (8 dic 2026): Becas listaba 16 becados con 13 expedientes.
--
-- 1) Tres estudiantes tenían DOS asignaciones activas (cargadas fuera de `asignarBeca`, que cierra la
--    anterior). Se cierra la más vieja, con fecha de fin el día que empezó la nueva, y la base deja de
--    admitir dos activas a la vez. Nada se borra: queda en el histórico como finalizada.
UPDATE asignacion_beca vieja
   SET estado = 'finalizado',
       fecha_fin = coalesce(vieja.fecha_fin, nueva.fecha_inicio)
  FROM asignacion_beca nueva
 WHERE vieja.estudiante_id = nueva.estudiante_id
   AND vieja.estado = 'activo' AND nueva.estado = 'activo'
   AND vieja.id <> nueva.id
   AND (vieja.fecha_inicio, vieja.created_at, vieja.id) < (nueva.fecha_inicio, nueva.created_at, nueva.id);

CREATE UNIQUE INDEX IF NOT EXISTS ux_asignacion_beca_una_activa
    ON asignacion_beca (estudiante_id) WHERE estado = 'activo';

-- 2) `estudiante.programa` es el texto antiguo de la carrera; el catálogo (`carrera_id`) manda y las
--    pantallas ya leen `coalesce(carrera.nombre, programa)`. Para que no se vuelvan a separar (p. ej. al
--    detectar el pensum de un reporte, que cambia `carrera_id`), el texto sigue al catálogo cuando este
--    cambia. Las filas existentes NO se reescriben: donde hoy difieren, lo confirma la Fundación.
CREATE OR REPLACE FUNCTION estudiante_programa_desde_carrera() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.carrera_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.carrera_id IS DISTINCT FROM OLD.carrera_id) THEN
    NEW.programa := (SELECT c.nombre FROM carrera c WHERE c.id = NEW.carrera_id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_estudiante_programa ON estudiante;
CREATE TRIGGER trg_estudiante_programa
  BEFORE INSERT OR UPDATE OF carrera_id ON estudiante
  FOR EACH ROW EXECUTE FUNCTION estudiante_programa_desde_carrera();
