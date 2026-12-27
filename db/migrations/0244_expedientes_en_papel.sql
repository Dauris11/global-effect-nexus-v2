-- ================================================================
-- PORTAL GLOBALEFFECT — 0244 · Pasar al portal los expedientes en papel
-- ================================================================
-- Decisión del usuario (27 dic 2026): los expedientes de quienes ya están en la Fundación siguen en físico y hay que
-- migrarlos sin escribirlos uno por uno. Se suben varios seguidos, la IA lee cada uno, y una persona lo revisa y confirma.
--
--   · `expediente_borrador`: un expediente a medio pasar. NO es un estudiante hasta que alguien lo confirma: no sale en
--     listas, conteos ni avisos. Al confirmarlo o descartarlo se vacían sus datos (ya viven en el expediente, o sobran).
--   · `expediente_original`: las páginas subidas, en el bucket privado `documentos`. Al confirmar pasan al estudiante.
--   · `grupo_becados`: cuántas personas tiene cada grupo según la Fundación. Sin ese número no se sabe cuántos faltan.
--
-- Solo agrega; idempotente.
-- ================================================================

CREATE TABLE IF NOT EXISTS public.expediente_borrador (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo          smallint CHECK (grupo > 0 AND grupo < 1000),
  -- Situación con la que nace el expediente (activo, academia, graduado…): se elige al subir la tanda.
  situacion      estado_estudiante NOT NULL,
  estado         text NOT NULL DEFAULT 'por_leer' CHECK (estado IN ('por_leer', 'leyendo', 'por_revisar', 'confirmado', 'descartado')),
  leyendo_desde  timestamptz,
  -- Por qué la lectura no salió entera. Con motivo o sin él, el borrador se puede completar a mano.
  motivo         text CHECK (motivo IN ('sin_clave', 'ilegible', 'parcial', 'error')),
  -- Campos del formulario del expediente, planos ({"nombre": "…", "madre_telefono": "…"}).
  valores        jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(valores) = 'object'),
  dudosos        text[] NOT NULL DEFAULT '{}',
  confianza      smallint CHECK (confianza BETWEEN 0 AND 100),
  -- Sube con cada guardado: dos personas revisando el mismo no se pisan.
  version        integer NOT NULL DEFAULT 0,
  estudiante_id  uuid REFERENCES public.estudiante(id) ON DELETE SET NULL,
  creado_por     uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  cerrado_por    uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  cerrado_en     timestamptz,
  creado_en      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_expediente_borrador_abierto ON public.expediente_borrador (creado_en)
  WHERE estado IN ('por_leer', 'leyendo', 'por_revisar');
CREATE INDEX IF NOT EXISTS idx_expediente_borrador_estudiante ON public.expediente_borrador (estudiante_id);

CREATE TABLE IF NOT EXISTS public.expediente_original (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  borrador_id    uuid REFERENCES public.expediente_borrador(id) ON DELETE SET NULL,
  estudiante_id  uuid REFERENCES public.estudiante(id) ON DELETE CASCADE,
  orden          smallint NOT NULL DEFAULT 0,
  ruta           text NOT NULL UNIQUE,
  nombre         text NOT NULL CHECK (length(nombre) <= 200),
  mime           text NOT NULL,
  tamano         integer NOT NULL CHECK (tamano > 0),
  subido_por     uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  creado_en      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_expediente_original_borrador ON public.expediente_original (borrador_id, orden);
CREATE INDEX IF NOT EXISTS idx_expediente_original_estudiante ON public.expediente_original (estudiante_id, orden);

CREATE TABLE IF NOT EXISTS public.grupo_becados (
  grupo            smallint PRIMARY KEY CHECK (grupo > 0 AND grupo < 1000),
  total            smallint CHECK (total BETWEEN 0 AND 2000),
  actualizado_por  uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  actualizado_en   timestamptz NOT NULL DEFAULT now()
);

-- Solo entra el servidor del portal, que comprueba el permiso (`expedientes.leer` / `expedientes.escribir`).
ALTER TABLE public.expediente_borrador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expediente_original ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grupo_becados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expediente_borrador, public.expediente_original, public.grupo_becados FROM anon, authenticated;
