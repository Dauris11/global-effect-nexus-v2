"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirBeneficiosBeca, requerirUsuario } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MES_SERVICIO } from "@/lib/servicio-mensual";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";

import { abrirLista, cerrarLista, codigoActual, marcarPorCodigo, presentesDelMes, type ResultadoAsistencia } from "./asistencia";

export type EstadoLista = { codigo: string | null; presentes: string[] };

/** El equipo: abrir o cerrar la lista y leer cómo va. Todo pide `operaciones.escribir`, igual que la planilla. */
async function equipo(mes: string) {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "operaciones.escribir") && MES_SERVICIO.test(mes) ? usuario : null;
}

const leer = async (mes: string): Promise<EstadoLista> => {
  const [codigo, presentes] = await Promise.all([codigoActual(mes), presentesDelMes(mes)]);

  return { codigo, presentes };
};

export async function estadoDeLista(mes: string): Promise<EstadoLista | null> {
  return (await equipo(mes)) ? leer(mes) : null;
}

export async function alternarLista(mes: string, abrir: boolean): Promise<EstadoLista | null> {
  const usuario = await equipo(mes);

  if (!usuario) return null;
  await (abrir ? abrirLista(mes, usuario.id) : cerrarLista(mes));
  await registrar({ usuarioId: usuario.id, accion: abrir ? "reunion_mensual.lista_abierta" : "reunion_mensual.lista_cerrada", entidad: "registro_servicio", datos: { mes } });
  if (!abrir) revalidatePath("/[locale]/operaciones/servicios-mensuales", "page");

  return leer(mes);
}

/** El estudiante, al abrir el QR. Quién es sale de su sesión: el enlace no lleva a nadie dentro. */
export async function marcarMiAsistencia(mes: string, codigo: string): Promise<ResultadoAsistencia | "error"> {
  const usuario = await requerirBeneficiosBeca();

  if (!MES_SERVICIO.test(mes) || codigo.length > 64) return "codigo";

  try {
    const estudiante = await estudianteDeUsuario(usuario.id);
    const r = await marcarPorCodigo(estudiante.id, mes, codigo);

    if (r === "ok") {
      await registrar({ usuarioId: usuario.id, accion: "reunion_mensual.asistencia_qr", entidad: "registro_servicio", datos: { mes, estudianteId: estudiante.id } });
      revalidatePath("/[locale]/portal/estudiante/servicio-mensual", "page");
      revalidatePath("/[locale]/inicio", "page");
    }

    return r;
  } catch (error) {
    console.error("[reunion mensual] no se pudo marcar la asistencia", error);

    return "error";
  }
}
