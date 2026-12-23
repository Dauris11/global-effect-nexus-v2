-- 0230 · La 0229 dejaba pasar un archivo sin tipo: `NULL IN (…)` es nulo y un CHECK nulo se da por bueno.
ALTER TABLE landing_slide DROP CONSTRAINT IF EXISTS landing_slide_medio_check;
ALTER TABLE landing_slide ADD CONSTRAINT landing_slide_medio_check CHECK (
  (medio_ruta IS NULL) = (medio_tipo IS NULL)
  AND (medio_tipo IS NULL OR medio_tipo IN ('imagen', 'video'))
  AND (mostrar_texto OR medio_ruta IS NOT NULL)
);
