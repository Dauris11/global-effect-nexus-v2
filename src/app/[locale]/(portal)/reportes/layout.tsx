import { getTranslations } from "next-intl/server";

import { MenuReportes } from "@/components/reportes/menu-reportes";
import { requerirUsuario } from "@/lib/auth";
import { reportesDeUsuario } from "@/lib/reportes";

/**
 * Todas las pantallas de Reportes llevan a la izquierda el mismo menú de secciones (ronda 4). El layout solo
 * filtra qué entradas ve cada persona; cada página sigue exigiendo su propio permiso, que es lo que cierra la puerta.
 */
export default async function LayoutReportes({ children }: { children: React.ReactNode }) {
  const [usuario, t] = await Promise.all([requerirUsuario(), getTranslations("reports.menu")]);
  const secciones = reportesDeUsuario(usuario).map((s) => ({ clave: s.clave, etiqueta: t(s.clave) }));

  if (secciones.length <= 1) return <>{children}</>;

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] w-full flex-col md:flex-row">
      <aside className="border-b border-linea px-4 pt-3 pb-2 md:w-56 md:shrink-0 md:border-r md:border-b-0 md:px-3 md:py-6">
        <MenuReportes titulo={t("label")} secciones={secciones} />
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
