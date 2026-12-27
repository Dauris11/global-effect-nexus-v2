"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { MOTIVO_MINIMO_ANULAR, type ErrorPagoCombustible, type OrigenCombustible } from "@/lib/combustible";
import { enTransaccionComo } from "@/lib/db";
import { borrarDocumento, subirMaterial } from "@/lib/supabase/almacen";
import { contextoDe } from "@/server/contabilidad/sesion";
import { leerArchivo } from "@/server/subidas/leer";
import { anularPago, clavePago } from "./combustible-dinero";
import { insertarCarga, revisarCarga, type ErrorCarga } from "./combustible-registro";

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
    | "recibo_invalido"
    | ErrorCarga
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

  const origen = origenDe(datos.get("origen"));
  const odometroEscrito = String(datos.get("odometro") ?? "").trim() !== "";
  const odometro = numero(datos.get("odometro"));
  // Opcional, pero si se escribió algo tiene que ser un número: no se descarta en silencio.
  if (odometroEscrito && odometro === null) return { estado: "odometro_invalido" };

  const revisada = await revisarCarga({
    chofer: String(datos.get("chofer") ?? ""),
    fecha: String(datos.get("fecha") ?? "").trim(),
    galones: numero(datos.get("galones")),
    monto: numero(datos.get("monto")),
    odometro,
    estacion: String(datos.get("estacion") ?? ""),
    nota: String(datos.get("nota") ?? ""),
    ncf: String(datos.get("ncf") ?? ""),
    origen,
    desglose: desgloseDe(datos.get("desglose")),
  });
  if ("error" in revisada) return { estado: revisada.error, ultimo: revisada.ultimo };
  const { fecha, galones, monto } = revisada;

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
    const id = await enTransaccionComo(await contextoDe(usuario), (cliente) => insertarCarga(cliente, usuario.id, revisada, ruta ? { ruta, nombre } : null));
    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.combustible_registrado",
      entidad: "transporte_carga_combustible",
      entidadId: id,
      datos: { fecha, galones, monto, odometro, origen: revisada.origen.tipo },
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
