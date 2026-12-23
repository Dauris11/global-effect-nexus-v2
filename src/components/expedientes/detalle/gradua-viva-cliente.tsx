"use client";

import { PlusCircle } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { textoDePuntos } from "@/lib/indice-academico";
import type { CatalogoDelEstudiante } from "@/server/universidades/consultas";

import { Paginado } from "@/components/app/paginado";
import { textoIndice } from "@/lib/indice-academico";
/**
 * Avance del pénsum universitario con filtrado en vivo en el cliente y botón
 * rápido por materia (pendiente, retirada o reprobada) para volver a cursarla
 * o registrarle calificación al instante.
 */
export function GraduaVivaCliente({
  catalogo,
  filtroPeriodo,
  filtroEstado,
  filtroTexto,
  puedeEditar,
  alCalificar,
}: {
  catalogo: CatalogoDelEstudiante;
  filtroPeriodo: string;
  filtroEstado: string;
  filtroTexto: string;
  puedeEditar: boolean;
  alCalificar: (codigo: string) => void;
}) {
  const t = useTranslations("catalog");
  const ta = useTranslations("records.v2.academic.university");
  const { materias, creditosAprobados: ap, creditosTotales: tot, indice, reglas, gradua } = catalogo;
  const pct = tot > 0 ? Math.round((ap / tot) * 100) : 0;
  const q = filtroTexto.trim().toLowerCase();

  if (materias.length === 0) {
    return <p className="rounded-control bg-marca-50 px-4 py-3 text-sm text-marca-700">{t("progress.emptyPensum")}</p>;
  }

  const filtradas = materias.filter((m) => {
    if (filtroPeriodo !== "todos" && m.periodo !== filtroPeriodo) return false;
    if (filtroEstado !== "todos") {
      if (filtroEstado === "problemas") {
        const enLimite = m.estado === "aprobada" && Boolean(reglas && m.letra?.toUpperCase() === reglas.letraMinima.toUpperCase());

        if (!(m.estado === "reprobada" || m.estado === "retirada" || enLimite)) return false;
      } else if (m.estado !== filtroEstado) {
        return false;
      }
    }
    if (q && !`${m.codigo} ${m.nombre} ${m.detalle ?? ""}`.toLowerCase().includes(q)) return false;

    return true;
  });

  const periodos = [...new Set(filtradas.map((m) => m.periodo_sugerido ?? 0))].sort((a, b) => a - b);
  const coincide = gradua?.indiceReportado != null && indice?.indice != null && gradua.indiceReportado === indice.indice;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 rounded-control border border-linea bg-muted/30 p-4 sm:grid-cols-2">
        <div>
          <p className="text-sm font-medium">{t("progress.credits", { approved: ap, total: tot, percent: pct })}</p>
          <Progress value={pct} aria-label={t("progress.credits", { approved: ap, total: tot, percent: pct })} className="mt-2" />
        </div>
        <div className="sm:text-right">
          <p className="text-2xl leading-none font-bold tabular-nums">{indice?.indice != null ? textoIndice(indice.indice) : "—"}</p>
          <p className="texto-meta mt-1">{t("progress.generalIndex")}</p>
        </div>
      </div>

      {reglas && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={reglas.confirmadas ? "marca" : "neutra"}>{reglas.confirmadas ? t("rules.confirmedBadge") : t("rules.pendingBadge")}</Badge>
          <span className="texto-meta">
            {t("rules.summary", {
              points: textoDePuntos(reglas.puntosPorLetra),
              min: reglas.letraMinima,
              withdrawn: reglas.retiradaCuentaEnDivisor ? t("rules.withdrawnYes") : t("rules.withdrawnNo"),
              rounding: reglas.redondeo === "truncar" ? t("rules.truncate", { n: reglas.decimales }) : t("rules.round", { n: reglas.decimales }),
              decimals: t("rules.decimalsValue", { n: reglas.decimales }),
              repeated: t(`rules.repeatedRule.${reglas.repetidas}`),
            })}
          </span>
        </div>
      )}

      {gradua ? (
        <p className="text-sm">
          {coincide
            ? t("progress.graduaMatches", { date: gradua.subidoEl ?? "", index: gradua.indiceReportado == null ? "" : textoIndice(gradua.indiceReportado) })
            : t("progress.graduaDiffers", { date: gradua.subidoEl ?? "", reported: gradua.indiceReportado == null ? "—" : textoIndice(gradua.indiceReportado), computed: indice?.indice == null ? "—" : textoIndice(indice?.indice) })}
          {gradua.fueraDelPensum.length > 0 && ` ${t("progress.outsidePensum", { codes: gradua.fueraDelPensum.join(", ") })}`}
        </p>
      ) : (
        <p className="texto-meta">{t("progress.noGradua")}</p>
      )}

      {periodos.length === 0 ? (
        <p className="texto-meta">{t("record.nothing")}</p>
      ) : (
        periodos.map((n) => {
          const filas = filtradas.filter((m) => (m.periodo_sugerido ?? 0) === n);
          const cursadas = filas.filter((m) => m.letra);
          const cred = cursadas.reduce((a, m) => a + m.creditos, 0);
          const pts = cursadas.reduce((a, m) => a + (m.puntos ?? 0), 0);

          return (
            <section key={n} className="space-y-2">
              <h3 className="text-sm font-semibold">{n === 0 ? t("progress.noPeriod") : t("progress.period", { n })}</h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-linea text-left text-xs text-tinta-3">
                      <th className="py-2 font-medium">{t("progress.code")}</th>
                      <th className="py-2 font-medium">{t("progress.subject")}</th>
                      <th className="w-14 py-2 text-right font-medium">{t("progress.creditsShort")}</th>
                      <th className="w-16 py-2 text-right font-medium">{t("progress.points")}</th>
                      <th className="w-28 py-2 text-center font-medium">{t("progress.periodGrade")}</th>
                      <th className="w-40 py-2 text-right font-medium">{t("progress.state")}</th>
                      {puedeEditar && <th className="w-36 py-2" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linea">
                    <Paginado>{filas.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-2 font-medium">{m.codigo}</td>
                        <td className="py-2 pr-2 break-words">
                          {m.nombre}
                          {m.detalle && <span className="texto-meta block">{m.detalle}</span>}
                        </td>
                        <td className="py-2 text-right tabular-nums">{m.creditos}</td>
                        <td className="py-2 text-right tabular-nums">{m.puntos ?? "—"}</td>
                        <td className="py-2 text-center">{m.letra ? `${m.periodo ?? ""} ${m.letra}`.trim() : "—"}</td>
                        <td className="py-2 text-right">
                          <StatusBadge status={m.estado} />
                        </td>
                        {puedeEditar && (
                          <td className="py-2 text-right">
                            {m.estado !== "aprobada" && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 px-2 text-xs text-marca-700"
                                onClick={() => alCalificar(m.codigo)}
                              >
                                <PlusCircle className="size-4" aria-hidden />
                                {ta("quickRetake")}
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}</Paginado>
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-linea text-xs text-tinta-3">
                      <td colSpan={2} className="py-2">{t("progress.periodTotal")}</td>
                      <td className="py-2 text-right tabular-nums">{cred}</td>
                      <td className="py-2 text-right tabular-nums">{pts}</td>
                      <td colSpan={puedeEditar ? 3 : 2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
