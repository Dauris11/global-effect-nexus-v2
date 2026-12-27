import { Info, Pencil } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { FAMILIA_FIJA } from "@/lib/expedientes";
import {
  campoClaveLleno,
  esCampoClave,
  ETIQUETA_CAMPO,
  PASOS_RECLUTAMIENTO,
  TIPO_CAMPO,
  type FichaReclutado,
} from "@/lib/reclutamiento";
import { cn } from "@/lib/utils";

import { Paginado } from "@/components/app/paginado";
/**
 * La ficha del reclutado en lectura, con las secciones del expediente. La usan el paso
 * «Revisión» del formulario guiado y la ficha del director: así lo que el profesor revisa antes
 * de guardar es exactamente lo que el director verá. Lo que falta de los datos clave se marca
 * (aviso en marca con icono, no rojo: falta un dato, no hay un error).
 *
 * Sin "use client": en la ficha del director se pinta en el servidor; `alEditar` solo llega
 * desde el formulario guiado, que es cliente.
 */
export function ResumenFicha({
  ficha,
  liceoNombre,
  alEditar,
}: {
  ficha: FichaReclutado;
  liceoNombre: string | null;
  alEditar?: (paso: number) => void;
}) {
  const t = useTranslations("habitudes.recruitment");
  const tr = useTranslations("records");

  const valor = (campo: string): string => {
    const v = (ficha[campo] ?? "").trim();

    if (!v) return "";
    if (campo === "liceo_id") return liceoNombre ?? "";
    if (campo === "genero") return tr(`gender.${v}`);
    if (campo === "casa_propia") return tr(`house.${v}`);
    if (campo === "ingreso_padres") return t(`ingresos.${v}` as never);
    if (campo === "bano_dentro") return tr(`bathroom.${v}`);

    return v;
  };

  const Falta = () => (
    <span className="text-meta inline-flex items-center gap-1 rounded-full bg-marca-50 px-2 py-0.5 font-medium text-marca-700 print:border print:border-tinta print:bg-transparent print:text-tinta">
      <Info aria-hidden className="size-4" />
      {t("missing")}
    </span>
  );

  return (
    <div className="space-y-4">
      {PASOS_RECLUTAMIENTO.map((paso, indice) => {
        if (paso.clave === "review") return null;
        const Icono = paso.icono;
        // La familia se pinta aparte, por persona: sus campos no tienen etiqueta propia.
        const simples = paso.campos.filter((c) => ETIQUETA_CAMPO[c]);

        return (
          <section key={paso.clave} className="break-inside-avoid rounded-card border border-linea bg-card p-4 shadow-card sm:p-5 print:shadow-none">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-section flex items-center gap-2 font-semibold">
                <span className="flex size-8 items-center justify-center rounded-full bg-muted text-tinta-2">
                  <Icono aria-hidden className="size-4" />
                </span>
                {t(`steps.${paso.clave}`)}
              </h2>
              {alEditar && (
                <Button type="button" variant="ghost" size="sm" onClick={() => alEditar(indice)} className="min-h-11 sm:min-h-0">
                  <Pencil aria-hidden />
                  {t("editStep")}
                </Button>
              )}
            </div>

            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {simples.map((campo) => {
                const v = valor(campo);
                const largo = TIPO_CAMPO[campo] === "area";
                const falta = !v && esCampoClave(campo);

                return (
                  <div key={campo} className={cn("min-w-0", largo && "sm:col-span-2")}>
                    <dt className="text-meta text-tinta-2">{t(`fields.${ETIQUETA_CAMPO[campo]}`)}</dt>
                    <dd className={cn("text-body mt-0.5 break-words text-tinta", largo && "whitespace-pre-wrap")}>
                      {v || (falta ? <Falta /> : <span className="text-tinta-3">—</span>)}
                    </dd>
                  </div>
                );
              })}
            </dl>

            {paso.clave === "family" && (
              <div className="mt-4 space-y-2 border-t border-linea pt-3">
                <p className="text-label flex flex-wrap items-center gap-2 font-semibold">
                  {t("familyMembers")}
                  {!campoClaveLleno(ficha, "familia") && <Falta />}
                </p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  <Paginado como="item">{FAMILIA_FIJA.filter((p) => (ficha[`${p}_nombre`] ?? "").trim()).map((p) => (
                    <li key={p} className="rounded-control bg-muted/40 p-3">
                      <p className="text-meta text-tinta-2">{tr(`relation.${p}`)}</p>
                      <p className="text-body font-medium break-words">{ficha[`${p}_nombre`]}</p>
                      <p className="text-meta text-tinta-2 break-words">
                        {[
                          ficha[`${p}_edad`] && t("ageYears", { age: ficha[`${p}_edad`] }),
                          ficha[`${p}_profesion`],
                          ficha[`${p}_telefono`],
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </li>
                  ))}</Paginado>
                </ul>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
