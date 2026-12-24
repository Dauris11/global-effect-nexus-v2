import { EntityLink } from "@/components/acciones/entity-link";
import { CalendarDays, ChevronRight, School } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { PersonaConFoto } from "@/components/app/avatar-persona";
import { StatusBadge } from "@/components/app/status-badge";
import { IndicadorCompletitud } from "@/components/habitudes/reclutamiento/completitud";
import { Link } from "@/i18n/navigation";
import type { CandidatoReclutamiento } from "@/server/habitudes/reclutamiento";

import { Paginado } from "@/components/app/paginado";
const RUTA = "/habitudes/visitas/reclutamiento";

/**
 * Los reclutados: tabla desde md y tarjetas en el celular (ux-rules). Cada fila lleva a la ficha
 * completa; la completitud («8/12») es lo que el director mira para decidir a quién abrir primero.
 */
export function ListaReclutados({ candidatos }: { candidatos: readonly CandidatoReclutamiento[] }) {
  const t = useTranslations("habitudes.recruitment");

  const grado = (c: CandidatoReclutamiento) => (c.grado ? t("gradeSection", { grade: c.grado, section: c.seccion ?? "A" }) : undefined);

  return (
    <>
      <ul className="space-y-3 md:hidden">
        <Paginado como="item">{candidatos.map((c) => (
          <li key={c.id}>
            <Link href={`${RUTA}/${c.id}`} className="block rounded-card border border-linea bg-card p-4 shadow-card transition-shadow hover:shadow-elevada focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <div className="flex items-start justify-between gap-3">
                <PersonaConFoto nombre={c.nombre} url={c.foto} secundario={grado(c)} tamano="lg" claseNombre="font-semibold" />
                <StatusBadge status={c.estado} className="shrink-0" />
              </div>
              <div className="text-meta mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-tinta-2">
                {c.liceo_nombre && (
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <School aria-hidden className="size-4 shrink-0" />
                    <span className="truncate">{c.liceo_nombre}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays aria-hidden className="size-4" />
                  {c.creado}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-linea pt-3">
                {c.reclutado_por_nombre ? (
                  <PersonaConFoto nombre={c.reclutado_por_nombre} url={c.reclutador_foto} tamano="xs" className="text-meta min-w-0" />
                ) : (
                  <span />
                )}
                <IndicadorCompletitud llenos={c.llenos} total={c.total} />
              </div>
            </Link>
          </li>
        ))}</Paginado>
      </ul>

      <div className="relative hidden overflow-x-auto rounded-card border border-linea bg-card shadow-card md:block">
        <table className="w-full text-left xl:[&_td]:px-2.5 xl:[&_th]:px-2.5">
          <thead className="text-meta border-b border-linea text-tinta-2">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">{t("columns.student")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("columns.school")}</th>
              <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">{t("columns.recruiter")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("columns.date")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("columns.status")}</th>
              <th scope="col" className="px-4 py-3 font-medium">{t("columns.completeness")}</th>
              <th scope="col" className="w-10 px-2 py-3"><span className="sr-only">{t("viewBtn")}</span></th>
            </tr>
          </thead>
          <tbody className="text-body">
            <Paginado>{candidatos.map((c) => (
              <tr key={c.id} className="border-b border-linea last:border-0 hover:bg-muted/40">
                <td className="max-w-64 px-4 py-3">
                  <Link href={`${RUTA}/${c.id}`} className="block min-w-0 rounded-control hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    <PersonaConFoto nombre={c.nombre} url={c.foto} secundario={grado(c)} claseNombre="font-semibold" />
                  </Link>
                </td>
                <td className="max-w-48 truncate px-4 xl:max-w-36 2xl:max-w-48 py-3 text-tinta-2">
                  {c.liceo_id && c.liceo_nombre ? (
                    <EntityLink tipo="liceo" id={c.liceo_id}>
                      {c.liceo_nombre}
                    </EntityLink>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="hidden max-w-48 px-4 py-3 lg:table-cell">
                  {c.reclutado_por_nombre ? <PersonaConFoto nombre={c.reclutado_por_nombre} url={c.reclutador_foto} tamano="sm" /> : "—"}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-tinta-2 tabular-nums">{c.creado}</td>
                <td className="px-4 py-3"><StatusBadge status={c.estado} /></td>
                <td className="px-4 py-3"><IndicadorCompletitud llenos={c.llenos} total={c.total} /></td>
                <td className="px-2 py-3">
                  <Link href={`${RUTA}/${c.id}`} aria-label={t("viewFileOf", { name: c.nombre })} className="flex size-9 items-center justify-center rounded-control text-tinta-2 hover:bg-muted hover:text-tinta">
                    <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </td>
              </tr>
            ))}</Paginado>
          </tbody>
        </table>
      </div>
    </>
  );
}
