import { getTranslations } from "next-intl/server";

import { CostoMinimo } from "@/components/configuracion/costo-minimo";
import { FilaServicio } from "@/components/configuracion/fila-servicio";
import { GRUPOS_SERVICIO, PRECIOS_REVISADOS, SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";
import { estadosDeServicios } from "@/server/servicios/consultas";
import { montosDeServicios } from "@/server/servicios/gastos";
import { planesDeServicios } from "@/server/servicios/planes";

/** De qué servicios externos depende el portal, qué pasa si falta cada uno y qué plan se contrató. */
export async function SeccionServicios({ locale, editable }: { locale: string; editable: boolean }) {
  const [t, { servicios, partes }, planes, montos] = await Promise.all([
    getTranslations({ locale, namespace: "servicios" }),
    estadosDeServicios(),
    planesDeServicios(),
    montosDeServicios(),
  ]);
  // Mediodía UTC: con medianoche, en hora de RD saldría el día anterior.
  const revisado = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "America/Santo_Domingo" }).format(new Date(`${PRECIOS_REVISADOS}T12:00:00Z`));

  return (
    <div className="space-y-8">
      <CostoMinimo locale={locale} revisado={revisado} />
      {GRUPOS_SERVICIO.map((grupo) => (
        <section key={grupo} aria-labelledby={`servicios-${grupo}`} className="space-y-3">
          <h2 id={`servicios-${grupo}`} className="text-section">
            {t(`groups.${grupo}`)}
          </h2>
          <ul className="divide-y divide-linea rounded-card border border-linea bg-card shadow-card">
            {SERVICIOS_EXTERNOS.filter((s) => s.grupo === grupo).map((s) => (
              <FilaServicio key={s.clave} servicio={s} estado={servicios[s.clave]} partes={s.clave === "cloudflare" ? partes : undefined} locale={locale} plan={planes[s.clave] ?? null} montos={montos[s.clave]} editable={editable} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
