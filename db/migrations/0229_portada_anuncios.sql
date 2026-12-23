-- 0229 · Anuncios de la portada con imagen o video, y fondo configurable (23 dic 2026).
--
-- `landing_slide` (0015) solo guardaba una URL escrita a mano y la portada no la leía. Ahora cada anuncio lleva su
-- archivo, subido desde el panel, y se pasa como diapositiva sobre el fondo.
--
-- `mostrar_texto = false`: la imagen ya trae el texto (un afiche). Se enseña entera y el título queda como texto
-- alternativo, por eso sigue siendo obligatorio.

ALTER TABLE landing_slide
  ADD COLUMN IF NOT EXISTS medio_ruta    text,
  ADD COLUMN IF NOT EXISTS medio_tipo    text,
  ADD COLUMN IF NOT EXISTS mostrar_texto boolean NOT NULL DEFAULT true;

ALTER TABLE landing_slide DROP CONSTRAINT IF EXISTS landing_slide_medio_check;
ALTER TABLE landing_slide ADD CONSTRAINT landing_slide_medio_check CHECK (
  (medio_ruta IS NULL AND medio_tipo IS NULL AND mostrar_texto)
  OR (medio_ruta IS NOT NULL AND medio_tipo IN ('imagen', 'video'))
);

-- Una sola fila. Una ruta nula es el archivo original del portal (`public/media/landing`).
CREATE TABLE IF NOT EXISTS landing_fondo (
  id              boolean PRIMARY KEY DEFAULT true CHECK (id),
  tipo            text NOT NULL DEFAULT 'video' CHECK (tipo IN ('video', 'foto')),
  video_ruta      text,
  foto_ruta       text,
  actualizado_por uuid REFERENCES usuario(id) ON DELETE SET NULL,
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  -- La foto es lo que se ve mientras carga el video: sin la suya se vería la del video anterior.
  CHECK (video_ruta IS NULL OR foto_ruta IS NOT NULL)
);
ALTER TABLE landing_fondo ENABLE ROW LEVEL SECURITY;
INSERT INTO landing_fondo (id) VALUES (true) ON CONFLICT DO NOTHING;

-- Bucket público: la portada la ve cualquiera. Y el temporal de subidas aprende a recibir video.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('portada', 'portada', true, 20971520, ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
    ON CONFLICT (id) DO UPDATE
      SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

    UPDATE storage.buckets
       SET allowed_mime_types = allowed_mime_types || ARRAY['video/mp4', 'video/webm']
     WHERE id = 'subidas' AND NOT 'video/mp4' = ANY(allowed_mime_types);
  END IF;
END $$;
