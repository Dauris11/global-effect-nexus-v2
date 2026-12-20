-- Reglas del índice de PUCMM y UNPHU leídas de sus reglamentos oficiales (20 dic 2026), cargadas como PROPUESTA:
-- `reglas_confirmadas` sigue en falso y la alerta de Inicio sigue hasta que alguien de la Fundación las revise.
-- Solo toca universidades sin confirmar, para no pisar lo que una persona ya validó. UTESA no publica cómo calcula
-- su índice: solo se anota eso en el resumen.

UPDATE universidad SET
  puntos_por_letra = '{"A":4,"B":3,"C":2,"D":1,"F":0,"FN":0}'::jsonb,
  letra_minima_aprobar = 'D',
  retirada_cuenta_en_divisor = false,
  redondeo_indice = 'redondear',
  indice_maximo = 4,
  indice_minimo_periodo = 2.0,
  indice_minimo_acumulado = 2.0,
  reglamento_resumen = 'PROPUESTA sin confirmar. PUCMM · Reglamento Académico de Grado (2018, con modificaciones del Consejo Académico de 2023 y 3 abr 2025). Art. 20: A=4 (90-100), B=3 (80-89), C=2 (70-79), D=1 (60-69, «Suficiente»), F=0 (59 o menos), FN=0 (inasistencia). Art. 26: promedio ponderado por créditos, redondeado a un decimal (si el segundo es 5 o más, sube una décima); en el acumulado una materia repetida cuenta una vez, con la última calificación y sus créditos de entonces; I, E, R, S, IT, ET y convalidadas no entran. Art. 31: condición normal con índice ≥ 2.0 en uno de los dos últimos cuatrimestres y acumulado ≥ 2.0. Honores (art. 37): Cum Laude 3.2-3.4, Magna 3.5-3.7, Summa 3.8-4.0. Fuente: pucmm.edu.do/wp-content/uploads/2026/07/reglamento-academico-grado.pdf'
WHERE siglas = 'PUCMM' AND NOT reglas_confirmadas;

UPDATE universidad SET
  puntos_por_letra = '{"A":4,"B":3,"C":2,"D":1,"F":0,"FI":0}'::jsonb,
  letra_minima_aprobar = 'C',
  retirada_cuenta_en_divisor = false,
  redondeo_indice = 'truncar',
  indice_maximo = 4,
  indice_minimo_periodo = 2.5,
  indice_minimo_acumulado = 2.0,
  reglamento_resumen = 'PROPUESTA sin confirmar. UNPHU · Reglamento del sistema de evaluación y progreso académico para técnico superior y grado (VCAC-200-REG-005, versión 2). Art. 17: A=4 (90-100), B=3 (80-89), C=2 (70-79), D=1 (60-69, reprobada), F=0, FI=0; se aprueba con 70 (C). Cap. X: puntos × créditos entre créditos cursados, «el valor de la décima no se altera» (se trunca); R no entra; D y F no se sustituyen al repetir y siempre cuentan; nivelación permitida con índice ≤ 2.10 en materias con C. Condición normal: índice del período ≥ 2.50 o acumulado ≥ 2.00; por debajo, prueba académica 1 y 2. Trabajo de grado y solicitud de grado: acumulado ≥ 2.00 (art. 35). Créditos por período: los que permita cada plan (art. 11). Fuente: unphu.edu.do/wp-content/uploads/2026/04/VCAC-200-REG-005-…pdf'
WHERE siglas = 'UNPHU' AND NOT reglas_confirmadas;

UPDATE universidad SET
  reglamento_resumen = 'Sin fuente pública (20 dic 2026): utesa.edu solo publica el Reglamento de Profesores y el de Bienestar Estudiantil, que no explican cómo se calcula el índice (solo piden 3.0 para cargos estudiantiles y becas deportivas). Las reglas actuales son de fábrica: pedir el reglamento académico a la universidad o subirlo con «Que Elly AI lea el reglamento».'
WHERE siglas = 'UTESA' AND NOT reglas_confirmadas AND reglamento_resumen IS NULL;
