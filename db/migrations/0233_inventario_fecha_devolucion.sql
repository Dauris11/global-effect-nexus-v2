-- 0233 · Cuándo debe volver un equipo prestado o en mantenimiento (decisión del usuario, 24 dic 2026). Opcional: los que ya
-- estaban fuera quedan sin fecha y sin aviso. Con ella Inicio avisa el día que toca y mientras siga fuera
-- (`prestamo_vencido`, `activo_en_mantenimiento_vencido`). Al devolver o dar de baja el equipo se borra desde la aplicación.
ALTER TABLE public.inventario_activo ADD COLUMN IF NOT EXISTS fecha_devolucion DATE;

COMMENT ON COLUMN public.inventario_activo.fecha_devolucion IS 'Día en que debe volver; solo con estado prestado o mantenimiento.';
