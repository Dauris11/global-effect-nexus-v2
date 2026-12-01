"use client";

import { useState, useTransition } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Coins,
  Cpu,
  RotateCcw,
  Save,
  Search,
  ShieldOff,
  Users,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { RolBadge } from "@/components/app/rol-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GraficoAnillo,
  GraficoBarras,
  GraficoLinea,
  LeyendaGrafico,
} from "@/components/ui/grafico";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { ROLES, type Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import {
  anularCuotaUsuario,
  guardarCuotaRol,
  guardarCuotaUsuario,
  restablecerCuotaUsuario,
} from "@/server/ia/acciones-admin";
import type {
  CuotaFila,
  DesgloseConsumoIA,
  FilaConsumo,
  LimiteConsumoUsuario,
  ResumenMesDetalle,
} from "@/server/ia/consultas-admin";

export function PanelIATokens({
  resumen,
  porDia,
  porRol,
  porAgente,
  porModelo,
  usuarios: usuariosIniciales,
  cuotasRol: cuotasRolIniciales,
  desglose,
}: {
  resumen: ResumenMesDetalle;
  porDia: { dia: string; tokens: number }[];
  porRol: FilaConsumo[];
  porAgente: FilaConsumo[];
  porModelo: FilaConsumo[];
  usuarios: LimiteConsumoUsuario[];
  cuotasRol: CuotaFila[];
  desglose?: DesgloseConsumoIA;
}) {
  const t = useTranslations("executive.ai");
  const tRoles = useTranslations("roles");
  const tAdmin = useTranslations("iaAdmin");
  const locale = useLocale();
  const numero = new Intl.NumberFormat(locale);
  const dinero = (valor: number | null) =>
    valor === null ? "—" : `US$ ${valor.toFixed(valor < 1 ? 4 : 2)}`;

  const [usuarios, setUsuarios] = useState(usuariosIniciales);
  const [busqueda, setBusqueda] = useState("");
  const [rolFiltro, setRolFiltro] = useState<string>("todos");
  const [limitesEditados, setLimitesEditados] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      usuariosIniciales.map((u) => [u.usuarioId, String(u.topeUsuario ?? u.topeRol ?? 250000)]),
    ),
  );
  const [cuotasRolMap, setCuotasRolMap] = useState<Record<string, string>>(() => {
    const mapa: Record<string, string> = {};
    for (const r of ROLES) {
      const encontrada = cuotasRolIniciales.find((c) => c.alcance === "rol" && c.quien === r);
      mapa[r] = encontrada ? String(encontrada.tokensMes) : "250000";
    }
    return mapa;
  });
  const [guardadoId, setGuardadoId] = useState<string | null>(null);
  const [pendienteId, setPendienteId] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  const filtro = busqueda.trim().toLowerCase();
  const visibles = usuarios.filter((u) => {
    if (rolFiltro !== "todos" && u.rol !== rolFiltro) return false;
    if (!filtro) return true;
    return (
      u.nombre.toLowerCase().includes(filtro) ||
      u.email.toLowerCase().includes(filtro) ||
      tRoles(u.rol).toLowerCase().includes(filtro)
    );
  });

  const datosRol = porRol.map((r) => ({
    nombre: (ROLES as readonly string[]).includes(r.clave) ? tRoles(r.clave as Rol) : r.clave,
    valor: r.tokens,
  }));

  const nombreAgente = (clave: string) =>
    tAdmin.has(`agentNames.${clave}`) ? tAdmin(`agentNames.${clave}`) : clave;

  const datosAgente = porAgente.map((a) => ({
    nombre: nombreAgente(a.clave),
    tokens: a.tokens,
  }));

  const datosTipoUso = desglose
    ? [
        {
          nombre: t("breakdownUsage.conversational"),
          valor: desglose.porTipoUso.conversacional.tokens,
        },
        {
          nombre: t("breakdownUsage.withTools"),
          valor: desglose.porTipoUso.conHerramientas.tokens,
        },
      ].filter((item) => item.valor > 0)
    : [];

  const datosModulo = desglose
    ? desglose.porModulo.map((m) => ({
        nombre: t(`breakdownUsage.modules.${m.modulo}`),
        usos: m.usos,
        ejecutadas: m.ejecutadas,
      }))
    : [];

  const guardarLimitePersona = (u: LimiteConsumoUsuario) => {
    const tokensMes = Math.trunc(Number(limitesEditados[u.usuarioId] ?? ""));
    if (!(tokensMes > 0)) return;
    setPendienteId(u.usuarioId);
    iniciar(async () => {
      const res = await guardarCuotaUsuario({
        usuarioId: u.usuarioId,
        tokensMes,
        avisoPct: u.avisoPct,
      });
      setPendienteId(null);
      if (res.ok) {
        setUsuarios((prev) =>
          prev.map((item) =>
            item.usuarioId === u.usuarioId
              ? {
                  ...item,
                  topeUsuario: tokensMes,
                  topeEfectivo: tokensMes,
                  anuladaHasta: null,
                }
              : item,
          ),
        );
        setGuardadoId(u.usuarioId);
      }
    });
  };

  const restablecerPersona = (u: LimiteConsumoUsuario) => {
    setPendienteId(u.usuarioId);
    iniciar(async () => {
      const res = await restablecerCuotaUsuario(u.usuarioId);
      setPendienteId(null);
      if (res.ok) {
        setUsuarios((prev) =>
          prev.map((item) =>
            item.usuarioId === u.usuarioId
              ? {
                  ...item,
                  topeUsuario: null,
                  topeEfectivo: item.topeRol,
                  anuladaHasta: null,
                }
              : item,
          ),
        );
        setLimitesEditados((prev) => ({
          ...prev,
          [u.usuarioId]: String(u.topeRol ?? 250000),
        }));
        setGuardadoId(u.usuarioId);
      }
    });
  };

  const anularPersona = (u: LimiteConsumoUsuario) => {
    setPendienteId(u.usuarioId);
    iniciar(async () => {
      const res = await anularCuotaUsuario({ usuarioId: u.usuarioId, dias: 7 });
      setPendienteId(null);
      if (res.ok) {
        setUsuarios((prev) =>
          prev.map((item) =>
            item.usuarioId === u.usuarioId
              ? {
                  ...item,
                  topeEfectivo: null,
                  anuladaHasta: res.hasta ?? "ok",
                }
              : item,
          ),
        );
        setGuardadoId(u.usuarioId);
      }
    });
  };

  const guardarLimiteRol = (rol: Rol) => {
    const tokensMes = Math.trunc(Number(cuotasRolMap[rol] ?? ""));
    if (!(tokensMes > 0)) return;
    setPendienteId(`rol-${rol}`);
    iniciar(async () => {
      const res = await guardarCuotaRol({ rol, tokensMes, avisoPct: 80 });
      setPendienteId(null);
      if (res.ok) {
        setUsuarios((prev) =>
          prev.map((item) =>
            item.rol === rol
              ? {
                  ...item,
                  topeRol: tokensMes,
                  topeEfectivo: item.anuladaHasta
                    ? null
                    : (item.topeUsuario ?? tokensMes),
                }
              : item,
          ),
        );
        setGuardadoId(`rol-${rol}`);
      }
    });
  };

  return (
    <section aria-label={t("title")} className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="texto-titulo-seccion">{t("title")}</h2>
          <p className="texto-meta">{t("subtitle")}</p>
        </div>
        <p className="texto-meta font-mono tabular-nums">
          {t("breakdown", {
            entrada: numero.format(resumen.tokensEntrada),
            salida: numero.format(resumen.tokensSalida),
            cache: numero.format(resumen.tokensCache),
          })}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <StatCard
          etiqueta={t("kpi.tokens")}
          valor={numero.format(resumen.tokens)}
          icono={Cpu}
          acento
        />
        <StatCard
          etiqueta={t("kpi.calls", { chats: numero.format(resumen.conversaciones) })}
          valor={numero.format(resumen.llamadas)}
          icono={Activity}
        />
        <StatCard
          etiqueta={t("kpi.users", { acciones: numero.format(resumen.accionesEjecutadas) })}
          valor={numero.format(resumen.personas)}
          icono={Users}
        />
        <StatCard
          etiqueta={resumen.costo === null ? t("kpi.costUnknown") : t("kpi.cost")}
          valor={dinero(resumen.costo)}
          icono={Coins}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>
              <Cpu className="size-4" />
              {t("charts.daily")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <GraficoLinea
              datos={porDia.map((d) => ({ dia: d.dia.slice(5), tokens: d.tokens }))}
              claveX="dia"
              claveY="tokens"
              nombreSerie={t("kpi.tokens")}
              etiqueta={t("charts.daily")}
              vacio={t("charts.empty")}
              area
              altura={220}
              formato={(n) => numero.format(n)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>
              <Users className="size-4" />
              {t("charts.byRole")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <GraficoAnillo
              datos={datosRol}
              etiqueta={t("charts.byRole")}
              vacio={t("charts.empty")}
              centro={{ valor: numero.format(resumen.tokens), etiqueta: t("kpi.tokensShort") }}
            />
            <LeyendaGrafico
              enLista
              items={datosRol.map((r) => ({ nombre: r.nombre, valor: r.valor }))}
              className="mt-3"
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>
              <Bot className="size-4" />
              {t("charts.byAgent")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={datosAgente}
              claveX="nombre"
              nombreEjeX={t("charts.agent")}
              series={[{ clave: "tokens", nombre: t("kpi.tokensShort") }]}
              etiqueta={t("charts.byAgent")}
              vacio={t("charts.empty")}
              orientacion="filas"
              radioEje={120}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>
              <Activity className="size-4" />
              {t("charts.byModel")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {porModelo.length === 0 ? (
              <p className="texto-meta py-6 text-center">{t("charts.empty")}</p>
            ) : (
              <ul className="divide-linea divide-y">
                {porModelo.map((m) => (
                  <li
                    key={m.clave}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-tinta">{m.clave}</span>
                      <span className="texto-meta">{t("modelCalls", { n: m.llamadas })}</span>
                    </span>
                    <span className="shrink-0 text-right font-mono tabular-nums">
                      <span className="block font-medium text-tinta">
                        {numero.format(m.tokens)}
                      </span>
                      <span className="texto-meta block">{dinero(m.costo)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {desglose && (
        <div className="space-y-4">
          <div>
            <h3 className="texto-titulo-tarjeta">{t("breakdownUsage.title")}</h3>
            <p className="texto-meta">{t("breakdownUsage.subtitle")}</p>
          </div>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t("breakdownUsage.byType")}</CardTitle>
              </CardHeader>
              <CardContent>
                <GraficoAnillo
                  datos={datosTipoUso}
                  etiqueta={t("breakdownUsage.byType")}
                  vacio={t("charts.empty")}
                  centro={{ valor: numero.format(resumen.tokens), etiqueta: t("kpi.tokensShort") }}
                />
                <div className="mt-3 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-tinta-2">{t("breakdownUsage.conversational")}</span>
                    <span className="font-mono tabular-nums">
                      {numero.format(desglose.porTipoUso.conversacional.tokens)} ·{" "}
                      <span className="texto-meta">
                        {t("modelCalls", { n: desglose.porTipoUso.conversacional.llamadas })}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-tinta-2">{t("breakdownUsage.withTools")}</span>
                    <span className="font-mono tabular-nums">
                      {numero.format(desglose.porTipoUso.conHerramientas.tokens)} ·{" "}
                      <span className="texto-meta">
                        {t("modelCalls", { n: desglose.porTipoUso.conHerramientas.llamadas })}
                      </span>
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t("breakdownUsage.byModule")}</CardTitle>
              </CardHeader>
              <CardContent>
                <GraficoBarras
                  datos={datosModulo}
                  claveX="nombre"
                  nombreEjeX={t("breakdownUsage.moduleAxis")}
                  series={[{ clave: "usos", nombre: t("breakdownUsage.operations") }]}
                  etiqueta={t("breakdownUsage.byModule")}
                  vacio={t("charts.empty")}
                  orientacion="filas"
                  radioEje={130}
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t("breakdownUsage.topTools")}</CardTitle>
              </CardHeader>
              <CardContent>
                {desglose.herramientasTop.length === 0 ? (
                  <p className="texto-meta py-6 text-center">{t("charts.empty")}</p>
                ) : (
                  <ul className="divide-linea divide-y">
                    {desglose.herramientasTop.map((h) => (
                      <li
                        key={h.herramienta}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-semibold text-tinta">
                            {h.herramienta}
                          </p>
                          <p className="texto-meta">
                            {t(`breakdownUsage.modules.${h.modulo}`)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                          <span className="block font-semibold text-tinta">
                            {t("breakdownUsage.usesCount", { n: h.usos })}
                          </span>
                          <span className="texto-meta block">
                            {t("breakdownUsage.executedCount", { n: h.ejecutadas })}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle>{t("breakdownUsage.topChats")}</CardTitle>
              </CardHeader>
              <CardContent>
                {desglose.topConversaciones.length === 0 ? (
                  <p className="texto-meta py-6 text-center">{t("charts.empty")}</p>
                ) : (
                  <ul className="divide-linea divide-y">
                    {desglose.topConversaciones.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-tinta">{c.titulo}</p>
                          <p className="texto-meta truncate">
                            {c.usuarioNombre}
                            {(ROLES as readonly string[]).includes(c.rol)
                              ? ` · ${tRoles(c.rol as Rol)}`
                              : ""}
                            {" · "}
                            {t("breakdownUsage.messagesCount", { n: c.mensajes })}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                          <span className="block font-semibold text-tinta">
                            {numero.format(c.tokens)}
                          </span>
                          <span className="texto-meta block">{dinero(c.costo)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("roleQuotas.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="texto-meta">{t("roleQuotas.hint")}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ROLES.map((rol) => {
              const key = `rol-${rol}`;
              const guardando = pendienteId === key;
              const recienGuardado = guardadoId === key;

              return (
                <div
                  key={rol}
                  className="border-linea flex items-center justify-between gap-2 rounded-control border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-tinta">{tRoles(rol)}</p>
                    {recienGuardado && (
                      <span className="text-marca-700 inline-flex items-center gap-1 text-[11px] font-medium">
                        <CheckCircle2 className="size-3" />
                        {t("saved")}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={1000}
                      step={10000}
                      value={cuotasRolMap[rol] ?? ""}
                      onChange={(e) =>
                        setCuotasRolMap((prev) => ({ ...prev, [rol]: e.target.value }))
                      }
                      aria-label={tRoles(rol)}
                      className="h-9 w-28 font-mono text-sm tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      cargando={guardando}
                      onClick={() => guardarLimiteRol(rol)}
                      aria-label={t("save")}
                      title={t("save")}
                    >
                      <Save className="size-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{t("userLimits.title")}</CardTitle>
              <p className="texto-meta mt-1">{t("userLimits.hint")}</p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="text-tinta-3 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={t("userLimits.search")}
                aria-label={t("userLimits.search")}
                className="pl-9"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2">
            {(["todos", ...ROLES] as const).map((rol) => (
              <button
                key={rol}
                type="button"
                onClick={() => setRolFiltro(rol)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                  rolFiltro === rol
                    ? "border-marca-600 bg-marca-50 text-marca-700"
                    : "border-linea text-tinta-2 hover:text-tinta",
                )}
              >
                {rol === "todos" ? t("userLimits.allRoles") : tRoles(rol)}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {visibles.length === 0 ? (
            <p className="texto-meta py-6 text-center">{t("userLimits.empty")}</p>
          ) : (
            <ul className="divide-linea divide-y">
              {visibles.map((u) => {
                const tieneTope = Boolean(u.topeEfectivo && u.topeEfectivo > 0);
                const pct = tieneTope
                  ? Math.round((u.tokensMes / (u.topeEfectivo as number)) * 100)
                  : 0;
                const barra = tieneTope ? Math.min(100, Math.max(0, pct)) : 0;
                const alerta = tieneTope && pct >= u.avisoPct;
                const guardando = pendienteId === u.usuarioId;
                const recienGuardado = guardadoId === u.usuarioId;

                return (
                  <li
                    key={u.usuarioId}
                    className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-tinta">
                          {u.nombre}
                        </span>
                        <RolBadge rol={u.rol} />
                        {u.topeUsuario !== null && !u.anuladaHasta && (
                          <Badge variant="marca">{t("userLimits.customBadge")}</Badge>
                        )}
                        {u.anuladaHasta && (
                          <Badge variant="neutra">{t("userLimits.waivedBadge")}</Badge>
                        )}
                        {recienGuardado && (
                          <span className="text-marca-700 inline-flex items-center gap-1 text-xs font-medium">
                            <CheckCircle2 className="size-3.5" />
                            {t("saved")}
                          </span>
                        )}
                      </div>

                      <p className="texto-meta truncate">
                        {u.email} ·{" "}
                        {t("userLimits.activity", {
                          llamadas: numero.format(u.llamadas),
                          chats: numero.format(u.conversaciones),
                          costo: dinero(u.costo),
                        })}
                      </p>

                      <div className="max-w-md space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-tinta tabular-nums">
                            {tieneTope
                              ? `${numero.format(u.tokensMes)} / ${numero.format(u.topeEfectivo as number)} (${pct}%)`
                              : t("userLimits.unlimitedUsage", {
                                  tokens: numero.format(u.tokensMes),
                                })}
                          </span>
                        </div>
                        <Progress
                          value={barra}
                          tono={alerta ? "tinta" : "acento"}
                          className={cn("h-1.5", !tieneTope && "opacity-60")}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        type="number"
                        min={1000}
                        step={5000}
                        value={limitesEditados[u.usuarioId] ?? ""}
                        onChange={(e) =>
                          setLimitesEditados((prev) => ({
                            ...prev,
                            [u.usuarioId]: e.target.value,
                          }))
                        }
                        aria-label={t("userLimits.inputLabel", { nombre: u.nombre })}
                        className="h-9 w-32 font-mono text-sm tabular-nums"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        cargando={guardando}
                        onClick={() => guardarLimitePersona(u)}
                      >
                        <Save className="size-3.5" />
                        {t("save")}
                      </Button>
                      {u.topeUsuario !== null && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={guardando}
                          onClick={() => restablecerPersona(u)}
                          title={t("userLimits.resetToRole")}
                        >
                          <RotateCcw className="size-3.5" />
                          {t("userLimits.resetShort")}
                        </Button>
                      )}
                      {!u.anuladaHasta && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={guardando}
                          onClick={() => anularPersona(u)}
                          title={t("userLimits.waive7d")}
                        >
                          <ShieldOff className="size-3.5" />
                          {t("userLimits.waiveShort")}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
