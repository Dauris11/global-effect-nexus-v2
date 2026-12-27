import { useTranslations } from "next-intl";

import type { FichaReclutado } from "@/lib/reclutamiento";

/**
 * Lo que cuenta para elegir el nivel, junto: dónde y cómo vive, si paga alquiler, cuánto ganan sus padres y en qué
 * trabajan. Solo lo recogido en la entrevista; lo que falta se dice, y el portal no saca ninguna conclusión.
 */
export function CondicionesDeVida({ ficha }: { ficha: FichaReclutado }) {
  const t = useTranslations("habitudes.recruitment");
  const tr = useTranslations("records");
  const oficio = (quien: string) => (ficha[`${quien}_profesion`]?.trim() ? `${tr(`relation.${quien}`)}: ${ficha[`${quien}_profesion`].trim()}` : null);
  const datos: [string, string][] = [
    [t("condiciones.vive"), [ficha.direccion, ficha.sector, ficha.comunidad, ficha.municipio].filter((x) => x?.trim()).join(", ")],
    [t("fields.livesWith"), ficha.con_quien_vive ?? ""],
    [t("fields.houseType"), ficha.tipo_casa ?? ""],
    [t("fields.ownHouse"), ficha.casa_propia ? tr(`house.${ficha.casa_propia}`) : ""],
    [t("fields.parentsIncome"), ficha.ingreso_padres ? t(`ingresos.${ficha.ingreso_padres}` as never) : ""],
    [t("condiciones.trabajo"), ["padre", "madre", "tutor"].map(oficio).filter(Boolean).join(" · ")],
  ];

  return (
    <dl className="text-body grid gap-x-4 gap-y-2 rounded-control bg-muted p-3 sm:grid-cols-2">
      {datos.map(([etiqueta, valor]) => (
        <div key={etiqueta} className="min-w-0">
          <dt className="text-meta">{etiqueta}</dt>
          <dd className="break-words">{valor.trim() || t("condiciones.falta")}</dd>
        </div>
      ))}
    </dl>
  );
}
