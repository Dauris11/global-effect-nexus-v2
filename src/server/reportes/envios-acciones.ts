"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { FORMATOS_ENVIO, FRECUENCIAS_ENVIO, REPORTES_ENVIABLES } from "@/lib/reportes-envio";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";

import { guardarEnvio, puedeRecibir } from "./envios";

export type EstadoEnvio = { estado: "inicial" | "ok" | "no_permitido" | "invalido" | "persona_sin_acceso" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cada quien programa los suyos; para otra persona hace falta administrar usuarios, y ella tiene que poder ver ese reporte. */
export async function programarEnvio(_previo: EstadoEnvio, datos: FormData): Promise<EstadoEnvio> {
  const usuario = await requerirUsuario();
  const reporte = REPORTES_ENVIABLES.find((r) => r === datos.get("reporte"));
  const formato = FORMATOS_ENVIO.find((r) => r === datos.get("formato"));
  const frecuencia = FRECUENCIAS_ENVIO.find((r) => r === datos.get("frecuencia"));
  const para = String(datos.get("persona") || usuario.id);

  if (!reporte || !formato || !frecuencia || !UUID.test(para)) return { estado: "invalido" };
  if (!(await puedeRecibir(usuario, reporte))) return { estado: "no_permitido" };
  if (para !== usuario.id && !usuarioTienePermiso(usuario, "usuarios.administrar")) return { estado: "no_permitido" };

  try {
    const persona = await usuarioSesionDe(para, { soloActivo: true });

    if (!persona || !(await puedeRecibir(persona, reporte))) return { estado: "persona_sin_acceso" };
    const id = await guardarEnvio({ usuarioId: para, reporte, formato, frecuencia, autorId: usuario.id });

    await registrar({ usuarioId: usuario.id, accion: "reporte.envio_programado", entidad: "reporte_envio", entidadId: id, datos: { para, reporte, formato, frecuencia } });
    revalidatePath("/[locale]/reportes/envios", "page");

    return { estado: "ok" };
  } catch (error) {
    console.error("[reportes] no se pudo programar el envío", error);

    return { estado: "error" };
  }
}

export async function quitarEnvio(id: string): Promise<EstadoEnvio> {
  const usuario = await requerirUsuario();

  if (!UUID.test(id)) return { estado: "invalido" };

  try {
    const fila = await consultarUna<{ reporte: string; usuario_id: string }>(
      `DELETE FROM reporte_envio WHERE id = $1 AND (usuario_id = $2 OR $3::boolean) RETURNING reporte, usuario_id`,
      [id, usuario.id, usuarioTienePermiso(usuario, "usuarios.administrar")],
    );

    if (!fila) return { estado: "no_permitido" };
    await registrar({ usuarioId: usuario.id, accion: "reporte.envio_quitado", entidad: "reporte_envio", entidadId: id, datos: { para: fila.usuario_id, reporte: fila.reporte } });
    revalidatePath("/[locale]/reportes/envios", "page");

    return { estado: "ok" };
  } catch (error) {
    console.error("[reportes] no se pudo quitar el envío", error);

    return { estado: "error" };
  }
}
