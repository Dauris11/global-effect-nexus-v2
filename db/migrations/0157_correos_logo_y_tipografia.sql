-- Migración 0157: Logo institucional PNG y tipografía Plus Jakarta Sans + IBM Plex Mono
-- en los correos automáticos generados por notificaciones de todos los departamentos.
--
-- Mantiene el mismo contrato de `0156_correos_notificaciones.sql`, sustituyendo la
-- cabecera de texto plano por `__LOGO_URL__/logo-email.png` (resuelto en `cola.ts` vía
-- `urlLogoCorreo(baseUrl)`) y la hoja tipográfica de Google Fonts con fallbacks seguros.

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
  v_fuente    TEXT := '''Plus Jakarta Sans'',-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,''Helvetica Neue'',Arial,sans-serif';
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
    v_boton := '<div style="margin:24px 0 10px;"><a href="' || public.fn_html_escapar(v_url) ||
               '" style="display:inline-block;background:#2096BA;color:#FFFFFF;font-family:' || v_fuente ||
               ';font-size:14px;font-weight:600;letter-spacing:0.01em;text-decoration:none;padding:13px 24px;border-radius:10px;">' ||
               CASE WHEN v_es_en THEN 'Open in Portal' ELSE 'Abrir en el portal' END ||
               '</a></div>';
  ELSE
    v_url := NULL;
    v_boton := '';
  END IF;

  v_html := '<!doctype html><html lang="' || CASE WHEN v_es_en THEN 'en' ELSE 'es' END || '">' ||
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' ||
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap">' ||
    '<style>@import url(''https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap'');</style>' ||
    '</head>' ||
    '<body style="margin:0;padding:0;background:#F1F4F7;font-family:' || v_fuente || ';color:#14191F;-webkit-font-smoothing:antialiased;">' ||
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F4F7;padding:32px 16px;"><tr><td align="center">' ||
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E6EAEE;border-radius:16px;overflow:hidden;">' ||
    '<tr><td style="height:5px;background:#2096BA;font-size:0;line-height:0;">&nbsp;</td></tr>' ||
    '<tr><td style="padding:26px 30px 20px;border-bottom:1px solid #E6EAEE;">' ||
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' ||
    '<td align="left" valign="middle"><img src="__LOGO_URL__" alt="Fundación Global Effect · Portal GlobalEffect" width="176" height="38" style="display:block;height:38px;width:auto;border:0;font-family:' || v_fuente || ';font-size:14px;font-weight:700;color:#0E4A5E;" /></td>' ||
    '<td align="right" valign="middle"><span style="display:inline-block;font-family:' || v_fuente || ';font-size:11px;font-weight:600;color:#0E4A5E;background:#F1F4F7;border:1px solid #E6EAEE;padding:4px 10px;border-radius:999px;white-space:nowrap;">' || public.fn_html_escapar(v_categoria) || '</span></td>' ||
    '</tr></table>' ||
    '<h1 style="margin:18px 0 0;font-family:' || v_fuente || ';font-size:21px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:#14191F;">' || public.fn_html_escapar(NEW.titulo) || '</h1>' ||
    '</td></tr>' ||
    '<tr><td style="padding:26px 30px;font-family:' || v_fuente || ';font-size:15px;line-height:1.65;color:#14191F;">' ||
    '<p style="margin:0 0 14px;font-weight:600;color:#14191F;">' || public.fn_html_escapar(v_saludo) || '</p>' ||
    '<p style="margin:0 0 14px;color:#14191F;">' || replace(public.fn_html_escapar(NEW.mensaje), E'\n', '<br>') || '</p>' ||
    v_boton ||
    '</td></tr>' ||
    '<tr><td style="padding:18px 30px;background:#F1F4F7;border-top:1px solid #E6EAEE;font-family:' || v_fuente || ';font-size:12px;line-height:1.55;color:#4B5563;">' || public.fn_html_escapar(v_pie) || '</td></tr>' ||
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
