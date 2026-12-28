"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarCheck, CalendarDays, Compass, Loader2, Pencil, Plus, Save, Search, UserCheck } from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { SeccionDesplegable } from "@/components/expedientes/detalle/seccion-desplegable";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dato, FilaDatos } from "@/components/ui/dato";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fechaCorta } from "@/lib/fechas";
import { ALERTA_RIESGO } from "@/lib/paleta";
import type { Historial360 } from "@/server/estudiantes/historial-360";
import { registrar360Expediente, type EstadoRegistro360 } from "@/server/global360/acciones";

import { Paginado } from "@/components/app/paginado";
export type CatalogoRapido360 = {
  periodos: { id: string; nombre: string }[];
  materias: { id: string; nombre: string; codigo: string | null }[];
};

const ESTADOS_360 = ["cursando", "prematriculada", "aprobada", "reprobada", "retirada"] as const;

/**
 * Primer desplegable de la pestaña académica: Global Effect 360.
 * Incluye filtros en vivo (período, estado y búsqueda), acceso rápido para
 * inscribir o calificar una materia 360 en modal y las tareas vinculadas.
 */
export function SeccionGlobal360({
  estudianteId,
  datos,
  catalogo,
  puedeEditar,
  abiertoInicial = false,
  tareasSlot,
}: {
  estudianteId: string;
  datos: Historial360;
  catalogo: CatalogoRapido360 | null;
  puedeEditar: boolean;
  abiertoInicial?: boolean;
  tareasSlot?: React.ReactNode;
}) {
  const router = useRouter();
  const t360 = useTranslations("historial360");
  const ta = useTranslations("records.v2.academic");
  const tRec = useTranslations("records");
  const idioma = useLocale() === "en" ? "en" : "es";

  const [filtroPeriodo, setFiltroPeriodo] = useState("todos");
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [buscar, setBuscar] = useState("");
  const [modalAbierto, setModalAbierto] = useState(false);

  const [materiaSel, setMateriaSel] = useState(catalogo?.materias[0]?.id ?? "");
  const [periodoSel, setPeriodoSel] = useState(catalogo?.periodos[0]?.id ?? "");
  const [rondaSel, setRondaSel] = useState<1 | 2>(1);
  const [estadoSel, setEstadoSel] = useState<string>("cursando");
  const [notaSel, setNotaSel] = useState("");
  // Cambiar una nota ya cerrada pide el motivo; si es su propio docente, el servidor no lo exige pero tampoco estorba.
  const cerrada = datos.periodos.find((p) => p.id === periodoSel)?.materias.some((m) => m.materia === catalogo?.materias.find((x) => x.id === materiaSel)?.nombre && (m.estado === "aprobada" || m.estado === "reprobada")) ?? false;

  const [resultado, enviar, enviando] = useActionState<EstadoRegistro360, FormData>(async (prev, fd) => {
    const r = await registrar360Expediente(prev, fd);

    if (r.estado === "ok") {
      setModalAbierto(false);
      router.refresh();
    }

    return r;
  }, { estado: "inicial" });

  const totalMaterias = useMemo(
    () => datos.periodos.reduce((acc, p) => acc + p.materias.length, 0),
    [datos.periodos],
  );

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();

    return datos.periodos
      .filter((p) => filtroPeriodo === "todos" || p.id === filtroPeriodo)
      .map((p) => ({
        ...p,
        materias: p.materias.filter((m) => {
          if (filtroEstado !== "todos" && m.estado !== filtroEstado) return false;
          if (q && !m.materia.toLowerCase().includes(q)) return false;

          return true;
        }),
      }))
      .filter((p) => p.materias.length > 0);
  }, [datos.periodos, filtroPeriodo, filtroEstado, buscar]);

  const abrirNuevo = () => {
    setMateriaSel(catalogo?.materias[0]?.id ?? "");
    setPeriodoSel(catalogo?.periodos[0]?.id ?? "");
    setRondaSel(1);
    setEstadoSel("cursando");
    setNotaSel("");
    setModalAbierto(true);
  };

  const abrirEditarMateria = (periodoId: string, nombreMateria: string, estado: string, nota: number | null) => {
    const matchMat = catalogo?.materias.find((m) => m.nombre.toLowerCase() === nombreMateria.toLowerCase());

    setPeriodoSel(periodoId);
    if (matchMat) setMateriaSel(matchMat.id);
    setEstadoSel(estado);
    setNotaSel(nota === null ? "" : String(nota));
    setModalAbierto(true);
  };

  const mostrarCampoNota = estadoSel !== "retirada" && estadoSel !== "prematriculada";

  return (
    <>
      <SeccionDesplegable
        titulo={ta("g360.title")}
        icono={Compass}
        abiertoInicial={abiertoInicial}
        resumen={
          <>
            <Badge variant="marca">
              {t360("average")} {datos.promedio !== null ? datos.promedio.toFixed(1) : "—"}
            </Badge>
            <Badge variant="neutra">{ta("g360.count", { count: totalMaterias })}</Badge>
          </>
        }
        acciones={
          puedeEditar && catalogo && catalogo.materias.length > 0 && catalogo.periodos.length > 0 ? (
            <Button type="button" size="sm" onClick={abrirNuevo} className="gap-1.5">
              <Plus className="size-4" aria-hidden />
              {ta("g360.quickAdd")}
            </Button>
          ) : null
        }
      >
        {datos.periodos.length === 0 ? (
          <p className="text-sm text-tinta-2">{tRec("v2.empty360")}</p>
        ) : (
          <>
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
              <select aria-label={ta("g360.period")} value={filtroPeriodo} onChange={(e) => setFiltroPeriodo(e.target.value)} className={CLASE_SELECT}>
                <option value="todos">{ta("allPeriods")}</option>
                {datos.periodos.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
              <select aria-label={ta("g360.status")} value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} className={CLASE_SELECT}>
                <option value="todos">{ta("allStatuses")}</option>
                {ESTADOS_360.map((s) => (
                  <option key={s} value={s}>{t360(`status.${s}`)}</option>
                ))}
              </select>
            </div>

            {visibles.length === 0 ? (
              <p className="texto-meta">{ta("emptyFiltered")}</p>
            ) : (
              <div className="space-y-4">
                {visibles.map((periodo) => (
                  <div key={periodo.id} className="space-y-2">
                    <h3 className="texto-meta font-medium">{periodo.nombre}</h3>
                    <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
                      <Paginado como="item">{periodo.materias.map((m) => (
                        <li key={m.id} className="space-y-2 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 truncate font-semibold">{m.materia}</p>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={m.estado} />
                              {puedeEditar && catalogo && catalogo.materias.length > 0 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 gap-1 px-2 text-xs text-marca-700"
                                  onClick={() => abrirEditarMateria(periodo.id, m.materia, m.estado, m.nota)}
                                >
                                  <Pencil className="size-4" aria-hidden />
                                  {ta("g360.quickEdit")}
                                </Button>
                              )}
                            </div>
                          </div>

                          <FilaDatos>
                            {m.nota !== null && (
                              <Dato icono={CalendarCheck}>
                                {t360("grade")}: <b>{m.nota.toFixed(1)}</b>
                              </Dato>
                            )}
                            <Dato icono={CalendarDays}>
                              {m.marcadas === 0
                                ? t360("noAttendance")
                                : t360("attendance", { presentes: m.presentes, total: m.marcadas })}
                            </Dato>
                            {m.decidida_por && m.decidida_en && (
                              <Dato icono={UserCheck}>
                                {t360("decidedBy", { nombre: m.decidida_por, fecha: fechaCorta(m.decidida_en, idioma) })}
                              </Dato>
                            )}
                          </FilaDatos>
                        </li>
                      ))}</Paginado>
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tareasSlot}
      </SeccionDesplegable>

      {puedeEditar && catalogo && (
        <Dialog open={modalAbierto} onOpenChange={setModalAbierto}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{ta("g360.modalTitle")}</DialogTitle>
              <DialogDescription>{ta("g360.modalDesc")}</DialogDescription>
            </DialogHeader>

            <form action={enviar} className="space-y-4">
              <input type="hidden" name="estudiante" value={estudianteId} />

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="g360-periodo">{ta("g360.period")}</Label>
                  <select id="g360-periodo" name="periodo" value={periodoSel} onChange={(e) => setPeriodoSel(e.target.value)} className={CLASE_SELECT}>
                    {catalogo.periodos.map((p) => (
                      <option key={p.id} value={p.id}>{p.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="g360-ronda">{ta("g360.round")}</Label>
                  <select id="g360-ronda" name="ronda" value={rondaSel} onChange={(e) => setRondaSel(Number(e.target.value) as 1 | 2)} className={CLASE_SELECT}>
                    <option value={1}>{ta("g360.roundOption", { n: 1 })}</option>
                    <option value={2}>{ta("g360.roundOption", { n: 2 })}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="g360-materia">{ta("g360.subject")}</Label>
                <select id="g360-materia" name="materia" value={materiaSel} onChange={(e) => setMateriaSel(e.target.value)} className={CLASE_SELECT}>
                  {catalogo.materias.map((m) => (
                    <option key={m.id} value={m.id}>{m.codigo ? `${m.codigo} · ${m.nombre}` : m.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="g360-estado">{ta("g360.status")}</Label>
                  <select
                    id="g360-estado"
                    name="estado"
                    value={estadoSel}
                    onChange={(e) => {
                      const val = e.target.value;

                      setEstadoSel(val);
                      if (val === "retirada" || val === "prematriculada") setNotaSel("");
                    }}
                    className={CLASE_SELECT}
                  >
                    {ESTADOS_360.map((s) => (
                      <option key={s} value={s}>{t360(`status.${s}`)}</option>
                    ))}
                  </select>
                </div>
                {mostrarCampoNota && (
                  <div className="space-y-1.5">
                    <Label htmlFor="g360-nota">{ta("g360.grade")}</Label>
                    <Input
                      id="g360-nota"
                      name="nota"
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={notaSel}
                      onChange={(e) => setNotaSel(e.target.value)}
                      placeholder="0 - 100"
                    />
                  </div>
                )}
              </div>

              {(cerrada || resultado.estado === "motivo_requerido") && (
                <div className="space-y-1.5">
                  <Label htmlFor="g360-motivo">{ta("g360.reason")}</Label>
                  <Textarea id="g360-motivo" name="motivo" rows={2} maxLength={500} required />
                  <p className="text-meta">{ta("g360.reasonHint")}</p>
                </div>
              )}

              {resultado.estado !== "inicial" && resultado.estado !== "ok" && (
                <p role="alert" className={ALERTA_RIESGO.contenedor}>
                  <AlertCircle className={ALERTA_RIESGO.icono} />
                  <span className={ALERTA_RIESGO.texto}>{ta(`g360.errors.${resultado.estado}`)}</span>
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setModalAbierto(false)}>
                  {ta("g360.cancel")}
                </Button>
                <Button type="submit" disabled={enviando}>
                  {enviando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  {ta("g360.save")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
