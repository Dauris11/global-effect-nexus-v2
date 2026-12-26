import { getTranslations } from "next-intl/server";

import { BANDA, CONTENEDOR, SECCION, TITULO_SECCION } from "@/components/landing/piezas";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Download, Info, Laptop, Monitor, type LucideIcon } from "@/components/ui/icon";
import { DESCARGAS } from "@/lib/descargas";
import { CLASES_TONO, type Tono } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

/**
 * «Descarga la app»: Windows y Mac, cada uno con su botón y con la guía a la vista.
 *
 * La guía no va plegada ni en otra página: Windows y macOS avisan de que no conocen al editor (la app aún no lleva
 * certificado de pago), y quien ve ese aviso sin explicación abandona. Se dice por qué sale y qué pulsar.
 *
 * No se adivina el chip del Mac: el navegador no lo dice de forma fiable, así que hay dos botones y dónde mirarlo.
 */
export async function SeccionDescarga() {
  const t = await getTranslations("landingDescarga");

  return (
    <section id="descargar" aria-labelledby="descargar-titulo" className={cn(SECCION, BANDA.oscura)}>
      <div className={CONTENEDOR}>
        <div className="rv max-w-2xl">
          <h2 id="descargar-titulo" className={cn(TITULO_SECCION, "text-white")}>
            {t("titulo")}
          </h2>
          <p className="mt-4 text-white/80">{t("alcance")}</p>
          <p className="mt-3 font-semibold text-white md:hidden">{t("telefono")}</p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-2 lg:gap-6">
          <Sistema
            icono={Monitor}
            tono="cielo"
            nombre="Windows"
            requisito={t("windowsRequisito")}
            guia={t("guia", { sistema: "Windows" })}
            pasos={[1, 2, 3, 4].map((n) => t(`windows_${n}`))}
          >
            <Boton href={DESCARGAS.windows}>{t("windowsBoton")}</Boton>
          </Sistema>

          <Sistema
            icono={Laptop}
            tono="coral"
            nombre="Mac"
            requisito={t("macRequisito")}
            guia={t("guia", { sistema: "Mac" })}
            pasos={[1, 2, 3, 4].map((n) => t(`mac_${n}`))}
          >
            <Boton href={DESCARGAS.macChipM}>{t("macBotonM")}</Boton>
            <Boton href={DESCARGAS.macIntel}>{t("macBotonIntel")}</Boton>
            <p className="basis-full text-sm text-tinta-2">{t("macCual")}</p>
          </Sistema>
        </div>

        <ul className="rv mt-8 grid gap-4 text-sm text-white/80 md:grid-cols-3 md:gap-8">
          {(["aviso", "entrar", "alDia"] as const).map((clave) => (
            <li key={clave} className="flex gap-3">
              <Info aria-hidden className="mt-0.5 size-[18px] shrink-0 text-brand-300" />
              {t(clave)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Sistema({
  icono: Icono,
  tono,
  nombre,
  requisito,
  guia,
  pasos,
  children,
}: {
  icono: LucideIcon;
  tono: Tono;
  nombre: string;
  requisito: string;
  guia: string;
  pasos: string[];
  children: React.ReactNode;
}) {
  const color = CLASES_TONO[tono];

  return (
    <article className="rv flex flex-col gap-6 rounded-hoja bg-card p-5 text-tinta md:p-8">
      <div className="flex items-center gap-4">
        <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-card", color.suave, color.texto)}>
          <Icono aria-hidden className="size-6" />
        </span>
        <div>
          <h3 className="text-xl font-bold">{nombre}</h3>
          <p className="text-sm text-tinta-2">{requisito}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">{children}</div>

      <div className="border-t border-linea-fuerte pt-6">
        <h4 className="font-semibold">{guia}</h4>
        <ol className="mt-4 flex flex-col gap-4">
          {pasos.map((paso, i) => (
            <li key={i} className="flex gap-3.5">
              <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold", color.suave, color.texto)}>
                {i + 1}
              </span>
              <span className="pt-0.5 text-[15px] leading-relaxed text-tinta-2">{paso}</span>
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}

function Boton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className={variantesBoton({ size: "lg" })}>
      <Download aria-hidden />
      {children}
    </a>
  );
}
