import type { Metadata } from "next";
import { ClipboardCheck, Users } from "@/components/ui/icon";
import { Suspense } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { SelectorMes } from "@/components/app/selector-mes";
import { EvidenciasPorRevisar } from "@/components/bienestar/evidencias-por-revisar";
import { ConfigurarReunion } from "@/components/bienestar/configurar-reunion";
import { PlanillaServicios } from "@/components/bienestar/planilla-servicios";
import { AsignarGrupos } from "@/components/bienestar/asignar-grupos";
import { ExcusasDelMes, NuevaExcusa } from "@/components/bienestar/excusas";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cumpleElMes } from "@/lib/servicio-mensual";
import { excusasDelMes } from "@/server/bienestar/excusas";
import { BotonImprimir } from "@/components/comida/boton-imprimir";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { becadosConGrupo, planillaDelMes, ultimosDoceMeses } from "@/server/bienestar/consultas";
import { mesesDeReunion, situacionDeReunion } from "@/server/bienestar/reunion-mensual";
import { parametros } from "@/server/parametros/consultas";
import { evidenciasDelMes } from "@/server/bienestar/evidencias";

/** `YYYY-MM`, el formato que guarda `registro_servicio.mes`. */
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "monthlyServices" });

  return { title: t("title") };
}

/**
 * Servicios mensuales: una tarea de cumplimiento, no un reporte. Selector de mes en el encabezado y la tabla
 * de becados con tres requisitos (Servicio · Reunión · Carta al patrocinador), cada celda con su badge y,
 * las dos primeras, un clic para marcarla. El chip «Incumplen N» deja solo a quienes les falta algo. Los
 * indicadores y gráficos de antes viven en `/reportes/servicios`.
 *
 * El mes va en la URL (`?mes=`) y su valor por omisión sale de la base, no de `new Date()`.
 */
export default async function PaginaServiciosMensuales({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mes?: string; estado?: string; faltan?: string; q?: string; grupo?: string }>;
}) {
  const [{ locale }, { mes, estado, faltan, q, grupo }] = await Promise.all([params, searchParams]);

  const usuario = await requerirPermiso("operaciones.leer");
  const puedeEscribir = usuarioTienePermiso(usuario, "operaciones.escribir");
  const puedeAsignar = usuarioTienePermiso(usuario, "expedientes.escribir");
  const meses = await ultimosDoceMeses();
  const elegido = MES.test(mes ?? "") && meses.includes(mes!) ? mes! : (meses[0] ?? "");

  const [t, tl, te, situacion, filas, mensajes, evidencias, configurables, excusas, becados, ajustes] = await Promise.all([
    getTranslations({ locale, namespace: "monthlyServices" }),
    getTranslations({ locale, namespace: "servicioMensual.lista" }),
    getTranslations({ locale, namespace: "export" }),
    situacionDeReunion(elegido),
    planillaDelMes(elegido),
    mensajesCliente(["monthlyServices", "comida", "estados", "servicioMensual"]),
    evidenciasDelMes(elegido),
    mesesDeReunion(),
    // El motivo de una excusa es personal: quien solo lee la planilla ve «Excusado» y nada más.
    puedeEscribir ? excusasDelMes(elegido) : Promise.resolve([]),
    puedeAsignar ? becadosConGrupo() : Promise.resolve([]),
    parametros(),
  ]);
  // Solo las que esperan decisión, con el nombre que ya trae la planilla.
  const nombres = Object.fromEntries(filas.map((f) => [f.estudiante_id, f.nombre]));
  const porRevisar = Object.values(evidencias)
    .filter((e) => e.estado === "pendiente")
    .map((e) => ({ ...e, nombre: nombres[e.estudiante_id] ?? "—" }));

  // «Incumplen»: falta el servicio, la reunión o la carta al patrocinador.
  const incumple = (f: (typeof filas)[number]) => !cumpleElMes(f);
  const grupos = [...new Set(filas.map((f) => f.grupo))];
  const soloFaltan = estado === "incumplen" || faltan === "1";
  const texto = (q ?? "").trim().toLowerCase();
  const visibles = (soloFaltan ? filas.filter(incumple) : filas).filter(
    (f) => (!texto || f.nombre.toLowerCase().includes(texto)) && (!grupo || (grupo === "sin" ? f.grupo === null : String(f.grupo) === grupo)),
  );

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("title")}
        primaryAction={
          puedeEscribir ? (
            <Button asChild>
              <Link href={`/calendario/reunion-mensual?mes=${elegido}`}>
                <ClipboardCheck aria-hidden />
                {tl("tomar")}
              </Link>
            </Button>
          ) : undefined
        }
        secondaryActions={
          <>
            <Suspense fallback={null}>
              <SelectorMes meses={meses} valor={elegido} etiqueta={t("month")} />
            </Suspense>
            <NextIntlClientProvider messages={mensajes}>
              {usuarioTienePermiso(usuario, "reuniones.pasar_lista") && situacion !== "sin_reunion" && <MenuExportar documentos={[{ tipo: "lista-reunion", etiqueta: te("docs.meetingAttendance"), params: { mes: elegido } }]} />}
              {puedeEscribir && <ConfigurarReunion key={elegido} mes={elegido} meses={configurables} />}
              {puedeEscribir && <NuevaExcusa equipo={{ mes: elegido, estudiantes: filas.map((f) => ({ id: f.estudiante_id, nombre: f.nombre })) }} />}
              {puedeAsignar && <AsignarGrupos estudiantes={becados} actual={Number(ajustes["becas.grupo_actual"])} />}
              <BotonImprimir />
            </NextIntlClientProvider>
          </>
        }
      />
      <p className="texto-meta hidden print:block">{elegido}</p>

      {puedeEscribir && (
        <NextIntlClientProvider messages={mensajes}>
          <EvidenciasPorRevisar evidencias={porRevisar} />
          <ExcusasDelMes excusas={excusas} />
        </NextIntlClientProvider>
      )}

      <Suspense fallback={null}>
        <FilterBar
          chips={[{ value: "incumplen", label: t("incumplen"), count: filas.filter(incumple).length }]}
          totalChips={filas.length}
          placeholder={t("student")}
          selectores={[
            {
              param: "grupo",
              label: t("group"),
              todos: t("allGroups"),
              enLinea: true,
              opciones: grupos.map((g) => (g === null ? { value: "sin", label: t("noGroup") } : { value: String(g), label: `${t("group")} ${g}` })),
            },
          ]}
        />
      </Suspense>

      {visibles.length === 0 ? (
        <EmptyState icon={Users} title={t("empty")} readOnly />
      ) : (
        <NextIntlClientProvider messages={mensajes}>
          <PlanillaServicios filas={visibles} mes={elegido} puedeEscribir={puedeEscribir} />
        </NextIntlClientProvider>
      )}
    </PageContainer>
  );
}
