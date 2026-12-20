-- Bucket privado «subidas»: parada temporal de los archivos que el navegador sube DIRECTO a Storage (20 dic 2026).
--
-- Por qué: las subidas iban por server actions, que no informan del avance (sin barra de progreso real) y pasan
-- por el tope de ~4,5 MB del cuerpo de petición de Vercel. Ahora el servidor firma una ruta de un solo uso
-- (`subidas/<usuario>/<uuid>.<ext>`, `src/server/subidas/acciones.ts`), el navegador sube ahí con XHR y la acción
-- que consume el archivo lo descarga, lo valida como siempre y lo guarda en su bucket final; después lo borra de
-- aquí. Lo que quede (formularios abandonados) lo barre el cron diario a las 24 h.
--
-- Sin políticas públicas: nadie lee ni escribe aquí salvo con la clave de servicio o con un token firmado. El tope
-- de tamaño y la lista de tipos son una segunda barrera; la que manda es la validación de cada acción. La lista
-- incluye `application/octet-stream` y las variantes de Windows (ZIP vacío o `x-zip-compressed`, CSV como Excel)
-- porque el navegador manda esos tipos y el servidor ya los revisa por sus bytes.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'subidas', 'subidas', false, 52428800,
      ARRAY[
        'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/zip', 'application/x-zip-compressed', 'application/octet-stream',
        'text/csv', 'text/plain', 'text/tab-separated-values', 'application/vnd.ms-excel', 'application/json'
      ]
    )
    ON CONFLICT (id) DO UPDATE
      SET public = false,
          file_size_limit = EXCLUDED.file_size_limit,
          allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
END;
$$;
