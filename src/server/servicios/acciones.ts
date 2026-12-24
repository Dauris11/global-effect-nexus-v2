"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { esRolTotal } from "@/lib/rbac";
import { TOPE_TOTAL } from "@/lib/gastos-servicios";
import { guardarMontosEn, leerMontos } from "@/server/servicios/gastos";
import { guardarPlanEn, leerPlan, type ErrorPlan } from "@/server/servicios/planes";

export type EstadoPlan = { estado: "inicial" | "ok" | "no_permitido" | "error" | "monto" | ErrorPlan };

/** Anota el plan contratado de un servicio. Ver la pantalla se puede conceder a alguien más; escribir es de owner y developer. */
export async function guardarPlanServicio(_previo: EstadoPlan, datos: FormData): Promise<EstadoPlan> {
  const usuario = await requerirPermiso("servicios.leer");

  if (!esRolTotal(usuario.rol)) return { estado: "no_permitido" };

  const leido = leerPlan(datos);

  if ("error" in leido) return { estado: leido.error };

  const montos = leerMontos(leido.ok.clave, datos);

  if (montos === "monto") return { estado: "monto" };

  try {
    const antes = await enTransaccion(async (c) => {
      await guardarMontosEn(c, leido.ok.clave, montos, usuario.realId);

      return guardarPlanEn(c, leido.ok, usuario.realId);
    });

    await registrar({ usuarioId: usuario.realId, accion: "servicio_plan.editado", entidad: "servicio_plan", datos: { antes, despues: leido.ok, montos } });
    revalidatePath("/[locale]/configuracion/ia", "page");

    return { estado: "ok" };
  } catch (error) {
    console.error("[servicios] no se pudo guardar el plan", error);

    return { estado: "error" };
  }
}

/** Desde cuánto avisar por la suma de todos los servicios. Vacío: sin tope. */
export async function guardarTopeTotal(_previo: EstadoPlan, datos: FormData): Promise<EstadoPlan> {
  const usuario = await requerirPermiso("servicios.leer");

  if (!esRolTotal(usuario.rol)) return { estado: "no_permitido" };

  const montos = leerMontos(TOPE_TOTAL, datos);

  if (montos === "monto") return { estado: "monto" };

  try {
    await enTransaccion((c) => guardarMontosEn(c, TOPE_TOTAL, { tope: montos.tope }, usuario.realId));
    await registrar({ usuarioId: usuario.realId, accion: "servicio_tope_total.editado", entidad: "parametro_institucional", datos: { tope: montos.tope } });
    revalidatePath("/[locale]/configuracion/ia", "page");

    return { estado: "ok" };
  } catch (error) {
    console.error("[servicios] no se pudo guardar el tope", error);

    return { estado: "error" };
  }
}
