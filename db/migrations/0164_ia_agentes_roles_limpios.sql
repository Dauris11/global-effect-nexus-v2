-- 0164 · Limpia roles retirados (`super_admin` y `colaborador`) en `ai_agente`.
--
-- La 0065/0138 renombraron `super_admin` a `owner`/`developer` y eliminaron
-- `colaborador`, pero `agente_direccion` seguía mostrando `roles.super_admin` en
-- el editor de Configuración > IA. Se dejan únicamente roles activos del catálogo.

UPDATE public.ai_agente
   SET roles = ARRAY['owner', 'developer']
 WHERE clave = 'agente_direccion'
   AND ('super_admin' = ANY(roles) OR array_length(roles, 1) IS NULL);

UPDATE public.ai_agente
   SET roles = ARRAY['chofer']
 WHERE clave = 'agente_colaborador'
   AND ('colaborador' = ANY(roles) OR array_length(roles, 1) IS NULL);
