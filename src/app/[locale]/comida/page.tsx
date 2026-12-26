import type { Metadata } from "next";
import { ChevronLeft, Clock, UtensilsCrossed } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { FormularioComida } from "@/components/comida/formulario-comida";
import { Link } from "@/i18n/navigation";
import { horaLegible } from "@/lib/parametros";
import { estadoComedor } from "@/server/comida/consultas";
import { parametros } from "@/server/parametros/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "comida" });
  const p = await parametros();

  return {
    title: t("title"),
    description: t("subtitle", { cierre: horaLegible(p["comedor.cierre"]) }),
  };
}

/**
 * Puerta pública del comedor: un título, el estado de hoy, el horario y el formulario. Nada más:
 * quien llega aquí viene a apuntarse en diez segundos desde el teléfono.
 *
 * «Volver al inicio» va arriba a la izquierda, como en las pantallas de acceso. Pasado el cierre el
 * formulario sigue abierto, pero para la lista de espera (lo decide la fase que calcula la base).
 */
export default async function PaginaComida({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, tAuth, tEstados, { fase }, p] = await Promise.all([
    getTranslations({ locale, namespace: "comida" }),
    getTranslations({ locale, namespace: "auth" }),
    getTranslations({ locale, namespace: "estados" }),
    estadoComedor(),
    parametros(),
  ]);
  const horas = {
    apertura: horaLegible(p["comedor.apertura"]),
    cierre: horaLegible(p["comedor.cierre"]),
  };
  const estado = fase === "abierto" ? "abierta" : fase === "espera" ? "en_espera" : "cerrada";

  return (
    <div className="flex min-h-dvh flex-col bg-muted px-4 py-6 sm:px-6">
      <Link
        href="/"
        className="-ml-2.5 inline-flex h-9 items-center gap-1.5 self-start rounded-control px-2.5 text-sm font-medium text-tinta-2 transition-colors hover:bg-background hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ChevronLeft aria-hidden className="size-4" />
        {tAuth("backHome")}
      </Link>

      <main className="flex flex-1 items-center justify-center py-8">
        <section aria-labelledby="comida-titulo" className="w-full max-w-md space-y-5 rounded-hoja border border-linea bg-card p-6 shadow-card sm:p-8">
          <header className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-tinta-2">
              <UtensilsCrossed aria-hidden className="size-5" />
            </span>
            <h1 id="comida-titulo" className="text-section min-w-0 flex-1 font-semibold text-tinta">
              {t("title")}
            </h1>
            <StatusBadge status={estado} label={tEstados(estado)} />
          </header>

          <p className="text-meta flex items-center gap-1.5">
            <Clock aria-hidden className="size-4 shrink-0" />
            {horas.apertura} – {horas.cierre}
          </p>

          <FormularioComida
            abierto={fase === "abierto" || fase === "espera"}
            enEspera={fase === "espera"}
            textos={{
              nombre: t("nameLabel"),
              ejemploNombre: t("nameExample"),
              espera: t("waitlisted"),
              enviarEspera: t("joinWaitlist"),
              avisoEspera: t("waitlistShort"),
              enviar: t("submit"),
              ok: t("success"),
              duplicado: t("duplicate"),
              homonimo: t("sameName"),
              fueraDeHora: t("outOfTime", horas),
              invalido: t("invalid"),
              noPersona: t("notHuman"),
              cerrado: t("closed"),
            }}
          />
        </section>
      </main>
    </div>
  );
}
