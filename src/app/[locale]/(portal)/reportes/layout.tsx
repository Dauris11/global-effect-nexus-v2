import { getTranslations } from "next-intl/server";

import { MenuReportes, PestanasReporte, type GrupoDelMenu } from "@/components/reportes/menu-reportes";
import { requerirUsuario } from "@/lib/auth";
import { reportesDeUsuario } from "@/lib/reportes";

/**
 * Todas las pantallas de Reportes llevan a la izquierda los grupos y arriba las pestañas del grupo abierto. El layout solo
 * filtra qué entradas ve cada persona; cada página sigue exigiendo su propio permiso, que es lo que cierra la puerta.
 */
export default async function LayoutReportes({ children }: { children: React.ReactNode }) {
  const [usuario, t] = await Promise.all([requerirUsuario(), getTranslations("reports.menu")]);
  const grupos: GrupoDelMenu[] = [...Map.groupBy(reportesDeUsuario(usuario), (s) => s.grupo)].map(([grupo, secciones]) => ({
    grupo,
    etiqueta: t(`grupo.${grupo}`),
    secciones: secciones.map((s) => ({ clave: s.clave, etiqueta: t(s.clave) })),
  }));

  // El armazón deja Reportes a todo el ancho (como Configuración): el submenú va pegado a la barra principal y
  // el contenido lleva aquí su margen y su ancho máximo, centrado en el espacio que queda.
  // `hoja-imprimible`: «Imprimir» saca solo el reporte, sin el menú de Reportes ni el armazón.
  const contenido = <div className="hoja-imprimible mx-auto w-full max-w-[1200px] px-4 pt-5 md:px-8 md:pt-7 lg:px-10"><PestanasReporte titulo={t("label")} grupos={grupos} />{children}</div>;

  if (grupos.length <= 1) return contenido;

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] w-full flex-col md:flex-row">
      <aside className="border-b border-linea px-4 pt-3 pb-2 md:w-56 md:shrink-0 md:border-r md:border-b-0 md:px-3 md:py-6">
        <MenuReportes titulo={t("label")} grupos={grupos} />
      </aside>
      <div className="min-w-0 flex-1">{contenido}</div>
    </div>
  );
}
