import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PanelGraficosContabilidad } from "@/components/contabilidad/reportes/panel-graficos-contabilidad";
import { VistaGeneralContabilidad } from "@/components/contabilidad/vista-general";
import { ListaDePrioridades } from "@/components/prioridades/lista-prioridades";
import { variantesBoton } from "@/components/ui/button-variantes";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { formatearMonto } from "@/lib/contabilidad/formato";
import type { ListaPrioridades } from "@/lib/prioridades/types";
import { usuarioTienePermiso } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { obtenerPanelGraficoContable } from "@/server/contabilidad/reportes/consultas";
import { cifrasContables } from "@/server/prioridades/inicio";
import { prioridadesDe } from "@/server/prioridades/motor";
import { proveedorContabilidad } from "@/server/prioridades/providers/contabilidad";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  return { title: t("m.accounting") };
}

/**
 * Inicio contable: la primera pestaña del módulo Contabilidad. Antes `/contabilidad` redirigía a `/inicio`
 * (enlaces viejos), pero el módulo necesita su propia entrada: lo que contabilidad tiene que hacer y las tres
 * cifras que mueven el día. Las prioridades salen del mismo motor que `/inicio`, recortadas a los tipos que
 * emite el proveedor de contabilidad, para no repetir aquí las tareas o solicitudes de otras áreas.
 */
export default async function PaginaContabilidad({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  // Antes de pedir una sola cifra: al developer le toca la vista sin datos.
  if (usuarioTienePermiso(await requerirUsuario(), "tecnico.contabilidad")) return <VistaGeneralContabilidad locale={locale} />;

  const usuario = await requerirPermiso("contabilidad.leer");

  const [t, tn, completa, cifras, panelGraficos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "priorities" }),
    getTranslations({ locale, namespace: "nav" }),
    prioridadesDe(usuario),
    cifrasContables(),
    obtenerPanelGraficoContable(),
    mensajesCliente(["priorities", "estados", "contab"]),
  ]);

  const tipos = new Set<string>(proveedorContabilidad.tipos);
  const solo = <T extends { tipo: string }>(items: readonly T[]) => items.filter((i) => tipos.has(i.tipo));
  const lista: ListaPrioridades = {
    grupos: {
      vencido: solo(completa.grupos.vencido),
      hoy: solo(completa.grupos.hoy),
      semana: solo(completa.grupos.semana),
      adelante: solo(completa.grupos.adelante),
    },
    esperando: [],
    total: 0,
  };
  lista.total = Object.values(lista.grupos).reduce((n, g) => n + g.length, 0);

  return (
    <PageContainer className="max-w-7xl space-y-8">
      <PageHeader title={tn("m.accounting")} />

      <dl className="grid grid-cols-1 gap-4 border-y border-linea py-3 sm:grid-cols-3">
        {[
          [t("figures.bank"), cifras.saldoBancos],
          [t("figures.payable"), cifras.porPagar7],
          [t("figures.income"), cifras.ingresosMes],
        ].map(([etiqueta, valor]) => (
          <div key={etiqueta as string}>
            <dt className="text-meta">{etiqueta as string}</dt>
            <dd className={cn("text-section tabular-nums", (valor as number) < 0 && "text-status-danger-fg")}>{formatearMonto(valor as number, "DOP")}</dd>
          </div>
        ))}
      </dl>

      <NextIntlClientProvider messages={mensajes}>
        {/* Primero lo que hay que hacer (por pagar, conciliar, aprobar) y después las gráficas: el inicio de un
            módulo es una lista de trabajo, no un tablero (revisión de UX, dic 2026). */}
        {lista.total === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={t("accountingUpToDate")}
            action={
              <Link href="/contabilidad/asientos" className={variantesBoton({ variant: "secondary" })}>
                {t("accountingUpToDateAction")}
              </Link>
            }
          />
        ) : (
          <ListaDePrioridades lista={lista} />
        )}

        <PanelGraficosContabilidad datos={panelGraficos} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
