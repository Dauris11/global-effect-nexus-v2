-- 0182_factura_ncf_opcional.sql
-- Permite registrar y aprobar facturas de proveedor sin NCF o e-CF obligatorio.
-- Si se ingresa un NCF/e-CF, el constraint `factura_proveedor_ncf_check` sigue
-- validando su formato (^B[0-9]{10}$ o ^E[0-9]{12}$).

CREATE OR REPLACE FUNCTION contabilidad.aprobar_factura(p_factura uuid)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
DECLARE
  f         contabilidad.factura_proveedor%ROWTYPE;
  v_asiento uuid;
  v_cxp     uuid;
BEGIN
  SELECT * INTO f FROM contabilidad.factura_proveedor WHERE id = p_factura FOR UPDATE;
  IF NOT FOUND OR f.estado <> 'borrador' THEN
    RAISE EXCEPTION 'contabilidad: solo se aprueba una factura en borrador';
  END IF;

  v_asiento := contabilidad.crear_asiento(
    f.fecha_emision,
    contabilidad.concepto_asiento_factura(f.id),
    'automatico', 'factura_proveedor', f.id,
    contabilidad.lineas_aprobar_factura(f.id));

  INSERT INTO contabilidad.cuenta_por_pagar
         (origen, factura_id, proveedor_id, concepto, moneda, monto, fecha_emision,
          fecha_vencimiento, categoria_id, fondo_id, proyecto_id, creado_por)
  VALUES ('factura', f.id, f.proveedor_id, f.concepto, f.moneda, f.neto, f.fecha_emision,
          f.fecha_vencimiento, f.categoria_id, f.fondo_id, f.proyecto_id, contabilidad._usuario_actual())
  RETURNING id INTO v_cxp;

  PERFORM set_config('app.accion', 'aprobar', true);
  UPDATE contabilidad.factura_proveedor
     SET estado = 'aprobada', asiento_id = v_asiento, cuenta_por_pagar_id = v_cxp,
         aprobado_por = contabilidad._usuario_actual(), aprobado_en = now()
   WHERE id = f.id;
  PERFORM set_config('app.accion', '', true);

  RETURN v_cxp;
END;
$function$;
