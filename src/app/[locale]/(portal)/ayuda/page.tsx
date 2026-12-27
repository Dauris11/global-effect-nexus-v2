import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { ListaTareas } from "@/components/ayuda/lista-tareas";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { Alert } from "@/components/ui/alert";
import { requerirUsuario } from "@/lib/auth";
import { GRUPOS_MANUAL, PARTES_MANUAL } from "@/lib/manual/tipos";
import { manualDe } from "@/server/manual/consultas";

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
  const [usuario, t] = await Promise.all([requerirUsuario(), getTranslations({ locale, namespace: "ayuda" })]);
  const tareas = await manualDe(usuario, locale === "en" ? "en" : "es");
  const partes = PARTES_MANUAL.filter((p) => tareas.some((x) => x.parte === p));

  return (
    <div className="animate-entrada space-y-6 pb-10">
      <PageHeader
        title={t("titulo")}
        secondaryActions={<MenuExportar documentos={partes.map((parte) => ({ tipo: "manual", etiqueta: t(`manual.${parte}`), params: { parte } }))} />}
      />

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
