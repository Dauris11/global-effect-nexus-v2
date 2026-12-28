"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { aplicarDecision, DECISIONES_PATROCINIO, type DecisionPatrocinio } from "@/server/patrocinadores/decisiones";

export type EstadoDecision = { estado: "inicial" | "ok" | "no_permitido" | "invalido" | "ya_decidido" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El owner mantiene o cierra el patrocinio de alguien que salió. El developer ve la pantalla, pero no decide por la Fundación. */
export async function decidirPatrocinioAction(_previo: EstadoDecision, datos: FormData): Promise<EstadoDecision> {
  const usuario = await requerirPermiso("patrocinios.decidir");

  if (!usuarioTienePermiso(usuario, "patrocinios.decidir") || usuario.rolReal === "developer") return { estado: "no_permitido" };

  const beca = String(datos.get("beca") ?? "");
  const decision = String(datos.get("decision") ?? "") as DecisionPatrocinio;
  const nota = String(datos.get("nota") ?? "").trim().slice(0, 500) || null;

  if (!UUID.test(beca) || !DECISIONES_PATROCINIO.includes(decision)) return { estado: "invalido" };

  try {
    const hecho = await enTransaccion((c) => aplicarDecision(c, { beca, decision, nota, porId: usuario.id }));

    if (!hecho) return { estado: "ya_decidido" };

    await registrar({
      usuarioId: usuario.id,
      accion: decision === "cerrar" ? "beca.desvinculada" : "beca.mantenida",
      entidad: "asignacion_beca",
      entidadId: beca,
      datos: { estudiante: hecho.estudianteId, porSituacion: hecho.situacion, nota },
    });
  } catch (error) {
    console.error("[patrocinadores] no se pudo guardar la decisión", error);
    return { estado: "error" };
  }

  revalidatePath("/[locale]/patrocinadores/por-decidir", "page");
  revalidatePath("/[locale]/estudiantes/becas", "page");
  revalidatePath("/[locale]/inicio", "page");

  return { estado: "ok" };
}
