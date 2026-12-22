import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Bell, ExternalLink, FileSearch } from "@/components/ui/icon";
import type { EstadoServicio, SERVICIOS_EXTERNOS } from "@/lib/servicios-externos";

/** Un servicio externo: logo, qué hace, cuánto cuesta y qué pasa si falta. */
export async function FilaServicio({
  servicio,
  estado,
  locale,
}: {
  servicio: (typeof SERVICIOS_EXTERNOS)[number];
  estado: EstadoServicio;
  locale: string;
}) {
  const t = await getTranslations({ locale, namespace: "servicios" });
  const nombre = t(`items.${servicio.clave}.name`);
  const Icono = servicio.clave === "push" ? Bell : FileSearch;

  return (
    <li className="grid gap-x-6 gap-y-3 px-4 py-4 md:px-5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_2.75rem] lg:items-center">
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

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {(["purpose", "cost", "missing"] as const).map((dato) => (
          <div key={dato} className="min-w-0">
            <dt className="text-meta">{t(dato)}</dt>
            <dd className="text-tinta">{t(`items.${servicio.clave}.${dato}`)}</dd>
          </div>
        ))}
      </dl>

      {servicio.panel && (
        <Button asChild variant="ghost" size="icon" className="size-11 justify-self-start lg:justify-self-end">
          <a href={servicio.panel} target="_blank" rel="noreferrer" aria-label={t("open", { nombre })} title={t("open", { nombre })}>
            <ExternalLink aria-hidden className="size-4" />
          </a>
        </Button>
      )}
    </li>
  );
}
