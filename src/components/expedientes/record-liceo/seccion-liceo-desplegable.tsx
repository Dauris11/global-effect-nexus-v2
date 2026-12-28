"use client";

import { useMemo, useRef, useState } from "react";
import { CheckCircle2, FileImage, GraduationCap, PencilLine, Search, TriangleAlert } from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { SeccionDesplegable } from "@/components/expedientes/detalle/seccion-desplegable";
import { EditorRecordLiceo } from "@/components/expedientes/record-liceo/editor-record-liceo";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fechaCorta } from "@/lib/fechas";
import { anioEscolar, promediosDelRecord } from "@/lib/record-liceo";
import type { RecordLiceoDelEstudiante } from "@/server/record-liceo/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Segundo desplegable de la pestaña académica: Información e índice del Liceo.
 * Muestra el promedio general y anual en cabecera, filtros por grado/rendimiento/materia
 * y botón rápido que abre el editor para subir fotos o capturar calificaciones.
 */
export function SeccionLiceoDesplegable({
  estudianteId,
  datos,
  minimo,
  puedeEditar,
}: {
  estudianteId: string;
  datos: RecordLiceoDelEstudiante;
  minimo: number;
  puedeEditar: boolean;
}) {
  const t = useTranslations("recordLiceo");
  const ta = useTranslations("records.v2.academic");
  const lang = useLocale() === "en" ? "en" : "es";

  const editorRef = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(datos.borrador !== null);
  const [filtroGrado, setFiltroGrado] = useState("todos");
  const [filtroNota, setFiltroNota] = useState<"todas" | "debajo" | "desde">("todas");
  const [buscar, setBuscar] = useState("");

  const resumen = useMemo(() => promediosDelRecord(datos.grados), [datos.grados]);
  const hayConfirmado = datos.confirmadoAt !== null && datos.grados.length > 0;
  const promedioGeneral = datos.promedioGlobal ?? resumen.global;
  const promedioAnual = datos.promedioAnual ?? resumen.anual;

  const gradosFiltrados = useMemo(() => {
    const q = buscar.trim().toLowerCase();

    return datos.grados
      .map((g, idx) => ({
        ...g,
        promedioGrado: resumen.porGrado[idx]?.promedio ?? 0,
        notas: g.notas.filter((n) => {
          if (filtroNota === "debajo" && (n.nota === null || n.nota >= minimo)) return false;
          if (filtroNota === "desde" && (n.nota === null || n.nota < minimo)) return false;
          if (q && !n.materia.toLowerCase().includes(q)) return false;

          return true;
        }),
      }))
      .filter((g) => filtroGrado === "todos" || `${g.grado}-${g.anioInicio}` === filtroGrado)
      .filter((g) => g.notas.length > 0);
  }, [datos.grados, resumen.porGrado, filtroGrado, filtroNota, buscar, minimo]);

  const irAlEditor = () => {
    setAbierto(true);
    setTimeout(() => {
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 50);
  };

  return (
    <SeccionDesplegable
      titulo={ta("liceo.title")}
      icono={GraduationCap}
      abierto={abierto}
      onCambioAbierto={setAbierto}
      resumen={
        <>
          {datos.promedioIngreso !== null && (
            <Badge variant="neutra">
              {t("entry")}: {datos.promedioIngreso.toFixed(2)}
            </Badge>
          )}
          <Badge variant="marca">
            {t(datos.esFinal ? "final" : "general")}: {promedioGeneral !== null && promedioGeneral !== undefined ? promedioGeneral.toFixed(2) : ta("liceo.noIndex")}
          </Badge>
          {promedioAnual !== null && promedioAnual !== undefined && (
            <Badge variant="neutra">
              {t("byYear")}: {promedioAnual.toFixed(2)}
            </Badge>
          )}
        </>
      }
      acciones={
        puedeEditar ? (
          <Button type="button" size="sm" variant={datos.borrador ? "default" : "outline"} onClick={irAlEditor} className="gap-1.5">
            <PencilLine className="size-4" aria-hidden />
            {datos.borrador ? ta("liceo.quickConfirmDraft") : ta("liceo.quickAdd")}
          </Button>
        ) : null
      }
    >
      <p className="texto-meta">{t("intro")}</p>

      {(datos.promedioIngreso !== null || datos.pasoPorAcademia) && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <GraduationCap className="size-4 text-marca-700" aria-hidden />
          <span className="font-medium">{t("entryLong")}:</span>
          <span className="tabular-nums">{datos.promedioIngreso?.toFixed(2) ?? t("entryMissing")}</span>
        </p>
      )}

      {hayConfirmado ? (
        <>
          <div className="flex flex-wrap gap-x-12 gap-y-4 rounded-control border border-linea bg-muted/30 p-4">
            <div>
              <p className="text-3xl leading-none font-bold tabular-nums">{promedioGeneral?.toFixed(2) ?? "—"}</p>
              <p className="texto-meta mt-1.5">{t(datos.esFinal ? "final" : "general")} · {t("notesCount", { count: resumen.totalNotas })}</p>
            </div>
            <div>
              <p className="text-3xl leading-none font-bold tabular-nums">{promedioAnual?.toFixed(2) ?? "—"}</p>
              <p className="texto-meta mt-1.5">{t("byYear")}</p>
            </div>
          </div>

          {datos.promedioGlobal !== null && (
            <p className="flex items-center gap-2 text-sm font-medium">
              {datos.promedioGlobal >= minimo ? <CheckCircle2 className="size-4 text-marca-700" /> : <TriangleAlert className="size-4 text-status-danger-fg" />}
              {datos.promedioGlobal >= minimo ? t("minimum.met", { min: minimo }) : t("minimum.below", { min: minimo })}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-3" />
              <Input
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
                placeholder={ta("searchName")}
                aria-label={ta("searchName")}
                className="pl-9"
              />
            </div>
            <select aria-label={ta("liceo.gradeFilter")} value={filtroGrado} onChange={(e) => setFiltroGrado(e.target.value)} className={CLASE_SELECT}>
              <option value="todos">{ta("liceo.allGrades")}</option>
              {datos.grados.map((g) => (
                <option key={`${g.grado}-${g.anioInicio}`} value={`${g.grado}-${g.anioInicio}`}>
                  {t("grade", { grade: g.grado })} · {anioEscolar(g.anioInicio)}
                </option>
              ))}
            </select>
            <select aria-label={ta("liceo.scoreFilter")} value={filtroNota} onChange={(e) => setFiltroNota(e.target.value as "todas" | "debajo" | "desde")} className={CLASE_SELECT}>
              <option value="todas">{ta("liceo.scoreAll")}</option>
              <option value="debajo">{ta("liceo.scoreBelow", { min: minimo })}</option>
              <option value="desde">{ta("liceo.scorePassing", { min: minimo })}</option>
            </select>
          </div>

          {gradosFiltrados.length === 0 ? (
            <p className="texto-meta">{ta("emptyFiltered")}</p>
          ) : (
            <div className="space-y-2">
              {gradosFiltrados.map((g) => (
                <details key={`${g.grado}-${g.anioInicio}-${g.centro}`} open className="group rounded-card border border-linea">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm font-medium">
                    <span>{t("grade", { grade: g.grado })} · {anioEscolar(g.anioInicio)}</span>
                    <span className="texto-meta font-normal">{g.centro} · {t("gradeAverage", { value: g.promedioGrado.toFixed(2) })}</span>
                  </summary>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-y border-linea text-left text-xs text-tinta-3">
                        <th className="px-3 py-2 font-medium">{t("subject")}</th>
                        <th className="w-20 px-3 py-2 text-right font-medium">{t("score")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-linea">
                      <Paginado>{g.notas.map((n, j) => (
                        <tr key={j}>
                          <td className="px-3 py-2 break-words">{n.materia}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{n.nota}</td>
                        </tr>
                      ))}</Paginado>
                    </tbody>
                  </table>
                </details>
              ))}
            </div>
          )}

          {datos.confirmadoPor && <p className="texto-meta">{t("confirmedBy", { name: datos.confirmadoPor, date: fechaCorta(datos.confirmadoAt, lang) })}</p>}
        </>
      ) : (
        !puedeEditar && <p className="text-sm text-tinta-2">{t("empty")}</p>
      )}

      {datos.fotos.length > 0 && (
        <div className="space-y-2">
          <h3 className="texto-titulo-tarjeta">{t("photosTitle")}</h3>
          <ul className="flex flex-wrap gap-2">
            <Paginado como="item">{datos.fotos.map((f, i) => (
              <li key={f.id}>
                <a href={`/api/archivos-academicos/${f.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-linea px-3 py-1.5 text-sm font-medium text-marca-700 hover:bg-muted">
                  <FileImage className="size-4" />
                  {t("photoLink", { n: i + 1 })}
                  {f.pendiente && <span className="texto-meta font-normal">· {t("photoPending")}</span>}
                </a>
              </li>
            ))}</Paginado>
          </ul>
        </div>
      )}

      {puedeEditar && (
        <div ref={editorRef} className="border-t border-linea pt-4">
          <EditorRecordLiceo estudianteId={estudianteId} confirmados={datos.grados} borrador={datos.borrador} />
        </div>
      )}
      {!hayConfirmado && puedeEditar && !datos.borrador && <p className="texto-meta">{t("empty")}</p>}
    </SeccionDesplegable>
  );
}
