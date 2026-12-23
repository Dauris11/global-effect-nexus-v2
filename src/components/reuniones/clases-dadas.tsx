import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { NotebookPen, Video } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import type { OrigenClase } from "@/lib/clases";
import { fechaCorta } from "@/lib/fechas";
import { clasesEnLineaDadas } from "@/server/reuniones/clase-en-linea";

/** Las clases en línea ya dadas, con su acta y sus grabaciones mientras duran. Sin ninguna, no ocupa sitio. */
export async function ClasesDadas({ origen, claseId, usuarioId }: { origen: OrigenClase; claseId: string; usuarioId: string | null }) {
  const [filas, t, locale] = await Promise.all([clasesEnLineaDadas(origen, claseId, usuarioId), getTranslations("llamadas.claseEnVivo"), getLocale()]);

  if (filas.length === 0) return null;

  return (
    <section aria-label={t("dadas")} className="space-y-2 rounded-card border border-linea bg-card p-4 md:p-5">
      <h2 className="text-section font-semibold text-tinta">{t("dadas")}</h2>
      <ul className="divide-y divide-linea">
        {filas.map((f) => (
          <li key={f.id} className="flex min-h-14 flex-wrap items-center gap-3 py-2">
            <Video className="size-5 text-tinta-2" aria-hidden />
            <span className="text-body min-w-0 flex-1 text-tinta">
              {fechaCorta(f.fecha, locale === "en" ? "en" : "es")} · {f.hora}
              {f.grabaciones > 0 && <span className="text-meta block text-tinta-2">{t("grabaciones", { n: f.grabaciones })}</span>}
            </span>
            <Button asChild variant="outline" size="sm">
              <Link href={`/calendario/reuniones/acta/${f.id}`}>
                <NotebookPen className="size-4" />
                {t("acta")}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
