-- 0210 · Solicitudes de evento y de actividad para el personal (decisión del usuario, 21 dic 2026).
--
-- El estudiante pide transporte (PASAJE) y materiales; el personal pide eventos, actividades, materiales de
-- oficina, otros y compras. Evento y actividad son solo aprobación (no pasan a cuentas por pagar): llevan
-- nombre en `proposito_otro`, la fecha en `fecha_requerida` y un presupuesto estimado opcional en `monto`.
-- Las solicitudes viejas de cualquier tipo siguen valiendo: solo se agregan dos tipos.

ALTER TABLE solicitud DROP CONSTRAINT IF EXISTS solicitud_tipo_check;
ALTER TABLE solicitud ADD CONSTRAINT solicitud_tipo_check CHECK (tipo IN (
  'constancia', 'carta', 'cita_administracion', 'permiso', 'otro',
  'alta_expediente', 'beca', 'gasto', 'compra',
  'MATERIALES', 'PASAJE', 'OTRO', 'EVENTO', 'ACTIVIDAD'
));
