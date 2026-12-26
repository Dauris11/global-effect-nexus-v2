import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Lock } from "@/components/ui/icon";
import { GRUPOS_CONTABLES, modulosDeGrupo } from "@/lib/contabilidad/modulos";
import { saludContable } from "@/server/contabilidad/salud";

/**
 * Contabilidad «desde arriba», para el developer (decisión del usuario, 26 dic 2026): qué partes tiene el módulo y si
 * funciona, sin un solo dato real. No enlaza a las pantallas porque ninguna le abre.
 */
export async function VistaGeneralContabilidad({ locale }: { locale: string }) {
  const [t, tn, tm, salud] = await Promise.all([
    getTranslations({ locale, namespace: "contabGeneral" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "contab.modulos" }),
    saludContable(),
  ]);

  return (
    <PageContainer className="max-w-5xl space-y-8">
      <PageHeader title={tn("m.accounting")} />

      <p role="note" className="flex items-start gap-3 rounded-card bg-marca-50 p-4 text-sm text-marca-700">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{t("aviso")}</span>
      </p>

      <section aria-labelledby="salud-contable" className="space-y-3">
        <h2 id="salud-contable" className="text-section font-semibold text-tinta">{t("comprobaciones")}</h2>
        <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
          {salud.map(({ clave, bien }) => (
            <li key={clave} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
              <span className="text-sm text-tinta">{t(`prueba.${clave}`)}</span>
              <StatusBadge
                status={bien === null ? "pendiente" : bien ? "aprobada" : "vencida"}
                label={bien === null ? t("sinComprobar") : bien ? t("bien") : t("revisar")}
              />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mapa-contable" className="space-y-3">
        <h2 id="mapa-contable" className="text-section font-semibold text-tinta">{t("mapa")}</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {GRUPOS_CONTABLES.map((grupo) => (
            <div key={grupo} className="rounded-card border border-linea bg-card p-4">
              <h3 className="text-[15px] font-semibold text-tinta">{tn(`contabGroups.${grupo}`)}</h3>
              <ul className="mt-3 space-y-3">
                {modulosDeGrupo(grupo).map(({ clave, etiqueta, icono: Icono }) => (
                  <li key={clave} className="flex items-start gap-3">
                    <Icono aria-hidden className="mt-0.5 size-4 shrink-0 text-tinta-3" />
                    <span className="min-w-0 text-sm">
                      <span className="block font-medium text-tinta">{tn(etiqueta as never)}</span>
                      {tm.has(clave as never) && <span className="block text-tinta-2">{tm(clave as never)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </PageContainer>
  );
}
