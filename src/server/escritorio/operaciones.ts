import { createHash } from "node:crypto";
import type { PoolClient } from "pg";

import type { UsuarioSesion } from "@/lib/auth";
import { leerLineasJson, validarLineas } from "@/lib/contabilidad/asientos";
import { redondear } from "@/lib/contabilidad/cajas";
import { esFechaIso, esUuid } from "@/lib/contabilidad/formato";
import { enTransaccionComo, type ContextoTransaccion } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { REGLAS, tiposQuePuedeCrear } from "@/lib/solicitudes";
import { crearAsientoManual } from "@/server/contabilidad/asientos/registro";
import { ErrorCodigosTransaccion } from "@/server/contabilidad/codigos-transaccion/asiento";
import { RechazoDonacion, registrarDonacionEn } from "@/server/contabilidad/donaciones/registro";
import { insertarProveedor, leerProveedor } from "@/server/contabilidad/proveedores/registro";
import { adjuntoSubido, type AdjuntoDeApp } from "@/server/escritorio/adjuntos";
import { FechaPasada, insertarSolicitud, leerCampos } from "@/server/solicitudes/registro";
import { clavePago } from "@/server/transporte/combustible-dinero";
import { insertarCarga, revisarCarga } from "@/server/transporte/combustible-registro";
import { claveDeErrorCaja, registrarEgresoEn, registrarGastoEn, registrarIngresoEn } from "@/server/contabilidad/cajas/registro";
import { errorDeFactura, insertarFactura, prepararFactura, type FacturaLista } from "@/server/contabilidad/proveedores/factura-borrador";

/**
 * Sube a la base lo que se registró en la app de Windows. Cada operación va en su transacción junto con su fila de
 * `sync_operacion`: o quedan las dos o ninguna, así que reintentar nunca duplica dinero.
 */

export const TIPOS_OPERACION = [
  "caja_ingreso", "caja_egreso", "caja_chica_gasto", "factura_borrador", "solicitud_pago", "donacion", "combustible", "proveedor", "asiento_borrador",
] as const;
export type TipoOperacion = (typeof TIPOS_OPERACION)[number];

/** El mismo permiso que pide cada una en el portal. */
export function puedeOperar(usuario: UsuarioSesion, tipo: TipoOperacion): boolean {
  if (tipo === "asiento_borrador") return usuarioTienePermiso(usuario, "contabilidad.asiento_manual");
  if (tipo === "solicitud_pago") return tiposQuePuedeCrear(usuario).includes("gasto");
  return usuarioTienePermiso(usuario, "contabilidad.registrar");
}

/** `numero` falta en lo que no lleva: un proveedor o una carga de combustible. */
export type Resultado = { id: string; numero?: number; comprobante?: string | null };
export type RespuestaOperacion =
  /** `distinta`: ya había subido con otros datos; la corrección no se aplicó. */
  | { id: string; estado: "aplicada"; resultado: Resultado; distinta?: true }
  /** La regla no lo permite: la persona tiene que corregirla. */
  | { id: string; estado: "rechazada"; error: string }
  /** Falló algo pasajero: la app lo vuelve a intentar sola. */
  | { id: string; estado: "reintentar" };

const cadena = (v: unknown, maximo = 200) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, maximo) : "");

const desgloseDe = (v: unknown) =>
  Array.isArray(v) ? v.slice(0, 30).map((d) => ({ denominacion: Number(d?.denominacion), cantidad: Math.trunc(Number(d?.cantidad)) })) : [];

/** Solo estos campos llegan a la factura: ni aprobar, ni solicitud, ni estudiante se aceptan desde la PC. */
const CAMPOS_FACTURA = ["proveedor", "ncf", "fecha_emision", "fecha_vencimiento", "moneda", "tasa", "subtotal", "itbis", "exento_itbis", "tipo_retencion_isr", "tipo_retencion_itbis", "cuenta_gasto_id", "concepto"] as const;

/** Nunca la cuenta bancaria: cambiarla pide otro permiso y se hace en el portal. */
const CAMPOS_PROVEEDOR = ["tipo", "proposito", "identificacion", "nombre", "nombre_comercial", "actividad_economica", "contacto", "telefono", "email", "direccion", "condiciones"] as const;

async function movimiento(cliente: PoolClient, id: string): Promise<Resultado> {
  const { rows } = await cliente.query<Resultado>(
    `SELECT id, numero::int AS numero, comprobante_numero AS comprobante FROM contabilidad.caja_movimiento WHERE id = $1`,
    [id],
  );
  return rows[0];
}

export async function aplicarOperacion(usuario: UsuarioSesion, contexto: ContextoTransaccion, dispositivoId: string, cruda: unknown): Promise<RespuestaOperacion> {
  const op = (cruda ?? {}) as { id?: unknown; tipo?: unknown; registradaEn?: unknown; datos?: unknown };
  const id = cadena(op.id, 40);
  const tipo = op.tipo as TipoOperacion;
  const d = (op.datos && typeof op.datos === "object" ? op.datos : {}) as Record<string, unknown>;
  const registrada = new Date(cadena(op.registradaEn, 40));

  if (!esUuid(id) || !TIPOS_OPERACION.includes(tipo) || Number.isNaN(registrada.getTime())) return { id, estado: "rechazada", error: "datos_invalidos" };
  if (!puedeOperar(usuario, tipo)) return { id, estado: "rechazada", error: "no_permitido" };

  const huella = createHash("sha256").update(JSON.stringify([tipo, Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1))])).digest("hex");
  let factura: FacturaLista | null = null;

  try {
    if (tipo === "factura_borrador") {
      const formulario = new FormData();
      for (const campo of CAMPOS_FACTURA) formulario.set(campo, cadena(d[campo]));
      const lista = await prepararFactura(formulario);
      if (lista.estado === "ok") factura = lista;
      // Aunque ya no sea válida, puede haber subido antes: se mira primero si existe.
      else return (await yaSubida(usuario, contexto, id, huella)) ?? { id, estado: "rechazada", error: lista.estado };
    }

    return await enTransaccionComo(contexto, async (cliente): Promise<RespuestaOperacion> => {
      // Dos envíos simultáneos de la misma operación: el segundo espera aquí a que el primero termine.
      const { rowCount } = await cliente.query(
        `INSERT INTO sync_operacion (id, usuario_id, dispositivo_id, tipo, huella, registrada_en) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [id, usuario.id, dispositivoId, tipo, huella, registrada],
      );
      if (!rowCount) return (await buscarSubida(cliente, usuario.id, id, huella)) ?? { id, estado: "reintentar" };

      const resultado = await guardar(cliente, usuario, tipo, id, d, factura);

      await cliente.query(`UPDATE sync_operacion SET resultado = $2::jsonb WHERE id = $1`, [id, JSON.stringify(resultado)]);
      return { id, estado: "aplicada", resultado };
    });
  } catch (error) {
    const clave = error instanceof RechazoOperacion ? error.clave : factura ? (await errorDeFactura(error, contexto, factura)).estado : claveDeError(tipo, error);
    return clave === "error" ? { id, estado: "reintentar" } : { id, estado: "rechazada", error: clave };
  }
}

class RechazoOperacion extends Error {
  constructor(readonly clave: string) {
    super(clave);
  }
}

/** Lo que no se reconozca queda en "error" y se reintenta; un dato que la base nunca va a aceptar vuelve a la persona. */
function claveDeError(tipo: TipoOperacion, error: unknown): string {
  if (tipo.startsWith("caja")) return claveDeErrorCaja(error);
  if (error instanceof RechazoDonacion) return error.clave;
  if (error instanceof FechaPasada) return "fecha_pasada";
  if (error instanceof ErrorCodigosTransaccion) return "codigo_sin_cuenta";
  const pago = tipo === "combustible" ? clavePago(error) : null;
  if (pago) return pago;
  const mensaje = error instanceof Error ? error.message : String(error);
  if (mensaje.includes("período contable está cerrado")) return "periodo_cerrado";
  if (mensaje.includes("proveedor_identificacion_key")) return "identificacion_repetida";
  if (mensaje.includes("descuadrado")) return "descuadrado";
  // Referencia que ya no existe, valor fuera de regla o mal escrito: reintentar no lo arregla.
  if (["23503", "23514", "22P02", "22007", "22008", "22003"].includes((error as { code?: string }).code ?? "")) return "datos_invalidos";
  console.error("[escritorio]", tipo, error);
  return "error";
}

const formularioDe = (d: Record<string, unknown>, campos: readonly string[], fijos: Record<string, string> = {}) => {
  const f = new FormData();
  for (const campo of campos) f.set(campo, cadena(d[campo], 2000));
  for (const [campo, valor] of Object.entries(fijos)) f.set(campo, valor);
  return f;
};

/** Con qué se guarda cada clase. Corre dentro de la transacción que ya anotó la operación. */
async function guardar(cliente: PoolClient, usuario: UsuarioSesion, tipo: TipoOperacion, id: string, d: Record<string, unknown>, factura: FacturaLista | null): Promise<Resultado> {
  const numeroDe = async (sql: string, fila: string) => (await cliente.query<{ numero: number }>(sql, [fila])).rows[0]?.numero;
  const conFoto = async (): Promise<AdjuntoDeApp | null> => {
    if (!d.adjunto) return null;
    const foto = await adjuntoSubido(usuario.id, tipo, id, d.adjunto as Record<string, unknown>);
    if (!foto) throw new RechazoOperacion("foto_perdida");
    return foto;
  };
  const monto = redondear(Number(d.monto));
  const fecha = cadena(d.fecha, 10);
  const comun = { cajaId: cadena(d.cajaId, 40), fecha, concepto: cadena(d.concepto), monto, desglose: desgloseDe(d.desglose) };

  switch (tipo) {
    case "caja_ingreso":
      return movimiento(cliente, await registrarIngresoEn(cliente, usuario.id, { ...comun, cuentaIngresoId: cadena(d.cuentaId, 40) }));

    case "caja_egreso":
      return movimiento(cliente, await registrarEgresoEn(cliente, usuario.id, { ...comun, cuentaEgresoId: cadena(d.cuentaId, 40) }));

    case "caja_chica_gasto": {
      const comprobanteManual = cadena(d.comprobante, 40).toUpperCase();
      const foto = await conFoto();
      return movimiento(cliente, await registrarGastoEn(cliente, usuario.id, {
        ...comun,
        entregadoA: cadena(d.entregadoA, 160),
        facturaConComprobante: comprobanteManual !== "",
        comprobanteManual,
        categoriaId: cadena(d.cuentaId, 40) || null,
        adjuntoRuta: foto?.ruta ?? null,
      }));
    }

    case "factura_borrador": {
      if (!factura) throw new Error("la factura llegó sin preparar");
      const foto = await conFoto();
      const facturaId = await insertarFactura(cliente, factura.valores, usuario.id);
      if (foto) {
        await cliente.query(
          `INSERT INTO contabilidad.factura_adjunto (factura_id, ruta, nombre, tipo_mime, tamano, sha256, subido_por) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [facturaId, foto.ruta, foto.nombre, foto.mime, foto.tamano, foto.sha256, usuario.id],
        );
      }
      return { id: facturaId, numero: await numeroDe(`SELECT numero::int AS numero FROM contabilidad.factura_proveedor WHERE id = $1`, facturaId) };
    }

    case "solicitud_pago": {
      const campos = leerCampos(formularioDe(d, ["titulo", "detalle", "monto", "fecha"]), "gasto");
      if (typeof campos === "string") throw new RechazoOperacion("datos_invalidos");
      const solicitudId = await insertarSolicitud(cliente, {
        ...campos, tipo: "gasto", solicitanteId: usuario.id, estudianteId: null, requiereDireccion: REGLAS.gasto.direccion(campos.monto),
      });
      return { id: solicitudId, numero: await numeroDe(`SELECT folio::int AS numero FROM solicitud WHERE id = $1`, solicitudId) };
    }

    case "donacion": {
      const clase = d.clase === "especie" ? "especie" : "efectivo";
      const moneda = d.moneda === "USD" ? "USD" : "DOP";
      const tasa = moneda === "USD" ? Number(d.tasa) : 1;
      const descripcionEspecie = cadena(d.descripcion, 500);
      const cuentaBancariaId = cadena(d.bancoId, 40);
      if (!esFechaIso(fecha) || !esUuid(cadena(d.tercero, 40)) || !esUuid(cadena(d.fondo, 40))) throw new RechazoOperacion("datos_invalidos");
      if (!(monto > 0 && monto < 1e12)) throw new RechazoOperacion("monto_invalido");
      // Aquí no hay tasa por defecto: un dólar mal convertido descuadra el ingreso y nadie lo vería.
      if (!(tasa > 0 && tasa < 1000)) throw new RechazoOperacion("tasa_requerida");
      if (clase === "especie" ? !descripcionEspecie : !esUuid(cuentaBancariaId)) throw new RechazoOperacion("datos_invalidos");
      const donacionId = await registrarDonacionEn(cliente, usuario.id, {
        terceroId: cadena(d.tercero, 40), fecha, clase, moneda, tasa, monto, fondoId: cadena(d.fondo, 40),
        tratamiento: d.tratamiento === "gravado" ? "gravado" : "exento",
        ...(clase === "especie" ? { descripcionEspecie } : { cuentaBancariaId }),
        notas: cadena(d.notas, 500),
      });
      return { id: donacionId, numero: await numeroDe(`SELECT numero::int AS numero FROM contabilidad.donacion WHERE id = $1`, donacionId) };
    }

    case "combustible": {
      const banco = cadena(d.bancoId, 40);
      const caja = esUuid(comun.cajaId) ? (await cliente.query<{ tipo: "caja" | "caja_chica" }>(`SELECT tipo FROM contabilidad.caja WHERE id = $1`, [comun.cajaId])).rows[0] : null;
      const opcional = (v: unknown) => (cadena(v) === "" ? null : Number(cadena(v)));
      const carga = await revisarCarga({
        chofer: cadena(d.chofer, 40), fecha, galones: opcional(d.galones), monto, odometro: opcional(d.odometro), estacion: cadena(d.estacion), nota: cadena(d.nota, 500),
        ncf: cadena(d.ncf, 13), origen: caja ? { tipo: caja.tipo, id: comun.cajaId } : esUuid(banco) ? { tipo: "banco", id: banco } : null, desglose: comun.desglose,
      });
      if ("error" in carga) throw new RechazoOperacion(carga.error);
      return { id: await insertarCarga(cliente, usuario.id, carga, await conFoto()) };
    }

    case "proveedor": {
      const ficha = leerProveedor(formularioDe(d, CAMPOS_PROVEEDOR, { estado: "activo" }));
      if (ficha.estado !== "ok") throw new RechazoOperacion(ficha.estado);
      return { id: await insertarProveedor(cliente, ficha.valores, usuario.id, id) };
    }

    case "asiento_borrador": {
      if (!esFechaIso(fecha) || comun.concepto.length < 3) throw new RechazoOperacion("datos_invalidos");
      const entrada = leerLineasJson(JSON.stringify(d.lineas ?? null));
      const revisadas = entrada && validarLineas(entrada);
      if (!revisadas) throw new RechazoOperacion("datos_invalidos");
      if (!revisadas.ok) throw new RechazoOperacion(revisadas.error ?? "datos_invalidos");
      const asientoId = await crearAsientoManual(cliente, fecha, comun.concepto, revisadas.lineas ?? []);
      if (!asientoId) throw new RechazoOperacion("cuenta_no_permitida");
      return { id: asientoId, numero: await numeroDe(`SELECT numero::int AS numero FROM contabilidad.asiento WHERE id = $1`, asientoId) };
    }
  }
}

async function buscarSubida(cliente: PoolClient, usuarioId: string, id: string, huella: string): Promise<RespuestaOperacion | null> {
  const { rows } = await cliente.query<{ usuario_id: string; huella: string; resultado: Resultado }>(
    `SELECT usuario_id, huella, resultado FROM sync_operacion WHERE id = $1`,
    [id],
  );
  const previa = rows[0];
  if (!previa) return null;
  if (previa.usuario_id !== usuarioId) return { id, estado: "rechazada", error: "no_permitido" };
  return { id, estado: "aplicada", resultado: previa.resultado, ...(previa.huella !== huella && { distinta: true as const }) };
}

const yaSubida = (usuario: UsuarioSesion, contexto: ContextoTransaccion, id: string, huella: string) =>
  enTransaccionComo(contexto, (cliente) => buscarSubida(cliente, usuario.id, id, huella));
