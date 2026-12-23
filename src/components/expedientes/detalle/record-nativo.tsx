"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Trash2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { quitarResultado, type EstadoCalificaciones } from "@/server/universidades/calificaciones";
import type { RecordNativo } from "@/server/universidades/consultas";

import { Paginado } from "@/components/app/paginado";
import { textoIndice } from "@/lib/indice-academico";
/**
 * El récord de notas por cuatrimestre, con el índice de cada uno. Puede usar
 * sus propios filtros o recibir filtros compartidos desde `SeccionUniversidad`.
 */
export function RecordPorCuatrimestre({
  record,
  umbral,
  puedeEditar,
  filtroPeriodo,
  filtroEstado,
  filtroTexto = "",
  ocultarFiltros = false,
}: {
  record: RecordNativo;
  umbral: number;
  puedeEditar: boolean;
  filtroPeriodo?: string;
  filtroEstado?: string;
  filtroTexto?: string;
  ocultarFiltros?: boolean;
}) {
  const t = useTranslations("catalog");
  const [periodoLocal, setPeriodoLocal] = useState("todos");
  const [soloProblemasLocal, setSoloProblemasLocal] = useState(false);

  const periodoActivo = filtroPeriodo ?? periodoLocal;
  const textoNorm = filtroTexto.trim().toLowerCase();

  const visibles = useMemo(
    () =>
      record.periodos
        .filter((p) => periodoActivo === "todos" || p.periodo === periodoActivo)
        .map((p) => ({
          ...p,
          intentos: p.intentos.filter((i) => {
            if (ocultarFiltros && filtroEstado && filtroEstado !== "todos") {
              if (filtroEstado === "problemas") {
                if (!(i.estado === "reprobada" || i.estado === "retirada" || i.enLimite)) return false;
              } else if (i.estado !== filtroEstado) {
                return false;
              }
            } else if (!ocultarFiltros && soloProblemasLocal) {
              if (!(i.estado === "reprobada" || i.estado === "retirada" || i.enLimite)) return false;
            }

            if (textoNorm && !`${i.codigo} ${i.nombre}`.toLowerCase().includes(textoNorm)) return false;

            return true;
          }),
        }))
        .filter((p) => p.intentos.length > 0),
    [record, periodoActivo, ocultarFiltros, filtroEstado, soloProblemasLocal, textoNorm],
  );

  return (
    <div className="space-y-5">
      {!ocultarFiltros && (
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-48 space-y-1.5">
            <Label htmlFor="rec-periodo">{t("record.period")}</Label>
            <select id="rec-periodo" value={periodoLocal} onChange={(e) => setPeriodoLocal(e.target.value)} className={CLASE_SELECT}>
              <option value="todos">{t("record.allPeriods")}</option>
              {record.periodos.map((p) => <option key={p.periodo} value={p.periodo}>{p.periodo}</option>)}
            </select>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={soloProblemasLocal} onChange={(e) => setSoloProblemasLocal(e.target.checked)} className="size-4" />
            {t("record.onlyProblems")}
          </label>
        </div>
      )}

      {visibles.length === 0 ? (
        <p className="texto-meta">{t("record.nothing")}</p>
      ) : (
        visibles.map((p) => (
          <section key={p.periodo} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{p.periodo}</h3>
              <Badge variant={p.indice !== null && p.indice < umbral ? "solida" : "marca"}>
                {t("record.periodIndex")} {p.indice !== null ? textoIndice(p.indice) : "—"}
              </Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-linea text-left text-xs text-tinta-3">
                    <th className="py-2 font-medium">{t("progress.code")}</th>
                    <th className="py-2 font-medium">{t("progress.subject")}</th>
                    <th className="w-14 py-2 text-right font-medium">{t("progress.creditsShort")}</th>
                    <th className="w-16 py-2 text-center font-medium">{t("record.grade")}</th>
                    <th className="w-48 py-2 text-right font-medium">{t("progress.state")}</th>
                    {puedeEditar && <th className="w-12 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  <Paginado>{p.intentos.map((i) => (
                    <tr key={i.id}>
                      <td className="py-2 pr-2 font-medium">{i.codigo}</td>
                      <td className="py-2 pr-2 break-words">
                        {i.nombre}
                        {i.detalle && <span className="texto-meta block">{i.detalle}</span>}
                      </td>
                      <td className="py-2 text-right tabular-nums">{i.creditos}</td>
                      <td className="py-2 text-center font-semibold">
                        {i.letra}
                        {i.nota !== null && <span className="texto-meta block font-normal">{i.nota}</span>}
                      </td>
                      <td className="py-2 text-right">
                        <span className="inline-flex flex-wrap justify-end gap-1">
                          <StatusBadge status={i.estado} />
                          {i.enLimite && <Badge variant="neutra">{t("record.atLimit")}</Badge>}
                          {!i.vigente && <Badge variant="neutra">{t("record.previousAttempt")}</Badge>}
                        </span>
                      </td>
                      {puedeEditar && (
                        <td className="py-2 text-right">
                          {i.fuente !== "gradua" && <BotonQuitarResultado id={i.id} />}
                        </td>
                      )}
                    </tr>
                  ))}</Paginado>
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </div>
  );
}

function BotonQuitarResultado({ id }: { id: string }) {
  const router = useRouter();
  const t = useTranslations("catalog");
  const [estado, enviar, enviando] = useActionState<EstadoCalificaciones, FormData>(async (prev, datos) => {
    const r = await quitarResultado(prev, datos);

    if (r.estado === "ok") router.refresh();

    return r;
  }, { estado: "inicial" });

  return (
    <form action={enviar} className="inline-flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm" cargando={enviando} aria-label={t("record.remove")}>
        {enviando ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
      </Button>
      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <span title={t("record.removeError")} className="text-status-danger-fg">
          <AlertCircle className="size-4" />
        </span>
      )}
    </form>
  );
}
