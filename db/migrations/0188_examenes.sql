-- ============================================================
-- 0188 · Exámenes con preguntas, intentos y revisión (8 dic 2026)
--
-- Un examen sigue siendo una `asignacion` con `tipo = 'examen'` (así entra en notas, «por calificar» y
-- el aula sin tocar nada de eso). Lo nuevo cuelga de ella:
--   examen_config     cómo se toma: cuándo abre, cuánto dura, intentos, navegación y revisión.
--   examen_pregunta   las preguntas con su clave. `datos` es lo que ve el estudiante y `clave` NUNCA
--                     sale del servidor (`src/server/examenes`), por eso van en columnas separadas.
--   examen_intento    cada vez que el estudiante lo toma; `vence_en` lo pone la base al empezar.
--   examen_respuesta  lo que contestó en cada pregunta y cuánto sacó (null = falta revisión a mano).
-- La nota que cuenta se copia a `entrega_estudiante.calificacion`, que es lo que leen notas y reportes.
-- Los 5 exámenes viejos sin preguntas siguen con la entrega de siempre.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.examen_config (
  asignacion_id        uuid PRIMARY KEY REFERENCES public.asignacion(id) ON DELETE CASCADE,
  abre_en              timestamptz,
  duracion_min         integer CHECK (duracion_min IS NULL OR duracion_min BETWEEN 1 AND 600),
  intentos_max         integer NOT NULL DEFAULT 1 CHECK (intentos_max BETWEEN 1 AND 10),
  cuenta_intento       text NOT NULL DEFAULT 'mejor' CHECK (cuenta_intento IN ('mejor', 'ultimo')),
  navegacion           text NOT NULL DEFAULT 'libre' CHECK (navegacion IN ('libre', 'secuencial')),
  revision             text NOT NULL DEFAULT 'al_entregar' CHECK (revision IN ('nunca', 'al_entregar', 'al_cerrar')),
  mostrar_respuestas   boolean NOT NULL DEFAULT true,
  mostrar_nota         boolean NOT NULL DEFAULT true,
  barajar_preguntas    boolean NOT NULL DEFAULT false,
  barajar_opciones     boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.examen_pregunta (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asignacion_id  uuid NOT NULL REFERENCES public.asignacion(id) ON DELETE CASCADE,
  orden          integer NOT NULL DEFAULT 0,
  tipo           text NOT NULL CHECK (tipo IN (
                   'verdadero_falso', 'seleccion_unica', 'seleccion_multiple',
                   'completar', 'llenar_frase', 'ejercicio', 'archivo')),
  enunciado      text NOT NULL CHECK (length(enunciado) BETWEEN 1 AND 5000),
  puntos         numeric(6,2) NOT NULL DEFAULT 1 CHECK (puntos > 0 AND puntos <= 1000),
  datos          jsonb NOT NULL DEFAULT '{}'::jsonb,
  clave          jsonb NOT NULL DEFAULT '{}'::jsonb,
  explicacion    text CHECK (explicacion IS NULL OR length(explicacion) <= 2000),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_examen_pregunta_asignacion ON public.examen_pregunta (asignacion_id, orden);

CREATE TABLE IF NOT EXISTS public.examen_intento (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asignacion_id    uuid NOT NULL REFERENCES public.asignacion(id) ON DELETE CASCADE,
  estudiante_id    uuid NOT NULL REFERENCES public.estudiante(id) ON DELETE CASCADE,
  numero           integer NOT NULL CHECK (numero >= 1),
  estado           text NOT NULL DEFAULT 'en_curso' CHECK (estado IN ('en_curso', 'entregado', 'calificado')),
  orden_preguntas  uuid[] NOT NULL DEFAULT '{}',
  iniciado_en      timestamptz NOT NULL DEFAULT now(),
  vence_en         timestamptz,
  entregado_en     timestamptz,
  puntos           numeric(8,2),
  puntos_posibles  numeric(8,2),
  pendientes       integer NOT NULL DEFAULT 0,
  UNIQUE (asignacion_id, estudiante_id, numero)
);
-- Un solo intento abierto por estudiante: dos pestañas no pueden abrir dos intentos a la vez.
CREATE UNIQUE INDEX IF NOT EXISTS uq_examen_intento_en_curso
  ON public.examen_intento (asignacion_id, estudiante_id) WHERE estado = 'en_curso';

CREATE TABLE IF NOT EXISTS public.examen_respuesta (
  intento_id       uuid NOT NULL REFERENCES public.examen_intento(id) ON DELETE CASCADE,
  pregunta_id      uuid NOT NULL REFERENCES public.examen_pregunta(id) ON DELETE CASCADE,
  respuesta        jsonb,
  archivo_url      text,
  archivo_nombre   text,
  puntos           numeric(6,2),
  correcta         boolean,
  comentario       text CHECK (comentario IS NULL OR length(comentario) <= 2000),
  revisada_por_id  uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (intento_id, pregunta_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_examen_config_updated') THEN
    CREATE TRIGGER trg_examen_config_updated BEFORE UPDATE ON public.examen_config
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_examen_pregunta_updated') THEN
    CREATE TRIGGER trg_examen_pregunta_updated BEFORE UPDATE ON public.examen_pregunta
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

-- Como todo desde la 0186: el portal lee con `postgres` desde el servidor; la API pública no ve nada.
ALTER TABLE public.examen_config    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examen_pregunta  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examen_intento   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examen_respuesta ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.examen_config, public.examen_pregunta, public.examen_intento, public.examen_respuesta
  FROM anon, authenticated, PUBLIC;
