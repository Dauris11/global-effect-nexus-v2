-- PORTAL GLOBALEFFECT — 0159 · Portada de clases y módulos
--
-- Permite a docentes y coordinación subir una imagen de portada para sus
-- módulos de Global Effect 360 (`materia_360`) y materias (`materia`),
-- mostrándola tanto en `/portal/profesor/clases` como en `/portal/estudiante/clases`.

ALTER TABLE public.materia_360
  ADD COLUMN IF NOT EXISTS portada_url TEXT;

ALTER TABLE public.materia
  ADD COLUMN IF NOT EXISTS portada_url TEXT;
