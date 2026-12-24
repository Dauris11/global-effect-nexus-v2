-- 0234 · Qué plan de cada servicio externo está contratado, quién lo paga y cuándo se renueva (decisión del usuario,
-- 24 dic 2026). Una fila por servicio anotado; `clave` es la de `src/lib/servicios-externos.ts`. Sin montos ni datos de
-- tarjetas: solo quién paga. `renueva_en` es una fecha de renovación conocida; la próxima la calcula la aplicación.
CREATE TABLE IF NOT EXISTS public.servicio_plan (
  clave           text PRIMARY KEY,
  plan            text NOT NULL CHECK (length(btrim(plan)) BETWEEN 1 AND 80),
  pagador         text CHECK (length(pagador) <= 120),
  cada            text NOT NULL DEFAULT 'ninguna' CHECK (cada IN ('mensual', 'anual', 'ninguna')),
  renueva_en      date,
  actualizado_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  CHECK ((cada = 'ninguna') = (renueva_en IS NULL))
);
-- Sin políticas: solo la lee el servidor del portal, nunca el navegador con la clave pública.
ALTER TABLE public.servicio_plan ENABLE ROW LEVEL SECURITY;
