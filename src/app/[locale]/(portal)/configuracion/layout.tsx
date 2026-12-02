import { getTranslations } from "next-intl/server";

import { BarraAjustes } from "@/components/configuracion/barra-ajustes";
import { requerirUsuario } from "@/lib/auth";
import { ajustesDeUsuario } from "@/lib/configuracion";

/**
 * Todas las pantallas de configuración llevan a la izquierda el mismo menú de
 * ajustes. El layout solo filtra qué entradas ve cada rol; cada página sigue
 * exigiendo su propio rol o permiso, que es lo que de verdad cierra la puerta.
 */
export default async function LayoutConfiguracion({
  children,
}: {
  children: React.ReactNode;
}) {
  const [usuario, t] = await Promise.all([requerirUsuario(), getTranslations("settings.nav")]);
  const ajustes = ajustesDeUsuario(usuario).map(({ clave, href }) => ({
    clave,
    href,
    etiqueta: t(clave),
  }));

  if (ajustes.length <= 1) {
    return <div className="w-full px-4 pt-6 md:px-8 md:pt-8">{children}</div>;
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] w-full flex-col md:flex-row">
      <aside className="border-linea border-b px-4 pt-3 pb-2 md:w-52 md:shrink-0 md:border-r md:border-b-0 md:px-3 md:py-6">
        <BarraAjustes titulo={t("label")} ajustes={ajustes} />
      </aside>
      <div className="min-w-0 flex-1 px-4 pt-5 md:px-8 md:pt-7 lg:px-10">{children}</div>
    </div>
  );
}
