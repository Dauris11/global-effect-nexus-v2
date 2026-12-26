-- ============================================================
-- 0238 · App de Windows: qué equipos la usan y qué operaciones ya subieron (26 dic 2026)
--
-- `sync_operacion` es lo que impide que un registro hecho sin internet entre dos veces: el identificador lo pone el
-- equipo al anotarlo, y su fila se guarda en la MISMA transacción que el movimiento. Si la respuesta se pierde y el
-- equipo reintenta, se le devuelve lo que ya se registró.
-- Solo agrega dos tablas; no toca ninguna fila existente.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.dispositivo_escritorio (
  id              uuid NOT NULL,
  usuario_id      uuid NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  nombre          text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 1 AND 80),
  version         text CHECK (length(version) <= 20),
  creado_en       timestamptz NOT NULL DEFAULT now(),
  ultima_conexion timestamptz NOT NULL DEFAULT now(),
  revocado_en     timestamptz,
  revocado_por    uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  -- El mismo equipo puede usarlo más de una persona: cada una tiene su copia y se le retira por separado.
  PRIMARY KEY (id, usuario_id)
);

CREATE TABLE IF NOT EXISTS public.sync_operacion (
  id             uuid PRIMARY KEY,
  usuario_id     uuid NOT NULL REFERENCES public.usuario(id),
  dispositivo_id uuid NOT NULL,
  tipo           text NOT NULL CHECK (tipo IN ('caja_ingreso', 'caja_egreso', 'caja_chica_gasto', 'factura_borrador')),
  -- Resumen de los datos: distingue un reintento de una operación corregida después de haber subido.
  huella         text NOT NULL,
  resultado      jsonb,
  registrada_en  timestamptz NOT NULL,
  aplicada_en    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sync_operacion_usuario_idx ON public.sync_operacion (usuario_id, aplicada_en DESC);

-- Sin políticas: solo las lee el servidor del portal, nunca el navegador con la clave pública.
ALTER TABLE public.dispositivo_escritorio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_operacion ENABLE ROW LEVEL SECURITY;
