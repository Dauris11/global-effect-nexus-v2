-- 0222 · Permisos que faltaban en Configuración › Permisos (22 dic 2026).
--
-- Reuniones solo tenía ver, agendar y gestionar: grabar, las notas de Elly, dar la clase en línea, ver las reuniones de
-- todos y el reporte se decidían por el rol o por «gestionar», así que no se podían dar ni quitar. Lo mismo con los
-- datos y parámetros de la institución y con el registro de actividad, que iban fijos a admin y owner.
-- El reparto inicial deja a cada rol con lo que ya podía hacer.
INSERT INTO permiso (codigo, descripcion) VALUES
  ('reuniones.ver_todas', 'Ver las reuniones de todos, no solo las propias o donde está convocado.'),
  ('reuniones.grabar', 'Grabar las reuniones y clases que dirige, y borrar esas grabaciones.'),
  ('reuniones.notas', 'Activar las notas de Elly AI en las reuniones y clases que dirige.'),
  ('reuniones.reportes', 'Ver el reporte de asistencia a reuniones.'),
  ('reuniones.clase_en_linea', 'Dar clases en línea en la sala del portal.'),
  ('configuracion.editar', 'Editar los datos y parámetros de la institución.'),
  ('reportes.actividad', 'Ver y exportar el registro de actividad del equipo.')
ON CONFLICT (codigo) DO UPDATE SET descripcion = EXCLUDED.descripcion;

INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id
  FROM rol r
  JOIN permiso p ON
       (r.nombre IN ('owner', 'developer') AND p.codigo IN ('reuniones.ver_todas', 'reuniones.grabar', 'reuniones.notas', 'reuniones.reportes', 'reuniones.clase_en_linea', 'configuracion.editar', 'reportes.actividad'))
    OR (r.nombre = 'admin' AND p.codigo IN ('reuniones.ver_todas', 'configuracion.editar', 'reportes.actividad'))
    -- Quien ya podía hacerlo a través de otro permiso.
    OR (p.codigo IN ('reuniones.grabar', 'reuniones.notas') AND EXISTS (
          SELECT 1 FROM rol_permiso x JOIN permiso y ON y.id = x.permiso_id WHERE x.rol_id = r.id AND y.codigo IN ('reuniones.agendar', 'docencia.impartir')))
    OR (p.codigo = 'reuniones.reportes' AND EXISTS (
          SELECT 1 FROM rol_permiso x JOIN permiso y ON y.id = x.permiso_id WHERE x.rol_id = r.id AND y.codigo = 'reuniones.gestionar'))
    OR (p.codigo = 'reuniones.clase_en_linea' AND EXISTS (
          SELECT 1 FROM rol_permiso x JOIN permiso y ON y.id = x.permiso_id WHERE x.rol_id = r.id AND y.codigo IN ('docencia.impartir', 'academico.escribir')))
ON CONFLICT DO NOTHING;
