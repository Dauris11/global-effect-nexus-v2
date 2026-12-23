-- Índice acumulado con notas de 0 a 100 (UASD, Res. 2003-084). La 0202 cargó el reglamento y el código ya leía esas
-- notas, pero `indice_estudiante` solo contaba letras: el acumulado de un estudiante de la UASD salía vacío.
--   · Una nota de 30 o menos es retirada y no pesa (Arts. 12 y 39).
--   · El índice numérico va a UN decimal (Art. 11); el de letras sigue a dos.
-- Misma regla que `calcularIndice` en src/lib/indice-academico.ts: si cambia una, cambia la otra.

CREATE OR REPLACE FUNCTION public.indice_estudiante(p_estudiante UUID) RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
  WITH u AS (
    SELECT un.puntos_por_letra AS pp, un.retirada_cuenta_en_divisor AS rd, un.redondeo_indice AS rr
      FROM estudiante e JOIN universidad un ON un.id = e.universidad_id
     WHERE e.id = p_estudiante
  ), leidas AS (
    SELECT upper(rm.codigo) AS codigo_norm, rm.creditos, upper(btrim(rm.letra)) AS letra,
           CASE WHEN btrim(rm.letra) ~ '^\d{1,3}([.,]\d{1,2})?$' THEN replace(btrim(rm.letra), ',', '.')::numeric END AS nota,
           rm.anio, rm.ronda, rm.updated_at
      FROM resultado_materia rm
     WHERE rm.estudiante_id = p_estudiante
  ), ult AS (
    SELECT DISTINCT ON (l.codigo_norm) l.codigo_norm, l.creditos, l.letra, l.nota
      FROM leidas l CROSS JOIN u
     WHERE u.pp ? l.letra OR (u.rd AND l.letra = 'R') OR (l.nota > 30 AND l.nota <= 100)
     ORDER BY l.codigo_norm, l.anio DESC, l.ronda DESC, l.updated_at DESC
  ), calc AS (
    SELECT sum(coalesce(ult.nota, CASE WHEN ult.letra = 'R' THEN 0 ELSE (u.pp ->> ult.letra)::numeric END, 0) * ult.creditos) AS pts,
           sum(ult.creditos) AS divisor,
           CASE WHEN bool_or(ult.nota IS NOT NULL) THEN 10 ELSE 100 END AS f,
           max(u.rr) AS rr
      FROM ult CROSS JOIN u
  )
  SELECT CASE WHEN divisor > 0
              THEN CASE WHEN rr = 'truncar' THEN floor(pts * f / divisor + 0.000000001) / f
                        ELSE round((pts * f) / divisor) / f END
         END
    FROM calc
$$;
