-- `nombreDistinguible` y `nombreComparable` (src/server/estudiantes/homonimos.ts) comparan cada estudiante con todos los
-- demás. Sin este índice el trabajo crece con el cuadrado de la lista: con 5,000 inventados, 200 filas tardaban 3.1 s y con
-- él 3 ms. La expresión tiene que ser idéntica a la del código o Postgres no lo usa.
CREATE INDEX IF NOT EXISTS idx_estudiante_nombre_comparable
  ON public.estudiante (lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')));

ANALYZE public.estudiante;
