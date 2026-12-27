-- Sesiones de video de cada invitado sin cuenta: al retirarlo de la sala, el servidor las cierra (`despedir`).
-- No hace falta rellenar nada: vale para quienes entren desde ahora.
ALTER TABLE public.reunion_invitado ADD COLUMN IF NOT EXISTS sfu_sesiones text[];

COMMENT ON COLUMN public.reunion_invitado.sfu_sesiones IS
  'Sesiones del servidor de video abiertas por este invitado; se cierran al retirarlo de la sala.';
