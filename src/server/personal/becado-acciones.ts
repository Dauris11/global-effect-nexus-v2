"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";

import { grupoPermitido } from "@/server/expedientes/grupo";

import { pasarABecadoEnBase } from "./pasar-a-becado";

export type EstadoBecado = { estado: "inicial" | "ok" | "no_permitido" | "no_externo" | "faltan_datos" | "expediente_repetido" | "grupo_invalido" | "error"; estudianteId?: string };

/** Hacen falta los dos permisos: cambia una cuenta y abre un expediente. */
export async function pasarABecado(_previo: EstadoBecado, datos: FormData): Promise<EstadoBecado> {
  const usuario = await requerirPermiso("usuarios.administrar");

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };
  const usuarioId = String(datos.get("usuario") ?? "");
  const fecha = String(datos.get("fecha_ingreso") ?? "");
  const grupo = Number(datos.get("grupo") || 0) || null;

  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(usuarioId)) return { estado: "no_externo" };
  if (!(await grupoPermitido(grupo))) return { estado: "grupo_invalido" };

  try {
    const r = await enTransaccion((cliente) =>
      pasarABecadoEnBase(cliente, {
        usuarioId,
        autorId: usuario.id,
        fecha: /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : claveDia(),
        grupo,
        datos,
      }),
    );

    if (r.motivo !== "ok") return { estado: r.motivo };
    await registrar({ usuarioId: usuario.id, accion: "expediente.externo_a_becado", entidad: "estudiante", entidadId: r.estudianteId, datos: { nombre: r.nombre } });
    revalidatePath("/[locale]/configuracion/usuarios", "layout");
    revalidatePath("/[locale]/estudiantes/expedientes", "page");

    return { estado: "ok", estudianteId: r.estudianteId };
  } catch (error) {
    console.error("[personal] no se pudo pasar a becado", error);

    return { estado: "error" };
  }
}
