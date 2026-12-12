import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { Check, Clock, Minus, X } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { NOTA_APROBADA } from "@/lib/notas";
import { cn } from "@/lib/utils";
import type { DetalleMateriaPeriodo, FilaMateriaPeriodo, MarcaReporte } from "@/server/reportes/materias";

const TH = "text-label px-3 py-2.5 text-left font-semibold text-tinta-2 whitespace-nowrap";
const TD = "px-3 py-2.5 text-sm text-tinta whitespace-nowrap";

const porcentaje = (v: number | null) => (v === null ? "—" : `${v}%`);
const nota = (v: number | null) => (v === null ? "—" : Number.isInteger(v) ? String(v) : v.toFixed(1));

/**
 * Cada materia en cada período: en ≥ md una tabla, en el móvil una tarjeta por fila (docs/09-sistema-visual.md §6).
 * Toda la fila lleva al detalle (lista de estudiantes y asistencia por día).
 */
export async function TablaMateriasPeriodo({ filas }: { filas: readonly FilaMateriaPeriodo[] }) {
  const t = await getTranslations("reports.materias");
  const enlace = (f: FilaMateriaPeriodo) => ({
    pathname: `/reportes/materias/${f.origen}/${f.materiaId}`,
    query: { periodo: f.periodoId },
  });

  return (
    <>
      <div className="hidden overflow-x-auto rounded-card border border-linea bg-card md:block">
        <table className="w-full">
          <thead className="border-b border-linea">
            <tr>
              <th className={TH}>{t("col.materia")}</th>
              <th className={TH}>{t("col.periodo")}</th>
              <th className={TH}>{t("col.docente")}</th>
              <th className={cn(TH, "text-right")}>{t("col.inscritos")}</th>
              <th className={cn(TH, "text-right")}>{t("col.promedio")}</th>
              <th className={cn(TH, "text-right")}>{t("col.aprobados")}</th>
              <th className={cn(TH, "text-right")}>{t("col.sesiones")}</th>
              <th className={cn(TH, "text-right")}>{t("col.asistencia")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {filas.map((f) => (
              <tr key={`${f.origen}-${f.materiaId}-${f.periodoId}`} className="hover:bg-muted/50">
                <td className={TD}>
                  <Link href={enlace(f)} className="font-medium text-marca-600 hover:underline">
                    {f.materia}
                  </Link>
                  <span className="text-meta ml-2">{t(`origen.${f.origen}`)}</span>
                </td>
                <td className={TD}>{f.periodo}</td>
                <td className={cn(TD, "text-tinta-2")}>{f.docente ?? "—"}</td>
                <td className={cn(TD, "text-right tabular-nums")}>
                  {f.inscritos}
                  {f.retirados > 0 && <span className="text-meta ml-1">{t("retirados", { n: f.retirados })}</span>}
                </td>
                <td className={cn(TD, "text-right tabular-nums")}>{nota(f.promedio)}</td>
                <td className={cn(TD, "text-right tabular-nums")}>{f.conNota ? `${f.aprobados}/${f.conNota}` : "—"}</td>
                <td className={cn(TD, "text-right tabular-nums")}>{f.sesiones}</td>
                <td className={cn(TD, "text-right tabular-nums")}>{porcentaje(f.asistencia)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {filas.map((f) => (
          <li key={`${f.origen}-${f.materiaId}-${f.periodoId}`}>
            <Link href={enlace(f)} className="block rounded-card border border-linea bg-card p-4 shadow-card">
              <p className="font-semibold text-tinta">{f.materia}</p>
              <p className="text-meta mt-0.5">
                {f.periodo} · {t(`origen.${f.origen}`)}
                {f.docente ? ` · ${f.docente}` : ""}
              </p>
              <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                {[
                  [t("col.inscritos"), String(f.inscritos)],
                  [t("col.promedio"), nota(f.promedio)],
                  [t("col.sesiones"), String(f.sesiones)],
                  [t("col.asistencia"), porcentaje(f.asistencia)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-meta">{k}</dt>
                    <dd className="font-semibold tabular-nums text-tinta">{v}</dd>
                  </div>
                ))}
              </dl>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

const MARCA: Record<Exclude<MarcaReporte, null>, { icono: typeof Check; clase: string }> = {
  presente: { icono: Check, clase: "text-status-success" },
  tarde: { icono: Clock, clase: "text-status-warning" },
  ausente: { icono: X, clase: "text-status-danger" },
};

/**
 * La lista de una materia en un período: nota, resumen de asistencia y una columna por día de clase. La marca de
 * cada día lleva icono además del color (presente ✓, tarde reloj, ausente ✗, sin marcar —), para leerse en grises.
 */
export async function TablaAsistenciaMateria({ detalle, idioma }: { detalle: DetalleMateriaPeriodo; idioma: string }) {
  const t = await getTranslations("reports.materias");
  const dia = new Intl.DateTimeFormat(idioma, { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <div className="overflow-x-auto rounded-card border border-linea bg-card">
      <table className="w-full">
        <thead className="border-b border-linea">
          <tr>
            <th className={cn(TH, "sticky left-0 bg-card")}>{t("col.estudiante")}</th>
            <th className={TH}>{t("col.estado")}</th>
            <th className={cn(TH, "text-right")}>{t("col.nota")}</th>
            <th className={cn(TH, "text-right")}>{t("col.asistencia")}</th>
            <th className={cn(TH, "text-right")}>{t("col.ausencias")}</th>
            {detalle.sesiones.map((s) => (
              <th key={s.id} className={cn(TH, "text-center")}>
                {dia.format(new Date(`${s.fecha}T00:00:00Z`))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-linea">
          {detalle.estudiantes.map((e) => (
            <tr key={e.inscripcionId} className={cn(e.estado === "retirada" && "text-tinta-3")}>
              <td className={cn(TD, "sticky left-0 bg-card font-medium")}>{e.nombre}</td>
              <td className={TD}>
                <StatusBadge status={e.estado} />
              </td>
              <td className={cn(TD, "text-right tabular-nums", e.nota !== null && e.nota < NOTA_APROBADA && "font-semibold")}>
                {nota(e.nota)}
              </td>
              <td className={cn(TD, "text-right tabular-nums")}>{porcentaje(e.asistencia)}</td>
              <td className={cn(TD, "text-right tabular-nums")}>
                {e.ausencias}
                {e.tardes > 0 && <span className="text-meta ml-1">{t("tardes", { n: e.tardes })}</span>}
              </td>
              {e.marcas.map((m, i) => {
                const visual = m ? MARCA[m] : null;
                const Icono = visual?.icono ?? Minus;

                return (
                  <td key={detalle.sesiones[i].id} className={cn(TD, "text-center")}>
                    <Icono className={cn("mx-auto size-4", visual?.clase ?? "text-tinta-3")} aria-label={t(`marca.${m ?? "sin"}`)} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
