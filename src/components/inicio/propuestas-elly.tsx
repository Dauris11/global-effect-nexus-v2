import type { UsuarioSesion } from "@/lib/auth";
import { propuestasDeElly } from "@/server/ia/propuestas";

import { ListaPropuestas } from "./lista-propuestas";

/** Lo que Elly dejó listo esta mañana. Sin nada preparado no ocupa sitio; si falla, Inicio sigue. Va dentro de un proveedor con `priorities`. */
export async function PropuestasElly({ usuario, locale }: { usuario: UsuarioSesion; locale: string }) {
  const propuestas = await propuestasDeElly(usuario, locale === "en" ? "en" : "es").catch((error) => {
    console.error("[elly] propuestas", error);
    return [];
  });

  return propuestas.length === 0 ? null : <ListaPropuestas propuestas={propuestas} />;
}
