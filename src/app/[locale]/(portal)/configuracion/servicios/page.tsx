import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { CostoMinimo } from "@/components/configuracion/costo-minimo";
import { CompararVoces } from "@/components/configuracion/comparar-voces";
import { FilaServicio } from "@/components/configuracion/fila-servicio";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esRolTotal } from "@/lib/rbac";
import { GRUPOS_SERVICIO, PRECIOS_REVISADOS, SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";
import { estadosDeServicios } from "@/server/servicios/consultas";
import { proveedorDeVoz, proveedoresDeVoz } from "@/server/ia/voz";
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

  // Mediodía UTC: con medianoche, en hora de RD saldría el día anterior.
  const revisado = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "America/Santo_Domingo" }).format(
    new Date(`${PRECIOS_REVISADOS}T12:00:00Z`),
  );

  return (
    <div className="animate-entrada space-y-8 pb-10">
      <PageHeader title={t("title")} />

      <CostoMinimo locale={locale} revisado={revisado} />

      <NextIntlClientProvider messages={mensajes}>
        {esRolTotal(usuario.rol) && <CompararVoces idioma={usuario.idioma} actual={proveedorDeVoz()} listos={proveedoresDeVoz()} />}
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
