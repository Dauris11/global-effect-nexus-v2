import { getTranslations } from "next-intl/server";

import { Paginado } from "@/components/app/paginado";
import { StatusBadge } from "@/components/app/status-badge";
import { PanelIATokens } from "@/components/ejecutivo/panel-ia-tokens";
import { EditorAgente, FormularioCuota, FormularioPrecio } from "@/components/ia-admin/formularios-uso";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Bot, Coins, Gauge } from "@/components/ui/icon";
import { fechaConHora } from "@/lib/fechas";
import { TARJETA } from "@/lib/paleta";
import { esRol, type Rol } from "@/lib/rbac";
import { anularCuota, eliminarCuota } from "@/server/ia/acciones-admin";
import {
  agentes,
  consumoPorAgente,
  consumoPorDia,
  consumoPorModelo,
  consumoPorRol,
  consumoYLimitesPorUsuario,
  cuotas,
  desgloseConsumoIA,
  precios,
  resumenDelMesDetalle,
} from "@/server/ia/consultas-admin";

const ROLE_ALIAS: Record<string, Rol> = {
  super_admin: "owner",
  colaborador: "chofer",
};

function formatearRolesAgente(
  roles: readonly string[],
  tRoles: Awaited<ReturnType<typeof getTranslations>>,
): string {
  const normalizados = [
    ...new Set(
      roles
        .map((r) => (esRol(r) ? r : ROLE_ALIAS[r]))
        .filter((r): r is Rol => Boolean(r)),
    ),
  ];
  return normalizados.map((r) => tRoles(r)).join(", ");
}

/** Ajustes de Elly AI: agentes, cuotas por rol o persona y tarifas de los modelos. Solo owner y developer. */
export async function SeccionParametros({
  idioma,
  locale,
  t,
  tRoles,
  nombreAgente,
}: {
  idioma: "es" | "en";
  locale: string;
  t: Awaited<ReturnType<typeof getTranslations>>;
  tRoles: Awaited<ReturnType<typeof getTranslations>>;
  nombreAgente: (clave: string) => string;
}) {
  const [
    listaAgentes,
    listaCuotas,
    resumen,
    porDia,
    porRol,
    porAgente,
    porModelo,
    usuarios,
    desglose,
    listaPrecios,
  ] = await Promise.all([
    agentes(),
    cuotas(),
    resumenDelMesDetalle(),
    consumoPorDia(30),
    consumoPorRol(),
    consumoPorAgente(),
    consumoPorModelo(),
    consumoYLimitesPorUsuario(),
    desgloseConsumoIA(),
    precios(),
  ]);
  const numero = new Intl.NumberFormat(locale);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
            <Bot className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-section text-tinta">{t("agents.title")}</h2>
            <p className="text-meta">{t("hub.agentsHint")}</p>
          </div>
        </div>
        <div className="space-y-2.5">
          {listaAgentes.map((a) => (
            <EditorAgente
              key={a.clave}
              clave={a.clave}
              nombre={nombreAgente(a.clave)}
              roles={formatearRolesAgente(a.roles, tRoles)}
              instrucciones={a.instrucciones ?? ""}
              modelo={a.modelo ?? ""}
              maxTokens={a.maxTokens}
              limiteHora={a.limiteHora}
              permiteAcciones={a.permiteAcciones}
              maxPasosAccion={a.maxPasosAccion}
              estiloRespuesta={a.estiloRespuesta}
              activo={a.activo}
            />
          ))}
        </div>
      </div>

      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
              <Gauge className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-section text-tinta">{t("quotas.title")}</h2>
              <p className="text-meta">{t("quotas.hint")}</p>
            </div>
          </div>

          {listaCuotas.length > 0 && (
            <ul className="divide-linea divide-y">
              {listaCuotas.map((c) => {
                const quienNormalizado = c.alcance === "rol" ? ROLE_ALIAS[c.quien] ?? c.quien : c.quien;
                const quienTexto =
                  c.alcance === "rol" && esRol(quienNormalizado)
                    ? tRoles(quienNormalizado)
                    : c.quien;
                return (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="font-medium text-tinta">{quienTexto}</span>
                      <span className="text-meta tabular-nums">
                        · {numero.format(c.tokensMes)} · {t("quotas.warnShort", { pct: c.avisoPct })}
                      </span>
                      {c.anuladaHasta && (
                        <StatusBadge
                          status="pendiente"
                          label={t("quotas.overriddenUntil", { fecha: fechaConHora(c.anuladaHasta, null, idioma) })}
                        />
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      <form action={anularCuota} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={c.id} />
                        <input type="number" name="dias" defaultValue={7} min={1} max={90} aria-label={t("quotas.days")} className="campo w-16 tabular-nums" />
                        <Button type="submit" variant="secondary" size="sm">{t("quotas.override")}</Button>
                      </form>
                      <form action={eliminarCuota}>
                        <input type="hidden" name="id" value={c.id} />
                        <Button type="submit" variant="ghost" size="sm">{t("quotas.remove")}</Button>
                      </form>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <FormularioCuota />
        </CardContent>
      </Card>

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

      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
              <Coins className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-section text-tinta">{t("prices.title")}</h2>
              <p className="text-meta">{t("prices.hint")}</p>
            </div>
          </div>

          {listaPrecios.length > 0 && (
            <ul className="divide-linea divide-y">
              <Paginado como="item">{listaPrecios.map((p) => (
                <li key={p.modelo} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
                  <span className="font-mono font-medium">{p.modelo}</span>
                  <span className="text-meta tabular-nums">
                    {t("prices.line", { entrada: p.entrada, salida: p.salida, cache: p.cache })}
                  </span>
                </li>
              ))}</Paginado>
            </ul>
          )}

          <FormularioPrecio />
        </CardContent>
      </Card>
    </div>
  );
}
