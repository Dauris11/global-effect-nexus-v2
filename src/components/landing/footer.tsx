import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { ENTIDAD } from "@content/entidad";

import { BANDA, CONTENEDOR, DESPUES_DE_HOJA } from "@/components/landing/piezas";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type Enlace = { href: string; texto: string; ancla?: boolean };

/**
 * Pie de la landing: una franja negra (`BANDA.negra`, pedido del usuario, dic 2026) que cierra la página. Quién es y cómo
 * escribirle a la izquierda; a la derecha, tres listas: el portal (lo que se viene a hacer), esta página y lo legal.
 * No repite el titular del hero: quien llega aquí busca un enlace o el contacto.
 *
 * El negro no cambia con el tema, así que el blanco del texto y del logo se lee igual en claro y en oscuro.
 *
 * Privacidad, Términos y Cookies son páginas reales (`(legal)`): la Ley 172-13 exige poder consultar
 * cómo se tratan los datos antes de entregarlos.
 */
export async function Footer({ secciones = [] }: { secciones?: readonly { ancla: string; texto: string }[] } = {}) {
  const [t, tLanding, tComun] = await Promise.all([getTranslations("landingPie"), getTranslations("landing"), getTranslations("common")]);
  const listas: { titulo: string; enlaces: Enlace[] }[] = [
    {
      titulo: t("portal"),
      enlaces: [
        { href: "/login", texto: tLanding("heroCta") },
        { href: "/comida", texto: tLanding("quick_meals_title") },
        { href: "/transporte", texto: tLanding("quick_transport_title") },
      ],
    },
    { titulo: t("enEstaPagina"), enlaces: secciones.map((s) => ({ href: `#${s.ancla}`, texto: s.texto, ancla: true })) },
    {
      titulo: t("legal"),
      enlaces: [
        { href: "/privacidad", texto: t("privacidad") },
        { href: "/terminos", texto: t("terminos") },
        { href: "/cookies", texto: t("cookies") },
      ],
    },
  ];

  return (
    <footer className={cn(BANDA.negra, DESPUES_DE_HOJA)}>
      <div className={CONTENEDOR}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 py-14 md:py-20 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 lg:col-span-1">
            <Image src="/logo-white.webp" alt={tComun("foundation")} width={720} height={157} className="h-11 w-auto md:h-12" />
            <a
              href={`mailto:${ENTIDAD.correo}`}
              className="mt-6 inline-flex min-h-11 items-center rounded-control text-lg font-semibold focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <span className="enlace-raya">{ENTIDAD.correo}</span>
            </a>
            <p className="text-sm text-white/70">{t("ubicacion")}</p>
          </div>

          {listas
            .filter((l) => l.enlaces.length > 0)
            .map(({ titulo, enlaces }) => (
              <nav key={titulo} aria-label={titulo}>
                <p className="mb-2 text-sm font-semibold text-white">{titulo}</p>
                <ul className="flex flex-col">
                  {enlaces.map(({ href, texto, ancla }) => {
                    const dentro = <span className="enlace-raya">{texto}</span>;

                    return (
                      <li key={href}>
                        {ancla ? (
                          <a href={href} className={CLASE_ENLACE}>{dentro}</a>
                        ) : (
                          <Link href={href} className={CLASE_ENLACE}>{dentro}</Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </nav>
            ))}
        </div>

        <p className="border-t border-white/15 py-6 text-meta text-white/70">
          © {new Date().getFullYear()} {tComun("foundation")} · {t("derechos")}
        </p>
      </div>
    </footer>
  );
}

/** Enlace del pie: 44 px de alto para el dedo; con ratón, 36, para que cada lista se lea como un grupo. */
const CLASE_ENLACE =
  "inline-flex min-h-11 items-center rounded-control text-sm text-white/75 pointer-fine:min-h-9 transition-colors hover:text-white focus-visible:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";
