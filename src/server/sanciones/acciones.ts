"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirBeneficiosBeca, requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { esMotivoSancion, MAXIMO_NOTA_SANCION } from "@/lib/sanciones";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { programarDespachoPush } from "@/server/push/despacho";

import { anularSancionEnBase, crearSancionEnBase } from "./nucleo";

/**
 * Poner, anular y dar por leída una sanción. Las pone quien escribe expedientes (dirección y administración):
 * `operaciones.*` no vale, porque la lectura la tienen también docentes y la dirección de Habitudes.
 */

export type EstadoSancion = { estado: "inicial" | "ok" | "no_permitido" | "invalido" | "no_encontrado" | "error"; avisado?: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refrescar() {
  revalidatePath("/[locale]/estudiantes/sanciones", "page");
  revalidatePath("/[locale]/estudiantes/expedientes/[id]", "page");
  revalidatePath("/[locale]/portal/estudiante/sanciones", "page");
  revalidatePath("/[locale]/inicio", "page");
}

export async function crearSancion(_previo: EstadoSancion, datos: FormData): Promise<EstadoSancion> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };

  const estudianteId = String(datos.get("estudiante") ?? "");
  const motivo = String(datos.get("motivo_sancion") ?? "");
  const nota = String(datos.get("nota") ?? "").trim();

  if (!UUID.test(estudianteId) || !esMotivoSancion(motivo) || !nota || nota.length > MAXIMO_NOTA_SANCION) return { estado: "invalido" };

  try {
    const creada = await crearSancionEnBase({ estudianteId, motivo, nota, autorId: usuario.id });

    if (!creada) return { estado: "no_encontrado" };

    await registrar({ usuarioId: usuario.id, accion: "sancion.creada", entidad: "sancion", entidadId: creada.id, datos: { estudianteId, motivo, avisado: creada.avisado } });
    programarDespachoPush();
    refrescar();

    return { estado: "ok", avisado: creada.avisado };
  } catch (error) {
    console.error("[sanciones] no se pudo guardar", error);

    return { estado: "error" };
  }
}

export async function anularSancion(id: string, motivo: string): Promise<EstadoSancion> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };

  const limpio = motivo.trim().slice(0, 500);

  if (!UUID.test(id) || !limpio) return { estado: "invalido" };

  try {
    const anulada = await anularSancionEnBase({ id, motivo: limpio, autorId: usuario.id });

    if (!anulada) return { estado: "no_encontrado" };

    await registrar({ usuarioId: usuario.id, accion: "sancion.anulada", entidad: "sancion", entidadId: id, datos: { estudianteId: anulada.estudiante_id, motivo: limpio } });
    programarDespachoPush();
    refrescar();

    return { estado: "ok" };
  } catch (error) {
    console.error("[sanciones] no se pudo anular", error);

    return { estado: "error" };
  }
}

/** El estudiante confirma que la leyó. Solo la suya: el dueño sale de la sesión, no del formulario. */
export async function marcarSancionLeida(id: string): Promise<EstadoSancion> {
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);

  if (!UUID.test(id) || !estudiante.id) return { estado: "invalido" };

  try {
    const fila = await consultarUna<{ id: string }>(
      `UPDATE sancion SET enterado_en = coalesce(enterado_en, now()) WHERE id = $1 AND estudiante_id = $2 AND anulada_en IS NULL RETURNING id`,
      [id, estudiante.id],
    );

    if (!fila) return { estado: "no_encontrado" };
    refrescar();

    return { estado: "ok" };
  } catch (error) {
    console.error("[sanciones] no se pudo marcar como leída", error);

    return { estado: "error" };
  }
}
