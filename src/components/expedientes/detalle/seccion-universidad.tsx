"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, CheckCircle2, ChevronRight, ClipboardPen, FileUp, Pencil, Search, XCircle } from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { GraduaVivaCliente } from "@/components/expedientes/detalle/gradua-viva-cliente";
import { RecordPorCuatrimestre } from "@/components/expedientes/detalle/record-nativo";
import { RegistrarCalificaciones } from "@/components/expedientes/detalle/registrar-calificaciones";
import { SeccionDesplegable } from "@/components/expedientes/detalle/seccion-desplegable";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { LogoUniversidad } from "@/components/universidades/logo-universidad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";
import { fechaCorta, fechaLarga } from "@/lib/fechas";
import { rondasDelRegimen } from "@/lib/gradua";
import type { CambioDePlan } from "@/server/expedientes/seguimiento";
import type { CatalogoDelEstudiante, RecordNativo } from "@/server/universidades/consultas";
import { textoIndice } from "@/lib/indice-academico";

/**
 * Tercer desplegable de la pestaña académica: Materias de la Universidad.
 * Agrupa vínculo universitario, avance del pénsum, récord por cuatrimestre,
 * documentos académicos y botón rápido «Agregar calificaciones» en modal donde
 * siempre reaparecen las materias retiradas y reprobadas para volver a cursarlas.
 */
export function SeccionUniversidad({
  estudianteId,
  nombreUniversidadTexto,
  dondeEstudia,
  graduado,
  graduadoEl,
  creditosInscripcionesAprobados,
  catalogo,
  record,
  indice,
  umbral,
  indiceMaximo,
  cambios,
  puedeEditar,
  puedeAdministrar,
  abiertoInicial = false,
  calificarInicial = false,
  periodoSugerido,
  archivosSlot,
  legacyRecordSlot,
}: {
  estudianteId: string;
  nombreUniversidadTexto: string | null;
  dondeEstudia: string | null;
  graduado: boolean;
  graduadoEl: string | null;
  creditosInscripcionesAprobados: number;
  catalogo: CatalogoDelEstudiante;
  record: RecordNativo | null;
  indice: number | null;
  umbral: number;
  indiceMaximo: number | null;
  cambios: CambioDePlan[];
  puedeEditar: boolean;
  puedeAdministrar: boolean;
  abiertoInicial?: boolean;
  /** Llega desde «Registrar calificaciones del período»: el panel se abre solo. */
  calificarInicial?: boolean;
  /** Cuatrimestre de hoy en RD, calculado en el servidor. */
  periodoSugerido: { anio: number; ronda: number };
  archivosSlot: React.ReactNode;
  legacyRecordSlot?: React.ReactNode;
}) {
  const t = useTranslations("records");
  const tc = useTranslations("catalog");
  const ta = useTranslations("records.v2.academic");
  const idioma = useLocale() === "en" ? "en" : "es";

  const [abierto, setAbierto] = useState(abiertoInicial);
  const th = useTranslations("historialNotas");
  const [modalCalif, setModalCalif] = useState(calificarInicial);
  const router = useRouter();
  const ruta = usePathname();

  // El botón de arriba de la pestaña lleva a `?seccion=calificar`. Si la pestaña ya estaba
  // montada, `useState` no vuelve a leer la prop: el pedido se atiende al cambiar la prop
  // (durante el render, como pide React) y la URL vuelve a `?seccion=academic` para que
  // el siguiente clic cambie la URL y abra otra vez.
  const [pedidoAtendido, setPedidoAtendido] = useState(calificarInicial);

  if (calificarInicial !== pedidoAtendido) {
    setPedidoAtendido(calificarInicial);
    if (calificarInicial) {
      setAbierto(true);
      setModalCalif(true);
    }
  }

  useEffect(() => {
    if (calificarInicial) router.replace(`${ruta}?seccion=academic`, { scroll: false });
    // Solo debe reaccionar a la llegada de la petición, no a cada cambio de ruta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calificarInicial]);
  const [codigoCalif, setCodigoCalif] = useState("");
  const [modalArchivos, setModalArchivos] = useState(false);

  const [vista, setVista] = useState<"pensum" | "record">(catalogo.pensum ? "pensum" : "record");
  const [filtroPeriodo, setFiltroPeriodo] = useState("todos");
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [buscar, setBuscar] = useState("");

  const indiceActual = catalogo.indice?.indice ?? indice;
  const pendientesCount = useMemo(
    () => catalogo.materias.filter((m) => m.estado !== "aprobada").length,
    [catalogo.materias],
  );
  const periodosDisponibles = useMemo(() => {
    const set = new Set<string>();

    for (const p of record?.periodos ?? []) set.add(p.periodo);
    for (const m of catalogo.materias) {
      if (m.periodo) set.add(m.periodo);
    }

    return [...set];
  }, [record, catalogo.materias]);

  const letrasOrdenadas = useMemo(() => {
    const orden = ["A", "B", "C", "D", "F", "FI"];

    return Object.entries(catalogo.reglas?.puntosPorLetra ?? {})
      .map(([letra, puntos]) => ({ letra, puntos }))
      .sort((a, b) => {
        const ia = orden.indexOf(a.letra.toUpperCase());
        const ib = orden.indexOf(b.letra.toUpperCase());

        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || b.puntos - a.puntos;
      });
  }, [catalogo.reglas]);

  const abrirCalificar = (codigo = "") => {
    setCodigoCalif(codigo);
    setModalCalif(true);
  };

  const condicionEstado = indiceActual === null ? null : indiceActual < umbral ? "prueba_academica" : "activo";

  return (
    <>
      <SeccionDesplegable
        titulo={ta("university.title")}
        icono={BookOpen}
        abierto={abierto}
        onCambioAbierto={setAbierto}
        resumen={
          <>
            <Badge variant="neutra">
              {catalogo.universidad?.siglas ?? (nombreUniversidadTexto || ta("university.noUniversity"))}
            </Badge>
            <Badge variant="marca">
              {t("v2.record.cumulative")}: {indiceActual !== null ? textoIndice(indiceActual) : "—"}
              {indiceMaximo ? ` / ${textoIndice(indiceMaximo)}` : ""}
            </Badge>
            {condicionEstado && (
              <StatusBadge
                status={condicionEstado}
                label={condicionEstado === "prueba_academica" ? ta("university.probationCondition", { min: textoIndice(umbral) }) : ta("university.normalCondition")}
              />
            )}
            {catalogo.pensum && pendientesCount > 0 && (
              <Badge variant="neutra">{ta("university.retakeCount", { count: pendientesCount })}</Badge>
            )}
          </>
        }
        acciones={
          puedeEditar ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => abrirCalificar("")} className="gap-1.5">
                <ClipboardPen className="size-4" aria-hidden />
                {th("expediente.register")}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setModalArchivos(true)} className="gap-1.5">
                <FileUp className="size-4" aria-hidden />
                {ta("university.quickFiles")}
              </Button>
            </div>
          ) : null
        }
      >
        {/* Cabecera institucional: universidad, carrera, pénsum y cambios de plan */}
        <div className="space-y-4 rounded-control border border-linea bg-muted/20 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {catalogo.universidad && (
                <LogoUniversidad siglas={catalogo.universidad.siglas} url={catalogo.universidad.logo} className="size-11" />
              )}
              <div>
                <p className="font-semibold">
                  {catalogo.universidad?.nombre ?? (nombreUniversidadTexto || ta("university.noUniversity"))}
                </p>
                <p className="texto-meta">
                  {[
                    catalogo.carrera?.nombre,
                    catalogo.pensum ? tc("pensum.versionLabel", { version: catalogo.pensum.version }) : null,
                    catalogo.matricula ? `${tc("link.matricula")}: ${catalogo.matricula}` : null,
                    dondeEstudia,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm font-medium text-marca-700">
              <StatusBadge
                status={graduado ? "graduado" : "en_curso"}
                label={graduado ? t("v2.graduation.graduated") : t("v2.graduation.notYet")}
              />
              {puedeEditar && (
                <Link href={`/estudiantes/expedientes/${estudianteId}?editar=1`} className="inline-flex items-center gap-1 hover:underline">
                  <Pencil className="size-4" aria-hidden />
                  {tc("link.edit")}
                </Link>
              )}
              {puedeAdministrar && (
                <Link href="/academico/universidades" className="hover:underline">
                  {tc("link.manage")}
                </Link>
              )}
            </div>
          </div>

          {!catalogo.universidad && nombreUniversidadTexto && (
            <p className="rounded-control bg-marca-50 px-3 py-2 text-sm text-marca-700">
              {tc("link.unlinked", { text: nombreUniversidadTexto })}
            </p>
          )}

          {graduado && (
            <p className="texto-meta flex items-center gap-1.5">
              <CheckCircle2 className="size-4 text-marca-700" aria-hidden />
              {t("v2.graduation.date")}: {graduadoEl ? fechaLarga(graduadoEl, idioma) : t("v2.graduation.noDate")}
            </p>
          )}

          {!graduado && creditosInscripcionesAprobados > 0 && !catalogo.pensum && (
            <p className="texto-meta flex items-center gap-1.5">
              <XCircle className="size-4 text-tinta-3" aria-hidden />
              {t("v2.curriculum.approvedCredits")}: {creditosInscripcionesAprobados}
            </p>
          )}

          {cambios.length > 0 && (
            <ol className="space-y-1.5 border-t border-linea pt-3">
              {cambios.map((c, i) => (
                <li key={`${c.cuando}-${i}`} className="text-xs">
                  <span className="texto-meta mr-2">{fechaCorta(c.cuando, idioma)}</span>
                  <span className="text-tinta-2">{c.de}</span>
                  <ChevronRight className="mx-1.5 inline size-4" aria-hidden />
                  <span className="font-medium">{c.a}</span>
                  {c.por && <span className="texto-meta"> · {c.por}</span>}
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Filtros en vivo y cambio de vista (Pénsum vs Récord por cuatrimestre) */}
        {(catalogo.pensum || record) && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-control border border-linea bg-muted p-1">
                {catalogo.pensum && (
                  <button
                    type="button"
                    onClick={() => setVista("pensum")}
                    className={`rounded-control px-3 py-1.5 text-sm font-medium transition-colors ${
                      vista === "pensum" ? "bg-card text-tinta-1 shadow-xs" : "text-tinta-3 hover:text-tinta-1"
                    }`}
                  >
                    {ta("university.viewAllPlan", { count: catalogo.materias.length })}
                  </button>
                )}
                {record && (
                  <button
                    type="button"
                    onClick={() => setVista("record")}
                    className={`rounded-control px-3 py-1.5 text-sm font-medium transition-colors ${
                      vista === "record" ? "bg-card text-tinta-1 shadow-xs" : "text-tinta-3 hover:text-tinta-1"
                    }`}
                  >
                    {ta("university.viewByTerm", { count: record.total })}
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-3" />
                <Input
                  value={buscar}
                  onChange={(e) => setBuscar(e.target.value)}
                  placeholder={ta("searchSubject")}
                  aria-label={ta("searchSubject")}
                  className="pl-9"
                />
              </div>
              <select
                aria-label={ta("university.periodFilterLabel")}
                value={filtroPeriodo}
                onChange={(e) => setFiltroPeriodo(e.target.value)}
                className={CLASE_SELECT}
              >
                <option value="todos">{ta("allPeriods")}</option>
                {periodosDisponibles.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                aria-label={ta("university.stateFilterLabel")}
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                className={CLASE_SELECT}
              >
                <option value="todos">{ta("allStatuses")}</option>
                <option value="aprobada">{tc("progress.aprobada")}</option>
                <option value="reprobada">{tc("progress.reprobada")}</option>
                <option value="retirada">{tc("progress.retirada")}</option>
                <option value="cursando">{tc("progress.cursando")}</option>
                <option value="pendiente">{tc("progress.pendiente")}</option>
                <option value="problemas">{ta("university.onlyProblems")}</option>
              </select>
            </div>
          </div>
        )}

        {vista === "pensum" && catalogo.pensum ? (
          <GraduaVivaCliente
            catalogo={catalogo}
            filtroPeriodo={filtroPeriodo}
            filtroEstado={filtroEstado}
            filtroTexto={buscar}
            puedeEditar={puedeEditar}
            alCalificar={abrirCalificar}
          />
        ) : record ? (
          <RecordPorCuatrimestre
            record={record}
            umbral={umbral}
            puedeEditar={puedeEditar}
            filtroPeriodo={filtroPeriodo}
            filtroEstado={filtroEstado}
            filtroTexto={buscar}
            ocultarFiltros
          />
        ) : legacyRecordSlot ? (
          legacyRecordSlot
        ) : (
          <p className="rounded-control bg-marca-50 px-4 py-3 text-sm text-marca-700">
            {t("v2.curriculum.pending")}
          </p>
        )}
      </SeccionDesplegable>

      {puedeEditar && (
        <>
          {/* Panel lateral (docs/ux-rules.md §6): la lista del pénsum es larga y el expediente sigue a la vista. */}
          <Sheet open={modalCalif} onOpenChange={setModalCalif}>
            <SheetContent centrado>
              <header className="border-b border-linea px-6 pt-6 pr-16 pb-4">
                <SheetTitle className="text-section">{th("expediente.register")}</SheetTitle>
                <SheetDescription className="text-meta mt-1">{tc("grades.step2")}</SheetDescription>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <RegistrarCalificaciones
                periodoSugerido={periodoSugerido}
                rondas={rondasDelRegimen(catalogo.universidad?.regimen)}
                periodosConocidos={record?.periodos.map((p) => p.periodo) ?? []}
                key={codigoCalif || "todas"}
                estudianteId={estudianteId}
                materias={catalogo.materias.map((m) => ({
                  codigo: m.codigo,
                  nombre: m.nombre,
                  creditos: m.creditos,
                  periodoSugerido: m.periodo_sugerido,
                  estado: m.estado,
                  letra: m.letra,
                  periodo: m.periodo,
                  retiros: m.retiros,
                }))}
                letras={letrasOrdenadas}
                sobreCien={catalogo.reglas?.sobreCien}
                letraMinima={catalogo.reglas?.letraMinima ?? "C"}
                tienePensum={Boolean(catalogo.pensum && catalogo.reglas)}
                codigoInicial={codigoCalif}
                alTerminar={() => setModalCalif(false)}
              />
              </div>
            </SheetContent>
          </Sheet>

          <Dialog open={modalArchivos} onOpenChange={setModalArchivos}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>{tc("files.gradTitle")}</DialogTitle>
                <DialogDescription>{ta("university.filesTitle")}</DialogDescription>
              </DialogHeader>
              {archivosSlot}
            </DialogContent>
          </Dialog>
        </>
      )}
    </>
  );
}
