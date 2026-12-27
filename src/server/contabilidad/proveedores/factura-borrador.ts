import type { PoolClient } from "pg";

import { esFechaIso, esMoneda, esUuid, montoValido, tasaValida } from "@/lib/contabilidad/formato";
import { ncfValido } from "@/lib/contabilidad/identificacion";
import { calcularItbis, calcularMontoRetencion, retencionPorCodigo } from "@/lib/contabilidad/retenciones-dgii";
import { esPilarCosto } from "@/lib/costos";
import { consultarUna, enTransaccionComo, type ContextoTransaccion } from "@/lib/db";
import { retencionesFactura } from "@/server/contabilidad/configuracion/consultas";
import { errorDeCodigoSql } from "@/server/contabilidad/proveedores/asiento";
import type { EstadoProveedor } from "@/server/contabilidad/proveedores/acciones";
import { estadoDeError } from "@/server/contabilidad/sesion";

/**
 * Una factura en borrador: leerla, calcularla y guardarla.
 *
 * La usan la acción del portal y la sincronización de la app de Windows, para que el ITBIS y las retenciones se calculen
 * igual vengan de donde vengan. No comprueba permisos ni aprueba nada.
 */

function texto(datos: FormData, campo: string, maximo = 200): string {
  return String(datos.get(campo) ?? "").trim().slice(0, maximo);
}

function idOpcional(datos: FormData, campo: string): string | null {
  const valor = texto(datos, campo, 40);
  return esUuid(valor) ? valor : null;
}

export type FacturaLista = {
  estado: "ok";
  /** En el orden de las columnas de `insertarFactura`. */
  valores: unknown[];
  proveedorId: string;
  proveedor: string;
  ncf: string | null;
  subtotal: string;
};

export async function prepararFactura(datos: FormData): Promise<FacturaLista | { estado: Exclude<EstadoProveedor["estado"], "ok"> }> {
  const proveedorId = idOpcional(datos, "proveedor");
  const ncf = texto(datos, "ncf", 13).toUpperCase() || null;
  const emision = texto(datos, "fecha_emision", 10);
  const vencimiento = texto(datos, "fecha_vencimiento", 10);
  const moneda = texto(datos, "moneda", 3);
  const subtotal = montoValido(texto(datos, "subtotal", 20));
  const exentoItbis = datos.get("exento_itbis") === "1";
  const tipoRetencionIsr = texto(datos, "tipo_retencion_isr", 60) || null;
  const tipoRetencionItbis = texto(datos, "tipo_retencion_itbis", 60) || null;
  const cuentaGastoId = idOpcional(datos, "cuenta_gasto_id");
  const categoria = idOpcional(datos, "categoria");
  const fondoEnviado = idOpcional(datos, "fondo");
  const fondo = fondoEnviado
    ?? (await consultarUna<{ id: string }>(`SELECT id FROM contabilidad.fondo ORDER BY id LIMIT 1`))?.id
    ?? null;
  const concepto = texto(datos, "concepto");

  if (!proveedorId || !esFechaIso(emision) || !esFechaIso(vencimiento) || vencimiento < emision
      || !esMoneda(moneda) || !cuentaGastoId || !fondo || !concepto) {
    return { estado: "datos_invalidos" };
  }
  if (!subtotal) return { estado: "monto_invalido" };

  // El NCF / e-CF es opcional al registrar y aprobar; si se proporciona, debe cumplir el formato DGII.
  if (ncf && !ncfValido(ncf)) {
    return { estado: "ncf_invalido" };
  }
  // El catálogo de retenciones es el de la base (Parámetros legales), no el que diga el navegador.
  const catalogoRetenciones = await retencionesFactura();
  if (tipoRetencionIsr && retencionPorCodigo(catalogoRetenciones, tipoRetencionIsr)?.impuesto !== "isr") {
    return { estado: "datos_invalidos" };
  }
  if (tipoRetencionItbis && retencionPorCodigo(catalogoRetenciones, tipoRetencionItbis)?.impuesto !== "itbis") {
    return { estado: "datos_invalidos" };
  }

  const cuentaGastoValida = await consultarUna<{ ok: boolean }>(
    `SELECT (activa AND admite_movimiento) AS ok
       FROM contabilidad.cuenta_contable
      WHERE id = $1`,
    [cuentaGastoId],
  );
  if (!cuentaGastoValida?.ok) return { estado: "datos_invalidos" };

  // Si la factura está marcada como exenta de ITBIS, el ITBIS es 0.
  // Si no está exenta, se respeta el monto de ITBIS editado por el usuario (o 18% por defecto).
  const itbisCrudo = texto(datos, "itbis", 20).replace(/,/g, "").trim();
  let itbis = "0";
  if (!exentoItbis) {
    if (itbisCrudo === "") {
      itbis = calcularItbis(subtotal);
    } else if (/^\d+(?:\.\d{1,2})?$/.test(itbisCrudo)) {
      const n = Number(itbisCrudo);
      if (!Number.isFinite(n) || n < 0 || n > 999_999_999_999.99) {
        return { estado: "monto_invalido" };
      }
      itbis = n.toFixed(2);
    } else {
      return { estado: "monto_invalido" };
    }
  }
  // Las retenciones se calculan en el servidor a partir del monto base y del tipo elegido.
  const isr = tipoRetencionIsr ? calcularMontoRetencion(catalogoRetenciones, subtotal, tipoRetencionIsr) : "0";
  const retItbis = tipoRetencionItbis ? calcularMontoRetencion(catalogoRetenciones, subtotal, tipoRetencionItbis) : "0";
  const tasa = moneda === "USD" ? tasaValida(texto(datos, "tasa", 20)) : null;
  if (moneda === "USD" && !tasa) return { estado: "tasa_requerida" };

  const proveedor = await consultarUna<{ tipo: string; nombre: string }>(
    `SELECT tipo, nombre FROM contabilidad.proveedor WHERE id = $1`,
    [proveedorId],
  );
  if (!proveedor) return { estado: "no_encontrado" };

  const solicitante = idOpcional(datos, "solicitante");
  const programa = texto(datos, "programa", 60) || null;
  // Costo por estudiante (0112): opcional. El pilar solo cuenta si hay estudiante.
  const estudiante = idOpcional(datos, "estudiante");
  if (estudiante && !esUuid(estudiante)) return { estado: "datos_invalidos" };
  const pilarCrudo = texto(datos, "pilar_costo", 20);
  if (estudiante && pilarCrudo && !esPilarCosto(pilarCrudo)) return { estado: "datos_invalidos" };
  const pilar = estudiante && esPilarCosto(pilarCrudo) ? pilarCrudo : null;

  const valores = [
    proveedorId, ncf, emision, vencimiento, moneda, tasa, subtotal, itbis, isr, retItbis,
    tipoRetencionIsr, tipoRetencionItbis,
    concepto, cuentaGastoId, categoria, fondo, idOpcional(datos, "proyecto"), solicitante, programa,
    estudiante, pilar,
  ];
  return { estado: "ok", valores, proveedorId, proveedor: proveedor.nombre, ncf, subtotal };
}

export async function insertarFactura(cliente: PoolClient, valores: readonly unknown[], usuarioId: string, solicitudId: string | null = null): Promise<string> {
  const { rows } = await cliente.query<{ id: string }>(
    `INSERT INTO contabilidad.factura_proveedor
       (numero, proveedor_id, ncf, fecha_emision, fecha_vencimiento, periodo_id, moneda, tasa,
        subtotal, itbis, retencion_isr, retencion_itbis, tipo_retencion_isr, tipo_retencion_itbis,
        concepto, cuenta_gasto_id, categoria_id, fondo_id, proyecto_id, solicitante_id,
        programa_codigo, estudiante_id, pilar_costo, solicitud_id, creado_por)
     VALUES (contabilidad.siguiente_numero('FP'), $1, $2, $3, $4, contabilidad.periodo_para($3),
             $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
     RETURNING id`,
    [...valores, solicitudId, usuarioId],
  );
  return rows[0].id;
}

/** Traduce el error de guardar. Una factura repetida deja además una alerta para el auditor. */
export async function errorDeFactura(
  error: unknown,
  contexto: ContextoTransaccion,
  factura: Pick<FacturaLista, "proveedorId" | "proveedor" | "ncf" | "subtotal">,
): Promise<EstadoProveedor> {
  const mensaje = error instanceof Error ? error.message : "";
  if (mensaje.includes("falta el NCF")) return { estado: "ncf_requerido" };
  if (mensaje.includes("factura_proveedor_proveedor_id_ncf_key")) {
    // Si la que choca está anulada no es un posible doble cobro: solo se avisa a quien la teclea, sin alerta al auditor.
    const vigente = await consultarUna(
      `SELECT 1 FROM contabilidad.factura_proveedor WHERE proveedor_id = $1 AND ncf = $2 AND estado <> 'anulada'`,
      [factura.proveedorId, factura.ncf],
    );
    if (!vigente) return { estado: "factura_duplicada" };
    // Transacción aparte: la de la factura ya se deshizo.
    await enTransaccionComo(contexto, (cliente) =>
      cliente.query(
        `INSERT INTO contabilidad.alerta (tipo, severidad, tabla, registro_id, detalle)
         VALUES ('factura_duplicada', 'media', 'proveedor', $1,
                 jsonb_build_object('ncf', $2::text, 'proveedor', $3::text, 'subtotal', $4::text))`,
        [factura.proveedorId, factura.ncf, factura.proveedor, factura.subtotal],
      ),
    ).catch((e) => console.error("[contabilidad] no se pudo registrar la alerta", e));
    return { estado: "factura_duplicada" };
  }
  if (mensaje.includes("idx_factura_proveedor_solicitud_activa")) {
    return { estado: "factura_duplicada" };
  }
  if (mensaje.includes("factura_proveedor_check") || mensaje.includes("check constraint")) {
    return { estado: "monto_invalido" };
  }
  const deCodigo = await errorDeCodigoSql(error);
  if (deCodigo) return deCodigo;
  return { estado: estadoDeError(error) };
}
