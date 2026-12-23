-- 0220 · El agente que redacta las minutas de la sala nativa (0219), para que su gasto salga en Uso de IA.
-- Sin roles: no es un chat; lo llama el servidor cuando quien dirige la reunión pide el borrador.
INSERT INTO public.ai_agente (clave, roles, limite_hora)
VALUES ('agente_minutas', '{}', 60)
ON CONFLICT (clave) DO NOTHING;
