import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { EditarPlanServicio } from "@/components/configuracion/editar-plan-servicio";
import { EditarTopeTotal } from "@/components/configuracion/editar-tope-total";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { claveDia, fechaCorta } from "@/lib/fechas";
import { avisosDeGasto, cifraDeMedida, porcentaje, TOPE_TOTAL, totalDelMes, type AvisoGasto, type GastoServicio } from "@/lib/gastos-servicios";
import { DIAS_AVISO_RENOVACION, proximaRenovacion, SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";
import { diasEntre } from "@/lib/prioridades/score";
import { panelDeGastos } from "@/server/servicios/gastos";

/** Cuánto va del mes, qué está cerca de su tope y, por servicio, su gasto, su uso y el enlace para pagarlo. */
export async function PanelGastos({ locale, editable }: { locale: string; editable: boolean }) {
  const [t, panel] = await Promise.all([getTranslations({ locale, namespace: "servicios" }), panelDeGastos()]);
  const { servicios, planes, montos, topeTotal } = panel;
  const idioma = locale === "en" ? "en" : "es";
  const hoy = claveDia();
  const nombre = (clave: AvisoGasto["servicio"]) => (clave === TOPE_TOTAL ? t("gastos.total") : t(`items.${clave}.name`));
  const usd = (n: number) => cifraDeMedida("gasto", n, locale);
  const total = totalDelMes(servicios);
  const sinAnotar = servicios.filter((s) => s.gasto === null && s.clave !== "sfu" && !(s.clave in planes));
  const avisos = avisosDeGasto(servicios, topeTotal);
  const renovaciones = SERVICIOS_EXTERNOS.flatMap(({ clave }) => {
    const plan = planes[clave];
    const dia = plan && proximaRenovacion(plan.renueva_en, plan.cada, hoy);

    return plan && dia && plan.cada !== "ninguna" && diasEntre(hoy, dia) <= DIAS_AVISO_RENOVACION[plan.cada] ? [{ clave, dia, costo: montos[clave].costo }] : [];
  });
  const mes = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "America/Santo_Domingo" }).format(new Date());

  return (
    <div className="space-y-8">
      <section aria-labelledby="gasto-total" className="space-y-4 rounded-card border border-linea bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="gasto-total" className="text-section">
              {t("gastos.titulo", { mes })}
            </h2>
            <p className="text-kpi tabular-nums">{usd(total)}</p>
          </div>
          {editable && <EditarTopeTotal key={topeTotal} tope={topeTotal} />}
        </div>
        {topeTotal ? <Barra valor={total} limite={topeTotal} etiqueta={t("gastos.total")} texto={t("gastos.deTope", { tope: usd(topeTotal) })} /> : <p className="text-sm text-tinta-2">{t("gastos.sinTopeTotal")}</p>}
        {sinAnotar.length > 0 && (
          <p className="text-sm text-tinta-2">{t("gastos.faltaAnotar", { servicios: new Intl.ListFormat(locale).format(sinAnotar.map((s) => nombre(s.clave))) })}</p>
        )}
      </section>

      <section aria-labelledby="gasto-avisos" className="space-y-3">
        <h2 id="gasto-avisos" className="text-section">
          {t("gastos.avisos")}
        </h2>
        {avisos.length + renovaciones.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("gastos.sinAvisos")}</p>
        ) : (
          <ul className="divide-y divide-linea rounded-card border border-linea bg-card shadow-card">
            {avisos.map((a) => (
              <li key={`${a.servicio}-${a.medida}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <StatusBadge status={a.nivel === "alcanzado" ? "vencida" : "por_vencer"} label={t(`gastos.nivel.${a.nivel}`)} />
                <span className="font-semibold text-tinta">{nombre(a.servicio)}</span>
                <span className="tabular-nums text-tinta-2">
                  {t(`gastos.medida.${a.medida}`)}: {t("gastos.valorDe", { valor: cifraDeMedida(a.medida, a.valor, locale), limite: cifraDeMedida(a.medida, a.limite, locale) })}
                </span>
              </li>
            ))}
            {renovaciones.map((r) => (
              <li key={r.clave} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <StatusBadge status="por_vencer" label={t("gastos.porPagar")} />
                <span className="font-semibold text-tinta">{nombre(r.clave)}</span>
                <span className="tabular-nums text-tinta-2">
                  {t("plan.seRenueva", { fecha: fechaCorta(r.dia, idioma) })}
                  {r.costo !== null && ` · ${usd(r.costo)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="gasto-servicios" className="space-y-3">
        <h2 id="gasto-servicios" className="text-section">
          {t("gastos.porServicio")}
        </h2>
        <ul className="grid gap-4 xl:grid-cols-2">
          {servicios.map((s) => {
            const def = SERVICIOS_EXTERNOS.find((x) => x.clave === s.clave)!;
            const plan = planes[s.clave] ?? null;
            const proxima = plan && proximaRenovacion(plan.renueva_en, plan.cada, hoy);
            const enlace = "pagos" in def ? def.pagos : def.panel;

            return (
              <li key={s.clave} className="flex flex-col gap-4 rounded-card border border-linea bg-card p-5 shadow-card">
                <div className="flex items-start gap-3">
                  {/* Fondo blanco también en oscuro: varios logos son negros y su color no se puede cambiar. */}
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-control border border-linea bg-white">
                    {def.logo && <Image src={`/servicios/${def.logo}`} alt="" width={24} height={24} unoptimized className="size-6 object-contain" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-tinta">{nombre(s.clave)}</h3>
                    <p className="text-meta">
                      {plan ? t("gastos.plan", { plan: plan.plan }) : t("gastos.planSinAnotar")}
                      {proxima && ` · ${t("plan.seRenueva", { fecha: fechaCorta(proxima, idioma) })}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold tabular-nums text-tinta">{s.gasto === null ? "—" : usd(s.gasto)}</p>
                    <p className="text-meta">{t(`gastos.origen.${s.origen ?? "ninguno"}`)}</p>
                  </div>
                </div>

                {s.tope !== null && s.gasto !== null && (
                  <Barra valor={s.gasto} limite={s.tope} etiqueta={t("gastos.topeDe", { nombre: nombre(s.clave) })} texto={t(s.corta ? "gastos.topeCorta" : "gastos.topeAvisa", { tope: usd(s.tope) })} />
                )}

                <Medidas servicio={s} locale={locale} />

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-linea pt-3">
                  {enlace && (
                    <Button asChild variant="outline" size="sm">
                      <a href={enlace} target="_blank" rel="noreferrer" aria-label={t("gastos.abrirPagosDe", { nombre: nombre(s.clave) })}>
                        <ExternalLink aria-hidden />
                        {t("gastos.abrirPagos")}
                      </a>
                    </Button>
                  )}
                  {editable && <EditarPlanServicio key={JSON.stringify([plan, montos[s.clave]])} clave={s.clave} nombre={nombre(s.clave)} plan={plan} montos={montos[s.clave]} />}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

async function Medidas({ servicio, locale }: { servicio: GastoServicio; locale: string }) {
  const t = await getTranslations({ locale, namespace: "servicios.gastos" });

  // Vercel e IONOS no dan su consumo sin otra clave: se dice, en vez de dejar el hueco.
  if (servicio.medidas.length === 0) return <p className="text-sm text-tinta-2">{t("sinMedidas")}</p>;

  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {servicio.medidas.map((m) => {
        const valor = cifraDeMedida(m.clave, m.valor, locale);

        return (
          <div key={m.clave} className="min-w-0 space-y-1.5">
            <dt className="text-meta">{t(`medida.${m.clave}`)}</dt>
            <dd className="font-medium tabular-nums text-tinta">{m.limite ? t("valorDe", { valor, limite: cifraDeMedida(m.clave, m.limite, locale) }) : valor}</dd>
            {m.limite && <Progress aria-hidden className="h-1.5" value={porcentaje(m.valor, m.limite)} tono={m.valor >= m.limite ? "tinta" : "acento"} />}
          </div>
        );
      })}
    </dl>
  );
}

function Barra({ valor, limite, etiqueta, texto }: { valor: number; limite: number; etiqueta: string; texto: string }) {
  const pct = porcentaje(valor, limite) ?? 0;

  return (
    <div className="space-y-1.5">
      <Progress value={pct} tono={pct >= 100 ? "tinta" : "acento"} aria-label={etiqueta} />
      <p className="flex justify-between gap-3 text-sm text-tinta-2 tabular-nums">
        <span>{texto}</span>
        <span>{Math.round(pct)} %</span>
      </p>
    </div>
  );
}
