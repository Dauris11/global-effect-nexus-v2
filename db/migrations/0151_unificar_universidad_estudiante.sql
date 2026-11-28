-- Migración 0147: Unificar fuente de verdad de universidad, carrera y recinto en estudiante.
--
-- El catálogo (`universidad_id`, `carrera_id`, `pensum_id`) es la fuente canónica.
-- Las columnas textuales `universidad` y `donde_estudia` se sincronizan automáticamente con
-- `universidad.siglas` y `universidad.nombre` para evitar inconsistencias históricas como el caso
-- de Ashley Cabrera (UCATECI vs UASD).

-- 1. Sincronizar registros existentes con el catálogo
UPDATE public.estudiante e
   SET universidad   = u.siglas,
       donde_estudia = u.nombre
  FROM public.universidad u
 WHERE e.universidad_id = u.id
   AND (e.universidad IS DISTINCT FROM u.siglas OR e.donde_estudia IS DISTINCT FROM u.nombre);

-- 2. Función y disparador para mantener sincronizadas las columnas textuales
CREATE OR REPLACE FUNCTION public.fn_sincronizar_universidad_estudiante()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.universidad_id IS NOT NULL THEN
    SELECT u.siglas, u.nombre
      INTO NEW.universidad, NEW.donde_estudia
      FROM public.universidad u
     WHERE u.id = NEW.universidad_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sincronizar_universidad_estudiante ON public.estudiante;

CREATE TRIGGER trg_sincronizar_universidad_estudiante
BEFORE INSERT OR UPDATE OF universidad_id ON public.estudiante
FOR EACH ROW
EXECUTE FUNCTION public.fn_sincronizar_universidad_estudiante();
