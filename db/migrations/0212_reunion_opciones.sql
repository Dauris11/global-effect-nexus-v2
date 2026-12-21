-- 0212 · Más opciones al agendar una reunión (21 dic 2026, decisión del usuario).
--
-- plataforma: con qué se une una reunión virtual o híbrida. «nativa» es la sala del propio portal (WebRTC); las
--   demás se unen con el enlace de `lugar_o_enlace`. Columna aparte porque una híbrida necesita lugar Y sala a la
--   vez. Las viejas quedan en NULL: su plataforma se deduce del enlace al pintarlas.
-- recordatorio_min: minutos antes con aviso push y en la campana (NULL = sin recordatorio). 15 por defecto, lo que
--   ya hacía el despacho para todas.
-- serie_id / repeticion: una reunión que se repite se crea entera al agendarla (cada fecha es una fila) y la serie
--   las ata para cancelar «esta y las siguientes».
-- agenda: los puntos a tratar. El acta sigue en `conclusiones_o_minuta`.

ALTER TABLE reunion
  ADD COLUMN IF NOT EXISTS plataforma text
    CHECK (plataforma IN ('nativa', 'meet', 'zoom', 'teams', 'webex', 'whereby', 'jitsi', 'otro')),
  ADD COLUMN IF NOT EXISTS recordatorio_min integer DEFAULT 15
    CHECK (recordatorio_min IN (10, 15, 30, 60, 1440)),
  ADD COLUMN IF NOT EXISTS serie_id uuid,
  ADD COLUMN IF NOT EXISTS repeticion text
    CHECK (repeticion IN ('semanal', 'quincenal', 'mensual')),
  ADD COLUMN IF NOT EXISTS agenda text;

CREATE INDEX IF NOT EXISTS idx_reunion_serie ON reunion (serie_id) WHERE serie_id IS NOT NULL;
