import { getTranslations } from "next-intl/server";

import { PARA_SALIR_EN_VIVO, SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";

/** Qué hay que conectar para salir en vivo con el plan más barato que sirve, y cuánto suma lo fijo. */
export async function CostoMinimo({ locale, revisado }: { locale: string; revisado: string }) {
  const t = await getTranslations({ locale, namespace: "servicios" });
  const filas = PARA_SALIR_EN_VIVO.map((clave) => {
    const servicio = SERVICIOS_EXTERNOS.find((s) => s.clave === clave);

    return { clave, usd: servicio && "mensualUsd" in servicio ? servicio.mensualUsd : null };
  });
  const total = filas.reduce((suma, f) => suma + (f.usd ?? 0), 0);

  return (
    <section aria-labelledby="costo-minimo" className="rounded-card border border-linea bg-card shadow-card">
      <div className="space-y-1 p-5">
        <h2 id="costo-minimo" className="text-section">
          {t("minimo.titulo")}
        </h2>
        <p className="text-kpi tabular-nums">{t("minimo.total", { total })}</p>
        <p className="text-sm text-tinta-2">{t("minimo.fuera")}</p>
        <p className="text-meta">
          {t("reviewed", { fecha: revisado })}. {t("note")}
        </p>
      </div>
      <ol className="divide-y divide-linea border-t border-linea">
        {filas.map(({ clave, usd }) => (
          <li key={clave} className="grid gap-x-6 gap-y-1 px-5 py-3 text-sm md:grid-cols-[13rem_10rem_minmax(0,1fr)] md:items-baseline">
            <h3 className="font-semibold text-tinta">{t(`items.${clave}.name`)}</h3>
            <p className="tabular-nums text-tinta">{usd === null ? t(`minimo.costo.${clave}`) : t("minimo.alMes", { usd })}</p>
            <p className="text-tinta-2">{t(`minimo.nota.${clave}`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
