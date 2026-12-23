"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { MOTIVO_MINIMO_ANULAR, SALTO_MAXIMO_KM, type ErrorPagoCombustible, type OrigenCombustible } from "@/lib/combustible";
import { ncfValido } from "@/lib/contabilidad/identificacion";
import { enTransaccionComo } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { borrarDocumento, subirMaterial } from "@/lib/supabase/almacen";
import { contextoDe } from "@/server/contabilidad/sesion";
import { leerArchivo } from "@/server/subidas/leer";
import { choferesActivos, ultimoOdometro } from "./combustible";
import { anularPago, clavePago, pagarCarga } from "./combustible-dinero";

/**
 * Cargas de combustible de la guagua (0211). Las registra contabilidad (0227): el chofer no usa el portal para
 * esto. Cada carga descuenta su dinero de la caja o del banco que se elija (0228). Nada se borra: una carga mal
 * anotada se anula con motivo, que devuelve el dinero, la saca del rendimiento y deja el rastro.
 */

export type EstadoCarga = {
  estado:
    | "inicial"
    | "ok"
    | "invalida"
    | "galones_invalidos"
    | "monto_invalido"
    | "odometro_invalido"
    | "odometro_retrocede"
    | "fecha_invalida"
    | "recibo_invalido"
    | "chofer_invalido"
    | "ncf_invalido"
    | ErrorPagoCombustible
    | "error";
  ultimo?: number;
};

const FORMATOS_RECIBO: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

function numero(valor: FormDataEntryValue | null): number | null {
  const texto = String(valor ?? "").trim().replace(",", ".");
  if (!texto) return null;
  const n = Number(texto);

  return Number.isFinite(n) ? n : null;
}

/** «caja:uuid», como viaja en el selector «Pagado con». */
function origenDe(valor: FormDataEntryValue | null): { tipo: OrigenCombustible["tipo"]; id: string } | null {
  const [tipo, id] = String(valor ?? "").split(":");

  return (tipo === "caja_chica" || tipo === "caja" || tipo === "banco") && /^[0-9a-f-]{36}$/i.test(id ?? "") ? { tipo, id } : null;
}

function desgloseDe(valor: FormDataEntryValue | null): { denominacion: number; cantidad: number }[] {
  try {
    const leido: unknown = JSON.parse(String(valor ?? "[]"));

    return Array.isArray(leido) ? leido.slice(0, 40).map((d) => ({ denominacion: Number(d?.denominacion), cantidad: Number(d?.cantidad) })) : [];
  } catch {
    return [];
  }
}

function refrescar() {
  revalidatePath("/[locale]/contabilidad", "layout");
}

export async function registrarCarga(_previo: EstadoCarga, datos: FormData): Promise<EstadoCarga> {
  const usuario = await requerirPermiso("contabilidad.registrar");

  const chofer = String(datos.get("chofer") ?? "");
  const fecha = String(datos.get("fecha") ?? "").trim();
  const galones = numero(datos.get("galones"));
  const monto = numero(datos.get("monto"));
  const odometroEscrito = String(datos.get("odometro") ?? "").trim() !== "";
  const odometro = numero(datos.get("odometro"));
  const estacion = String(datos.get("estacion") ?? "").trim().slice(0, 120) || null;
  const nota = String(datos.get("nota") ?? "").trim().slice(0, 500) || null;

  const origen = origenDe(datos.get("origen"));
  const ncf = String(datos.get("ncf") ?? "").trim().toUpperCase() || null;

  const quien = (await choferesActivos()).find((c) => c.id === chofer);
  if (!quien) return { estado: "chofer_invalido" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > claveDia()) return { estado: "fecha_invalida" };
  if (galones === null || galones <= 0 || galones >= 200) return { estado: "galones_invalidos" };
  if (monto === null || monto <= 0 || monto >= 1e8) return { estado: "monto_invalido" };
  if (!origen) return { estado: "origen_invalido" };
  if (ncf && !ncfValido(ncf)) return { estado: "ncf_invalido" };
  // Opcional, pero si se escribió algo tiene que ser un número: no se descarta en silencio.
  if (odometroEscrito && (odometro === null || !Number.isInteger(odometro) || odometro < 0 || odometro > 9_999_999)) {
    return { estado: "odometro_invalido" };
  }

  // El odómetro solo sube; un salto enorme es un dígito de más. Se compara con lo último conocido.
  const ultimo = odometro === null ? null : await ultimoOdometro();
  if (odometro !== null && ultimo !== null && (odometro < ultimo || odometro - ultimo > SALTO_MAXIMO_KM)) {
    return { estado: "odometro_retrocede", ultimo };
  }

  const leido = await leerArchivo(datos, "recibo", usuario.id);
  if (leido.invalido) return { estado: "recibo_invalido" };
  let ruta: string | null = null;
  let nombre: string | null = null;

  if (leido.archivo) {
    const extension = leido.archivo.name.split(".").pop()?.toLowerCase() ?? "";
    if (!(extension in FORMATOS_RECIBO)) return { estado: "recibo_invalido" };
    ruta = `combustible/${crypto.randomUUID()}.${extension === "jpeg" ? "jpg" : extension}`;
    nombre = leido.archivo.name.slice(0, 200);
    const subida = await subirMaterial(ruta, leido.archivo, FORMATOS_RECIBO[extension]);
    if (!subida.ok) return { estado: "error" };
  }

  try {
    // Una sola transacción: o quedan la carga y su pago, o no queda nada.
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows } = await cliente.query<{ id: string }>(
        `INSERT INTO transporte_carga_combustible (chofer_id, fecha, galones, monto, odometro, estacion, recibo_ruta, recibo_nombre, nota, registrado_por)
         VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [chofer, fecha, galones, monto, odometro, estacion, ruta, nombre, nota, usuario.id],
      );

      await pagarCarga(cliente, {
        cargaId: rows[0].id,
        usuarioId: usuario.id,
        origen,
        fecha,
        monto,
        concepto: ["Combustible de la guagua", estacion].filter(Boolean).join(" · ").slice(0, 200),
        entregadoA: quien.nombre,
        ncf,
        desglose: desgloseDe(datos.get("desglose")),
      });

      return rows[0].id;
    });
    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.combustible_registrado",
      entidad: "transporte_carga_combustible",
      entidadId: id,
      datos: { fecha, galones, monto, odometro, origen: origen.tipo },
    });
  } catch (error) {
    if (ruta) await borrarDocumento(ruta);
    const clave = clavePago(error);
    if (clave) return { estado: clave };
    console.error("[transporte] no se pudo registrar la carga", error);
    return { estado: "error" };
  }

  await leido.soltar();
  refrescar();

  return { estado: "ok" };
}

/** Anula una carga con motivo y devuelve su dinero. Pide `aprobar`, como anular una factura. */
export async function anularCarga(id: string, motivo: string): Promise<{ ok: true } | { ok: false; error: ErrorPagoCombustible | "anular" }> {
  const usuario = await requerirPermiso("contabilidad.aprobar");
  const texto = motivo.trim().slice(0, 300);

  if (!/^[0-9a-f-]{36}$/i.test(id) || texto.length < MOTIVO_MINIMO_ANULAR) return { ok: false, error: "anular" };

  try {
    await enTransaccionComo(await contextoDe(usuario), (cliente) => anularPago(cliente, id, usuario.id, texto));
  } catch (error) {
    const clave = clavePago(error);
    if (!clave) console.error("[transporte] no se pudo anular la carga", error);
    return { ok: false, error: clave ?? "anular" };
  }

  await registrar({
    usuarioId: usuario.id,
    accion: "transporte.combustible_anulado",
    entidad: "transporte_carga_combustible",
    entidadId: id,
    datos: { motivo: texto },
  });
  refrescar();

  return { ok: true };
}
