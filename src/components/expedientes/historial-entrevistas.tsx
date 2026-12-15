import { getTranslations } from "next-intl/server";

import { Mic } from "@/components/ui/icon";
import type { EntrevistaGuardada } from "@/server/ia/entrevista-nucleo";

import { Paginado } from "@/components/app/paginado";
/**
 * Las entrevistas con Elly guardadas de un estudiante (dic 2026): fecha, quién la hizo, cuántos datos propuso y la
 * transcripción completa, plegada. Lo dicho en la entrevista queda como historial aunque la ficha se corrija.
 * Quien la pinta ya comprobó que puede ver a ese estudiante.
 */
export async function HistorialEntrevistas({ locale, entrevistas }: { locale: string; entrevistas: readonly EntrevistaGuardada[] }) {
  if (entrevistas.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "entrevistaElly.historial" });

  return (
    <section aria-labelledby="entrevistas-titulo" className="rounded-card border border-linea bg-card p-4 shadow-card sm:p-6 print:hidden">
      <h2 id="entrevistas-titulo" className="text-section mb-3 flex items-center gap-2 font-semibold text-tinta">
        <Mic className="size-[18px] text-tinta-2" />
        {t("titulo")}
      </h2>
      <ul className="divide-y divide-linea">
        <Paginado como="item">{entrevistas.map((e) => (
          <li key={e.id} className="py-3 first:pt-0 last:pb-0">
            <details className="group">
              <summary className="text-body flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="font-semibold text-tinta tabular-nums">{e.fecha}</span>
                {e.por && <span className="text-meta text-tinta-2">{t("por", { nombre: e.por })}</span>}
                {e.datos > 0 && <span className="text-meta text-tinta-2">{t("datos", { n: e.datos })}</span>}
                <span className="text-meta ml-auto text-marca-700 group-open:hidden">{t("ver")}</span>
                <span className="text-meta ml-auto hidden text-marca-700 group-open:inline">{t("ocultar")}</span>
              </summary>
              <p className="text-body mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-control bg-muted p-3 text-tinta-2">{e.transcripcion}</p>
            </details>
          </li>
        ))}</Paginado>
      </ul>
    </section>
  );
}
