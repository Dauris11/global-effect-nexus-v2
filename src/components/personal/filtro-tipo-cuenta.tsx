"use client";

import { useTranslations } from "next-intl";

import { useRouter } from "@/i18n/navigation";
import type { TipoCuenta } from "@/server/personal/consultas";

const TIPOS: readonly TipoCuenta[] = ["interno", "becado", "externo"];

/**
 * Personal de la Fundación, becados o externos de 360. Va en la URL como los demás filtros
 * para que una lista filtrada se pueda compartir tal cual.
 */
export function FiltroTipoCuenta({ actual }: { actual: string }) {
  const t = useTranslations("staff");
  const router = useRouter();

  return (
    <select
      aria-label={t("fieldKind")}
      value={TIPOS.includes(actual as TipoCuenta) ? actual : "todos"}
      onChange={(e) => {
        const params = new URLSearchParams(window.location.search);

        if (e.target.value === "todos") params.delete("tipo");
        else params.set("tipo", e.target.value);

        const qs = params.toString();
        router.replace(qs ? `/configuracion/usuarios?${qs}` : "/configuracion/usuarios");
      }}
      className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 rounded-control border bg-card px-2.5 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
    >
      <option value="todos">{t("allKinds")}</option>
      {TIPOS.map((tipo) => (
        <option key={tipo} value={tipo}>
          {t(`kind.${tipo}`)}
        </option>
      ))}
    </select>
  );
}
