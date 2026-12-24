"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { esRolTotal } from "@/lib/rbac";
import { guardarVozEn, proveedoresDeVoz } from "@/server/ia/voz";

/** `espera`: quedó guardada, pero este servidor no tiene la clave de esa voz. La base es compartida: puede sonar en otro. */
export type ResultadoVoz = "ok" | "espera" | "no_permitido" | "errorGuardar";

export async function elegirVozDeElly(idioma: "es" | "en", voz: string): Promise<ResultadoVoz> {
  const usuario = await requerirPermiso("servicios.leer");

  if (!esRolTotal(usuario.rol)) return "no_permitido";

  try {
    const guardada = await enTransaccion((c) => guardarVozEn(c, idioma, voz, usuario.realId));

    if (!guardada) return "errorGuardar";
    await registrar({ usuarioId: usuario.realId, accion: "voz_elly.elegida", entidad: "parametro_institucional", datos: { idioma, voz } });
    revalidatePath("/[locale]/configuracion/ia", "page");

    return proveedoresDeVoz().includes("cloudflare") ? "ok" : "espera";
  } catch (error) {
    console.error("[voz-elly] no se pudo guardar la voz", error);

    return "errorGuardar";
  }
}
