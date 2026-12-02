-- ================================================================
-- PORTAL GLOBALEFFECT — 0162 · Reglas UCATECI 2025 e índice académico
-- ================================================================
-- Según el Reglamento Académico de Grado de UCATECI (diciembre 2025):
--   · Art. 34.1 y 35.1: acreditan puntuación A(4), B(3), C(2), D(1 Reprobado),
--     F(0 Reprobado) y FI(0 Reprobado por inasistencia). Se aprueba con A, B,
--     C o P (la letra mínima para aprobar es C, nunca D).
--   · Art. 34.2: I, IT, R, P y NP no acreditan puntuación; por tanto no pesan
--     ni en el numerador ni en el divisor del índice.
--   · Art. 37.2 y 37.3: el índice general toma la última calificación de cada
--     asignatura, sustituyendo reprobadas anteriores al volver a cursarse.
--   · Art. 37.5: 2 decimales con redondeo estándar (>= 5 sube una centésima).
-- ================================================================

UPDATE universidad
   SET puntos_por_letra = '{"A": 4, "B": 3, "C": 2, "D": 1, "F": 0, "FI": 0}'::jsonb,
       letra_minima_aprobar = 'C',
       retirada_cuenta_en_divisor = false,
       redondeo_indice = 'redondear',
       indice_maximo = 4.00,
       reglas_confirmadas = true
 WHERE siglas = 'UCATECI';

-- Índice académico con sustitución de reprobadas por su calificación vigente
-- (último intento con calificación acreditable, o retirada si la institución
-- la incluye en el divisor). Excluye automáticamente I, IT, P y NP porque no
-- acreditan puntuación.
CREATE OR REPLACE FUNCTION indice_estudiante(p_estudiante UUID) RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
  WITH u AS (
    SELECT un.puntos_por_letra AS pp, un.retirada_cuenta_en_divisor AS rd, un.redondeo_indice AS rr
      FROM estudiante e JOIN universidad un ON un.id = e.universidad_id
     WHERE e.id = p_estudiante
  ), calif AS (
    SELECT upper(rm.codigo) AS codigo_norm,
           rm.creditos,
           upper(rm.letra) AS letra,
           rm.anio,
           rm.ronda,
           rm.updated_at
      FROM resultado_materia rm CROSS JOIN u
     WHERE rm.estudiante_id = p_estudiante
       AND (u.pp ? upper(rm.letra) OR (u.rd AND upper(rm.letra) = 'R'))
  ), ult AS (
    SELECT DISTINCT ON (codigo_norm) codigo_norm, creditos, letra
      FROM calif
     ORDER BY codigo_norm, anio DESC, ronda DESC, updated_at DESC
  ), calc AS (
    SELECT sum(CASE WHEN ult.letra = 'R' THEN 0
                    ELSE coalesce((u.pp ->> ult.letra)::numeric, 0) * ult.creditos END) AS pts,
           sum(CASE WHEN ult.letra = 'R' THEN (CASE WHEN u.rd THEN ult.creditos ELSE 0 END)
                    WHEN u.pp ? ult.letra THEN ult.creditos
                    ELSE 0 END) AS divisor,
           max(u.rr) AS rr
      FROM ult CROSS JOIN u
  )
  SELECT CASE WHEN divisor > 0
              THEN CASE WHEN rr = 'truncar' THEN floor(pts * 100 / divisor + 0.000000001) / 100
                        ELSE round((pts * 100) / divisor) / 100 END
         END
    FROM calc
$$;
