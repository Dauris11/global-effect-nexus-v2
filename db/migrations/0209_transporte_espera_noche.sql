-- 0209 · El viaje de la noche espera a que todos estén listos (decisión del usuario, 21 dic 2026).
--
-- De noche la guagua no sale ni se llama al chofer hasta que cada pasajero marca «Terminé». Los que se van
-- sin avisar los puede marcar cualquier compañero del viaje («ya se fue»), y quien lo invitó o cualquiera del
-- viaje marca a un invitado sin cuenta. No hay salida forzada: hay que marcar a quien falta.
--
--   · `transporte_horario.espera_a_todos`: qué viajes siguen esta regla (hoy solo VIAJE_08PM). Es una bandera
--     y no el código del viaje, para que coordinación pueda moverla sin otra migración de código.
--   · `transporte_pasajero_dia`: el estado de cada pasajero en un viaje de un día. `clave` es el id del
--     estudiante si lo hay y si no el de la inscripción puntual: la misma clave con la que la lista de
--     pasajeros quita repetidos. Sirve también para «a bordo» de los recurrentes, que antes no tenían dónde
--     guardarse (solo la inscripción puntual tenía `presente`).
--   · `transporte_llamado`: una fila cuando ya se avisó al chofer que todos están listos; se borra si alguien
--     se suma o deshace su «Terminé», para volver a avisar cuando se complete.
--
-- Además, Rancho Viejo entra en la ruta entre El Ranchito y Sabana Rey (decisión del usuario). Su coordenada
-- es APROXIMADA, como las de la 0127: se ajusta en el sitio con el chofer.

ALTER TABLE public.transporte_horario
  ADD COLUMN IF NOT EXISTS espera_a_todos boolean NOT NULL DEFAULT false;

UPDATE public.transporte_horario SET espera_a_todos = true WHERE codigo = 'VIAJE_08PM';

CREATE TABLE IF NOT EXISTS public.transporte_pasajero_dia (
  fecha       date NOT NULL,
  horario_id  uuid NOT NULL REFERENCES public.transporte_horario(id) ON DELETE CASCADE,
  clave       text NOT NULL,
  listo_en    timestamptz,
  listo_por   uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  salio_en    timestamptz,
  salio_por   uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  abordo_en   timestamptz,
  abordo_por  uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  PRIMARY KEY (fecha, horario_id, clave)
);

CREATE TABLE IF NOT EXISTS public.transporte_llamado (
  fecha       date NOT NULL,
  horario_id  uuid NOT NULL REFERENCES public.transporte_horario(id) ON DELETE CASCADE,
  llamado_en  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (fecha, horario_id)
);

-- Solo el servidor (rol de la conexión) las toca; nada por la API pública de Supabase.
ALTER TABLE public.transporte_pasajero_dia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transporte_llamado ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transporte_pasajero_dia FROM anon, authenticated;
REVOKE ALL ON public.transporte_llamado FROM anon, authenticated;

DO $$
DECLARE
  v_ruta uuid;
  v_orden int;
BEGIN
  SELECT id INTO v_ruta FROM public.transporte_ruta WHERE codigo = 'RUTA_PRINCIPAL';
  IF v_ruta IS NULL
     OR EXISTS (SELECT 1 FROM public.transporte_parada WHERE ruta_id = v_ruta AND nombre ILIKE 'Rancho Viejo%') THEN
    RETURN;
  END IF;

  SELECT orden INTO v_orden FROM public.transporte_parada WHERE ruta_id = v_ruta AND nombre ILIKE 'Sabana Rey%';
  IF v_orden IS NULL THEN
    RETURN;
  END IF;

  -- (ruta_id, orden) es único: se apartan primero y luego se corre uno.
  UPDATE public.transporte_parada SET orden = orden + 100 WHERE ruta_id = v_ruta AND orden >= v_orden;
  UPDATE public.transporte_parada SET orden = orden - 99 WHERE ruta_id = v_ruta AND orden >= v_orden + 100;

  INSERT INTO public.transporte_parada (ruta_id, orden, nombre, referencia, lat, lng, minutos_estimados)
  VALUES (v_ruta, v_orden, 'Rancho Viejo', 'Coordenada aproximada: ajustar en el sitio', 19.196000, -70.378000, 85);
END $$;
