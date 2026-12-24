"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { esRolTotal } from "@/lib/rbac";
import { guardarPlanEn, leerPlan, type ErrorPlan } from "@/server/servicios/planes";

export type EstadoPlan = { estado: "inicial" | "ok" | "no_permitido" | "error" | ErrorPlan };

/** Anota el plan contratado de un servicio. Ver la pantalla se puede conceder a alguien más; escribir es de owner y developer. */
export async function guardarPlanServicio(_previo: EstadoPlan, datos: FormData): Promise<EstadoPlan> {
  const usuario = await requerirPermiso("servicios.leer");

  if (!esRolTotal(usuario.rol)) return { estado: "no_permitido" };

  const leido = leerPlan(datos);

  if ("error" in leido) return { estado: leido.error };

  try {
    const antes = await enTransaccion((c) => guardarPlanEn(c, leido.ok, usuario.id));

    await registrar({ usuarioId: usuario.id, accion: "servicio_plan.editado", entidad: "servicio_plan", datos: { antes, despues: leido.ok } });
    revalidatePath("/[locale]/configuracion/servicios", "page");

    return { estado: "ok" };
  } catch (error) {
    console.error("[servicios] no se pudo guardar el plan", error);

    return { estado: "error" };
  }
}
