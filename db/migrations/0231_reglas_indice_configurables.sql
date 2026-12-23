-- 0231 · Cada universidad calcula el índice con SUS reglas y todas se editan en su ficha (decisión del usuario, 23 dic
-- 2026). Estaban fijos en el código los decimales, qué pasa con una repetida y las notas de corte de la escala 0–100.
-- Además: la portada pública deja de ser cosa de Contabilidad, y el sobrante de caja chica va a la 4.3.3.

ALTER TABLE universidad
  ADD COLUMN IF NOT EXISTS decimales_indice smallint NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS repetidas_indice text NOT NULL DEFAULT 'ultima',
  ADD COLUMN IF NOT EXISTS nota_aprobatoria smallint NOT NULL DEFAULT 70,
  ADD COLUMN IF NOT EXISTS nota_retirada_maxima smallint NOT NULL DEFAULT 30;

ALTER TABLE universidad DROP CONSTRAINT IF EXISTS universidad_decimales_indice_check;
ALTER TABLE universidad ADD CONSTRAINT universidad_decimales_indice_check CHECK (decimales_indice IN (1, 2));
ALTER TABLE universidad DROP CONSTRAINT IF EXISTS universidad_repetidas_indice_check;
ALTER TABLE universidad ADD CONSTRAINT universidad_repetidas_indice_check CHECK (repetidas_indice IN ('ultima', 'todas'));
-- Desde 10: por encima de ese valor el sistema reconoce que un índice está en la escala de 0 a 100.
ALTER TABLE universidad DROP CONSTRAINT IF EXISTS universidad_notas_corte_check;
ALTER TABLE universidad ADD CONSTRAINT universidad_notas_corte_check
  CHECK (nota_retirada_maxima >= 10 AND nota_aprobatoria > nota_retirada_maxima AND nota_aprobatoria <= 100);

-- UASD, Res. 2003-084, Art. 11: una décima (hasta aquí lo decidía el código al ver notas numéricas).
UPDATE universidad SET decimales_indice = 1 WHERE siglas = 'UASD';
-- UNPHU, Cap. X: la D y la F no se sustituyen al repetir y siempre cuentan. Sigue «por confirmar».
UPDATE universidad SET repetidas_indice = 'todas' WHERE siglas = 'UNPHU' AND NOT reglas_confirmadas;

-- Misma regla que `calcularIndice` en src/lib/indice-academico.ts: si cambia una, cambia la otra.
CREATE OR REPLACE FUNCTION public.indice_estudiante(p_estudiante UUID) RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
  WITH u AS (
    SELECT un.puntos_por_letra AS pp, un.retirada_cuenta_en_divisor AS rd, un.redondeo_indice AS rr,
           un.repetidas_indice AS rep, un.nota_retirada_maxima AS nr, power(10::numeric, un.decimales_indice) AS f
      FROM estudiante e JOIN universidad un ON un.id = e.universidad_id
     WHERE e.id = p_estudiante
  ), leidas AS (
    SELECT upper(rm.codigo) AS codigo_norm, rm.creditos, upper(btrim(rm.letra)) AS letra,
           CASE WHEN btrim(rm.letra) ~ '^\d{1,3}([.,]\d{1,2})?$' THEN replace(btrim(rm.letra), ',', '.')::numeric END AS nota,
           rm.anio, rm.ronda, rm.updated_at
      FROM resultado_materia rm
     WHERE rm.estudiante_id = p_estudiante
  ), intentos AS (
    SELECT l.creditos, l.letra, l.nota,
           row_number() OVER (PARTITION BY l.codigo_norm ORDER BY l.anio DESC, l.ronda DESC, l.updated_at DESC) AS n
      FROM leidas l CROSS JOIN u
     WHERE u.pp ? l.letra OR (u.rd AND l.letra = 'R') OR (l.nota > u.nr AND l.nota <= 100)
  ), calc AS (
    SELECT sum(coalesce(i.nota, CASE WHEN i.letra = 'R' THEN 0 ELSE (u.pp ->> i.letra)::numeric END, 0) * i.creditos) AS pts,
           sum(i.creditos) AS divisor, max(u.f) AS f, max(u.rr) AS rr
      FROM intentos i CROSS JOIN u
     WHERE i.n = 1 OR u.rep = 'todas'
  )
  SELECT CASE WHEN divisor > 0
              THEN CASE WHEN rr = 'truncar' THEN floor(pts * f / divisor + 0.000000001) / f
                        ELSE round((pts * f) / divisor) / f END
         END
    FROM calc
$$;

DELETE FROM rol_permiso rp USING rol r, permiso p
 WHERE rp.rol_id = r.id AND rp.permiso_id = p.id AND r.nombre = 'contabilidad' AND p.codigo = 'landing.administrar';

-- La cuenta ya estaba puesta en la base compartida; esto la deja también en una base nueva, sin pisar otra elegida.
INSERT INTO contabilidad.codigo_transaccion (codigo, naturaleza, cuenta_id)
SELECT 'CAJ_ARQUEO_SOBRANTE', 'credito', c.id
  FROM contabilidad.cuenta_contable c
 WHERE c.codigo = '4.3.3' AND c.admite_movimiento AND c.activa
ON CONFLICT (codigo) DO NOTHING;
