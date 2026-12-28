-- ================================================================
-- PORTAL GLOBALEFFECT — 0251 · Permisos propios para las cartas a patrocinadores
-- ================================================================
-- Decisión del usuario (28 dic 2026): tiene que poder haber una persona solo para las cartas, sin abrirle lo demás de Patrocinadores.
-- Antes todo pedía `patrocinadores.escribir`. Ahora son cuatro, y hoy los recibe exactamente quien ya podía: los roles con ese permiso y
-- las personas que lo tienen (o lo tienen retirado) a título personal.
--
--   · cartas.leer     ver las cartas y su entrega
--   · cartas.editar   corregir la traducción y decir de qué becado es
--   · cartas.revisar  volver a traducir y rechazar
--   · cartas.aprobar  aprobar, que es lo que la envía
--
-- Solo añade; idempotente.
-- ================================================================

INSERT INTO permiso (codigo, descripcion) VALUES
  ('cartas.leer', 'Ver las cartas de los becados a sus patrocinadores.'),
  ('cartas.editar', 'Corregir la traducción de una carta y decir de qué becado es.'),
  ('cartas.revisar', 'Volver a traducir una carta o rechazarla.'),
  ('cartas.aprobar', 'Aprobar una carta y enviarla al patrocinador.')
ON CONFLICT (codigo) DO UPDATE SET descripcion = EXCLUDED.descripcion;

INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT rp.rol_id, n.id
  FROM rol_permiso rp
  JOIN permiso v ON v.id = rp.permiso_id AND v.codigo = 'patrocinadores.escribir'
  JOIN permiso n ON n.codigo LIKE 'cartas.%'
ON CONFLICT DO NOTHING;

INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido, motivo, otorgado_por)
SELECT up.usuario_id, n.id, up.concedido, up.motivo, up.otorgado_por
  FROM usuario_permiso up
  JOIN permiso v ON v.id = up.permiso_id AND v.codigo = 'patrocinadores.escribir'
  JOIN permiso n ON n.codigo LIKE 'cartas.%'
ON CONFLICT DO NOTHING;
