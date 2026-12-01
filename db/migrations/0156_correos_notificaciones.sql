-- Migración 0156: Encolado automático de correos para notificaciones de todos los departamentos.
--
-- Convierte cada nueva notificación relevante (`solicitud`, `alerta`, `tarea`,
-- `calificacion`, `reunion`, `proyecto`, `aviso`, `nomina`, `rendicion`) en
-- una fila de `public.correo_cola`, respetando el idioma (`es`/`en`) del
-- usuario activo y sin reenviar históricos anteriores a esta migración.
--
-- Los avisos meramente informativos en tiempo real (`info`, como paradas GPS
-- del transporte) permanecen solo en la campana del portal.

ALTER TABLE public.correo_cola
  ADD COLUMN IF NOT EXISTS tipo TEXT,
  ADD COLUMN IF NOT EXISTS notificacion_id UUID REFERENCES public.notificacion(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_correo_cola_notificacion_id
  ON public.correo_cola (notificacion_id)
  WHERE notificacion_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.fn_html_escapar(texto TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT replace(
    replace(
      replace(
        replace(
          replace(coalesce(texto, ''), '&', '&amp;'),
          '<', '&lt;'
        ),
        '>', '&gt;'
      ),
      '"', '&quot;'
    ),
    '''', '&#39;'
  );
$$;

CREATE OR REPLACE FUNCTION public.fn_encolar_correo_notificacion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_nombre    TEXT;
  v_email     TEXT;
  v_idioma    TEXT;
  v_es_en     BOOLEAN;
  v_categoria TEXT;
  v_asunto    TEXT;
  v_enlace    TEXT;
  v_url       TEXT;
  v_boton     TEXT;
  v_saludo    TEXT;
  v_pie       TEXT;
  v_html      TEXT;
  v_texto     TEXT;
BEGIN
  IF NEW.tipo NOT IN (
    'solicitud', 'alerta', 'tarea', 'calificacion',
    'reunion', 'proyecto', 'aviso', 'nomina', 'rendicion'
  ) THEN
    RETURN NEW;
  END IF;

  SELECT u.nombre, u.email::text, u.idioma
    INTO v_nombre, v_email, v_idioma
    FROM public.usuario u
   WHERE u.id = NEW.usuario_id
     AND u.activo = TRUE;

  IF v_email IS NULL OR v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' THEN
    RETURN NEW;
  END IF;

  v_es_en := (v_idioma = 'en');

  v_categoria := CASE NEW.tipo
    WHEN 'solicitud'    THEN CASE WHEN v_es_en THEN 'Request' ELSE 'Solicitud' END
    WHEN 'alerta'       THEN CASE WHEN v_es_en THEN 'Alert' ELSE 'Alerta' END
    WHEN 'tarea'        THEN CASE WHEN v_es_en THEN 'Task' ELSE 'Tarea' END
    WHEN 'calificacion' THEN CASE WHEN v_es_en THEN 'Grade' ELSE 'Calificación' END
    WHEN 'reunion'      THEN CASE WHEN v_es_en THEN 'Meeting' ELSE 'Reunión' END
    WHEN 'proyecto'     THEN CASE WHEN v_es_en THEN 'Project' ELSE 'Proyecto' END
    WHEN 'aviso'        THEN CASE WHEN v_es_en THEN 'Notice' ELSE 'Aviso' END
    WHEN 'nomina'       THEN CASE WHEN v_es_en THEN 'Payroll' ELSE 'Nómina' END
    WHEN 'rendicion'    THEN CASE WHEN v_es_en THEN 'Expense report' ELSE 'Rendición' END
    ELSE CASE WHEN v_es_en THEN 'Notification' ELSE 'Notificación' END
  END;

  v_asunto := '[' || v_categoria || '] ' || NEW.titulo;
  v_saludo := CASE WHEN v_es_en THEN 'Hello ' || coalesce(v_nombre, '') || ',' ELSE 'Hola ' || coalesce(v_nombre, '') || ',' END;
  v_pie := CASE WHEN v_es_en
    THEN 'Automated message from Portal GlobalEffect · Fundación Global Effect (La Vega, RD).'
    ELSE 'Mensaje automático de Portal GlobalEffect · Fundación Global Effect (La Vega, RD).'
  END;

  v_enlace := nullif(trim(coalesce(NEW.enlace, '')), '');
  IF v_enlace IS NOT NULL THEN
    IF left(v_enlace, 1) <> '/' THEN
      v_enlace := '/' || v_enlace;
    END IF;
    IF v_es_en AND v_enlace NOT LIKE '/en/%' AND v_enlace <> '/en' THEN
      v_url := '__APP_URL__/en' || v_enlace;
    ELSE
      v_url := '__APP_URL__' || v_enlace;
    END IF;
    v_boton := '<div style="margin:24px 0 8px;"><a href="' || public.fn_html_escapar(v_url) ||
               '" style="display:inline-block;background:#2096BA;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:10px;">' ||
               CASE WHEN v_es_en THEN 'Open in Portal' ELSE 'Abrir en el portal' END ||
               '</a></div>';
  ELSE
    v_url := NULL;
    v_boton := '';
  END IF;

  v_html := '<!doctype html><html lang="' || CASE WHEN v_es_en THEN 'en' ELSE 'es' END || '">' ||
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' ||
    '<body style="margin:0;padding:0;background:#F1F4F7;font-family:''Plus Jakarta Sans'',-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Arial,sans-serif;color:#14191F;">' ||
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F4F7;padding:28px 16px;"><tr><td align="center">' ||
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E6EAEE;border-radius:14px;overflow:hidden;">' ||
    '<tr><td style="height:4px;background:#2096BA;font-size:0;line-height:0;">&nbsp;</td></tr>' ||
    '<tr><td style="padding:24px 28px 16px;border-bottom:1px solid #E6EAEE;">' ||
    '<div style="font-size:13px;font-weight:700;letter-spacing:0.04em;color:#0E4A5E;text-transform:uppercase;">Portal GlobalEffect</div>' ||
    '<div style="margin-top:6px;display:inline-block;font-size:11px;font-weight:600;color:#0E4A5E;background:#F1F4F7;border:1px solid #E6EAEE;padding:3px 9px;border-radius:999px;">' || public.fn_html_escapar(v_categoria) || '</div>' ||
    '<h1 style="margin:12px 0 0;font-size:20px;line-height:1.3;font-weight:700;color:#14191F;">' || public.fn_html_escapar(NEW.titulo) || '</h1>' ||
    '</td></tr>' ||
    '<tr><td style="padding:24px 28px;font-size:15px;line-height:1.6;color:#14191F;">' ||
    '<p style="margin:0 0 14px;font-weight:600;">' || public.fn_html_escapar(v_saludo) || '</p>' ||
    '<p style="margin:0 0 14px;color:#14191F;">' || replace(public.fn_html_escapar(NEW.mensaje), E'\n', '<br>') || '</p>' ||
    v_boton ||
    '</td></tr>' ||
    '<tr><td style="padding:16px 28px;background:#F1F4F7;border-top:1px solid #E6EAEE;font-size:12px;line-height:1.5;color:#4B5563;">' || public.fn_html_escapar(v_pie) || '</td></tr>' ||
    '</table></td></tr></table></body></html>';

  v_texto := NEW.titulo || E'\n\n' || v_saludo || E'\n\n' || NEW.mensaje ||
    CASE WHEN v_url IS NOT NULL THEN E'\n\n' || CASE WHEN v_es_en THEN 'Open in Portal: ' ELSE 'Abrir en el portal: ' END || v_url ELSE '' END ||
    E'\n\n---\n' || v_pie;

  INSERT INTO public.correo_cola (
    destinatario, asunto, cuerpo_html, cuerpo_texto, tipo, notificacion_id
  ) VALUES (
    lower(trim(v_email)), v_asunto, v_html, v_texto, NEW.tipo, NEW.id
  )
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_encolar_correo_notificacion ON public.notificacion;

CREATE TRIGGER trg_encolar_correo_notificacion
AFTER INSERT ON public.notificacion
FOR EACH ROW
EXECUTE FUNCTION public.fn_encolar_correo_notificacion();
