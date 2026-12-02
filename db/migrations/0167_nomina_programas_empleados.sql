-- ============================================================================
-- Migración 0167: Nómina Etapa #2 — Programas de nómina y ficha de empleados
-- ============================================================================
-- 1. Crea `contabilidad.nomina_programa` para administrar los programas,
--    proyectos o áreas asignables a los empleados desde Configuración de Nómina.
-- 2. Extiende `contabilidad.empleado` con los campos de la Etapa #2:
--      - nombres (NOT NULL)
--      - apellidos (NOT NULL)
--      - programa_id (NOT NULL FK -> contabilidad.nomina_programa)
--      - sexo (NOT NULL CHECK IN ('M', 'F'))
--      - documento_identidad (NOT NULL + índice único normalizado)
--      - estado ampliado con 'inactivo' (además de los valores existentes)
--    Conserva 100 % de compatibilidad con las corridas de nómina existentes y
--    migra limpiamente los expedientes de empleados ya registrados.
-- ============================================================================

-- 1) Catálogo de programas de nómina
CREATE TABLE IF NOT EXISTS contabilidad.nomina_programa (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre         text NOT NULL,
  descripcion    text,
  activo         boolean NOT NULL DEFAULT true,
  orden          smallint NOT NULL DEFAULT 10,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nomina_programa_nombre_no_vacio CHECK (length(trim(nombre)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_nomina_programa_nombre
  ON contabilidad.nomina_programa (lower(trim(nombre)));

DROP TRIGGER IF EXISTS tg_bitacora_contabilidad_nomina_programa ON contabilidad.nomina_programa;
CREATE TRIGGER tg_bitacora_contabilidad_nomina_programa
  AFTER INSERT OR UPDATE OR DELETE ON contabilidad.nomina_programa
  FOR EACH ROW EXECUTE FUNCTION contabilidad._fn_bitacora();

-- 2) Columnas nuevas en contabilidad.empleado (idempotente)
ALTER TABLE contabilidad.empleado
  ADD COLUMN IF NOT EXISTS nombres             text,
  ADD COLUMN IF NOT EXISTS apellidos           text,
  ADD COLUMN IF NOT EXISTS programa_id         uuid REFERENCES contabilidad.nomina_programa(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS sexo                text,
  ADD COLUMN IF NOT EXISTS documento_identidad text;

-- Ampliar CHECK de estado para incluir 'inactivo'
ALTER TABLE contabilidad.empleado DROP CONSTRAINT IF EXISTS empleado_estado_check;
ALTER TABLE contabilidad.empleado
  ADD CONSTRAINT empleado_estado_check
  CHECK (estado IN ('activo', 'inactivo', 'licencia', 'suspendido', 'desvinculado'));

-- CHECK de sexo restringido exclusivamente a M o F
ALTER TABLE contabilidad.empleado DROP CONSTRAINT IF EXISTS empleado_sexo_check;
ALTER TABLE contabilidad.empleado
  ADD CONSTRAINT empleado_sexo_check
  CHECK (sexo IN ('M', 'F'));

-- 3) Semilla inicial de programas y migración de empleados existentes
DO $$
DECLARE
  v_actor_id       uuid;
  v_prog_admin     uuid;
  v_prog_habitudes uuid;
  v_prog_becas     uuid;
  v_prog_360       uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Migración 0167: programas de nómina y ficha de empleados', true);
  END IF;

  INSERT INTO contabilidad.nomina_programa (nombre, descripcion, activo, orden)
  VALUES
    ('Administrativo',    'Personal administrativo, contable y operaciones generales', true, 1),
    ('Habitudes',         'Programa Habitudes en liceos y seguimiento',                true, 2),
    ('Alojamiento',       'Programa de alojamiento / Casa Mike',                       true, 3),
    ('Global Effect 360', 'Programa de formación integral Global Effect 360',          true, 4),
    ('Becas',             'Programa de becas y educación superior',                    true, 5),
    ('Misiones',          'Programa de misiones y actividades comunitarias',           true, 6),
    ('Academia',          'Academia de Liderazgo',                                     true, 7)
  ON CONFLICT (lower(trim(nombre))) DO NOTHING;

  SELECT id INTO v_prog_admin     FROM contabilidad.nomina_programa WHERE lower(trim(nombre)) = 'administrativo'    LIMIT 1;
  SELECT id INTO v_prog_habitudes FROM contabilidad.nomina_programa WHERE lower(trim(nombre)) = 'habitudes'         LIMIT 1;
  SELECT id INTO v_prog_becas     FROM contabilidad.nomina_programa WHERE lower(trim(nombre)) = 'becas'             LIMIT 1;
  SELECT id INTO v_prog_360       FROM contabilidad.nomina_programa WHERE lower(trim(nombre)) = 'global effect 360' LIMIT 1;

  -- Rellenar nombres y apellidos separando el nombre completo del tercero
  UPDATE contabilidad.empleado e
     SET nombres = COALESCE(
           NULLIF(trim(e.nombres), ''),
           NULLIF(split_part(trim(t.nombre_razon_social), ' ', 1), ''),
           'Empleado'
         ),
         apellidos = COALESCE(
           NULLIF(trim(e.apellidos), ''),
           NULLIF(
             trim(
               substring(
                 trim(t.nombre_razon_social)
                 FROM length(split_part(trim(t.nombre_razon_social), ' ', 1)) + 1
               )
             ),
             ''
           ),
           '-'
         ),
         documento_identidad = COALESCE(
           NULLIF(trim(e.documento_identidad), ''),
           trim(t.identificacion)
         ),
         programa_id = COALESCE(
           e.programa_id,
           CASE
             WHEN lower(COALESCE(e.departamento, '')) LIKE '%habitud%' THEN v_prog_habitudes
             WHEN lower(COALESCE(e.departamento, '')) LIKE '%360%'     THEN v_prog_360
             WHEN lower(COALESCE(e.departamento, '')) LIKE '%acad%'    THEN COALESCE(v_prog_360, v_prog_becas, v_prog_admin)
             WHEN lower(COALESCE(e.departamento, '')) LIKE '%beca%'    THEN v_prog_becas
             ELSE v_prog_admin
           END
         ),
         sexo = COALESCE(
           e.sexo,
           CASE
             WHEN lower(split_part(trim(t.nombre_razon_social), ' ', 1)) IN ('marisol', 'ana', 'sarah', 'laura', 'maria', 'maría')
               THEN 'F'
             ELSE 'M'
           END
         ),
         actualizado_en = now()
    FROM contabilidad.tercero t
   WHERE t.id = e.tercero_id
     AND (
       e.nombres IS NULL
       OR e.apellidos IS NULL
       OR e.documento_identidad IS NULL
       OR e.programa_id IS NULL
       OR e.sexo IS NULL
     );
END $$;

-- 4) Endurecer restricciones NOT NULL e índice único de documento
ALTER TABLE contabilidad.empleado
  ALTER COLUMN nombres             SET NOT NULL,
  ALTER COLUMN apellidos           SET NOT NULL,
  ALTER COLUMN programa_id         SET NOT NULL,
  ALTER COLUMN sexo                SET NOT NULL,
  ALTER COLUMN documento_identidad SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_empleado_documento_identidad
  ON contabilidad.empleado (upper(regexp_replace(trim(documento_identidad), '[\s-]+', '', 'g')));

CREATE INDEX IF NOT EXISTS idx_empleado_programa_id
  ON contabilidad.empleado (programa_id);
