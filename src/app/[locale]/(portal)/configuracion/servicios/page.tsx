import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { FilaServicio } from "@/components/configuracion/fila-servicio";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esRolTotal } from "@/lib/rbac";
import { GRUPOS_SERVICIO, PRECIOS_REVISADOS, SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";
import { estadosDeServicios } from "@/server/servicios/consultas";
import { planesDeServicios } from "@/server/servicios/planes";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "servicios" });

  return { title: t("title") };
}

/**
 * De qué servicios externos depende el portal y cuáles hay que pagar. La ven el owner, que los paga, y el
 * developer, que los configura (`servicios.leer`, 0215).
 */
export default async function PaginaServicios({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  const usuario = await requerirPermiso("servicios.leer");

  const [t, estados, planes, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "servicios" }),
    estadosDeServicios(),
    planesDeServicios(),
    mensajesCliente(["servicios"]),
  ]);

  const fijos = SERVICIOS_EXTERNOS.flatMap((s) =>
    "mensualUsd" in s ? [{ nombre: t(`items.${s.clave}.name`), usd: s.mensualUsd }] : [],
  );
  const total = fijos.reduce((suma, f) => suma + f.usd, 0);
  // Mediodía UTC: con medianoche, en hora de RD saldría el día anterior.
  const revisado = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "America/Santo_Domingo" }).format(
    new Date(`${PRECIOS_REVISADOS}T12:00:00Z`),
  );

  return (
    <div className="animate-entrada space-y-8 pb-10">
      <PageHeader title={t("title")} />

      <section className="space-y-2 rounded-card border border-linea bg-card p-5 shadow-card">
        <h2 className="text-label font-semibold">{t("fixed")}</h2>
        <p className="text-kpi tabular-nums">{`US$${total}`}</p>
        <p className="text-sm text-tinta-2">
          {t("fixedDetail", { lista: fijos.map((f) => `${f.nombre} ${f.usd}`).join(" + ") })}
        </p>
        <p className="text-meta">
          {t("reviewed", { fecha: revisado })}. {t("note")}
        </p>
      </section>

      <NextIntlClientProvider messages={mensajes}>
        {GRUPOS_SERVICIO.map((grupo) => (
          <section key={grupo} aria-labelledby={`servicios-${grupo}`} className="space-y-3">
            <h2 id={`servicios-${grupo}`} className="text-section">
              {t(`groups.${grupo}`)}
            </h2>
            <ul className="divide-y divide-linea rounded-card border border-linea bg-card shadow-card">
              {SERVICIOS_EXTERNOS.filter((s) => s.grupo === grupo).map((s) => (
                <FilaServicio key={s.clave} servicio={s} estado={estados[s.clave]} locale={locale} plan={planes[s.clave] ?? null} editable={esRolTotal(usuario.rol)} />
              ))}
            </ul>
          </section>
        ))}
      </NextIntlClientProvider>
    </div>
  );
}
