import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import type { AcademicoDelReclutado } from "@/server/habitudes/academico-reclutado";

/** Cómo va el becado en la universidad: cifras para la dirección; al profesor, solo si necesita apoyo. */
export async function AcademicoReclutado({ datos, locale }: { datos: AcademicoDelReclutado; locale: string }) {
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment.academico" });
  const n = datos.notas;
  const cifras = n && datos.enRiesgo !== null && [
    [t("indice"), n.indice === null ? "—" : t("de", { indice: n.indice.toFixed(2), maximo: n.maximo })],
    [n.periodo ? t("periodo", { periodo: n.periodo }) : t("ultimoPeriodo"), n.indicePeriodo === null ? "—" : n.indicePeriodo.toFixed(2)],
    [t("aprobadas"), n.aprobadas],
    [t("reprobadas"), n.reprobadas],
  ];

  return (
    <section aria-labelledby="academico-titulo" className="rounded-card border border-linea bg-card p-4 shadow-card sm:p-5 print:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="academico-titulo" className="text-label font-semibold text-tinta">{t("titulo")}</h2>
        {datos.enRiesgo === null ? (
          <p className="text-meta">{t("sinNotas")}</p>
        ) : (
          <StatusBadge status={datos.enRiesgo ? "en_riesgo" : "activo"} label={datos.enRiesgo ? t("enRiesgo") : t("sinRiesgo")} />
        )}
      </div>
      {cifras && (
        <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {cifras.map(([nombre, valor]) => (
            <div key={nombre}>
              <dt className="text-meta">{nombre}</dt>
              <dd className="text-lg font-semibold text-tinta tabular-nums">{valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {n && n.motivos.length > 0 && <p className="text-meta mt-3">{n.motivos.map((m) => t(`motivo.${m}`)).join(" · ")}</p>}
      {!n && datos.enRiesgo && <p className="text-meta mt-2">{t("ayudaProfesor")}</p>}
    </section>
  );
}
