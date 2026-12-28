-- ================================================================
-- PORTAL GLOBALEFFECT — 0249 · Cuarta ronda, índice de entrada a la Academia, copia y fotos de las cartas
-- ================================================================
-- 1. Las universidades por trimestre tienen cuatro períodos al año: la ronda llega a 4. Que una de cuatrimestres no use
--    la cuarta lo comprueba el servidor, que es quien conoce el régimen.
-- 2. `estudiante.promedio_ingreso`: el índice del liceo con el que entró a la Academia de Liderazgo. Se toma cuando aún
--    no ha terminado 6.º, así que no es el mismo que el final (`promedio_secundaria`), y corregir o quitar el récord
--    después no lo toca. Lo pone un disparador porque a la Academia se entra por varias pantallas.
-- 3. `correo_cola.copia` y `correo_patrocinador.modo_envio`: la carta va directa al patrocinador, o a la Fundación con
--    el patrocinador en copia.
-- 4. `correo_patrocinador.fotos`: [{ id, ruta, aprobada }] en el almacén privado. Salen solo las aprobadas.
--
-- Idempotente. No cambia ninguna fila: a quien ya está en la Academia no se le inventa un índice de entrada.
-- ================================================================

ALTER TABLE public.resultado_materia DROP CONSTRAINT IF EXISTS resultado_materia_ronda_check;
ALTER TABLE public.resultado_materia ADD CONSTRAINT resultado_materia_ronda_check CHECK (ronda BETWEEN 1 AND 4);
ALTER TABLE public.carga_calificaciones DROP CONSTRAINT IF EXISTS carga_calificaciones_ronda_check;
ALTER TABLE public.carga_calificaciones ADD CONSTRAINT carga_calificaciones_ronda_check CHECK (ronda BETWEEN 1 AND 4);

ALTER TABLE public.estudiante
  ADD COLUMN IF NOT EXISTS promedio_ingreso    numeric(5,2),
  ADD COLUMN IF NOT EXISTS promedio_ingreso_en timestamptz;

COMMENT ON COLUMN public.estudiante.promedio_ingreso IS
  'Índice del liceo al entrar a la Academia de Liderazgo. Se fija una sola vez (trg_estudiante_promedio_ingreso); el actual o final es promedio_secundaria.';

CREATE OR REPLACE FUNCTION public.fijar_promedio_ingreso() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.estado = 'academia_liderazgo' AND NEW.promedio_ingreso IS NULL AND NEW.promedio_secundaria IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM NEW.estado) THEN
    NEW.promedio_ingreso := NEW.promedio_secundaria;
    NEW.promedio_ingreso_en := now();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_estudiante_promedio_ingreso ON public.estudiante;
CREATE TRIGGER trg_estudiante_promedio_ingreso
  BEFORE INSERT OR UPDATE OF estado ON public.estudiante
  FOR EACH ROW EXECUTE FUNCTION public.fijar_promedio_ingreso();

ALTER TABLE public.correo_cola ADD COLUMN IF NOT EXISTS copia text[];

ALTER TABLE public.correo_patrocinador
  ADD COLUMN IF NOT EXISTS modo_envio text NOT NULL DEFAULT 'directo' CHECK (modo_envio IN ('directo', 'copia')),
  ADD COLUMN IF NOT EXISTS fotos jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(fotos) = 'array');
