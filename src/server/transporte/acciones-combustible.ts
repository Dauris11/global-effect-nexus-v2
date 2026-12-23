"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { SALTO_MAXIMO_KM } from "@/lib/combustible";
import { consultarUna } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { borrarDocumento, subirMaterial } from "@/lib/supabase/almacen";
import { leerArchivo } from "@/server/subidas/leer";
import { choferesActivos, ultimoOdometro } from "./combustible";

/**
 * Cargas de combustible de la guagua (0211). Solo registro (decisión del usuario): nada de pagos, rendiciones
 * ni asientos. Las registra contabilidad
 * (0227): el chofer no usa el portal para esto. Nada se borra: una carga mal anotada se
 * anula con motivo, que la saca del rendimiento y deja el rastro.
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

  if (!(await choferesActivos()).some((c) => c.id === chofer)) return { estado: "chofer_invalido" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > claveDia()) return { estado: "fecha_invalida" };
  if (galones === null || galones <= 0 || galones >= 200) return { estado: "galones_invalidos" };
  if (monto === null || monto < 0 || monto >= 1e8) return { estado: "monto_invalido" };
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
    const fila = await consultarUna<{ id: string }>(
      `INSERT INTO transporte_carga_combustible (chofer_id, fecha, galones, monto, odometro, estacion, recibo_ruta, recibo_nombre, nota, registrado_por)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [chofer, fecha, galones, monto, odometro, estacion, ruta, nombre, nota, usuario.id],
    );
    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.combustible_registrado",
      entidad: "transporte_carga_combustible",
      entidadId: fila?.id,
      datos: { fecha, galones, monto, odometro },
    });
  } catch (error) {
    if (ruta) await borrarDocumento(ruta);
    console.error("[transporte] no se pudo registrar la carga", error);
    return { estado: "error" };
  }

  await leido.soltar();
  revalidatePath("/[locale]/contabilidad/combustible", "page");

  return { estado: "ok" };
}

/** Anula una carga con motivo. */
export async function anularCarga(id: string, motivo: string): Promise<{ ok: boolean }> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  const texto = motivo.trim().slice(0, 300);

  if (!/^[0-9a-f-]{36}$/i.test(id) || texto.length < 3) return { ok: false };

  const fila = await consultarUna<{ id: string }>(
    `UPDATE transporte_carga_combustible
        SET anulada_en = now(), anulada_por = $2, motivo_anulacion = $3
      WHERE id = $1 AND anulada_en IS NULL
      RETURNING id`,
    [id, usuario.id, texto],
  );

  if (!fila) return { ok: false };

  await registrar({
    usuarioId: usuario.id,
    accion: "transporte.combustible_anulado",
    entidad: "transporte_carga_combustible",
    entidadId: id,
    datos: { motivo: texto },
  });
  revalidatePath("/[locale]/contabilidad/combustible", "page");

  return { ok: true };
}
