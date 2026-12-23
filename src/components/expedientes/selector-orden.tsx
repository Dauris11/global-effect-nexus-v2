"use client";

import { useTranslations } from "next-intl";

import { ArrowUpDown } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import { ORDENES_EXPEDIENTE, type OrdenExpediente } from "@/lib/filtros-expedientes";

/**
 * «Ordenar por», aparte de los filtros (20 dic 2026): ordenar no quita a nadie de la lista, así que no va mezclado con
 * lo que sí filtra. Cambiar el orden vuelve a la primera página; los filtros siguen puestos.
 */
export function SelectorOrden({ actual }: { actual: OrdenExpediente }) {
  const t = useTranslations("records");
  const router = useRouter();

  return (
    <label className="flex min-w-0 flex-1 items-center gap-2 sm:inline-flex sm:flex-none">
      <ArrowUpDown aria-hidden className="size-4 shrink-0 text-tinta-2" />
      <span className="text-label whitespace-nowrap text-tinta-2 max-sm:sr-only">{t("filters.sortBy")}</span>
      <select
        value={actual}
        onChange={(e) => {
          const params = new URLSearchParams(window.location.search);

          params.delete("pagina");
          if (e.target.value === "nombre") params.delete("orden");
          else params.set("orden", e.target.value);
          const qs = params.toString();

          router.replace(qs ? `/estudiantes/expedientes?${qs}` : "/estudiantes/expedientes");
        }}
        className="campo min-w-0 flex-1 sm:w-auto sm:flex-none"
      >
        {ORDENES_EXPEDIENTE.map((o) => (
          <option key={o} value={o}>
            {t(`filters.orders.${o}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
