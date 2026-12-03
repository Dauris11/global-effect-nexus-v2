-- ============================================================================
-- Migración 0169: Separar apellidos (primer/segundo) y agregar fecha de
-- nacimiento en contabilidad.empleado (requerido para TSS SUIR Plus)
-- ============================================================================

ALTER TABLE contabilidad.empleado
  ADD COLUMN IF NOT EXISTS primer_apellido  text,
  ADD COLUMN IF NOT EXISTS segundo_apellido text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fecha_nacimiento date;

DO $$
DECLARE
  v_actor_id uuid;
BEGIN
  SELECT id INTO v_actor_id
    FROM public.usuario
   ORDER BY (email = 'sistema@globaleffect.org') DESC,
            (email = 'admin@globaleffect.org') DESC,
            id ASC
   LIMIT 1;

  IF v_actor_id IS NOT NULL THEN
    PERFORM set_config('app.usuario_id', v_actor_id::text, true);
    PERFORM set_config('app.motivo', 'Migración 0169: primer/segundo apellido y fecha de nacimiento en empleado', true);
  END IF;

  -- Migrar apellidos existentes dividiendo en primer_apellido y segundo_apellido
  UPDATE contabilidad.empleado
     SET primer_apellido = COALESCE(
           NULLIF(trim(primer_apellido), ''),
           NULLIF(split_part(trim(apellidos), ' ', 1), ''),
           '-'
         ),
         segundo_apellido = CASE
           WHEN length(trim(segundo_apellido)) > 0 THEN trim(segundo_apellido)
           ELSE trim(
             substring(
               trim(apellidos)
               FROM length(split_part(trim(apellidos), ' ', 1)) + 1
             )
           )
         END,
         actualizado_en = now()
   WHERE primer_apellido IS NULL OR trim(primer_apellido) = '';
END $$;

ALTER TABLE contabilidad.empleado
  ALTER COLUMN primer_apellido SET NOT NULL;
