import { useTranslations } from "next-intl";

import { PersonaConFoto } from "@/components/app/avatar-persona";
import { StatusBadge } from "@/components/app/status-badge";
import { Link } from "@/i18n/navigation";
import type { EstudianteDelPeriodo } from "@/server/academico/historial-periodos";

import { Paginado } from "@/components/app/paginado";
import { textoIndice } from "@/lib/indice-academico";
/**
 * Las notas de un período, un bloque por estudiante. En pantalla y en papel
 * es la misma hoja: la tabla se imprime siempre (también desde el móvil) y la
 * lista apilada es solo para pantallas estrechas.
 */
export function HojaNotasPeriodo({ estudiantes }: { estudiantes: readonly EstudianteDelPeriodo[] }) {
  const t = useTranslations("historialNotas");

  return (
    <div className="space-y-4">
      {estudiantes.map((e) => (
        <section key={e.id} className="space-y-2 rounded-card border border-linea bg-card p-4 break-inside-avoid print:rounded-none print:border-0 print:border-b print:p-0 print:pb-3">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/estudiantes/expedientes/${e.id}?seccion=historial`} aria-label={t("periods.openRecord", { name: e.nombre })} className="min-w-0 hover:underline">
              <PersonaConFoto nombre={e.nombre} url={e.foto} secundario={e.universidad ?? undefined} claseNombre="font-semibold" />
            </Link>
            {e.indice !== null && (
              <span className="text-label font-semibold tabular-nums">
                {t("columns.index")}: {textoIndice(e.indice)}
              </span>
            )}
          </header>

          <table className="hidden w-full text-sm md:table print:table">
            <thead>
              <tr className="border-b border-linea text-left text-xs text-tinta-3">
                <th className="py-1.5 font-medium">{t("columns.subject")}</th>
                <th className="w-36 py-1.5 font-medium">{t("columns.program")}</th>
                <th className="w-16 py-1.5 text-right font-medium">{t("columns.credits")}</th>
                <th className="w-16 py-1.5 text-right font-medium">{t("columns.grade")}</th>
                <th className="w-14 py-1.5 text-center font-medium">{t("columns.letter")}</th>
                <th className="w-28 py-1.5 font-medium">{t("columns.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              <Paginado>{e.materias.map((m) => (
                <tr key={`${m.origen}-${m.id}`}>
                  <td className="py-1.5 pr-2">
                    {m.nombre}
                    {m.codigo && <span className="ml-2 font-mono text-xs text-tinta-3">{m.codigo}</span>}
                  </td>
                  <td className="py-1.5 text-tinta-2">{t(`origin.${m.origen}`)}</td>
                  <td className="py-1.5 text-right tabular-nums">{m.creditos ?? "—"}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{m.nota === null ? "—" : m.nota.toFixed(1)}</td>
                  <td className="py-1.5 text-center">{m.letra ?? "—"}</td>
                  <td className="py-1.5"><StatusBadge status={m.estado} /></td>
                </tr>
              ))}</Paginado>
            </tbody>
          </table>

          <ul className="divide-y divide-linea md:hidden print:hidden">
            <Paginado como="item">{e.materias.map((m) => (
              <li key={`${m.origen}-${m.id}`} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0 space-y-1">
                  <p className="break-words">{m.nombre}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-tinta-2">{t(`origin.${m.origen}`)}</span>
                    <StatusBadge status={m.estado} />
                  </div>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">
                  {m.nota === null ? (m.letra ?? "—") : m.nota.toFixed(1)}
                </p>
              </li>
            ))}</Paginado>
          </ul>
        </section>
      ))}
    </div>
  );
}
