-- ================================================================
-- PORTAL GLOBALEFFECT — 0200 · El reglamento de cada universidad, editable
-- ================================================================
-- Las reglas del índice ya vivían en la ficha de cada universidad (0096, 0191).
-- Lo que seguía fijo: el tope de créditos por período, como cuatro parámetros con
-- el nombre de cada universidad (una nueva, como PUCMM, caía al general), y el
-- reglamento mismo no tenía dónde guardarse. Ahora todo eso es de la universidad
-- y lo edita quien tiene `catalogo.escribir`, porque los reglamentos cambian:
--   · creditos_maximos_periodo: tope de matrícula por período (vacío = el general,
--     `becas.creditos_maximos_cuatrimestre`).
--   · requisitos_graduacion y reglamento_resumen: texto que ve el personal y que
--     Elly usa para contestar; reglamento_actualizado: desde cuándo rige.
--   · el PDF oficial va en `archivo_academico` (tipo `reglamento_pdf`).
-- ================================================================

ALTER TABLE public.universidad
  ADD COLUMN IF NOT EXISTS creditos_maximos_periodo SMALLINT
    CHECK (creditos_maximos_periodo IS NULL OR creditos_maximos_periodo BETWEEN 1 AND 60),
  ADD COLUMN IF NOT EXISTS requisitos_graduacion TEXT
    CHECK (requisitos_graduacion IS NULL OR length(requisitos_graduacion) <= 4000),
  ADD COLUMN IF NOT EXISTS reglamento_resumen TEXT
    CHECK (reglamento_resumen IS NULL OR length(reglamento_resumen) <= 8000),
  ADD COLUMN IF NOT EXISTS reglamento_actualizado DATE;

-- Los topes que ya regían pasan a su universidad: el valor guardado en Parámetros
-- si alguien lo cambió, si no el de fábrica.
UPDATE public.universidad u
   SET creditos_maximos_periodo = COALESCE(
         (SELECT NULLIF(p.valor, '')::numeric::smallint
            FROM public.parametro_institucional p
           WHERE p.clave = 'becas.creditos_maximos_' || lower(u.siglas)),
         CASE u.siglas WHEN 'UCATECI' THEN 24 WHEN 'UNPHU' THEN 22 WHEN 'UASD' THEN 20 WHEN 'UTESA' THEN 24 END)
 WHERE u.creditos_maximos_periodo IS NULL;

DELETE FROM public.parametro_institucional
 WHERE clave IN ('becas.creditos_maximos_ucateci', 'becas.creditos_maximos_unphu',
                 'becas.creditos_maximos_uasd', 'becas.creditos_maximos_utesa');

-- El PDF del reglamento: un archivo académico más, de una universidad.
ALTER TABLE public.archivo_academico
  ADD COLUMN IF NOT EXISTS universidad_id UUID REFERENCES public.universidad(id) ON DELETE CASCADE;

ALTER TABLE public.archivo_academico DROP CONSTRAINT IF EXISTS archivo_academico_tipo_check;
ALTER TABLE public.archivo_academico ADD CONSTRAINT archivo_academico_tipo_check
  CHECK (tipo IN ('gradua', 'record_notas', 'pensum_pdf', 'reglamento_pdf'));

ALTER TABLE public.archivo_academico DROP CONSTRAINT IF EXISTS archivo_academico_check;
ALTER TABLE public.archivo_academico ADD CONSTRAINT archivo_academico_check CHECK (
     (estudiante_id IS NOT NULL AND pensum_id IS NULL AND universidad_id IS NULL AND tipo IN ('gradua', 'record_notas'))
  OR (pensum_id IS NOT NULL AND estudiante_id IS NULL AND universidad_id IS NULL AND tipo = 'pensum_pdf')
  OR (universidad_id IS NOT NULL AND estudiante_id IS NULL AND pensum_id IS NULL AND tipo = 'reglamento_pdf')
);

CREATE INDEX IF NOT EXISTS ix_archivo_academico_universidad
  ON public.archivo_academico (universidad_id) WHERE universidad_id IS NOT NULL;
