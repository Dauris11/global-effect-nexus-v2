import { Bus, ChevronRight, Utensils } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { horaEnRD } from "@/lib/fechas";
import { aMinutos, horaCorta } from "@/lib/parametros";
import { cn } from "@/lib/utils";
import { parametros } from "@/server/parametros/consultas";

/**
 * Accesos rápidos al pie del hero: comida y transporte, que se usan sin iniciar sesión.
 *
 * Son enlaces sobre una línea fina y no tarjetas: tres cajas de cristal competían con el titular y en el teléfono ocupaban
 * media pantalla. «Entrar al portal» no se repite aquí: es el botón principal, justo encima.
 *
 * El estado del comedor es texto con un punto de color. Los parámetros son `comedor.apertura` y `comedor.cierre`; la hora
 * es la de La Vega (`horaEnRD`), y la página se revalida cada 60 s.
 */
export async function SeccionAcceso({ idioma }: { idioma: "es" | "en" }) {
  const t = await getTranslations("landing");
  const p = await parametros();

  const ahora = aMinutos(horaEnRD(new Date()));
  const apertura = aMinutos(p["comedor.apertura"]);
  const cierre = aMinutos(p["comedor.cierre"]);
  const abierto = ahora >= apertura && ahora < cierre;

  const textoComida = abierto
    ? t("mealOpenNow", { hora: horaCorta(p["comedor.cierre"], idioma) })
    : t("mealClosedNow", { hora: horaCorta(p["comedor.apertura"], idioma) });

  const accesos = [
    { clave: "meals", icono: Utensils, href: "/comida" },
    { clave: "transport", icono: Bus, href: "/transporte" },
  ] as const;

  return (
    // Sin contenedor propio: vive dentro del hero, que ya pone el ancho y los márgenes.
    <section id="accesos" aria-labelledby="accesos-titulo" className="scroll-mt-24">
      <h2 id="accesos-titulo" className="sr-only">
        {t("quickTitle")}
      </h2>

      <ul aria-label={t("quickLabel")} className="border-t border-white/25 sm:flex sm:gap-x-12">
        {accesos.map(({ clave, icono: Icono, href }) => (
          <li key={clave} className="border-b border-white/15 last:border-b-0 sm:border-b-0">
            <Link href={href} className="acceso flex min-h-16 items-center gap-3.5 rounded-control text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              <Icono aria-hidden className="size-5 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="enlace-raya self-start text-[15px] leading-tight font-semibold">{t(`quick_${clave}_title`)}</b>
                <span className="flex items-center gap-2 text-sm text-white/85">
                  {clave === "meals" ? (
                    <>
                      <span aria-hidden className={cn("relative size-2 shrink-0 rounded-full", abierto ? "landing-vivo bg-status-success text-status-success" : "bg-status-warning")} />
                      {textoComida}
                    </>
                  ) : (
                    t(`quick_${clave}_go`)
                  )}
                </span>
              </span>
              <ChevronRight aria-hidden className="acceso-flecha size-5 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
