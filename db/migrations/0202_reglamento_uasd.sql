-- ================================================================
-- PORTAL GLOBALEFFECT — 0202 · Reglamento de la UASD (Res. 2003-084)
-- ================================================================
-- Fuente: «Reglamento de Rendimiento Académico Estudiantil», Consejo Universitario
-- de la UASD, Resolución 2003-084 del 31 de mayo de 2003 (PDF entregado por el
-- usuario el 13 dic 2026). Lo que cambia y por qué:
--   · La UASD va por SEMESTRES y mide el índice de 0 a 100 (Art. 11, 18–22), no de
--     0 a 4. Las columnas del índice eran NUMERIC(3,2) (máx. 9,99): se amplían a
--     NUMERIC(5,2). Una nota numérica («85») la reconoce el motor del índice
--     (`notaNumerica` en src/lib/indice-academico.ts).
--   · Condición normal con índice semestral ≥ 70 (Art. 18) y prueba académica con
--     acumulado < 60 (Art. 20): son los umbrales de alerta del sistema.
--   · Calificación de 30 o menos = retirada, no se computa (Arts. 12 y 39).
--   · Tope de créditos: 20 (tanda matutina, quien no trabaja, Art. 6); el resto de
--     la tabla por tanda queda en el resumen que lee Elly.
--   · Carreras que se imparten de forma regular en el Centro UASD La Vega (lista
--     del usuario, 13 dic 2026). La apertura varía por semestre.
-- ================================================================

ALTER TABLE public.universidad
  ALTER COLUMN indice_maximo           TYPE NUMERIC(5,2),
  ALTER COLUMN indice_minimo_periodo   TYPE NUMERIC(5,2),
  ALTER COLUMN indice_minimo_acumulado TYPE NUMERIC(5,2);

UPDATE public.universidad
   SET regimen                    = 'semestre',
       indice_maximo              = 100,
       indice_minimo_periodo      = 70,
       indice_minimo_acumulado    = 60,
       creditos_maximos_periodo   = 20,
       retirada_cuenta_en_divisor = false,
       redondeo_indice            = 'redondear',
       reglas_confirmadas         = true,
       reglamento_actualizado     = DATE '2003-05-31',
       requisitos_graduacion      =
'Aprobar todas las asignaturas del pénsum de la carrera, incluido el Ciclo Básico (30 créditos: Física, Matemática, Lengua Española I y II, Historia Social Dominicana, Introducción a las Ciencias Sociales, Orientación Académica e Institucional, Biología, Química, Introducción a la Filosofía y Educación Física) y la tesis, monográfico u otra modalidad de trabajo final. El índice de graduación es el general acumulado, sin redondear. Honores: Cum Laude con índice de 85 a 90; Magna Cum Laude, más de 90 hasta 95; Summa Cum Laude, más de 95. Con 85 o más se entrega la sortija académica. Plazo: duración de la carrera más un semestre (p. ej. carrera de 8 semestres, caduca a los 9), salvo que el estudiante siga activo cada semestre.',
       reglamento_resumen         =
'UASD · Reglamento de Rendimiento Académico Estudiantil (Res. 2003-084). Régimen por SEMESTRES; índice de 0 a 100.
Índice: promedio ponderado por créditos de la calificación final (0–100) de todas las asignaturas cursadas, aprobadas o no. Se redondea a una décima (excepto el de graduación). Una calificación de 30 o menos cuenta como retirada y no se computa; para que cuente, el estudiante debe haber tomado los dos parciales.
Se aprueba con 70. Con 60–69 hay derecho a evaluación extraordinaria (15 días después del final).
Condición académica (Arts. 17–22): Normal, índice semestral ≥ 70. Prevención académica, índice semestral entre 60 y 69 (debe asistir a la Dirección de Orientación Profesional, DOP). Prueba académica, índice acumulado < 60 o dos semestres seguidos entre 60 y 69 (un semestre bajo supervisión de la DOP). Baja provisional: estando en prueba, no logra acumulado ≥ 60 ni semestral ≥ 70; suspensión de un semestre. Baja definitiva: tras la baja provisional, no obtiene semestral ≥ 70; se cancela la matrícula.
Ciclo Básico: 30 créditos en los cuatro primeros semestres; hay que aprobarlo completo para inscribir materias del quinto semestre.
Carga por semestre según tanda (quien trabaja / quien no trabaja): matutina 16–18 / 17–20; vespertina 12–16 / 16–18; nocturna 11–15 / 14–16. Si reprobó materias, no puede inscribir más créditos que los cursados el semestre anterior; con índice semestral ≥ 80 puede subir la carga.
Retiros: en las primeras seis semanas del semestre (tres en intersemestral) y nunca después del segundo parcial; aparece como R. Retirar cuesta diez veces el costo de la asignatura. Tres retiros totales de semestre requieren autorización de la DOP.
Evaluaciones: mínimo dos parciales (no más de 40 %); el final no más de 40 % en teóricas y 30 % en teórico-prácticas. Revisión de calificaciones: hasta diez días calendario después de publicadas.
Abandono: no inscribirse en el semestre regular o retirar todo. Más de cinco años fuera obliga a reiniciar la carrera (se conserva el Ciclo Básico aprobado).
Cambio de carrera: con autorización de la DOP; máximo tres cambios.
Premios: exoneración del 100 % de la inscripción con índice de 90 o más; reconocimiento al mérito con 85 o más.'
 WHERE siglas = 'UASD';

INSERT INTO public.carrera (universidad_id, nombre)
SELECT u.id, c.nombre
  FROM public.universidad u
 CROSS JOIN (VALUES
   ('Licenciatura en Educación Inicial'),
   ('Licenciatura en Educación Básica'),
   ('Licenciatura en Educación Física y Deportes'),
   ('Licenciatura en Educación, mención Orientación Académica'),
   ('Licenciatura en Educación, mención Filosofía y Letras'),
   ('Licenciatura en Educación, mención Ciencias Sociales'),
   ('Licenciatura en Educación, mención Matemáticas'),
   ('Licenciatura en Educación, mención Biología y Química'),
   ('Certificado ESE en Inglés'),
   ('Licenciatura en Contabilidad'),
   ('Licenciatura en Informática'),
   ('Licenciatura en Enfermería'),
   ('Licenciatura en Derecho'),
   ('Ingeniería Agronómica, mención Desarrollo Agrícola'),
   ('Ciclo Básico (para continuar en otro recinto)')
 ) AS c(nombre)
 WHERE u.siglas = 'UASD'
ON CONFLICT (universidad_id, nombre) DO NOTHING;
