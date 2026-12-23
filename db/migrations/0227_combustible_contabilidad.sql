-- 0227 · El combustible lo registra contabilidad (23 dic 2026).
--
-- Decisión del usuario: los viajes no se cobran ni se reparten entre estudiantes; solo se repone el combustible, y
-- lo anota contabilidad porque el chofer no usa el portal. Quien registra ya no es quien maneja, así que se guarda
-- aparte, y el odómetro pasa a ser opcional: el recibo de la bomba no lo trae.

ALTER TABLE public.transporte_carga_combustible
  ADD COLUMN IF NOT EXISTS registrado_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  ALTER COLUMN odometro DROP NOT NULL;
