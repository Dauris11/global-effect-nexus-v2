import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { alcanceReclutamiento, puedeVerReclutamiento } from "@/lib/profesores-habitudes";
import type { UsuarioConPermisos } from "@/lib/rbac";
import { estudiantesEnRiesgo, type MotivoRiesgo } from "@/server/academico/riesgo";
import { cargarCandidatos } from "@/server/habitudes/reclutamiento-nucleo";
import { recordNativoDelEstudiante } from "@/server/universidades/consultas";

export type AcademicoDelReclutado = {
  /** `null`: todavía no hay notas y no se afirma nada. */
  enRiesgo: boolean | null;
  /** Las cifras, solo para quien sigue el programa entero. El profesor sabe que su estudiante necesita apoyo, no sus notas. */
  notas: {
    indice: number | null;
    maximo: number;
    periodo: string | null;
    indicePeriodo: number | null;
    aprobadas: number;
    reprobadas: number;
    motivos: MotivoRiesgo[];
  } | null;
};

/**
 * Cómo le va en la universidad a un becado que vino por Habitudes. Pasa por la misma visibilidad que su ficha (el profesor,
 * solo los suyos) y usa la misma regla de riesgo que Reportes y los avisos. `null` si todavía no es becado activo.
 */
export async function academicoDelReclutadoParaUsuario(
  usuario: UsuarioConPermisos & { id: string; nombre: string },
  id: string,
): Promise<AcademicoDelReclutado | null> {
  if (!puedeVerReclutamiento(usuario)) return null;
  const { veTodo } = alcanceReclutamiento(usuario);
  const [suyo] = await cargarCandidatos({ usuarioId: usuario.id, nombre: usuario.nombre, esDirector: veTodo }, id);

  if (suyo?.estado !== "activo") return null;
  const [[riesgo], record, fila] = await Promise.all([
    estudiantesEnRiesgo([id]),
    recordNativoDelEstudiante(id),
    consultarUna<{ indice: number | null; maximo: number }>(
      `SELECT indice_efectivo(e.id)::float8 AS indice, coalesce(u.indice_maximo, 4)::float8 AS maximo
         FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id WHERE e.id = $1`,
      [id],
    ),
  ]);
  const enRiesgo = fila?.indice == null && !record ? null : Boolean(riesgo);

  if (!veTodo) return { enRiesgo, notas: null };
  const vigentes = (record?.periodos ?? []).flatMap((p) => p.intentos).filter((i) => i.vigente);

  return {
    enRiesgo,
    notas: {
      indice: fila?.indice ?? null,
      maximo: fila?.maximo ?? 4,
      periodo: record?.periodos[0]?.periodo ?? null,
      indicePeriodo: record?.periodos[0]?.indice ?? null,
      aprobadas: vigentes.filter((i) => i.estado === "aprobada").length,
      reprobadas: vigentes.filter((i) => i.estado === "reprobada").length,
      motivos: riesgo?.motivos ?? [],
    },
  };
}

export async function academicoDelReclutado(id: string): Promise<AcademicoDelReclutado | null> {
  const usuario = await requerirUsuario();
  return academicoDelReclutadoParaUsuario(usuario, id);
}
