import { getTranslations } from "next-intl/server";

import { PersonaConFoto } from "@/components/app/avatar-persona";
import { Paginado } from "@/components/app/paginado";
import { StatusBadge } from "@/components/app/status-badge";
import { Link } from "@/i18n/navigation";
import { fechaCorta } from "@/lib/fechas";
import { nombreNivel } from "@/lib/reclutamiento";
import type { EstudianteDeProfesor } from "@/server/habitudes/profesores";

/**
 * Los estudiantes que trajo el profesor. El nivel sí sale aquí: quien abre esta pantalla ya lo ve en cada ficha.
 * `enlace` lo decide la página según lo que puede abrir quien mira; `null` deja el nombre sin enlace.
 */
export async function EstudiantesDeProfesor({ filas, enlace, idioma }: { filas: readonly EstudianteDeProfesor[]; enlace: (e: EstudianteDeProfesor) => string | null; idioma: "es" | "en" }) {
  const t = await getTranslations({ locale: idioma, namespace: "profesoresHabitudes" });
  const nivel = (e: EstudianteDeProfesor) => (e.nivel ? nombreNivel(e.nivel).nivel : null);
  const persona = (e: EstudianteDeProfesor, secundario?: string) => {
    const href = enlace(e);
    const cara = <PersonaConFoto nombre={e.nombre} url={e.foto} secundario={secundario} claseNombre="font-semibold" />;

    return href ? (
      <Link href={href} className="block min-w-0 rounded-control hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">{cara}</Link>
    ) : cara;
  };

  return (
    <div className="overflow-hidden rounded-card border border-linea bg-card shadow-card">
      <ul className="divide-y divide-linea md:hidden">
        <Paginado como="item">{filas.map((e) => (
          <li key={e.id} className="flex min-h-14 items-center justify-between gap-3 p-4">
            {persona(e, [nivel(e) && t("nivelDe", { nivel: nivel(e)! }), e.liceo].filter(Boolean).join(" · ") || undefined)}
            <StatusBadge status={e.estado} className="shrink-0" />
          </li>
        ))}</Paginado>
      </ul>
      <table className="hidden w-full text-left md:table">
        <thead className="text-meta border-b border-linea text-tinta-2">
          <tr>
            {(["estudiante", "liceo", "fecha", "situacion", "nivel"] as const).map((c) => (
              <th key={c} scope="col" className="px-4 py-3 font-medium">{t(c)}</th>
            ))}
          </tr>
        </thead>
        <tbody className="text-body">
          <Paginado>{filas.map((e) => (
            <tr key={e.id} className="border-b border-linea last:border-0 hover:bg-muted/40">
              <td className="max-w-64 px-4 py-3">{persona(e)}</td>
              <td className="max-w-48 truncate px-4 py-3 text-tinta-2">{e.liceo ?? "—"}</td>
              <td className="px-4 py-3 whitespace-nowrap text-tinta-2">{fechaCorta(e.fecha, idioma)}</td>
              <td className="px-4 py-3"><StatusBadge status={e.estado} /></td>
              <td className="px-4 py-3 tabular-nums">{nivel(e) ?? "—"}</td>
            </tr>
          ))}</Paginado>
        </tbody>
      </table>
    </div>
  );
}
