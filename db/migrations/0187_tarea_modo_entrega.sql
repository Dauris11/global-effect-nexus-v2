-- ============================================================
-- 0187 · Cómo se entrega una tarea (8 dic 2026)
--
-- El docente elige el tipo al crearla: escrita (el estudiante redacta ahí mismo, con formato),
-- de archivos (PDF, imagen, Word o ZIP) o las dos cosas. Antes toda tarea ofrecía las dos y el
-- estudiante no sabía qué se esperaba. Las existentes quedan en 'ambos', que es lo que hacían.
-- El examen sigue siendo `tipo = 'examen'`; sus preguntas viven en sus propias tablas (0188).
-- ============================================================

ALTER TABLE public.asignacion
  ADD COLUMN IF NOT EXISTS modo_entrega text NOT NULL DEFAULT 'ambos';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'asignacion_modo_entrega_check') THEN
    ALTER TABLE public.asignacion
      ADD CONSTRAINT asignacion_modo_entrega_check CHECK (modo_entrega IN ('texto', 'archivo', 'ambos'));
  END IF;
END $$;

-- El bucket privado de documentos tiene lista cerrada de tipos. Entra el ZIP de las entregas (la acción mira
-- sus bytes y rechaza los que traen ejecutables, `src/lib/zip-seguro.ts`) y el PowerPoint, que el material de
-- academia ya anunciaba (`TIPOS_MATERIAL`) y el bucket rechazaba.
UPDATE storage.buckets
   SET allowed_mime_types = (
         SELECT array_agg(DISTINCT t)
           FROM unnest(coalesce(allowed_mime_types, '{}') || ARRAY[
                  'application/zip',
                  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                ]) AS t
       )
 WHERE id = 'documentos';
