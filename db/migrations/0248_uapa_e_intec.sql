-- 0248 · Dos universidades más del programa: UAPA e INTEC (decisión del usuario, 27 dic 2026). Solo son filas.
-- Leídas en sus reglamentos oficiales: INTEC, Reglamento Académico 2025 (LB-4); UAPA, Reglamento Académico de Pregrado y
-- Grado 2022 y Reglamento de Registro 2024. Quedan SIN confirmar: ninguno de los dos dice cómo pesa una materia repetida.
INSERT INTO universidad (siglas, nombre, regimen, puntos_por_letra, letra_minima_aprobar, retirada_cuenta_en_divisor,
                         redondeo_indice, decimales_indice, repetidas_indice, indice_maximo, indice_minimo_periodo,
                         indice_minimo_acumulado, nota_aprobatoria, nota_retirada_maxima, reglas_confirmadas,
                         reglamento_resumen, requisitos_graduacion)
VALUES
  ('INTEC', 'Instituto Tecnológico de Santo Domingo', 'trimestre',
   '{"A+": 4, "A": 3.75, "B+": 3.5, "B": 3, "C+": 2.5, "C": 2, "D": 1, "F": 0}'::jsonb, 'C', false,
   'redondear', 2, 'ultima', 4, 2, 2.5, 70, 30, false,
   E'INTEC · Reglamento Académico 2025. Cuatro trimestres al año.\nA+ 95-100 = 4.00; A 90-94 = 3.75; B+ 85-89 = 3.50; B 80-84 = 3.00; C+ 75-79 = 2.50; C 70-74 = 2.00; D 60-69 = 1.00 (reprobada); F, 0. Se aprueba con 70.\nLas retiradas (R) no cuentan. El índice se da con dos decimales, redondeado.\nCondición normal: 2.00 o más en el trimestre y 2.50 o más acumulado.\nReprobar una materia por tercera vez o llegar a la cuarta prueba académica lleva a la separación.\nCréditos: los del trimestre más cargado del pénsum; hasta 5 más con índice de 3.00 o más.\nPor confirmar: cómo pesa una materia repetida.',
   'Aprobar el pénsum completo con índice acumulado de 2.00 o más.'),
  ('UAPA', 'Universidad Abierta Para Adultos', 'trimestre',
   '{"A": 4, "B": 3, "C": 2, "D": 1, "F": 0}'::jsonb, 'C', false,
   'redondear', 2, 'ultima', 100, 69, 69, 70, 10, false,
   E'UAPA · Reglamento Académico de Pregrado y Grado 2022 y Reglamento de Registro 2024. Cuatro trimestres al año.\nCalifica de 0 a 100, sin letras. Se aprueba con 70. El índice es el promedio de las notas según sus créditos, sobre 100.\nLas retiradas (R) no cuentan.\nCondición normal: 69 o más en el trimestre y acumulado.\nTres pruebas académicas seguidas: un período fuera; la cuarta, cinco años.\nCréditos: según el pénsum.\nPor confirmar: cómo pesa una materia repetida, con cuántos decimales se da el índice y cómo se redondea.',
   'Aprobar el pénsum completo con índice acumulado de 70 o más.')
ON CONFLICT (siglas) DO NOTHING;
