"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  DollarSign,
  Loader2,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { FormularioPrecio } from "@/components/ia-admin/formularios-uso";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GraficoLinea } from "@/components/ui/grafico";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { fechaCorta } from "@/lib/fechas";
import { ALERTA_RIESGO, AZUL } from "@/lib/paleta";
import { cn } from "@/lib/utils";
import { guardarPresupuestoIA, type EstadoIAAdmin } from "@/server/ia/acciones-admin";
import type {
  AgruparMedicionesIA,
  MedicionesIA,
  PrecioFila,
  RangoMedicionesIA,
  UnidadRelativaIA,
} from "@/server/ia/consultas-admin";

import { Paginado } from "@/components/app/paginado";
const PRESETS: readonly Exclude<RangoMedicionesIA, "ultimos_n">[] = [
  "hoy",
  "ayer",
  "7d",
  "30d",
  "esta_semana",
  "semana_pasada",
  "este_mes",
  "mes_pasado",
  "este_anio",
  "anio_pasado",
];

const AGRUPAR_OPCIONES: readonly AgruparMedicionesIA[] = ["dia", "semana", "mes", "anio"];

type MetricaTendencia = "costoUsd" | "tokens" | "peticiones";

const formatoUsd = (v: number, min = 3) => `$${v.toFixed(v > 0 && v < 1 ? min : 2)}`;

/**
 * Consola ejecutiva de «Consumo y Mediciones de IA»:
 * presupuesto mensual USD, KPIs comparativos contra período previo, filtros de
 * tiempo y agrupación (día/semana/mes/año), tendencia en ECharts, desglose por
 * operación y bitácora en vivo con tokens y costo exacto.
 */
export function ConsolaConsumoIA({
  datos,
  precios,
  cadena,
}: {
  datos: MedicionesIA;
  precios: PrecioFila[];
  cadena: { ok: boolean; filas: number };
}) {
  const router = useRouter();
  const t = useTranslations("iaAdmin");
  const tc = useTranslations("iaAdmin.console");
  const tRoles = useTranslations("roles");
  const locale = useLocale();
  const idioma = locale === "en" ? "en" : "es";
  const fmtInt = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const [metrica, setMetrica] = useState<MetricaTendencia>("costoUsd");
  const [nRel, setNRel] = useState(datos.n);
  const [unidadRel, setUnidadRel] = useState<UnidadRelativaIA>(datos.unidad);
  const [buscar, setBuscar] = useState("");
  const [opFiltro, setOpFiltro] = useState("todas");
  const [modalPresupuesto, setModalPresupuesto] = useState(false);

  const [resPresupuesto, enviarPresupuesto, guardandoPresupuesto] = useActionState<EstadoIAAdmin, FormData>(
    async (prev, fd) => {
      const r = await guardarPresupuestoIA(prev, fd);

      if (r.estado === "ok") {
        setModalPresupuesto(false);
        router.refresh();
      }

      return r;
    },
    { estado: "inicial" },
  );

  const navegarFiltro = (params: {
    rango?: RangoMedicionesIA;
    agrupar?: AgruparMedicionesIA;
    n?: number;
    unidad?: UnidadRelativaIA;
  }) => {
    const qs = new URLSearchParams({
      tab: "consumo",
      rango: params.rango ?? datos.rango,
      agrupar: params.agrupar ?? datos.agrupar,
    });
    const r = params.rango ?? datos.rango;

    if (r === "ultimos_n") {
      qs.set("n", String(params.n ?? nRel));
      qs.set("unidad", params.unidad ?? unidadRel);
    }
    router.replace(`/configuracion/ia?${qs.toString()}`, { scroll: false });
  };

  const etiquetaAgente = (clave: string) =>
    t.has(`agentNames.${clave}`) ? t(`agentNames.${clave}`) : clave;

  const etiquetaOperacion = (agenteClave: string, herramienta: string | null) =>
    herramienta ? `${etiquetaAgente(agenteClave)} · ${herramienta.replace(/_/g, " ")}` : etiquetaAgente(agenteClave);

  const rangoTitulo =
    datos.rango === "ultimos_n"
      ? `${tc("lastPrefix").replace("...", "")} ${datos.n} ${tc(`units.${datos.unidad}`)}`
      : tc(`presets.${datos.rango}`);

  const formatoFechaCorta = (ymd: string) => fechaCorta(ymd, idioma);

  const datosTendencia = useMemo(
    () =>
      datos.tendencia.map((p) => {
        let etiqueta = p.etiqueta;

        if (datos.agrupar === "dia" || datos.agrupar === "semana") {
          etiqueta = fechaCorta(p.clave, idioma);
        } else if (datos.agrupar === "mes") {
          etiqueta = p.clave.slice(0, 7);
        } else {
          etiqueta = p.clave.slice(0, 4);
        }

        return {
          etiqueta,
          costoUsd: Number(p.costoUsd.toFixed(4)),
          tokens: p.tokens,
          peticiones: p.peticiones,
        };
      }),
    [datos.tendencia, datos.agrupar, idioma],
  );

  const operacionesUnicas = useMemo(() => {
    const set = new Set<string>();

    for (const row of datos.bitacora) {
      set.add(row.herramientas[0] ? row.herramientas[0] : row.agenteClave);
    }

    return [...set];
  }, [datos.bitacora]);

  const bitacoraVisible = useMemo(() => {
    const q = buscar.trim().toLowerCase();

    return datos.bitacora.filter((b) => {
      const claveOp = b.herramientas[0] ? b.herramientas[0] : b.agenteClave;

      if (opFiltro !== "todas" && claveOp !== opFiltro) return false;
      if (!q) return true;

      return [
        b.agenteClave,
        etiquetaAgente(b.agenteClave),
        ...b.herramientas,
        b.usuarioNombre,
        b.modelo,
        b.rol,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [datos.bitacora, opFiltro, buscar, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const deltaTxt = (delta: number | null) => {
    if (delta === null) return tc("kpis.noPrevDelta");

    return tc("kpis.vsPrev", { delta: `${delta > 0 ? "+" : ""}${delta}%` });
  };

  return (
    <div className="space-y-5">
      {/* Cabecera ejecutiva superior */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-control border border-marca-500/30 bg-marca-50 text-marca-700">
            <Cpu className="size-5" aria-hidden />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="texto-titulo-pagina">{t("hub.title")}</h1>
              <StatusBadge
                status={datos.iaActiva ? "activo" : "inactivo"}
                label={
                  datos.iaActiva
                    ? `${tc("statusActive")} (${datos.proveedorActivo})`
                    : tc("statusInactive")
                }
              />
            </div>
            <p className="texto-meta">{t("hub.subtitle")}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/configuracion/ia?tab=parametros">
              <SlidersHorizontal className="size-4" aria-hidden />
              {tc("btnParameters")}
            </Link>
          </Button>
          <Button type="button" size="sm" onClick={() => setModalPresupuesto(true)} className="gap-1.5">
            <Settings2 className="size-4" aria-hidden />
            {tc("btnBudget")}
          </Button>
        </div>
      </div>

      {/* Barra unificada de rango temporal y agrupación */}
      <Card className="border-linea bg-card">
        <CardContent className="space-y-3 pt-4 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CalendarDays className="size-4 text-tinta-3" aria-hidden />
              <span>{rangoTitulo}</span>
              <span className="texto-meta font-normal">
                · {formatoFechaCorta(datos.desde)} – {formatoFechaCorta(datos.hasta)}
              </span>
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <span className="texto-meta">{tc("groupBy")}</span>
              <div className="inline-flex rounded-control border border-linea bg-muted p-0.5">
                {AGRUPAR_OPCIONES.map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => navegarFiltro({ agrupar: op })}
                    className={cn(
                      "rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
                      datos.agrupar === op
                        ? "bg-card text-tinta shadow-xs"
                        : "text-tinta-3 hover:text-tinta",
                    )}
                  >
                    {tc(`groups.${op}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="sin-barra flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5">
            {PRESETS.map((p) => {
              const activo = datos.rango === p;

              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => navegarFiltro({ rango: p })}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    activo
                      ? "border-marca-700 bg-marca-700 text-white"
                      : "border-linea bg-background text-tinta-2 hover:border-marca-500 hover:text-tinta",
                  )}
                >
                  {tc(`presets.${p}`)}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex h-9 items-center rounded-control border border-linea bg-background px-3 text-xs text-tinta-2">
              {tc("lastPrefix")}
            </span>
            <Input
              type="number"
              min={1}
              max={60}
              value={nRel}
              onChange={(e) => setNRel(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
              aria-label={tc("lastPrefix")}
              className="w-20 text-sm"
            />
            <select
              value={unidadRel}
              onChange={(e) => setUnidadRel(e.target.value as UnidadRelativaIA)}
              aria-label={tc("groupBy")}
              className={cn(CLASE_SELECT, "h-9 w-32 text-sm")}
            >
              <option value="dias">{tc("units.dias")}</option>
              <option value="semanas">{tc("units.semanas")}</option>
              <option value="meses">{tc("units.meses")}</option>
            </select>
            <Button
              type="button"
              size="sm"
              onClick={() => navegarFiltro({ rango: "ultimos_n", n: nRel, unidad: unidadRel })}
            >
              {tc("apply")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 4 tarjetas KPI */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. Presupuesto mensual */}
        <Card className="border-linea bg-card">
          <CardContent className="space-y-3 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-tinta-3">
                {tc("kpis.monthlyBudget")}
              </p>
              <DollarSign className="size-4 text-marca-700" aria-hidden />
            </div>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-bold">{formatoUsd(datos.presupuesto.gastadoMesUsd)}</span>
              <span className="texto-meta">/ ${datos.presupuesto.mensualUsd.toFixed(2)} USD</span>
            </div>
            <Progress value={datos.presupuesto.pctConsumido} className="h-2" />
            <div className="texto-meta flex items-center justify-between text-xs tabular-nums">
              <span>{tc("kpis.consumedPct", { pct: datos.presupuesto.pctConsumido.toFixed(1) })}</span>
              <span className="font-semibold text-marca-700">
                {tc("kpis.remaining", { amount: `$${datos.presupuesto.restanteUsd.toFixed(2)}` })}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* 2. Peticiones del período */}
        <Card className="border-linea bg-card">
          <CardContent className="space-y-2 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-tinta-3">
                {tc("kpis.periodRequests")}
              </p>
              <Activity className="size-4 text-marca-700" aria-hidden />
            </div>
            <p className="text-2xl font-bold tabular-nums">{fmtInt.format(datos.kpis.peticiones)}</p>
            <p className="texto-meta text-xs">{deltaTxt(datos.kpis.deltaPeticionesPct)}</p>
            <p className="flex items-center gap-1.5 border-t border-linea pt-2 text-xs text-tinta-2">
              <span className="size-1.5 rounded-full bg-status-success" aria-hidden />
              <span>{tc("kpis.activeModel")}</span>
              <b className="truncate">{datos.kpis.modeloPrincipal}</b>
            </p>
          </CardContent>
        </Card>

        {/* 3. Tokens del período */}
        <Card className="border-linea bg-card">
          <CardContent className="space-y-2 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-tinta-3">
                {tc("kpis.periodTokens")}
              </p>
              <Cpu className="size-4 text-marca-700" aria-hidden />
            </div>
            <p className="text-2xl font-bold tabular-nums">{fmtInt.format(datos.kpis.tokensTotal)}</p>
            <p className="texto-meta text-xs tabular-nums">
              {tc("kpis.inOut", {
                in: fmtInt.format(datos.kpis.tokensEntrada),
                out: fmtInt.format(datos.kpis.tokensSalida),
              })}
            </p>
            <p className="border-t border-linea pt-2 text-xs text-tinta-2">
              {datos.kpis.tarifaPrincipal
                ? tc("kpis.rate", {
                    in: datos.kpis.tarifaPrincipal.entrada.toFixed(2),
                    out: datos.kpis.tarifaPrincipal.salida.toFixed(2),
                  })
                : tc("kpis.noRate")}
            </p>
          </CardContent>
        </Card>

        {/* 4. Costo del período */}
        <Card className="border-linea bg-card">
          <CardContent className="space-y-2 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-tinta-3">
                {tc("kpis.periodCost")}
              </p>
              <Coins className="size-4 text-marca-700" aria-hidden />
            </div>
            <p className="text-2xl font-bold tabular-nums">{formatoUsd(datos.kpis.costoTotalUsd)}</p>
            <p className="texto-meta text-xs">{deltaTxt(datos.kpis.deltaCostoPct)}</p>
            <p className="border-t border-linea pt-2 text-xs text-tinta-2 tabular-nums">
              {tc("kpis.avgPerRequest", { amount: `$${datos.kpis.promedioPorPeticionUsd.toFixed(4)}` })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Gráfica de tendencia + Desglose por operación */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="border-linea bg-card lg:col-span-7">
          <CardContent className="space-y-4 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="texto-titulo-tarjeta">{tc("trendTitle", { range: rangoTitulo })}</h2>
                <p className="texto-meta">{tc(`pointPer.${datos.agrupar}`)}</p>
              </div>

              <div className="inline-flex rounded-control border border-linea bg-muted p-0.5">
                {(["costoUsd", "tokens", "peticiones"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMetrica(m)}
                    className={cn(
                      "rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
                      metrica === m ? "bg-card text-tinta shadow-xs" : "text-tinta-3 hover:text-tinta",
                    )}
                  >
                    {tc(`metrics.${m === "costoUsd" ? "costo" : m}`)}
                  </button>
                ))}
              </div>
            </div>

            <GraficoLinea
              datos={datosTendencia}
              claveX="etiqueta"
              claveY={metrica}
              nombreSerie={tc(`metrics.${metrica === "costoUsd" ? "costo" : metrica}`)}
              etiqueta={tc(`metrics.${metrica === "costoUsd" ? "costo" : metrica}`)}
              vacio={tc("emptyTrend")}
              area
              color={AZUL}
              altura={270}
              formato={(v) => (metrica === "costoUsd" ? `$${v.toFixed(3)}` : fmtInt.format(v))}
            />
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between border-linea bg-card lg:col-span-5">
          <CardContent className="space-y-4 pt-5">
            <div>
              <h2 className="texto-titulo-tarjeta">{tc("breakdownTitle")}</h2>
              <p className="texto-meta">{tc("breakdownSub")}</p>
            </div>

            {datos.desgloseOperaciones.length === 0 ? (
              <p className="texto-meta py-8 text-center">{tc("breakdownEmpty")}</p>
            ) : (
              <ul className="space-y-3.5">
                <Paginado como="item">{datos.desgloseOperaciones.slice(0, 6).map((op) => (
                  <li key={op.clave} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate font-medium">
                        {etiquetaOperacion(op.agenteClave, op.herramienta)}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        ${op.costoUsd.toFixed(4)} ({op.porcentaje.toFixed(1)}%)
                      </span>
                    </div>
                    <Progress value={Math.min(100, Math.max(op.porcentaje, op.tokens > 0 ? 4 : 0))} className="h-2" />
                    <div className="texto-meta flex items-center justify-between text-xs tabular-nums">
                      <span>{tc("requestsCount", { count: op.peticiones })}</span>
                      <span>{tc("tokensCount", { count: fmtInt.format(op.tokens) })}</span>
                    </div>
                  </li>
                ))}</Paginado>
              </ul>
            )}

            <div className="space-y-1.5 border-t border-linea pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="texto-meta">{tc("engineLabel")}</span>
                <span className="font-semibold">{datos.proveedorActivo} · {datos.modeloActivo}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="texto-meta">{tc("chainLabel")}</span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  {cadena.ok ? (
                    <ShieldCheck className="size-4 text-marca-700" aria-hidden />
                  ) : (
                    <ShieldAlert className="size-4 text-status-danger-fg" aria-hidden />
                  )}
                  {cadena.ok ? t("actions.chainOk", { n: cadena.filas }) : t("actions.chainBroken")}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bitácora de auditoría y mediciones reales */}
      <Card className="border-linea bg-card">
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="texto-titulo-tarjeta">{tc("auditTitle")}</h2>
              <p className="texto-meta">{tc("auditSub")}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-56">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-3" />
                <Input
                  value={buscar}
                  onChange={(e) => setBuscar(e.target.value)}
                  placeholder={tc("auditSearch")}
                  aria-label={tc("auditSearch")}
                  className="pl-9 text-sm"
                />
              </div>
              <select
                value={opFiltro}
                onChange={(e) => setOpFiltro(e.target.value)}
                aria-label={tc("allOps")}
                className={cn(CLASE_SELECT, "h-9 w-48 text-sm")}
              >
                <option value="todas">{tc("allOps")}</option>
                {operacionesUnicas.map((op) => (
                  <option key={op} value={op}>
                    {t.has(`agentNames.${op}`) ? t(`agentNames.${op}`) : op.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {bitacoraVisible.length === 0 ? (
            <p className="texto-meta py-6 text-center">{tc("auditEmpty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-sm">
                <thead>
                  <tr className="border-b border-linea text-left text-[11px] font-semibold text-tinta-3">
                    <th className="py-2.5 pr-3">{tc("col.date")}</th>
                    <th className="py-2.5 pr-3">{tc("col.operation")}</th>
                    <th className="py-2.5 pr-3">{tc("col.user")}</th>
                    <th className="py-2.5 pr-3">{tc("col.model")}</th>
                    <th className="py-2.5 pr-3 text-right">{tc("col.inTokens")}</th>
                    <th className="py-2.5 pr-3 text-right">{tc("col.outTokens")}</th>
                    <th className="py-2.5 pr-3 text-right">{tc("col.totalTokens")}</th>
                    <th className="py-2.5 text-right">{tc("col.costUsd")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  <Paginado>{bitacoraVisible.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30">
                      <td className="py-2.5 pr-3 text-xs text-tinta-2 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="size-4 text-tinta-3" aria-hidden />
                          {row.fechaHora}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="marca" className="font-medium">
                          {etiquetaOperacion(row.agenteClave, row.herramientas[0] ?? null)}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">
                        <span className="font-medium">{row.usuarioNombre}</span>
                        <span className="texto-meta"> · {tRoles.has(row.rol) ? tRoles(row.rol as never) : row.rol}</span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-tinta-2">{row.modelo}</td>
                      <td className="py-2.5 pr-3 text-right text-xs tabular-nums">{fmtInt.format(row.tokensEntrada)}</td>
                      <td className="py-2.5 pr-3 text-right text-xs tabular-nums">{fmtInt.format(row.tokensSalida)}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{fmtInt.format(row.tokensTotal)}</td>
                      <td className="py-2.5 text-right font-semibold text-marca-700 tabular-nums">
                        ${row.costoUsd.toFixed(6)}
                      </td>
                    </tr>
                  ))}</Paginado>
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal: Ajustar presupuesto mensual y tarifa rápida */}
      <Dialog open={modalPresupuesto} onOpenChange={setModalPresupuesto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{tc("budgetModalTitle")}</DialogTitle>
            <DialogDescription>{tc("budgetModalDesc")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            <form action={enviarPresupuesto} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ia-presupuesto">{tc("budgetField")}</Label>
                <Input
                  id="ia-presupuesto"
                  name="presupuesto_usd"
                  type="number"
                  min={1}
                  max={10000}
                  step="0.50"
                  required
                  defaultValue={datos.presupuesto.mensualUsd.toFixed(2)}
                />
              </div>

              {resPresupuesto.estado === "ok" && (
                <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-marca-700">
                  <CheckCircle2 className="size-4" />
                  {t("form.saved")}
                </p>
              )}
              {resPresupuesto.estado !== "inicial" && resPresupuesto.estado !== "ok" && (
                <p role="alert" className={ALERTA_RIESGO.contenedor}>
                  <AlertCircle className={ALERTA_RIESGO.icono} />
                  <span className={ALERTA_RIESGO.texto}>{t(`form.error.${resPresupuesto.estado}`)}</span>
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setModalPresupuesto(false)}>
                  {tc("cancel")}
                </Button>
                <Button type="submit" disabled={guardandoPresupuesto}>
                  {guardandoPresupuesto ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  {tc("saveBudget")}
                </Button>
              </div>
            </form>

            <div className="space-y-3 border-t border-linea pt-4">
              <p className="text-sm font-semibold">{tc("rateSection")}</p>
              {precios.length > 0 && (
                <ul className="divide-y divide-linea rounded-control border border-linea px-3">
                  <Paginado como="item">{precios.map((p) => (
                    <li key={p.modelo} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
                      <span className="font-mono font-semibold">{p.modelo}</span>
                      <span className="texto-meta">
                        {t("prices.line", { entrada: p.entrada, salida: p.salida, cache: p.cache })}
                      </span>
                    </li>
                  ))}</Paginado>
                </ul>
              )}
              <FormularioPrecio />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
