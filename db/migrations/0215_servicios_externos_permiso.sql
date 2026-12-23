-- Configuración › Servicios y pagos: de qué servicios externos depende el portal y cuáles se pagan.
-- Permiso propio porque ninguno de los que ya existen es solo de owner y developer: `usuarios.administrar`
-- también lo tiene admin, y `tecnico.*` se le niega al owner.
INSERT INTO public.permiso (codigo, descripcion) VALUES
  ('servicios.leer', 'Ver los servicios externos de los que depende el portal, su estado y lo que cuestan.')
ON CONFLICT (codigo) DO UPDATE SET descripcion = EXCLUDED.descripcion;

INSERT INTO public.rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id
  FROM public.rol r
  JOIN public.permiso p ON p.codigo = 'servicios.leer'
 WHERE r.nombre IN ('owner', 'developer')
ON CONFLICT DO NOTHING;
