import { getTranslations } from "next-intl/server";

import { InstaladorGuiado, type TextosInstalador } from "@/components/landing/instalador-guiado";
import { BANDA, CONTENEDOR, SECCION } from "@/components/landing/piezas";
import { cn } from "@/lib/utils";

/** «Descarga la app». Los textos se resuelven aquí para no mandar todo el espacio de mensajes al navegador. */
export async function SeccionDescarga() {
  const t = await getTranslations("landingDescarga");

  const textos: TextosInstalador = {
    titulo: t("titulo"),
    lema: t("lema"),
    telefono: t("telefono"),
    elegir: t("elegir"),
    descargar: t("descargar"),
    chipM: t("chipM"),
    intel: t("intel"),
    cual: t("cual"),
    anterior: t("anterior"),
    siguiente: t("siguiente"),
    paso: [1, 2, 3, 4].map((n) => t("paso", { n })),
    windows: [1, 2, 3, 4].map((n) => t(`windows_${n}`)),
    mac: [1, 2, 3, 4].map((n) => t(`mac_${n}`)),
    v: {
      abrir: t("v_abrir"),
      protegio: t("v_protegio"),
      protegioDetalle: t("v_protegioDetalle"),
      masInfo: t("v_masInfo"),
      editor: t("v_editor"),
      ejecutar: t("v_ejecutar"),
      noEjecutar: t("v_noEjecutar"),
      aplicaciones: t("v_aplicaciones"),
      noAbierto: t("v_noAbierto"),
      noAbiertoDetalle: t("v_noAbiertoDetalle"),
      listo: t("v_listo"),
      papelera: t("v_papelera"),
      privacidad: t("v_privacidad"),
      bloqueada: t("v_bloqueada"),
      igualmente: t("v_igualmente"),
      entrar: t("v_entrar"),
    },
  };

  return (
    <section id="descargar" aria-labelledby="descargar-titulo" className={cn(SECCION, BANDA.oscura)}>
      <div className={CONTENEDOR}>
        <InstaladorGuiado textos={textos} />
      </div>
    </section>
  );
}
