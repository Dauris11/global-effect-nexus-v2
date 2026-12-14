"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
  X,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { RolBadge } from "@/components/app/rol-badge";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  GraficoAnillo,
  GraficoBarras,
  GraficoLinea,
  LeyendaGrafico,
} from "@/components/ui/grafico";
import { Input } from "@/components/ui/input";
import { fechaConHora } from "@/lib/fechas";
import { PILDORA_FILTRO, TARJETA } from "@/lib/paleta";
import { esRol } from "@/lib/rbac";
import {
  PERIODOS_ACTIVIDAD,
  statusDeAccion,
  type ModoRegistroActividad,
  type PeriodoActividad,
  type PestanaRegistro,
} from "@/lib/registro-actividad";
import { cn } from "@/lib/utils";
import type {
  FiltroRegistroActividad,
  RespuestaRegistroActividad,
} from "@/server/actividad/registro";

const SELECT_CLS =
  "border-linea-fuerte bg-background h-9 w-full rounded-control border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function VisorRegistroActividad({
  modo,
  rutaBase,
  filtroInicial,
  datos,
  sinGraficos = false,
}: {
  /** En Reportes el registro es una tabla (dic 2026): sin la pestaña de gráficos. */
  sinGraficos?: boolean;
  modo: ModoRegistroActividad;
  rutaBase: string;
  filtroInicial: FiltroRegistroActividad;
  datos: RespuestaRegistroActividad;
}) {
  const t = useTranslations("registroActividad");
  const tRoles = useTranslations("roles");
  const locale = useLocale();
  const idioma = locale === "en" ? "en" : "es";
  const router = useRouter();
  const fmtInt = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const qProp = filtroInicial.q ?? "";
  const [qAnterior, setQAnterior] = useState(qProp);
  const [busqueda, setBusqueda] = useState(qProp);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (qProp !== qAnterior) {
    setQAnterior(qProp);
    setBusqueda(qProp);
  }

  const construirQs = (cambios: Partial<FiltroRegistroActividad>) => {
    const combinado: FiltroRegistroActividad = {
      ...filtroInicial,
      ...cambios,
    };
    const p = new URLSearchParams();
    if (combinado.periodo && combinado.periodo !== "30d") p.set("periodo", combinado.periodo);
    if (combinado.pestana && combinado.pestana !== "acciones") p.set("tab", combinado.pestana);
    if (combinado.q?.trim()) p.set("q", combinado.q.trim());
    if (combinado.usuarioId) p.set("usuario", combinado.usuarioId);
    if (combinado.accion) p.set("accion", combinado.accion);
    if (combinado.entidad) p.set("entidad", combinado.entidad);
    if (combinado.desde) p.set("desde", combinado.desde);
    if (combinado.hasta) p.set("hasta", combinado.hasta);
    if (combinado.pagina && combinado.pagina > 1) p.set("pagina", String(combinado.pagina));
    return p;
  };

  const navegar = (cambios: Partial<FiltroRegistroActividad>, reiniciarPagina = true) => {
    const p = construirQs({
      ...cambios,
      pagina: reiniciarPagina ? 1 : cambios.pagina ?? filtroInicial.pagina,
    });
    const qs = p.toString();
    router.replace(qs ? `${rutaBase}?${qs}` : rutaBase, { scroll: false });
  };

  const onCambioBusqueda = (valor: string) => {
    setBusqueda(valor);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      navegar({ q: valor });
    }, 250);
  };

  const limpiarFiltros = () => {
    setBusqueda("");
    navegar({
      periodo: "30d",
      q: null,
      usuarioId: null,
      accion: null,
      entidad: null,
      desde: null,
      hasta: null,
      pagina: 1,
    });
  };

  const hayFiltros = Boolean(
    filtroInicial.q ||
      filtroInicial.usuarioId ||
      filtroInicial.accion ||
      filtroInicial.entidad ||
      filtroInicial.desde ||
      filtroInicial.hasta,
  );

  const urlExport = (formato: "xlsx" | "csv" | "pdf") => {
    const p = construirQs({});
    p.delete("pagina");
    p.set("modo", modo);
    p.set("formato", formato);
    return `/api/actividad/registro?${p.toString()}`;
  };

  const etiquetaVerbo = (accion: string) => {
    const { verbo } = statusDeAccion(accion);
    if (t.has(`verbos.${verbo}`)) return t(`verbos.${verbo}`);
    return verbo.replace(/_/g, " ");
  };

  const etiquetaEntidad = (entidad: string) => {
    const clave = entidad.replace(/[^a-zA-Z0-9_]/g, "_");
    if (t.has(`entidades.${clave}`)) return t(`entidades.${clave}`);
    return entidad.replace(/_/g, " ");
  };

  const tarjetasResumen =
    modo === "general"
      ? [
          { etiqueta: t("kpis.general.b1_24h"), valor: datos.resumen.b1_24h },
          { etiqueta: t("kpis.general.b1_7d"), valor: datos.resumen.b1_7d },
          { etiqueta: t("kpis.general.b1_total"), valor: datos.resumen.b1_total },
          { etiqueta: t("kpis.general.b2_24h"), valor: datos.resumen.b2_24h },
          { etiqueta: t("kpis.general.b2_7d"), valor: datos.resumen.b2_7d },
          { etiqueta: t("kpis.general.b2_total"), valor: datos.resumen.b2_total },
        ]
      : [
          { etiqueta: t("kpis.contabilidad.b1_24h"), valor: datos.resumen.b1_24h },
          { etiqueta: t("kpis.contabilidad.b1_7d"), valor: datos.resumen.b1_7d },
          { etiqueta: t("kpis.contabilidad.b1_total"), valor: datos.resumen.b1_total },
          { etiqueta: t("kpis.contabilidad.b2_24h"), valor: datos.resumen.b2_24h },
          { etiqueta: t("kpis.contabilidad.b2_7d"), valor: datos.resumen.b2_7d },
          { etiqueta: t("kpis.contabilidad.b2_total"), valor: datos.resumen.b2_total },
        ];

  const pestanas: { clave: PestanaRegistro; etiqueta: string; icono: typeof ShieldCheck }[] = [
    {
      clave: "acciones",
      etiqueta: t(`tabs.${modo}.acciones`),
      icono: ShieldCheck,
    },
    {
      clave: "accesos",
      etiqueta: t(`tabs.${modo}.accesos`),
      icono: modo === "contabilidad" ? Eye : Users,
    },
    ...(sinGraficos
      ? []
      : [
          {
            clave: "graficos" as const,
            etiqueta: t("tabs.graficos"),
            icono: BarChart3,
          },
        ]),
  ];

  const { graficos } = datos;
  const sumaUsuariosGrafico = useMemo(
    () => graficos.porUsuario.reduce((acc, u) => acc + u.valor, 0),
    [graficos.porUsuario],
  );

  return (
    <PageContainer ancho className="animate-entrada space-y-5 pb-10">
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            <ScrollText className="size-6 text-marca-500" aria-hidden />
            <span>{t(`title.${modo}`)}</span>
            {modo === "contabilidad" && datos.resumen.cadenaIntegra !== null && (
              <StatusBadge
                status={datos.resumen.cadenaIntegra ? "activo" : "fallida"}
                label={
                  datos.resumen.cadenaIntegra ? t("chainOk") : t("chainBroken")
                }
              />
            )}
          </span>
        }
        subtitle={t(`subtitle.${modo}`)}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="secondary" size="sm">
              <a href={urlExport("xlsx")}>
                <FileSpreadsheet className="size-4" aria-hidden />
                {t("export.excel")}
              </a>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <a href={urlExport("csv")}>
                <FileText className="size-4" aria-hidden />
                {t("export.csv")}
              </a>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <a href={urlExport("pdf")}>
                <FileDown className="size-4" aria-hidden />
                {t("export.pdf")}
              </a>
            </Button>
          </div>
        }
      />

      {/* 6 métricas clave */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tarjetasResumen.map((k) => (
          <div
            key={k.etiqueta}
            className="rounded-card border border-linea bg-card px-4 py-3"
          >
            <p className="text-[11px] font-semibold text-tinta-3">
              {k.etiqueta}
            </p>
            <p className="mt-1 text-2xl font-bold text-tinta tabular-nums">
              {fmtInt.format(k.valor)}
            </p>
          </div>
        ))}
      </div>

      {/* Pestañas principales */}
      <nav
        aria-label={t("tabsLabel")}
        className="inline-flex flex-wrap items-center gap-1 rounded-card border border-linea bg-muted/50 p-1"
      >
        {pestanas.map((tab) => {
          const Icono = tab.icono;
          const activa = filtroInicial.pestana === tab.clave;
          return (
            <button
              key={tab.clave}
              type="button"
              onClick={() => navegar({ pestana: tab.clave })}
              aria-current={activa ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-control px-3.5 text-sm font-medium transition-colors",
                "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                activa
                  ? "bg-card font-semibold text-tinta shadow-xs"
                  : "text-tinta-2 hover:text-tinta",
              )}
            >
              <Icono className={cn("size-4", activa && "text-marca-500")} aria-hidden />
              {tab.etiqueta}
            </button>
          );
        })}
      </nav>

      {/* Selector de período */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-tinta-3">
          {t("periodLabel")}
        </span>
        {PERIODOS_ACTIVIDAD.map((p: PeriodoActividad) => {
          const activo = filtroInicial.periodo === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => navegar({ periodo: p })}
              aria-pressed={activo}
              className={cn(
                PILDORA_FILTRO.base,
                activo ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva,
              )}
            >
              {t(`periods.${p}`)}
            </button>
          );
        })}
      </div>

      {/* Barra de filtros en vivo */}
      <Card className={TARJETA.contenido}>
        <CardContent className="pt-4 pb-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-3"
                aria-hidden
              />
              <Input
                type="search"
                value={busqueda}
                onChange={(e) => onCambioBusqueda(e.target.value)}
                placeholder={t("filters.searchPlaceholder")}
                aria-label={t("filters.searchPlaceholder")}
                className="pl-9"
              />
            </div>

            <select
              aria-label={t("filters.user")}
              value={filtroInicial.usuarioId ?? ""}
              onChange={(e) => navegar({ usuarioId: e.target.value || null })}
              className={SELECT_CLS}
            >
              <option value="">{t("filters.allUsers")}</option>
              {datos.filtros.usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                </option>
              ))}
            </select>

            <select
              aria-label={t("filters.action")}
              value={filtroInicial.accion ?? ""}
              onChange={(e) => navegar({ accion: e.target.value || null })}
              className={SELECT_CLS}
            >
              <option value="">{t("filters.allActions")}</option>
              {datos.filtros.acciones.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              aria-label={t("filters.entity")}
              value={filtroInicial.entidad ?? ""}
              onChange={(e) => navegar({ entidad: e.target.value || null })}
              className={SELECT_CLS}
            >
              <option value="">{t("filters.allEntities")}</option>
              {datos.filtros.entidades.map((ent) => (
                <option key={ent} value={ent}>
                  {etiquetaEntidad(ent)}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <Input
                type="date"
                aria-label={t("filters.from")}
                value={filtroInicial.desde ?? ""}
                onChange={(e) => navegar({ desde: e.target.value || null })}
              />
              <Input
                type="date"
                aria-label={t("filters.to")}
                value={filtroInicial.hasta ?? ""}
                onChange={(e) => navegar({ hasta: e.target.value || null })}
              />
            </div>
          </div>

          {hayFiltros && (
            <div className="mt-3 flex items-center justify-end border-t border-linea pt-2.5">
              <Button type="button" variant="ghost" size="sm" onClick={limpiarFiltros}>
                <X className="size-4" aria-hidden />
                {t("filters.clear")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {filtroInicial.pestana === "graficos" && !sinGraficos ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className={TARJETA.contenido}>
            <CardContent className="space-y-3 pt-5">
              <p className="text-sm font-semibold text-tinta">{t("charts.byDay")}</p>
              <GraficoLinea
                datos={graficos.porDia}
                claveX="etiqueta"
                claveY="valor"
                nombreSerie={t("charts.events")}
                etiqueta={t("charts.byDay")}
                vacio={t("empty")}
                area
              />
            </CardContent>
          </Card>

          <Card className={TARJETA.contenido}>
            <CardContent className="space-y-3 pt-5">
              <p className="text-sm font-semibold text-tinta">{t("charts.byHour")}</p>
              <GraficoBarras
                datos={graficos.porHora}
                claveX="etiqueta"
                series={[{ clave: "valor", nombre: t("charts.events") }]}
                etiqueta={t("charts.byHour")}
                vacio={t("empty")}
              />
            </CardContent>
          </Card>

          <Card className={TARJETA.contenido}>
            <CardContent className="space-y-3 pt-5">
              <p className="text-sm font-semibold text-tinta">{t("charts.byEntity")}</p>
              <GraficoBarras
                orientacion="filas"
                datos={graficos.porEntidad.map((ent) => ({
                  nombre: etiquetaEntidad(ent.nombre),
                  valor: ent.valor,
                }))}
                claveX="nombre"
                series={[{ clave: "valor", nombre: t("charts.events") }]}
                etiqueta={t("charts.byEntity")}
                vacio={t("empty")}
              />
            </CardContent>
          </Card>

          <Card className={TARJETA.contenido}>
            <CardContent className="space-y-3 pt-5">
              <p className="text-sm font-semibold text-tinta">{t("charts.byUser")}</p>
              <div className="grid gap-4 sm:grid-cols-2 sm:items-center">
                <GraficoAnillo
                  datos={graficos.porUsuario}
                  etiqueta={t("charts.byUser")}
                  vacio={t("empty")}
                  centro={{
                    valor: fmtInt.format(sumaUsuariosGrafico),
                    etiqueta: t("charts.events"),
                  }}
                />
                <LeyendaGrafico
                  enLista
                  items={graficos.porUsuario.map((u) => ({
                    nombre: u.nombre,
                    valor: fmtInt.format(u.valor),
                  }))}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-5">
          {filtroInicial.pestana === "accesos" && datos.conectados.length > 0 && (
            <Card className={TARJETA.contenido}>
              <CardContent className="space-y-3 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-tinta">
                    <Clock className="size-4 text-marca-500" aria-hidden />
                    {t("activeUsersTitle")}
                  </p>
                  <span className="text-meta">{datos.conectados.length}</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {datos.conectados.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => navegar({ usuarioId: u.id })}
                      className="flex items-start justify-between gap-2 rounded-control border border-linea bg-background px-3 py-2.5 text-left transition-colors hover:border-marca-500/40 hover:bg-muted/30"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-tinta">
                          {u.nombre}
                        </span>
                        <span className="text-meta block truncate text-xs">{u.email}</span>
                        <span className="mt-1 inline-flex items-center gap-1.5">
                          {esRol(u.rol) ? <RolBadge rol={u.rol} /> : null}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-xs font-semibold text-tinta tabular-nums">
                          {t("eventsCount", { n: fmtInt.format(u.eventosPeriodo) })}
                        </span>
                        <span className="text-meta text-[11px]">
                          {u.minutos < 10
                            ? t("onlineNow")
                            : fechaConHora(u.ultimoAcceso, null, idioma)}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {datos.eventos.length === 0 ? (
            hayFiltros ? (
              <EmptyState
                icon={ScrollText}
                title={t("empty")}
                description={t("emptyFilteredHint")}
                action={
                  <Button type="button" variant="secondary" size="sm" onClick={limpiarFiltros}>
                    <X className="size-4" aria-hidden />
                    {t("filters.clear")}
                  </Button>
                }
              />
            ) : (
              <EmptyState icon={ScrollText} title={t("empty")} readOnly />
            )
          ) : (
            <div className="overflow-x-auto rounded-card border border-linea bg-card">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="border-b border-linea text-left text-[11px] font-semibold text-tinta-3">
                  <tr>
                    <th className="px-4 py-3">{t("columns.date")}</th>
                    <th className="px-4 py-3">{t("columns.user")}</th>
                    <th className="px-4 py-3">{t("columns.action")}</th>
                    <th className="px-4 py-3">{t("columns.entity")}</th>
                    <th className="px-4 py-3">{t("columns.detail")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {datos.eventos.map((e) => {
                    const { status } = statusDeAccion(e.accion);
                    return (
                      <tr key={e.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3 whitespace-nowrap text-tinta-2 tabular-nums">
                          {fechaConHora(e.cuando, null, idioma)}
                        </td>
                        <td className="px-4 py-3">
                          {e.actorNombre ? (
                            <div className="min-w-0">
                              <span className="block font-semibold text-tinta">
                                {e.actorNombre}
                              </span>
                              <span className="text-meta block text-xs">
                                {e.actorEmail}
                                {e.actorRol && esRol(e.actorRol)
                                  ? ` · ${tRoles(e.actorRol)}`
                                  : ""}
                              </span>
                            </div>
                          ) : (
                            <span className="text-meta">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge status={status} label={etiquetaVerbo(e.accion)} />
                            <span className="text-meta font-mono text-[11px]">{e.accion}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-tinta">
                          {etiquetaEntidad(e.entidad)}
                        </td>
                        <td className="text-meta max-w-md px-4 py-3">
                          <span className="line-clamp-2">{e.detalle}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {datos.totalPaginas > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={datos.pagina <= 1}
                onClick={() => navegar({ pagina: Math.max(1, datos.pagina - 1) }, false)}
              >
                <ChevronLeft className="size-4" aria-hidden />
                {t("pagination.previous")}
              </Button>

              <p className="text-meta tabular-nums">
                {t("pagination.summary", {
                  current: datos.pagina,
                  last: datos.totalPaginas,
                  total: fmtInt.format(datos.total),
                })}
              </p>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={datos.pagina >= datos.totalPaginas}
                onClick={() =>
                  navegar({ pagina: Math.min(datos.totalPaginas, datos.pagina + 1) }, false)
                }
              >
                {t("pagination.next")}
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
          )}
        </div>
      )}
    </PageContainer>
  );
}
