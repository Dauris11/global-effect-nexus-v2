import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { PestanasEnlace } from "@/components/app/pestanas-enlace";
import { ElegirVoz } from "@/components/configuracion/elegir-voz";
import { PanelGastos } from "@/components/configuracion/panel-gastos";
import { ReporteGastos } from "@/components/configuracion/reporte-gastos";
import { SeccionServicios } from "@/components/configuracion/seccion-servicios";
import { ConsolaConsumoIA } from "@/components/ia-admin/consola-consumo-ia";
import { SeccionConocimiento } from "@/components/ia-admin/seccion-conocimiento";
import { SeccionParametros } from "@/components/ia-admin/seccion-parametros";
import { TarjetaVozElly } from "@/components/ia-admin/tarjeta-voz-elly";
import { BarChart3, BookOpen, CreditCard, FileText, SlidersHorizontal, Wallet } from "@/components/ui/icon";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { redirect } from "@/i18n/navigation";
import { requerirUsuario } from "@/lib/auth";
import { PORTAL_POR_ROL, esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import { verificarCadena } from "@/server/ia/cadena";
import { panelMedicionesIA, precios } from "@/server/ia/consultas-admin";
import { agentesGestionables } from "@/server/ia/permisos-conocimiento";
import { eleccionDeVoz, proveedorDeVoz, proveedoresDeVoz, resumenVozDelMes } from "@/server/ia/voz";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "iaAdmin" });

  return { title: t("hub.title") };
}

const ICONO_PESTANA = {
  gastos: Wallet,
  consumo: BarChart3,
  reporte: FileText,
  servicios: CreditCard,
  parametros: SlidersHorizontal,
  conocimiento: BookOpen,
} as const;

type Pestana = keyof typeof ICONO_PESTANA;

type Filtros = { tab?: string; rango?: string; agrupar?: string; n?: string; unidad?: string };

/**
 * IA y gastos (24 dic 2026): lo que cuesta el portal y todo lo de Elly AI, en un solo sitio. Cada pestaña lleva su propia
 * puerta: quien solo cuida los documentos de Elly (administración, contabilidad) no ve ni un monto.
 *   · Gastos, Reporte y Servicios: `servicios.leer` (owner y developer).
 *   · Consumo y Ajustes de Elly: administrar la IA.
 *   · Conocimiento: quien gestione algún agente.
 */
export default async function PaginaIA({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Filtros> }) {
  const { locale } = await params;
  const filtros = await searchParams;
  const usuario = await requerirUsuario();

  const administraIA = esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "tecnico.ia") || usuarioTienePermiso(usuario, "ia.administrar");
  const veGastos = usuarioTienePermiso(usuario, "servicios.leer");
  const visibles = agentesGestionables(usuario);
  const veConocimiento = visibles === null || visibles.length > 0;

  const pestanas: Pestana[] = [
    ...(veGastos ? (["gastos"] as const) : []),
    ...(administraIA ? (["consumo"] as const) : []),
    ...(veGastos ? (["reporte", "servicios"] as const) : []),
    ...(administraIA ? (["parametros"] as const) : []),
    ...(veConocimiento ? (["conocimiento"] as const) : []),
  ];

  if (pestanas.length === 0) redirect({ href: PORTAL_POR_ROL[usuario.rol], locale });

  const activa = pestanas.find((p) => p === filtros.tab) ?? pestanas[0];

  const [t, tRoles, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "iaAdmin" }),
    getTranslations({ locale, namespace: "roles" }),
    mensajesCliente(["iaAdmin", "executive", "roles", "estados", "servicios"]),
  ]);
  const nombreAgente = (clave: string) => (t.has(`agentNames.${clave}`) ? t(`agentNames.${clave}`) : clave);
  const editable = esRolTotal(usuario.rol);

  return (
    <div className="animate-entrada space-y-6 pb-10">
      <PageHeader title={veGastos ? t("hub.title") : t("hub.configTitle")} />

      {pestanas.length > 1 && (
        <PestanasEnlace
          etiqueta={t("hub.tabsLabel")}
          actual={activa}
          pestanas={pestanas.map((p) => ({ clave: p, href: `/configuracion/ia?tab=${p}`, etiqueta: t(`hub.tab.${p}`), icono: ICONO_PESTANA[p] }))}
        />
      )}

      <NextIntlClientProvider messages={mensajes}>
        {activa === "gastos" && <PanelGastos locale={locale} editable={editable} />}
        {activa === "consumo" && <SeccionConsumo {...filtros} />}
        {activa === "reporte" && <ReporteGastos locale={locale} />}
        {activa === "servicios" && <SeccionServicios locale={locale} editable={editable} />}
        {activa === "parametros" && (
          <div className="space-y-8">
            {editable && <SeccionVoz />}
            <SeccionParametros idioma={usuario.idioma} locale={locale} t={t} tRoles={tRoles} nombreAgente={nombreAgente} />
          </div>
        )}
        {activa === "conocimiento" && <SeccionConocimiento usuario={usuario} visibles={visibles} t={t} nombreAgente={nombreAgente} />}
      </NextIntlClientProvider>
    </div>
  );
}

async function SeccionVoz() {
  const eleccion = await eleccionDeVoz();

  return <ElegirVoz eleccion={eleccion} suena={await proveedorDeVoz(eleccion)} listos={proveedoresDeVoz()} />;
}

async function SeccionConsumo({ rango, agrupar, n, unidad }: Filtros) {
  const [mediciones, listaPrecios, cadena, voz] = await Promise.all([
    panelMedicionesIA({ rango, agrupar, n: n ? Number(n) : undefined, unidad }),
    precios(),
    verificarCadena(),
    resumenVozDelMes(),
  ]);

  return (
    <div className="space-y-8">
      <ConsolaConsumoIA datos={mediciones} precios={listaPrecios} cadena={{ ok: cadena.ok, filas: cadena.filas }} />
      <TarjetaVozElly resumen={voz} />
    </div>
  );
}
