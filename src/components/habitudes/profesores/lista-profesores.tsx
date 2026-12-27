import { getTranslations } from "next-intl/server";

import { PersonaConFoto } from "@/components/app/avatar-persona";
import { Paginado } from "@/components/app/paginado";
import { StatusBadge } from "@/components/app/status-badge";
import { ChevronRight } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { fechaCorta } from "@/lib/fechas";
import type { ProfesorHabitudes } from "@/server/habitudes/profesores";

export const RUTA_PROFESORES = "/habitudes/profesores";

/** Tabla desde md y tarjetas en el teléfono, con las mismas cifras. */
export async function ListaProfesores({ profesores, idioma }: { profesores: readonly ProfesorHabitudes[]; idioma: "es" | "en" }) {
  const t = await getTranslations({ locale: idioma, namespace: "profesoresHabitudes" });
  const liceos = (p: ProfesorHabitudes) => p.liceos.map((l) => l.nombre).join(", ") || t("sinLiceo");
  const cifras = (p: ProfesorHabitudes) => [
    { clave: "precalificacion", valor: p.precalificacion },
    { clave: "porEntrevistar", valor: p.por_entrevistar },
    { clave: "estudiantes", valor: p.estudiantes },
    { clave: "becados", valor: p.becados },
  ] as const;

  return (
    <>
      <ul className="space-y-3 md:hidden">
        <Paginado como="item">{profesores.map((p) => (
          <li key={p.id}>
            <Link href={`${RUTA_PROFESORES}/${p.id}`} className="block space-y-3 rounded-card border border-linea bg-card p-4 shadow-card transition-shadow hover:shadow-elevada focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <span className="flex items-start justify-between gap-3">
                <PersonaConFoto nombre={p.nombre} url={p.foto} secundario={liceos(p)} tamano="lg" claseNombre="font-semibold" />
                {!p.activo && <StatusBadge status="inactivo" className="shrink-0" />}
              </span>
              <span className="grid grid-cols-2 gap-x-2 gap-y-3 border-t border-linea pt-3">
                {cifras(p).map((c) => (
                  <span key={c.clave} className="min-w-0">
                    <span className="block font-semibold tabular-nums">{c.valor}</span>
                    <span className="text-meta block truncate">{t(`cifras.${c.clave}`)}</span>
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}</Paginado>
      </ul>

      <div className="relative hidden overflow-x-auto rounded-card border border-linea bg-card shadow-card md:block">
        <table className="w-full text-left">
          <thead className="text-meta border-b border-linea text-tinta-2">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">{t("profesor")}</th>
              <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">{t("liceos")}</th>
              {(["precalificacion", "porEntrevistar", "estudiantes", "becados"] as const).map((c) => (
                <th key={c} scope="col" className="px-4 py-3 text-right font-medium">{t(`cifras.${c}`)}</th>
              ))}
              <th scope="col" className="px-4 py-3 font-medium">{t("ultimaVisita")}</th>
              <th scope="col" className="w-10 px-2 py-3"><span className="sr-only">{t("ver")}</span></th>
            </tr>
          </thead>
          <tbody className="text-body">
            <Paginado>{profesores.map((p) => (
              <tr key={p.id} className="border-b border-linea last:border-0 hover:bg-muted/40">
                <td className="max-w-64 px-4 py-3">
                  <span className="flex items-center gap-2">
                    <Link href={`${RUTA_PROFESORES}/${p.id}`} className="block min-w-0 rounded-control hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                      <PersonaConFoto nombre={p.nombre} url={p.foto} claseNombre="font-semibold" />
                    </Link>
                    {!p.activo && <StatusBadge status="inactivo" className="shrink-0" />}
                  </span>
                </td>
                <td className="hidden max-w-56 truncate px-4 py-3 text-tinta-2 lg:table-cell">{liceos(p)}</td>
                {cifras(p).map((c) => (
                  <td key={c.clave} className="px-4 py-3 text-right tabular-nums">{c.valor}</td>
                ))}
                <td className="px-4 py-3 whitespace-nowrap text-tinta-2">{p.ultima_visita ? fechaCorta(p.ultima_visita, idioma) : "—"}</td>
                <td className="px-2 py-3">
                  <Link href={`${RUTA_PROFESORES}/${p.id}`} aria-label={t("verDe", { nombre: p.nombre })} className="flex size-9 items-center justify-center rounded-control text-tinta-2 hover:bg-muted hover:text-tinta">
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
