import type { Metadata } from "next";
import {
  BarChart3,
  ClipboardList,
  DollarSign,
  FolderKanban,
  GraduationCap,
  Library,
  ListTodo,
  Receipt,
  Scale,
  ShieldAlert,
  Star,
  Users,
} from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PanelIATokens } from "@/components/ejecutivo/panel-ia-tokens";
import {
  PanelAcademicoReportes,
  PanelFinanzasReportes,
  PanelOperacionesReportes,
} from "@/components/reportes/paneles-reportes";
import { Button } from "@/components/ui/button";
import { variantesBoton } from "@/components/ui/button-variantes";
import { StatCard } from "@/components/ui/stat-card";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirUsuario } from "@/lib/auth";
import { montoUsd } from "@/lib/finanzas";
import { BANDAS, UMBRAL_BANDA } from "@/lib/notas";
import { AZUL, AZUL_OSCURO, NEUTRO, PELIGRO, SERIE, TINTA } from "@/lib/paleta";
import {
  esRolTotal,
  type Permiso,
  usuarioTieneAlgunPermiso,
  usuarioTienePermiso,
} from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { periodosSimples, resumenDeNotas } from "@/server/academico/consultas";
import {
  flujoMensual,
  repartoPorCategoria,
  resumenFinanciero,
} from "@/server/finanzas/consultas";
import {
  consumoPorAgente,
  consumoPorDia,
  consumoPorModelo,
  consumoPorRol,
  consumoYLimitesPorUsuario,
  cuotas,
  desgloseConsumoIA,
  resumenDelMesDetalle,
} from "@/server/ia/consultas-admin";
import {
  cifrasAcademicas,
  cifrasDeOperaciones,
  promedioPorMateria360,
  proyectosParaReporte,
  proyectosPorEstado,
  tareasPorEstado,
} from "@/server/reportes/consultas";

const SELECT =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-card px-2.5 text-sm shadow-xs outline-none focus-visible:ring-[3px]";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VISTAS = [
  { clave: "operaciones", permiso: "operaciones.leer" },
  { clave: "academico", permiso: "academico.leer" },
  { clave: "finanzas", permiso: "finanzas.leer" },
] as const satisfies readonly { clave: string; permiso: Permiso }[];

type Vista = (typeof VISTAS)[number]["clave"] | "ia";

const COLOR_BANDA = {
  excelente: AZUL_OSCURO,
  buena: AZUL,
  riesgo: NEUTRO,
  critica: PELIGRO,
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "modules" });

  return { title: t("reports.title") };
}

/**
 * Reportes institucionales: operaciones, académico, finanzas y consumo de IA.
 * Cada vista se habilita según permisos y usa los componentes ejecutivos de ECharts.
 */
export default async function PaginaReportes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ vista?: string; periodo?: string }>;
}) {
  const { locale } = await params;
  const { vista, periodo } = await searchParams;

  const usuario = await requerirUsuario();
  const [t, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    mensajesCliente(["reports", "executive", "roles", "iaAdmin"]),
  ]);

  const puedeVerIA = esRolTotal(usuario.rol);
  const permitidas: Vista[] = [
    ...VISTAS.filter((opcion) => usuarioTienePermiso(usuario, opcion.permiso)).map(
      (opcion) => opcion.clave,
    ),
    ...(puedeVerIA ? (["ia"] as const) : []),
  ];

  if (
    !puedeVerIA &&
    !usuarioTieneAlgunPermiso(
      usuario,
      VISTAS.map((opcion) => opcion.permiso),
    )
  ) {
    return (
      <PageContainer>
        <EmptyState
          icon={ShieldAlert}
          title={t("forbidden")}
          description={t("forbiddenHint")}
          readOnly
        />
      </PageContainer>
    );
  }

  const activa: Vista = permitidas.find((opcion) => opcion === vista) ?? permitidas[0];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("description")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {(["personal", "servicios", "academico"] as const).map((m) => (
              <Link
                key={m}
                href={`/reportes/${m}`}
                className={variantesBoton({ variant: "outline", size: "sm" })}
              >
                {t(`moduleReport.${m}`)}
              </Link>
            ))}
            {esRolTotal(usuario.rol) && (
              <Link
                href="/reportes/resumen"
                className={variantesBoton({ variant: "secondary", size: "sm" })}
              >
                {t("executiveSummary")}
              </Link>
            )}
          </div>
        }
      />

      {permitidas.length > 1 && (
        <nav aria-label={t("tabsLabel")} className="inline-flex flex-wrap rounded-full border border-linea bg-muted p-1 text-xs">
          {permitidas.map((opcion) => (
            <Link
              key={opcion}
              href={`/reportes?vista=${opcion}`}
              aria-current={opcion === activa ? "page" : undefined}
              className={cn(
                "rounded-full px-3.5 py-1.5 font-medium transition-colors",
                opcion === activa
                  ? "bg-card text-tinta shadow-card"
                  : "text-tinta-2 hover:text-tinta",
              )}
            >
              {t(`tab.${opcion}`)}
            </Link>
          ))}
        </nav>
      )}

      {activa === "operaciones" && <Operaciones locale={locale} mensajes={mensajes} />}
      {activa === "academico" && (
        <Academico
          locale={locale}
          periodoId={periodo && UUID.test(periodo) ? periodo : null}
          mensajes={mensajes}
        />
      )}
      {activa === "finanzas" && <Finanzas locale={locale} mensajes={mensajes} />}
      {activa === "ia" && puedeVerIA && <ConsumoIA mensajes={mensajes} />}
    </PageContainer>
  );
}

/* ──────────────────────────── OPERACIONES ──────────────────────────── */

async function Operaciones({
  locale,
  mensajes,
}: {
  locale: string;
  mensajes: Awaited<ReturnType<typeof mensajesCliente>>;
}) {
  const [t, ta, cifras, proyectos, porEstado, tareas] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "admin" }),
    cifrasDeOperaciones(),
    proyectosParaReporte(),
    proyectosPorEstado(),
    tareasPorEstado(),
  ]);

  const conTareas = proyectos.filter((fila) => fila.tareas > 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={cifras.proyectos} etiqueta={t("ops.stats.projects")} icono={FolderKanban} />
        <StatCard
          valor={cifras.en_curso}
          etiqueta={t("ops.stats.running")}
          icono={ClipboardList}
          acento
        />
        <StatCard valor={cifras.completados} etiqueta={t("ops.stats.done")} icono={FolderKanban} />
        <StatCard valor={cifras.tareas_abiertas} etiqueta={t("ops.stats.openTasks")} icono={ListTodo} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <PanelOperacionesReportes
          porEstado={porEstado.map((fila, indice) => ({
            nombre: ta(`projectStatus.${fila.estado}` as never),
            valor: fila.total,
            color: SERIE[indice % SERIE.length],
          }))}
          tareas={tareas.map((fila, indice) => ({
            nombre: ta(`taskStatus.${fila.estado}` as never),
            valor: fila.total,
            color: SERIE[indice % SERIE.length],
          }))}
          avanceProyectos={conTareas.map((fila) => ({
            nombre: fila.nombre,
            valor: Math.round((fila.hechas / fila.tareas) * 100),
          }))}
        />
      </NextIntlClientProvider>
    </div>
  );
}

/* ───────────────────────────── ACADÉMICO ───────────────────────────── */

async function Academico({
  locale,
  periodoId,
  mensajes,
}: {
  locale: string;
  periodoId: string | null;
  mensajes: Awaited<ReturnType<typeof mensajesCliente>>;
}) {
  const [t, tg, cifras, notas, porMateria, periodos] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "academic" }),
    cifrasAcademicas(),
    resumenDeNotas({ periodoId, umbrales: UMBRAL_BANDA }),
    promedioPorMateria360(periodoId),
    periodosSimples(),
  ]);

  return (
    <div className="space-y-6">
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-card border border-linea bg-card p-3.5"
      >
        <input type="hidden" name="vista" value="academico" />

        <div className="min-w-56 space-y-1">
          <label htmlFor="periodo" className="text-meta block font-medium">
            {t("academic.term")}
          </label>
          <select id="periodo" name="periodo" defaultValue={periodoId ?? ""} className={SELECT}>
            <option value="">{t("academic.allTerms")}</option>
            {periodos.map((fila) => (
              <option key={fila.id} value={fila.id}>
                {fila.nombre}
              </option>
            ))}
          </select>
        </div>

        <Button type="submit" size="sm">
          {t("academic.apply")}
        </Button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={notas.total} etiqueta={t("academic.stats.grades")} icono={Star} />
        <StatCard
          valor={notas.promedio === null ? "—" : notas.promedio.toFixed(1)}
          etiqueta={t("academic.stats.average")}
          icono={BarChart3}
          acento
        />
        <StatCard valor={notas.aprobadas} etiqueta={t("academic.stats.passed")} icono={GraduationCap} />
        <StatCard
          valor={notas.total - notas.aprobadas}
          etiqueta={t("academic.stats.failed")}
          icono={ShieldAlert}
        />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <PanelAcademicoReportes
          bandas={BANDAS.map((banda) => ({
            nombre: tg(`gradeBand.${banda}` as never),
            valor: notas[banda],
            color: COLOR_BANDA[banda],
          }))}
          porMateria={porMateria.map((fila) => ({
            nombre: fila.clave,
            valor: fila.promedio,
          }))}
        />
      </NextIntlClientProvider>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={cifras.estudiantes} etiqueta={t("academic.stats.students")} icono={Users} />
        <StatCard
          valor={cifras.cursando_360}
          etiqueta={t("academic.stats.g360Students")}
          icono={GraduationCap}
        />
        <StatCard
          valor={cifras.clases_360}
          etiqueta={t("academic.stats.g360Subjects")}
          icono={Library}
        />
        <StatCard valor={cifras.materias} etiqueta={t("academic.stats.subjects")} icono={Library} />
      </div>
    </div>
  );
}

/* ───────────────────────────── FINANZAS ────────────────────────────── */

async function Finanzas({
  locale,
  mensajes,
}: {
  locale: string;
  mensajes: Awaited<ReturnType<typeof mensajesCliente>>;
}) {
  const [t, tf, resumen, flujo, categorias] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "finance" }),
    resumenFinanciero(),
    flujoMensual(6),
    repartoPorCategoria(),
  ]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={montoUsd(resumen.ingresos, 0)} etiqueta={tf("stats.income")} icono={DollarSign} acento />
        <StatCard valor={montoUsd(resumen.egresos, 0)} etiqueta={tf("stats.expense")} icono={DollarSign} />
        <StatCard valor={montoUsd(resumen.balance, 0)} etiqueta={tf("stats.balance")} icono={Scale} acento />
        <StatCard valor={resumen.movimientos} etiqueta={tf("stats.entries")} icono={Receipt} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <PanelFinanzasReportes
          flujo={flujo}
          ingresosPorCat={categorias
            .filter((fila) => fila.ingresos > 0)
            .map((fila) => ({
              nombre: tf(`category.${fila.categoria}` as never),
              valor: Math.round(fila.ingresos),
              color: AZUL,
            }))}
          egresosPorCat={categorias
            .filter((fila) => fila.egresos > 0)
            .map((fila) => ({
              nombre: tf(`category.${fila.categoria}` as never),
              valor: Math.round(fila.egresos),
              color: TINTA,
            }))}
          etiquetas={{
            ingreso: tf("stats.income"),
            egreso: tf("stats.expense"),
          }}
        />
      </NextIntlClientProvider>
    </div>
  );
}

/* ──────────────────────────── CONSUMO DE IA ────────────────────────── */

async function ConsumoIA({
  mensajes,
}: {
  mensajes: Awaited<ReturnType<typeof mensajesCliente>>;
}) {
  const [resumen, porDia, porRol, porAgente, porModelo, usuarios, listaCuotas, desglose] =
    await Promise.all([
      resumenDelMesDetalle(),
      consumoPorDia(30),
      consumoPorRol(),
      consumoPorAgente(),
      consumoPorModelo(),
      consumoYLimitesPorUsuario(),
      cuotas(),
      desgloseConsumoIA(),
    ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <PanelIATokens
        resumen={resumen}
        porDia={porDia}
        porRol={porRol}
        porAgente={porAgente}
        porModelo={porModelo}
        usuarios={usuarios}
        cuotasRol={listaCuotas}
        desglose={desglose}
      />
    </NextIntlClientProvider>
  );
}
