import { getTranslations } from "next-intl/server";

import { FileScan } from "@/components/ui/icon";

/** Las páginas del expediente en papel de un estudiante. Cada una se abre por su ruta, que comprueba el permiso y deja constancia. */
export async function OriginalesPapel({ locale, originales }: { locale: string; originales: readonly { id: string; nombre: string }[] }) {
  if (originales.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "expedientesPapel.originales" });

  return (
    <section aria-labelledby="originales-titulo" className="rounded-card border border-linea bg-card p-4 shadow-card sm:p-6 print:hidden">
      <h2 id="originales-titulo" className="text-section mb-3 flex items-center gap-2 font-semibold text-tinta">
        <FileScan aria-hidden className="size-[18px] text-tinta-2" />
        {t("titulo")}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {originales.map((o, i) => (
          <li key={o.id}>
            <a
              href={`/api/expedientes/originales/${o.id}`}
              target="_blank"
              rel="noopener noreferrer"
              title={o.nombre}
              className="text-label inline-flex min-h-8 items-center rounded-full border border-linea px-3 font-medium text-marca-700 transition-colors hover:bg-muted pointer-coarse:min-h-11"
            >
              {t("pagina", { n: i + 1 })}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
