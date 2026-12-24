import { getTranslations } from "next-intl/server";

import { SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";

/** Cuánto suma lo fijo para salir en vivo. Cada servicio, con su precio, está una sola vez en la lista de abajo. */
export async function CostoMinimo({ locale, revisado }: { locale: string; revisado: string }) {
  const t = await getTranslations({ locale, namespace: "servicios" });
  const total = SERVICIOS_EXTERNOS.reduce((suma, s) => suma + ("mensualUsd" in s ? s.mensualUsd : 0), 0);

  return (
    <section aria-labelledby="costo-minimo" className="space-y-1 rounded-card border border-linea bg-card p-5 shadow-card">
      <h2 id="costo-minimo" className="text-section">
        {t("minimo.titulo")}
      </h2>
      <p className="text-kpi tabular-nums">{t("minimo.total", { total })}</p>
      <p className="text-sm text-tinta-2">{t("minimo.fuera")}</p>
      <p className="text-meta">
        {t("reviewed", { fecha: revisado })}. {t("note")}
      </p>
    </section>
  );
}
