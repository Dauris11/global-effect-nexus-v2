import { ArrowRight, Bus, FileText, LogIn, Utensils } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { EstadoComedor } from "@/components/landing/estado-comedor";
import { Link } from "@/i18n/navigation";
import { horaEnRD } from "@/lib/fechas";
import { aMinutos, horaCorta } from "@/lib/parametros";
import { parametros } from "@/server/parametros/consultas";

/**
 * Accesos rápidos: cuatro tarjetas de cristal al pie del hero, sobre el video.
 *
 * El orden es FIJO (portal, comida, transporte, solicitudes) y cada tarjeta
 * ocupa siempre su sitio: quien viene a inscribirse al comedor o a ver la guagua
 * la busca por posición, no leyendo. Por eso aquí no hay reordenado ni entrada
 * animada. El hover (`.acceso`, landing.css) es solo feedback: sube 3 px, borde de
 * marca, el icono gira y la flecha avanza, y todo VUELVE al soltar; en reposo
 * ninguna tarjeta cambia de sitio.
 *
 * Sin descripciones bajo el título: solo el estado en vivo del comedor, que reserva
 * su alto (`min-h`) para que nada se desplace cuando se renueva.
 *
 * Los parámetros se llaman `comedor.apertura` y `comedor.cierre` (Configuración →
 * Parámetros). La hora actual es la de La Vega, no la del servidor (que corre en
 * UTC): `horaEnRD`. La página se revalida cada 60 s, ver `page.tsx`.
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
    // Solicitudes pide sesión: el login devuelve a la pantalla de solicitudes.
    { clave: "requests", icono: FileText, href: "/login" },
  ] as const;

  return (
    // Sin contenedor propio: vive dentro del hero, que ya pone el ancho y los márgenes.
    <section id="accesos" aria-labelledby="accesos-titulo" className="scroll-mt-24">
      <h2 id="accesos-titulo" className="sr-only">
        {t("quickTitle")}
      </h2>

      <ul aria-label={t("quickLabel")} className="grid grid-cols-2 gap-2.5 md:gap-3.5 lg:grid-cols-4">
          {tarjetas.map((tarjeta) => (
            <li key={tarjeta.clave}>
              <Link
                href={tarjeta.href}
                // Cristal: el fondo es el video oscurecido, así que el blanco se lee en claro y en oscuro.
                className="acceso group flex h-full flex-col gap-2.5 rounded-card border border-white/20 bg-white/10 p-3.5 text-white backdrop-blur-xl hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none md:gap-3 md:p-5"
              >
                <span className="flex items-center justify-between">
                  <span className="acceso-icono flex size-9 items-center justify-center rounded-control bg-white text-marca-700 md:size-10">
                    <tarjeta.icono className="size-5" />
                  </span>
                  <ArrowRight className="acceso-flecha size-[18px] text-white/70" />
                </span>

                <b className="text-[15px] leading-tight font-bold md:text-base">{t(`quick_${tarjeta.clave}_title`)}</b>

                {tarjeta.clave === "meals" ? (
                  <span className="-mt-0.5 flex min-h-[22px] items-start text-sm">
                    <EstadoComedor abierto={abierto} texto={textoComida} />
                  </span>
                ) : (
                  <span className="hidden text-sm font-semibold text-white/75 md:block">{t(`quick_${tarjeta.clave}_go`)}</span>
                )}
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
}
