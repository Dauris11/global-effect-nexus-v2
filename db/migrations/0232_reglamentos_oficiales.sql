-- 0232 · Reglas del índice leídas en el reglamento oficial de cada universidad (decisión del usuario, 23 dic 2026: «cada
-- universidad tiene su reglamento académico»). Fuentes: UTESA, 10.ª edición, Res. 03/2026; UNPHU, VCAC-200-REG-005 v2;
-- UCATECI, dic. 2025. La UASD ya estaba cargada de la Res. 2003-084 y no cambia.

-- Tercera forma de contar una repetida, la de la UNPHU (Art. 32): cada reprobada pesa y, de las aprobadas, solo la mejor.
ALTER TABLE universidad DROP CONSTRAINT IF EXISTS universidad_repetidas_indice_check;
ALTER TABLE universidad ADD CONSTRAINT universidad_repetidas_indice_check CHECK (repetidas_indice IN ('ultima', 'todas', 'mejor_aprobada'));

-- Misma regla que `intentosDelIndice` y `calcularIndice` en src/lib/indice-academico.ts: si cambia una, cambia la otra.
CREATE OR REPLACE FUNCTION public.indice_estudiante(p_estudiante UUID) RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
  WITH u AS (
    SELECT un.puntos_por_letra AS pp, un.retirada_cuenta_en_divisor AS rd, un.redondeo_indice AS rr,
           un.repetidas_indice AS rep, un.nota_retirada_maxima AS nr, power(10::numeric, un.decimales_indice) AS f,
           un.nota_aprobatoria AS na, (un.puntos_por_letra ->> un.letra_minima_aprobar)::numeric AS pmin
      FROM estudiante e JOIN universidad un ON un.id = e.universidad_id
     WHERE e.id = p_estudiante
  ), leidas AS (
    SELECT upper(rm.codigo) AS codigo_norm, rm.creditos, upper(btrim(rm.letra)) AS letra,
           CASE WHEN btrim(rm.letra) ~ '^\d{1,3}([.,]\d{1,2})?$' THEN replace(btrim(rm.letra), ',', '.')::numeric END AS nota,
           rm.anio, rm.ronda, rm.updated_at
      FROM resultado_materia rm
     WHERE rm.estudiante_id = p_estudiante
  ), valoradas AS (
    SELECT l.*, coalesce(l.nota, CASE WHEN l.letra = 'R' THEN 0 ELSE (u.pp ->> l.letra)::numeric END, 0) AS valor,
           coalesce(l.nota >= u.na, l.letra <> 'R' AND (u.pp ->> l.letra)::numeric >= u.pmin, false) AS aprobada
      FROM leidas l CROSS JOIN u
     WHERE u.pp ? l.letra OR (u.rd AND l.letra = 'R') OR (l.nota > u.nr AND l.nota <= 100)
  ), intentos AS (
    SELECT v.creditos, v.valor, v.aprobada,
           row_number() OVER (PARTITION BY v.codigo_norm ORDER BY v.anio DESC, v.ronda DESC, v.updated_at DESC) AS n,
           row_number() OVER (PARTITION BY v.codigo_norm, v.aprobada
                              ORDER BY v.valor DESC, v.anio DESC, v.ronda DESC, v.updated_at DESC) AS mejor
      FROM valoradas v
  ), calc AS (
    SELECT sum(i.valor * i.creditos) AS pts, sum(i.creditos) AS divisor, max(u.f) AS f, max(u.rr) AS rr
      FROM intentos i CROSS JOIN u
     WHERE CASE u.rep WHEN 'todas' THEN true
                      WHEN 'mejor_aprobada' THEN NOT i.aprobada OR i.mejor = 1
                      ELSE i.n = 1 END
  )
  SELECT CASE WHEN divisor > 0
              THEN CASE WHEN rr = 'truncar' THEN floor(pts * f / divisor + 0.000000001) / f
                        ELSE round((pts * f) / divisor) / f END
         END
    FROM calc
$$;

UPDATE universidad
   SET puntos_por_letra = '{"A":4,"B":3,"C":2,"D":1,"F":0}', letra_minima_aprobar = 'C', nota_aprobatoria = 70,
       retirada_cuenta_en_divisor = false, redondeo_indice = 'redondear', decimales_indice = 1, repetidas_indice = 'ultima',
       indice_maximo = 4, indice_minimo_periodo = 2.0, indice_minimo_acumulado = 2.0, reglas_confirmadas = true,
       requisitos_graduacion = coalesce(requisitos_graduacion,
         'Índice acumulado de 2.0 o más, aprobar todas las asignaturas del pénsum, tres seminarios o rutas de aprendizaje y participar en la investidura (Art. 93).'),
       reglamento_resumen = 'UTESA · Reglamento Académico, 10.ª edición, Resolución 03/2026.
Art. 81: se aprueba con 70. Art. 82: A=4 (90-100), B=3 (80-89), C=2 (70-79), D=1 (60-69, reprobada), F=0 (menos de 60); R es retirada y EN, examen de nivel.
Arts. 83 y 84: puntos por créditos entre créditos. No entran las convalidadas, las retiradas ni el examen de nivel. Se calcula hasta la segunda cifra y se reporta una: si la segunda es 5 o más, sube una décima. Las reprobadas cuentan hasta que se aprueban.
Arts. 85 y 86: condición normal con índice del cuatrimestre y acumulado de 2.0 o más. Arts. 89 a 91: con menos de 2.0 en dos cuatrimestres seguidos, observación; en tres, prueba académica; en cuatro, separación de la carrera.
Medicina pide 2.5 acumulado para pasar de Premédica a Ciencias Básicas (Art. 84, párrafo 4).
Créditos: el máximo es el del cuatrimestre más cargado del pénsum de cada carrera, sin una cifra única.
Honores: Cum Laude 3.2-3.4, Magna 3.5-3.7, Summa 3.8-4.0.
Fuente: https://www.utesa.edu/home/acerca_de/descargables/reglamento-academico.pdf'
 WHERE siglas = 'UTESA' AND NOT reglas_confirmadas;

UPDATE universidad
   SET repetidas_indice = 'mejor_aprobada', letra_minima_aprobar = 'C', retirada_cuenta_en_divisor = false,
       redondeo_indice = 'truncar', decimales_indice = 2, indice_maximo = 4, indice_minimo_periodo = 2.5,
       indice_minimo_acumulado = 2.0, reglas_confirmadas = true,
       requisitos_graduacion = coalesce(requisitos_graduacion,
         'Terminar el plan de estudios con índice acumulado de 2.00 o más, Trabajo de Grado o su equivalente y, si entró por transferencia, haber aprobado en la UNPHU el 51 % de los créditos (Art. 59).'),
       reglamento_resumen = 'UNPHU · Reglamento del sistema de evaluación y progreso académico para técnico superior y grado (VCAC-200-REG-005, versión 2).
Art. 17: A=4 (90-100), B=3 (80-89), C=2 (70-79), D=1 (60-69, reprobada), F=0 y FI=0 (reprobada por inasistencia); se aprueba con C.
Art. 31: puntos por créditos entre créditos; el resultado no se redondea. Se guarda con dos decimales, como la escala de honores.
Art. 32: las D, F y FI cuentan siempre, aunque la materia se apruebe después; si se repite una aprobada, cuenta una vez con la nota más alta. La R no cuenta.
Arts. 32 y 38: condición normal con índice del período de 2.50 o más o acumulado de 2.00 o más. Art. 35: 2.00 acumulado para el trabajo de grado.
Art. 34: una materia aprobada con C se puede repetir para subir el índice si el acumulado es de 2.10 o menos.
Créditos: los que permite cada plan; en etapa probatoria, hasta 15.
Honores: Cum Laude 3.50-3.69, Magna 3.70-3.89, Summa 3.90-4.00.
Fuente: https://unphu.edu.do/wp-content/uploads/2026/04/VCAC-200-REG-005-Reglamento-del-sistema-de-evaluacion-y-progreso-academico-para-tecnico-superior-y-grado-FF18082025-1_compressed-1.pdf'
 WHERE siglas = 'UNPHU' AND NOT reglas_confirmadas;

-- UCATECI ya estaba confirmada: solo se llena lo que seguía vacío.
UPDATE universidad
   SET indice_minimo_periodo = coalesce(indice_minimo_periodo, 2.0),
       indice_minimo_acumulado = coalesce(indice_minimo_acumulado, 2.0),
       requisitos_graduacion = coalesce(requisitos_graduacion,
         'Aprobar todo el pénsum, índice general de 2.00 o más (2.80 en Medicina), estar al día con los compromisos administrativos y solicitar la graduación en Registro (Art. 53).'),
       reglamento_resumen = coalesce(reglamento_resumen,
'UCATECI · Reglamento Académico de Grado, diciembre de 2025.
Art. 37: puntos por créditos entre créditos, con dos decimales; si la tercera cifra es 5 o más, sube una centésima. De una materia repetida cuenta la última calificación.
Art. 35: se aprueba con A, B, C o P.
Art. 47: condición normal con índice del período y general de 2.00 o más; en Medicina, 2.80. El sistema avisa con 2.00 para todas las carreras: a un estudiante de Medicina hay que revisarlo con 2.80.
Arts. 46 y 48: por debajo queda a prueba académica, con un máximo de 12 créditos o tres asignaturas; el primer cuatrimestre y los períodos de una sola asignatura no cuentan. Art. 49: tres períodos seguidos a prueba, o reprobar tres veces la misma materia, separan de la carrera.
Créditos: hasta los del período más cargado del pénsum; un crédito extra pide índice de 3.50 o más.
Honores: Cum Laude 3.50-3.70, Magna 3.71-3.84, Summa 3.85-4.00.
Fuente: https://www.ucateci.edu.do/images/Documentos%20institucionales/Reglamento%20UCATECI%20Diciembre%202025.pdf')
 WHERE siglas = 'UCATECI';
