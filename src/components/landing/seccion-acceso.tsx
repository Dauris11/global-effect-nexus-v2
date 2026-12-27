import { ArrowUpRight, Bus, LogIn, Utensils } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { horaEnRD } from "@/lib/fechas";
import { aMinutos, horaCorta } from "@/lib/parametros";
import { cn } from "@/lib/utils";
import { parametros } from "@/server/parametros/consultas";

/**
 * Accesos rápidos: tres tarjetas de cristal al pie del hero, sobre el video.
 *
 * Tres y no cuatro: «Solicitudes» pedía sesión y llevaba al mismo login que «Entrar al portal», así
 * que era el mismo destino dos veces. El orden es FIJO (portal, comida, transporte): quien viene a
 * inscribirse al comedor o a ver la guagua la busca por posición, no leyendo.
 *
 * Al señalar, la tarjeta se llena de blanco (`.acceso`, landing.css) y el texto pasa a tinta: el
 * cambio de color es la respuesta, sin que nada cambie de sitio.
 *
 * Tres columnas solo desde `lg`: en tableta cada tarjeta quedaba en 230 px, el título en tres líneas y la
 * hora del comedor cortada («Cerra…»), que es justo el dato que se viene a buscar. Por eso tampoco se trunca.
 *
 * El estado del comedor es texto con un punto de color y no una pastilla: sobre el video una pastilla
 * clara se ve como una etiqueta pegada encima. Los parámetros son `comedor.apertura` y
 * `comedor.cierre`; la hora es la de La Vega (`horaEnRD`), y la página se revalida cada 60 s.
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

  const tarjetas = [
    { clave: "portal", icono: LogIn, href: "/login" },
    { clave: "meals", icono: Utensils, href: "/comida" },
    { clave: "transport", icono: Bus, href: "/transporte" },
  ] as const;

  return (
    // Sin contenedor propio: vive dentro del hero, que ya pone el ancho y los márgenes.
    <section id="accesos" aria-labelledby="accesos-titulo" className="scroll-mt-24">
      <h2 id="accesos-titulo" className="sr-only">
        {t("quickTitle")}
      </h2>

      <ul aria-label={t("quickLabel")} className="grid gap-2.5 lg:grid-cols-3 lg:gap-4">
        {tarjetas.map((tarjeta) => (
          <li key={tarjeta.clave}>
            <Link
              href={tarjeta.href}
              className="acceso group flex h-full items-center gap-3 rounded-card border border-white/20 bg-white/10 p-3.5 text-white backdrop-blur-xl focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none sm:gap-4 lg:p-5"
            >
              <span className="acceso-icono flex size-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 lg:size-12">
                <tarjeta.icono aria-hidden className="size-5" />
              </span>

              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <b className="text-[15px] leading-tight font-bold lg:text-[17px]">{t(`quick_${tarjeta.clave}_title`)}</b>
                <span className="acceso-detalle flex items-center gap-2 text-sm text-white/80">
                  {tarjeta.clave === "meals" ? (
                    <>
                      <span
                        aria-hidden
                        className={cn(
                          "relative size-2 shrink-0 rounded-full",
                          abierto ? "landing-vivo bg-status-success text-status-success" : "bg-status-warning",
                        )}
                      />
                      <span>{textoComida}</span>
                    </>
                  ) : (
                    t(`quick_${tarjeta.clave}_go`)
                  )}
                </span>
              </span>

              <span
                aria-hidden
                className="acceso-flecha flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-full border border-white/25"
              >
                <ArrowUpRight className="size-[18px]" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
