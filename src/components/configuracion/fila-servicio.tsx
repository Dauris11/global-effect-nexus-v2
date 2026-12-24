import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { EditarPlanServicio } from "@/components/configuracion/editar-plan-servicio";
import { Button } from "@/components/ui/button";
import { Bell, ExternalLink, FileSearch } from "@/components/ui/icon";
import type { MontosServicio } from "@/lib/gastos-servicios";
import { claveDia, fechaCorta } from "@/lib/fechas";
import { PARTES_CLOUDFLARE, proximaRenovacion, type EstadoServicio, type ParteCloudflare, type PlanServicio, type SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";

/** Un servicio externo: logo, qué hace, cuánto cuesta, qué pasa si falta y el plan que se contrató. */
export async function FilaServicio({
  servicio,
  estado,
  partes,
  locale,
  plan,
  montos,
  editable,
}: {
  servicio: (typeof SERVICIOS_EXTERNOS)[number];
  estado: EstadoServicio;
  /** Solo Cloudflare: lo que se usa de él, cada cosa con su estado. */
  partes?: Record<ParteCloudflare, EstadoServicio>;
  locale: string;
  plan: PlanServicio | null;
  montos: MontosServicio;
  editable: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "servicios" });
  const nombre = t(`items.${servicio.clave}.name`);
  const proxima = plan && proximaRenovacion(plan.renueva_en, plan.cada, claveDia());
  const Icono = servicio.clave === "push" ? Bell : FileSearch;

  return (
    <li className="grid gap-x-6 gap-y-3 px-4 py-4 md:px-5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_5.75rem] lg:items-center">
      <div className="flex items-center gap-3">
        {/* Fondo blanco también en oscuro: varios logos son negros y su color no se puede cambiar. */}
        <span className="flex size-11 shrink-0 items-center justify-center rounded-control border border-linea bg-white">
          {servicio.logo ? (
            <Image src={`/servicios/${servicio.logo}`} alt="" width={24} height={24} unoptimized className="size-6 object-contain" />
          ) : (
            <Icono aria-hidden className="size-5 text-marca-700" />
          )}
        </span>
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold text-tinta">{nombre}</h3>
          <StatusBadge status={estado} />
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
        {(["purpose", "cost", "missing"] as const).map((dato) => (
          <div key={dato} className="min-w-0">
            <dt className="text-meta">{t(dato)}</dt>
            <dd className="text-tinta">{t(`items.${servicio.clave}.${dato}`)}</dd>
          </div>
        ))}
        {servicio.panel && (
          <div className="min-w-0">
            <dt className="text-meta">{t("plan.contratado")}</dt>
            {plan ? (
              <dd className="break-words text-tinta">
                {plan.plan}
                {plan.pagador && <span className="block">{t("plan.loPaga", { quien: plan.pagador })}</span>}
                {proxima && <span className="block">{t("plan.seRenueva", { fecha: fechaCorta(proxima, locale === "en" ? "en" : "es") })}</span>}
              </dd>
            ) : (
              <dd className="text-tinta-2">{t("plan.sinAnotar")}</dd>
            )}
          </div>
        )}
      </dl>

      {partes && (
        <ul aria-label={t("partes.titulo")} className="grid gap-x-6 gap-y-2 rounded-control bg-muted px-4 py-3 text-sm sm:grid-cols-2 lg:order-last lg:col-span-full xl:grid-cols-3">
          {PARTES_CLOUDFLARE.map((p) => (
            <li key={p} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-tinta">{t(`partes.${p}`)}</span>
              <StatusBadge status={partes[p]} />
            </li>
          ))}
        </ul>
      )}

      {servicio.panel && (
        <div className="flex items-center gap-1 lg:justify-end">
          {/* Con la clave en lo guardado, reabrir tras guardar parte de los datos nuevos. */}
          {editable && <EditarPlanServicio key={JSON.stringify([plan, montos])} clave={servicio.clave} nombre={nombre} plan={plan} montos={montos} />}
          <Button asChild variant="ghost" size="icon" className="size-11">
            <a href={servicio.panel} target="_blank" rel="noreferrer" aria-label={t("open", { nombre })} title={t("open", { nombre })}>
              <ExternalLink aria-hidden className="size-4" />
            </a>
          </Button>
        </div>
      )}
    </li>
  );
}
