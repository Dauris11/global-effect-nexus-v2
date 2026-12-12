-- ================================================================
-- PORTAL GLOBALEFFECT — 0199 · Enlace de la clase en línea
-- ================================================================
-- Las clases (Global Effect 360 y materias de la carrera) pueden darse por Meet,
-- Zoom, Teams u otra plataforma: el docente pega el enlace fijo de su clase y los
-- estudiantes entran desde el portal, que lo abre en una ventana suya. Ya no hay
-- salas propias (Jitsi). Solo https: lo exige el CHECK además de la acción, para
-- que nada que no sea un enlace web termine en un href.
-- ================================================================

ALTER TABLE public.materia_360 ADD COLUMN IF NOT EXISTS enlace_virtual TEXT;
ALTER TABLE public.materia     ADD COLUMN IF NOT EXISTS enlace_virtual TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'materia_360_enlace_virtual_https') THEN
    ALTER TABLE public.materia_360 ADD CONSTRAINT materia_360_enlace_virtual_https
      CHECK (enlace_virtual IS NULL OR (enlace_virtual LIKE 'https://%' AND length(enlace_virtual) <= 500));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'materia_enlace_virtual_https') THEN
    ALTER TABLE public.materia ADD CONSTRAINT materia_enlace_virtual_https
      CHECK (enlace_virtual IS NULL OR (enlace_virtual LIKE 'https://%' AND length(enlace_virtual) <= 500));
  END IF;
END $$;
