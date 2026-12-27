-- ================================================================
-- PORTAL GLOBALEFFECT — 0243 · Reunión mensual configurable, con pase QR por estudiante
-- ================================================================
-- Decisión del usuario (27 dic 2026): la reunión mensual cae el último domingo, pero se configura mes a mes (otra
-- fecha, a principios del siguiente, o ninguna), lleva flyer en la portada pública y sale en la agenda de todos. Es
-- presencial y obligatoria para los estudiantes. Cada estudiante lleva un QR suyo para cada reunión y lo escanea
-- alguien del equipo.
--
--   · `servicio_mensual_fecha`: «este mes no hay», descripción y flyer.
--   · `fecha_reunion_mensual(mes)`: la ÚNICA regla de cuándo es la reunión de un mes. Sin nada configurado, el último
--     domingo, desde 2027-01: antes de eso nadie contaba con la fecha automática y saldrían faltas inventadas.
--   · `situacion_reunion_mensual(mes)`: si ya se celebró. Solo entonces puede haber una falta.
--   · `pase_reunion`: el código de cada estudiante para cada reunión. Es al azar: no dice de quién es.
--   · `registro_servicio.reunion_marcada_por`: quién escaneó o marcó.
--   · `cumplimiento_mensual`: la excusa de la REUNIÓN cuenta desde que se envía (administración puede rechazarla). La
--     del servicio sigue esperando la aprobación.
--   · Permiso `reuniones.pasar_lista`: todo el personal. No da nada más.
--
-- Solo agrega; idempotente. `asistencia_reunion` (el QR rotativo de la 0225) deja de usarse y no se borra.
-- ================================================================

ALTER TABLE public.servicio_mensual_fecha
  ADD COLUMN IF NOT EXISTS sin_reunion boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reunion_descripcion text CHECK (length(reunion_descripcion) <= 600),
  ADD COLUMN IF NOT EXISTS flyer_ruta text,
  ADD COLUMN IF NOT EXISTS flyer_alt text CHECK (length(flyer_alt) <= 200);

ALTER TABLE public.registro_servicio
  ADD COLUMN IF NOT EXISTS reunion_marcada_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.pase_reunion (
  codigo        text PRIMARY KEY CHECK (length(codigo) >= 20),
  estudiante_id uuid NOT NULL REFERENCES public.estudiante(id) ON DELETE CASCADE,
  mes           text NOT NULL CHECK (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  creado_en     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (estudiante_id, mes)
);
ALTER TABLE public.pase_reunion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pase_reunion FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.fecha_reunion_mensual(p_mes text) RETURNS date
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
           WHEN f.sin_reunion THEN NULL
           WHEN f.reunion_fecha IS NOT NULL THEN f.reunion_fecha
           WHEN p_mes >= '2027-01' THEN u.dia - extract(dow FROM u.dia)::int
         END
    FROM (SELECT (to_date(p_mes, 'YYYY-MM') + interval '1 month - 1 day')::date AS dia) u
    LEFT JOIN public.servicio_mensual_fecha f ON f.mes = p_mes
$$;

CREATE OR REPLACE FUNCTION public.situacion_reunion_mensual(p_mes text) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
           WHEN d.fecha IS NOT NULL THEN
             CASE WHEN d.fecha < (now() AT TIME ZONE 'America/Santo_Domingo')::date THEN 'celebrada' ELSE 'por_celebrar' END
           WHEN EXISTS (SELECT 1 FROM public.servicio_mensual_fecha f WHERE f.mes = p_mes AND f.sin_reunion) THEN 'sin_reunion'
           -- Meses de antes, sin fecha guardada: hubo reunión si alguien quedó marcado.
           WHEN EXISTS (SELECT 1 FROM public.registro_servicio r WHERE r.mes = p_mes AND r.asistio_reunion) THEN 'celebrada'
           ELSE 'sin_reunion'
         END
    FROM (SELECT public.fecha_reunion_mensual(p_mes) AS fecha) d
$$;

REVOKE ALL ON FUNCTION public.fecha_reunion_mensual(text), public.situacion_reunion_mensual(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE VIEW public.cumplimiento_mensual WITH (security_invoker = true) AS
  SELECT estudiante_id, mes,
         coalesce(r.hizo_servicio, false)   AS hizo_servicio,
         coalesce(r.asistio_reunion, false) AS asistio_reunion,
         coalesce(x.servicio, false)        AS servicio_excusado,
         coalesce(x.reunion, false)         AS reunion_excusada
    FROM public.registro_servicio r
    FULL JOIN (SELECT estudiante_id, mes,
                      bool_or(tipo = 'servicio' AND estado = 'aprobada') AS servicio,
                      bool_or(tipo = 'reunion') AS reunion
                 FROM public.excusa_mensual WHERE estado IN ('aprobada', 'pendiente') GROUP BY estudiante_id, mes) x
   USING (estudiante_id, mes);

INSERT INTO public.permiso (codigo, descripcion) VALUES
  ('reuniones.pasar_lista', 'Escanear el pase QR de los estudiantes y pasar lista en la reunión mensual.')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO public.rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM public.rol r CROSS JOIN public.permiso p
 WHERE p.codigo = 'reuniones.pasar_lista'
   AND r.nombre IN ('owner', 'developer', 'admin', 'docente', 'habitudes', 'dir_habitudes', 'contabilidad', 'chofer')
ON CONFLICT DO NOTHING;
