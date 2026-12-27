import { createHash } from "node:crypto";

import type { UsuarioSesion } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { retencionesFactura } from "@/server/contabilidad/configuracion/consultas";
import { tiposGastoFactura } from "@/server/contabilidad/proveedores/consultas";
import { puedeOperar, TIPOS_OPERACION } from "@/server/escritorio/operaciones";
import { choferesActivos } from "@/server/transporte/combustible";

/**
 * Lo que la app guarda en la PC para seguir trabajando sin internet: lo justo para registrar y consultar.
 * Nunca nómina, costo por estudiante, saldos de banco, cuentas bancarias de nadie ni contraseñas. Se reemplaza entera cada vez:
 * con este volumen, llevar la cuenta de qué cambió sería más código y más formas de quedar desfasado.
 */

const cuentasCon = (columna: "agregar_a_caja_ingreso" | "agregar_a_caja_egreso" | "agregar_a_caja_chica") =>
  consultar<{ id: string; nombre: string; codigo: string }>(
    `SELECT id, nombre, codigo FROM contabilidad.cuenta_contable
      WHERE activa AND admite_movimiento
        AND CASE $1::text WHEN 'agregar_a_caja_ingreso' THEN agregar_a_caja_ingreso
                          WHEN 'agregar_a_caja_egreso' THEN agregar_a_caja_egreso
                          ELSE agregar_a_caja_chica END
      ORDER BY nombre`,
    [columna],
  );

export async function copiaDeTrabajo(usuario: UsuarioSesion) {
  const [cajas, ingreso, egreso, gastoCaja, gastoFactura, retenciones, proveedores, mesesCerrados, movimientos, facturas, catalogo, bancos, donantes, fondos, choferes] = await Promise.all([
    consultar(
      `SELECT c.id, c.nombre, c.tipo, c.moneda, c.saldo_actual::float8 AS saldo,
              coalesce(c.abierta, true) AS abierta, c.desglose_configurado AS "desgloseListo",
              coalesce((SELECT jsonb_agg(jsonb_build_object('denominacion', d.denominacion::float8, 'cantidad', d.cantidad::int) ORDER BY d.denominacion DESC)
                          FROM contabilidad.caja_desglose d WHERE d.caja_id = c.id), '[]'::jsonb) AS desglose
         FROM contabilidad.caja c
        WHERE c.eliminada_en IS NULL AND c.estado = 'activa'
        ORDER BY c.nombre`,
    ),
    cuentasCon("agregar_a_caja_ingreso"),
    cuentasCon("agregar_a_caja_egreso"),
    cuentasCon("agregar_a_caja_chica"),
    tiposGastoFactura(),
    retencionesFactura(true),
    consultar(
      `SELECT id, coalesce(nullif(nombre_comercial, ''), nombre) AS nombre, identificacion, condiciones_pago_dias::int AS dias,
              tipo, contacto, telefono, email, direccion, actividad_economica AS actividad
         FROM contabilidad.proveedor WHERE estado = 'activo' ORDER BY 2`,
    ),
    // Para avisar antes de guardar, no para decidir: quien decide es la base al subir.
    consultar<{ mes: string }>(
      `SELECT anio || '-' || lpad(mes::text, 2, '0') AS mes FROM contabilidad.periodo_contable WHERE estado <> 'abierto' ORDER BY 1`,
    ),
    consultar(
      `SELECT m.id, m.numero::int AS numero, m.caja_id AS "cajaId", to_char(m.fecha, 'YYYY-MM-DD') AS fecha, m.tipo, m.monto::float8 AS monto,
              m.concepto, m.entregado_a AS "entregadoA", m.comprobante_numero AS comprobante, m.estado
         FROM contabilidad.caja_movimiento m JOIN contabilidad.caja c ON c.id = m.caja_id AND c.eliminada_en IS NULL
        WHERE m.fecha >= date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo') - interval '1 month')::date
        ORDER BY m.fecha DESC, m.numero DESC LIMIT 1000`,
    ),
    consultar(
      `SELECT f.id, f.numero::int AS numero, p.nombre AS proveedor, f.ncf, to_char(f.fecha_emision, 'YYYY-MM-DD') AS fecha, f.moneda,
              (f.subtotal + f.itbis)::float8 AS total, f.concepto, f.estado
         FROM contabilidad.factura_proveedor f JOIN contabilidad.proveedor p ON p.id = f.proveedor_id
        WHERE f.fecha_emision >= date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo') - interval '1 month')::date
        ORDER BY f.fecha_emision DESC, f.numero DESC LIMIT 500`,
    ),
    // El catálogo entero, para consultarlo; `usable` dice cuáles admite un asiento.
    consultar(`SELECT id, codigo, nombre, (admite_movimiento AND activa) AS usable FROM contabilidad.cuenta_contable WHERE activa ORDER BY string_to_array(codigo, '.')::int[]`),
    // Solo el nombre: ni número de cuenta ni saldo salen del portal.
    consultar(`SELECT id, nombre, moneda FROM contabilidad.cuenta_bancaria WHERE estado = 'activa' ORDER BY nombre`),
    consultar(`SELECT id, nombre_razon_social AS nombre FROM contabilidad.tercero WHERE es_donante AND activo ORDER BY 2`),
    consultar(`SELECT id, nombre FROM contabilidad.fondo ORDER BY nombre`),
    choferesActivos(),
  ]);

  const copia = {
    // Sigue en 1 al añadir campos: una app instalada con la versión anterior rechazaría otro número y se quedaría sin copia.
    formato: 1,
    usuario: { id: usuario.id, nombre: usuario.nombre, puedeRegistrar: usuarioTienePermiso(usuario, "contabilidad.registrar"), puede: TIPOS_OPERACION.filter((tipo) => puedeOperar(usuario, tipo)) },
    cajas,
    cuentas: { ingreso, egreso, gastoCaja, gastoFactura },
    retenciones,
    proveedores,
    mesesCerrados: mesesCerrados.map((m) => m.mes),
    movimientos,
    facturas,
    catalogo,
    bancos,
    donantes,
    fondos,
    choferes,
  };
  return { copia, version: `"${createHash("sha256").update(JSON.stringify(copia)).digest("base64url").slice(0, 32)}"` };
}
