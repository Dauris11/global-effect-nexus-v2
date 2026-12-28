"use server";

import { requerirUsuario } from "@/lib/auth";

import { enviarASoporte, type ResultadoReporte } from "./envio";

export type EstadoReporte = { estado: "inicial" | ResultadoReporte };

/** Reportar un error, sugerir un cambio o escribir desde Ayuda. Abierta a toda cuenta. */
export async function enviarReporte(_previo: EstadoReporte, datos: FormData): Promise<EstadoReporte> {
  const usuario = await requerirUsuario();
  const campo = (nombre: string) => String(datos.get(nombre) ?? "");

  try {
    return { estado: await enviarASoporte(usuario, { tipo: campo("tipo"), mensaje: campo("mensaje"), destino: campo("destino") || "principal", pantalla: campo("pantalla") }) };
  } catch (error) {
    console.error("[soporte] no se pudo enviar", error);

    return { estado: "error" };
  }
}
