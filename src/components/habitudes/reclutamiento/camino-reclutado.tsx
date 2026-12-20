import { getTranslations } from "next-intl/server";

import { Check, Circle, X } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { EtapaDelCamino } from "@/server/habitudes/reclutamiento";

// La entrevista es el primer paso (0206); «reclutado» ya es la entrevista aprobada.
const PASOS = ["entrevistado", "reclutado", "postulado", "academia_liderazgo", "activo"] as const;

/**
 * El camino del reclutado de principio a fin (dic 2026), para que el profesor de Habitudes vea en qué va quien él
 * reclutó: reclutado → primer filtro (Administración) → Academia de Liderazgo → becado activo. Cada paso dice cuándo
 * y quién; si lo retiraron, el paso donde se quedó lo dice con su motivo. Solo lectura: las decisiones siguen
 * siendo de Administración.
 */
export async function CaminoReclutado({
  locale,
  estado,
  creado,
  etapas,
}: {
  locale: string;
  estado: string;
  creado: string;
  etapas: readonly EtapaDelCamino[];
}) {
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment.camino" });
  const fecha = (f: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${f}T00:00:00Z`));
  const ultima = (e: string) => [...etapas].reverse().find((x) => x.estado === e);
  // No calificar en la entrevista corta el camino igual que un retiro: se queda en «reclutado» con su motivo.
  const retiro = estado === "retirado" || estado === "no_calificado" ? ultima(estado) : undefined;
  // Hasta dónde llegó: el estado de hoy, o (si lo retiraron) el último paso del camino que alcanzó.
  const alcanzado = retiro
    ? Math.max(0, ...PASOS.map((p, i) => (p === "entrevistado" || ultima(p) ? i : 0)))
    : Math.max(0, PASOS.indexOf(estado as (typeof PASOS)[number]));

  return (
    <section aria-labelledby="camino-titulo" className="rounded-card border border-linea bg-card p-4 shadow-card sm:p-6 print:hidden">
      <h2 id="camino-titulo" className="text-section mb-4 font-semibold text-tinta">
        {t("titulo")}
      </h2>
      <ol className="space-y-0">
        {PASOS.map((p, i) => {
          // Al retirarlo, el paso donde estaba sí lo pasó; se quedó en el siguiente.
          const hecho = i < alcanzado || (i === alcanzado && (p === "activo" || Boolean(retiro)));
          const actual = i === alcanzado && !hecho;
          const parado = Boolean(retiro) && i === alcanzado + 1;
          // Las fichas anteriores a 0206 nacieron «reclutado»: su primer paso es igualmente la fecha del alta.
          const etapa = p === "entrevistado" ? { fecha: creado, por: null, motivo: null } : ultima(p);
          const Icono = parado ? X : hecho ? Check : Circle;
          const ultimoPaso = i === PASOS.length - 1;

          return (
            <li key={p} className="relative flex gap-3 pb-5 last:pb-0">
              {!ultimoPaso && <span aria-hidden className={cn("absolute top-8 left-[15px] h-[calc(100%-2rem)] w-px", i < alcanzado ? "bg-marca-300" : "bg-linea")} />}
              <span
                className={cn(
                  "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border",
                  parado
                    ? "border-tinta bg-tinta text-background"
                    : hecho
                      ? "border-primary bg-primary text-primary-foreground"
                      : actual
                        ? "border-marca-500 bg-marca-50 text-marca-700"
                        : "border-linea-fuerte bg-card text-tinta-3",
                )}
              >
                <Icono className="size-4" />
              </span>
              <div className="min-w-0 pt-1">
                <p className={cn("text-body font-semibold", i <= alcanzado || parado ? "text-tinta" : "text-tinta-3")}>
                  {t(`pasos.${p}`)}
                  {actual && <span className="text-meta ml-2 font-normal text-marca-700">{t("aqui")}</span>}
                </p>
                {i <= alcanzado && etapa && (
                  <p className="text-meta text-tinta-2">
                    {etapa.por ? t("cuandoQuien", { fecha: fecha(etapa.fecha), por: etapa.por }) : fecha(etapa.fecha)}
                  </p>
                )}
                {i > alcanzado && !parado && <p className="text-meta text-tinta-3">{t(`siguiente.${p}`)}</p>}
                {parado && retiro && (
                  <p className="text-meta text-tinta-2">
                    {t(estado === "no_calificado" ? "noCalificado" : "retirado", { fecha: fecha(retiro.fecha) })}
                    {retiro.motivo ? ` · ${retiro.motivo}` : ""}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
