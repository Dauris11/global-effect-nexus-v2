import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { LoQuePuedes } from "@/components/ayuda/lo-que-puedes";
import { ListaTareas } from "@/components/ayuda/lista-tareas";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { BotonRecorrido } from "@/components/recorrido/boton-recorrido";
import { BotonContacto } from "@/components/soporte/boton-contacto";
import { Alert } from "@/components/ui/alert";
import { requerirUsuario } from "@/lib/auth";
import { GRUPOS_MANUAL, PARTES_MANUAL } from "@/lib/manual/tipos";
import { manualDe } from "@/server/manual/consultas";
import { recorridoListo } from "@/server/recorrido/consultas";
import { destinosDeSoporte } from "@/server/soporte/envio";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ayuda" });

  return { title: t("titulo") };
}

/**
 * El manual, dentro del portal. Abierta a toda cuenta: lo que cambia es qué tareas trae, y eso lo decide `manualDe` con
 * los permisos de la persona. Al navegador solo viajan las suyas.
 */
export default async function PaginaAyuda({ params }: Props) {
  const { locale } = await params;
  const idioma = locale === "en" ? "en" : "es";
  const [usuario, t, tRecorrido] = await Promise.all([
    requerirUsuario(),
    getTranslations({ locale, namespace: "ayuda" }),
    getTranslations({ locale, namespace: "recorrido" }),
  ]);
  const [tareas, pasos, destinos] = await Promise.all([manualDe(usuario, idioma), recorridoListo(usuario, idioma), destinosDeSoporte()]);
  const partes = PARTES_MANUAL.filter((p) => tareas.some((x) => x.parte === p));

  return (
    <div className="animate-entrada space-y-6 pb-10">
      <PageHeader
        title={t("titulo")}
        primaryAction={<BotonRecorrido texto={t("recorrido")} />}
        secondaryActions={
          <>
            {destinos.length > 0 && <BotonContacto destinos={destinos} />}
            <MenuExportar documentos={partes.map((parte) => ({ tipo: "manual", etiqueta: t(`manual.${parte}`), params: { parte } }))} />
          </>
        }
      />

      <LoQuePuedes titulo={tRecorrido("ayudaTitulo")} abrir={t("abrir")} pasos={pasos} />

      {locale === "en" && <Alert>{t("soloEspanol")}</Alert>}

      <ListaTareas
        grupos={GRUPOS_MANUAL.map((g) => ({ clave: g, nombre: t(`grupo.${g}`), tareas: tareas.filter((x) => x.grupo === g) })).filter((g) => g.tareas.length > 0)}
        textos={{
          buscar: t("buscar"),
          sinResultados: t("sinResultados"),
          sinResultadosAyuda: t("sinResultadosAyuda"),
          verTodo: t("verTodo"),
          abrir: t("abrir"),
          quien: t("quien"),
          despues: t("despues"),
          errores: t("errores"),
        }}
      />
    </div>
  );
}
