import { consultar } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";

import type { Proveedor } from "../tipos";

/**
 * Universidades cuyas reglas del índice nadie ha confirmado (20 dic 2026). Mientras `reglas_confirmadas` sea
 * falso, el índice de sus becados se calcula con valores supuestos o propuestos por Elly, y ese índice decide
 * observación y renovación de beca. Por eso es una alerta activa y no un aviso suelto: sale hasta que alguien con
 * permiso de catálogo revise el reglamento y marque «Reglas confirmadas».
 */
export const proveedorAcademico: Proveedor = {
  nombre: "academico",
  tipos: ["reglas_indice_sin_confirmar"],
  async getItems({ usuario }) {
    if (!usuarioTienePermiso(usuario, "catalogo.escribir")) return [];

    const pendientes = await consultar<{ id: string; siglas: string; becados: string }>(
      `SELECT u.id, u.siglas, (SELECT count(*) FROM estudiante e WHERE e.universidad_id = u.id)::text AS becados
         FROM universidad u
        WHERE u.activa AND NOT u.reglas_confirmadas
        ORDER BY 3 DESC, u.siglas`,
    );

    return pendientes.map((u) => ({
      id: `reglas_indice_sin_confirmar:${u.id}`,
      tipo: "reglas_indice_sin_confirmar" as const,
      titulo: `Confirmar cómo calcula el índice ${u.siglas}`,
      contexto: Number(u.becados) > 0 ? `${u.becados} becados dependen de estas reglas` : "Sin becados todavía",
      modulo: "academico",
      href: `/academico/universidades/${u.id}`,
      responsableId: usuario.id,
      accion: { label: "Revisar", kind: "link" as const },
    }));
  },
};
