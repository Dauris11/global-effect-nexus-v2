import { useTranslations } from "next-intl";

import { GloboAnimado } from "@/components/marca/globo-animado";

/**
 * Lo primero que se ve al abrir el portal (sobre todo instalado en el teléfono). Antes, hasta que el servidor
 * terminaba de armar Inicio (sesión, permisos y conteos), la app instalada mostraba la pantalla vacía —negra con
 * el tema oscuro— durante segundos. Ahora sale al instante el globo del logo dibujándose, sobre el lienzo del
 * tema, y lo reemplaza la página en cuanto llega.
 */
export function PantallaArranque() {
  const t = useTranslations("common");

  return (
    <div
      role="status"
      aria-busy="true"
      className="arranque-entra fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-background pb-[env(safe-area-inset-bottom)]"
    >
      <GloboAnimado className="size-28 text-marca-500" />
      <p className="text-label font-semibold tracking-wide text-tinta-2">{t("appName")}</p>
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}
