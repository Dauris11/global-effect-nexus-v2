import Image from "next/image";
import { ChevronRight } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { ENTIDAD } from "@content/entidad";

import { CONTENEDOR } from "@/components/landing/piezas";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";

/**
 * Pie de la landing: una franja oscura (`brand-950`, el mismo fondo del hero) que cierra la página
 * como la abrió. Arriba, la llamada a entrar al portal para quien llegó hasta el final; abajo, las
 * anclas de la página y los enlaces legales.
 *
 * `brand-950` no cambia con el tema, así que el blanco del texto y del logo se lee igual en claro y en
 * oscuro.
 *
 * Privacidad, Términos y Cookies son páginas reales (`(legal)`): la Ley 172-13 exige poder consultar
 * cómo se tratan los datos antes de entregarlos.
 */
export async function Footer({ secciones = [] }: { secciones?: readonly { ancla: string; texto: string }[] } = {}) {
  const t = await getTranslations("landingPie");
  const tLanding = await getTranslations("landing");
  const tComun = await getTranslations("common");
  const anio = new Date().getFullYear();

  return (
    <footer className="bg-brand-950 text-white">
      <div className={CONTENEDOR}>
        <div className="flex flex-col gap-6 border-b border-white/15 py-14 md:flex-row md:items-end md:justify-between md:py-20">
          <p className="max-w-[560px] text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-balance md:text-[44px]">
            {t("llamado")}
          </p>
          <Link href="/login" className={variantesBoton({ size: "lg", className: "boton-barrido boton-barrido-claro group/cta self-start md:self-auto" })}>
            {tLanding("heroCta")}
            <ChevronRight className="transition-transform duration-[160ms] group-hover/cta:translate-x-[3px] motion-reduce:transition-none" />
          </Link>
        </div>

        <div className="grid gap-10 py-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="flex flex-col gap-3">
            <Image src="/logo-white.webp" alt={tComun("foundation")} width={720} height={157} className="h-10 w-auto self-start" />
            <p className="text-sm text-white/65">{t("ubicacion")}</p>
            <a href={`mailto:${ENTIDAD.correo}`} className={`${CLASE_ENLACE} self-start`}>
              {ENTIDAD.correo}
            </a>
          </div>

          {secciones.length > 0 && (
            <nav aria-label={t("enEstaPagina")}>
              <p className={CLASE_TITULO}>{t("enEstaPagina")}</p>
              <ul className="flex flex-col">
                {secciones.map((s) => (
                  <li key={s.ancla}>
                    <a href={`#${s.ancla}`} className={CLASE_ENLACE}>
                      {s.texto}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <nav aria-label={t("legal")}>
            <p className={CLASE_TITULO}>{t("legal")}</p>
            <ul className="flex flex-col">
              <li>
                <Link href="/privacidad" className={CLASE_ENLACE}>
                  {t("privacidad")}
                </Link>
              </li>
              <li>
                <Link href="/terminos" className={CLASE_ENLACE}>
                  {t("terminos")}
                </Link>
              </li>
              <li>
                <Link href="/cookies" className={CLASE_ENLACE}>
                  {t("cookies")}
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <p className="border-t border-white/15 py-6 text-meta text-white/55">
          © {anio} {tComun("foundation")} · {t("derechos")}
        </p>
      </div>
    </footer>
  );
}

const CLASE_TITULO = "mb-2 text-meta font-semibold tracking-wide text-white/50 uppercase";

/** Enlace del pie: 44 px de alto para el dedo, aunque el texto sea pequeño. */
const CLASE_ENLACE =
  "inline-flex min-h-11 items-center rounded-control text-sm text-white/80 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";
