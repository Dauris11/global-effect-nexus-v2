import { ShieldAlert } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { redirigir } from "@/i18n/navigation";
import { requerirUsuario } from "@/lib/auth";
import { reportesDeUsuario, type ClaveReporte } from "@/lib/reportes";

/** Las pestañas viejas (`?vista=`) van a su sección; «finanzas» ya no existe (leía `transaccion`, vacía). */
const VISTA_VIEJA: Record<string, ClaveReporte> = { operaciones: "operaciones", academico: "academico", ia: "ia" };

/**
 * `/reportes` ya no tiene contenido propio (ronda 4): lleva a la primera sección que la persona puede abrir, en
 * el orden del menú. Sin ninguna, explica por qué en vez de rebotar.
 */
export default async function EntradaReportes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ vista?: string; periodo?: string }>;
}) {
  const [{ locale }, { vista, periodo }] = await Promise.all([params, searchParams]);
  const usuario = await requerirUsuario();
  const secciones = reportesDeUsuario(usuario);
  const pedida = vista ? VISTA_VIEJA[vista] : undefined;
  const destino = (pedida && secciones.find((s) => s.clave === pedida)) || secciones[0];

  if (destino) {
    const extra = destino.clave === "academico" && periodo ? `?periodo=${encodeURIComponent(periodo)}` : "";

    redirigir(`${destino.href}${extra}`, locale);
  }

  const t = await getTranslations({ locale, namespace: "reports" });

  return (
    <PageContainer>
      <EmptyState icon={ShieldAlert} title={t("forbidden")} description={t("forbiddenHint")} readOnly />
    </PageContainer>
  );
}
