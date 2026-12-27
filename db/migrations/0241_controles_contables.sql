-- Contabilidad: anular libera el número, y los cierres no dejan trabajo imposible.
-- Idempotente. Sin BEGIN/COMMIT: la transacción la abre quien la aplica.

-- 1) Una nómina o una factura ANULADA ya no ocupa su código ni su NCF: se puede volver a generar o registrar. El nombre
--    del índice de la factura se conserva porque el código lo reconoce en el mensaje de error.
ALTER TABLE contabilidad.nomina DROP CONSTRAINT IF EXISTS nomina_codigo_key;
CREATE UNIQUE INDEX IF NOT EXISTS nomina_codigo_key
  ON contabilidad.nomina (codigo) WHERE estado <> 'anulada';

ALTER TABLE contabilidad.factura_proveedor DROP CONSTRAINT IF EXISTS factura_proveedor_proveedor_id_ncf_key;
CREATE UNIQUE INDEX IF NOT EXISTS factura_proveedor_proveedor_id_ncf_key
  ON contabilidad.factura_proveedor (proveedor_id, ncf) WHERE estado <> 'anulada';

-- 2) Una factura tiene como mucho un comprobante de retención vigente (hoy no hay repetidos).
CREATE UNIQUE INDEX IF NOT EXISTS comprobante_retencion_factura_vigente
  ON contabilidad.comprobante_retencion (factura_id) WHERE estado = 'emitido';

-- 3) No se reabre un mes de un año que ya tiene su cierre anual.
CREATE OR REPLACE FUNCTION contabilidad.reabrir_periodo(p_periodo uuid, p_motivo text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF coalesce(length(trim(p_motivo)), 0) < 10 THEN
    RAISE EXCEPTION 'motivo_requerido';
  END IF;

  IF EXISTS (SELECT 1 FROM contabilidad.periodo_contable p
               JOIN contabilidad.cierre_anual c ON c.ejercicio = p.anio AND c.reabierto_en IS NULL
              WHERE p.id = p_periodo) THEN
    RAISE EXCEPTION 'ejercicio_cerrado';
  END IF;

  UPDATE contabilidad.periodo_contable
     SET estado = 'abierto', reabierto_por = contabilidad._usuario_actual(),
         reabierto_en = now(), motivo_reapertura = trim(p_motivo)
   WHERE id = p_periodo AND estado = 'cerrado';

  IF NOT FOUND THEN RAISE EXCEPTION 'periodo_no_cerrado'; END IF;
END;
$function$;

-- 4) La cuenta por pagar de una solicitud nace con la fecha de La Vega, no con la del servidor (UTC).
CREATE OR REPLACE FUNCTION contabilidad.crear_cxp_desde_solicitud(p_solicitud uuid)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
DECLARE
  s          public.solicitud%ROWTYPE;
  v_id       uuid;
  v_concepto text;
  v_hoy      date := (now() AT TIME ZONE 'America/Santo_Domingo')::date;
BEGIN
  SELECT id INTO v_id FROM contabilidad.cuenta_por_pagar WHERE solicitud_id = p_solicitud;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;

  SELECT * INTO s FROM public.solicitud WHERE id = p_solicitud;
  IF s.tipo NOT IN ('gasto', 'compra') OR s.monto IS NULL THEN
    RAISE EXCEPTION 'contabilidad: la solicitud % no es un gasto o compra con monto', s.folio;
  END IF;

  v_concepto := CASE
    WHEN s.tipo = 'compra' THEN 'Compra #' || s.folio || ': ' || s.titulo
    ELSE 'Solicitud #' || s.folio || ': ' || s.titulo
  END;

  INSERT INTO contabilidad.cuenta_por_pagar
         (origen, solicitud_id, beneficiario, concepto, moneda, monto, fecha_emision,
          fecha_vencimiento, categoria_id, fondo_id, creado_por)
  VALUES ('solicitud', s.id,
          (SELECT nombre FROM public.usuario WHERE id = s.solicitante_id),
          v_concepto, 'USD', s.monto, v_hoy,
          greatest(coalesce(s.fecha_requerida, v_hoy + 15), v_hoy),
          (SELECT id FROM contabilidad.categoria WHERE nombre = 'Otros egresos'),
          (SELECT id FROM contabilidad.fondo WHERE nombre = 'General'),
          contabilidad._usuario_actual())
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

-- 5) Los cierres de Caja General ya asentados salen de «por aprobar»: su diferencia se aplicó al contarse. Lo firma quien
--    los hizo, que es como quedó en la fila. Uno con diferencia y SIN asiento no se toca: al 26 dic 2026 es el arqueo
--    n.º 6 (faltante de RD$ 100,00) y lo tiene que decidir el contable.
DO $$
DECLARE
  a record;
BEGIN
  FOR a IN
    SELECT q.id, coalesce(q.revisado_por, q.creado_por) AS quien
      FROM contabilidad.arqueo q
      JOIN contabilidad.caja c ON c.id = q.caja_id
     WHERE c.tipo = 'caja' AND q.estado = 'cerrado'
       AND (q.diferencia = 0
            OR EXISTS (SELECT 1 FROM contabilidad.asiento s WHERE s.origen_id = q.id AND NOT s.anulado))
  LOOP
    PERFORM set_config('app.usuario_id', a.quien::text, true),
            set_config('app.accion', 'editar', true),
            set_config('app.motivo', 'El cierre de Caja General ya estaba asentado', true);
    UPDATE contabilidad.arqueo SET estado = 'aprobado' WHERE id = a.id;
  END LOOP;
  PERFORM set_config('app.usuario_id', '', true), set_config('app.accion', '', true), set_config('app.motivo', '', true);
END $$;
