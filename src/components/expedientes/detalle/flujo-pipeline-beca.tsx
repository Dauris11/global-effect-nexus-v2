"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Filter,
  GraduationCap,
  Loader2,
  ShieldCheck,
  XCircle,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fechaCorta } from "@/lib/fechas";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { cn } from "@/lib/utils";
import {
  activarDesdeAcademiaAction,
  validarPostuladoAdminAction,
  type EstadoPipelineAdmin,
} from "@/server/expedientes/acciones";
import type { ExpedienteCompleto } from "@/server/expedientes/consultas";
import { filtrarCandidatoHabitudesAction } from "@/server/habitudes/reclutamiento-acciones";
import type { ArbolCatalogo } from "@/server/universidades/consultas";

export type AcademiaOpcion = {
  id: string;
  nombre: string;
  tipo: string;
  estado: string;
};

/**
 * Barra guiada del embudo de ingreso en `/estudiantes/expedientes/[id]` cuando el estudiante
 * todavía está en reclutamiento (`reclutado`, `postulado` o `academia_liderazgo`):
 *  1. Reclutamiento (Habitudes)
 *  2. Primer filtro (Administración; hasta dic 2026 lo hacía el Director de Habitudes)
 *  3. Validación administrativa → Academia de Liderazgo
 *  4. Pase de Academia → Becado activo con universidad y carrera
 */
export function FlujoPipelineBeca({
  expediente,
  puedeEditar,
  arbol,
  academias,
  hoyRD,
}: {
  expediente: Pick<
    ExpedienteCompleto,
    | "id"
    | "nombre"
    | "estado"
    | "universidad_id"
    | "carrera_id"
    | "pensum_id"
    | "matricula"
    | "grupo"
    | "reclutado_por_nombre"
    | "filtro_habitudes_por_nombre"
    | "filtro_habitudes_en"
    | "validado_admin_por_nombre"
    | "validado_admin_en"
    | "academia_id"
    | "academia_nombre"
    | "centro_educativo"
    | "liceo_nombre"
  >;
  puedeEditar: boolean;
  arbol: ArbolCatalogo | null;
  academias: AcademiaOpcion[];
  hoyRD: string;
}) {
  const router = useRouter();
  const t = useTranslations("records.pipeline");
  const idioma = useLocale() === "en" ? "en" : "es";

  const [modalValidar, setModalValidar] = useState(false);
  const [filtrando, iniciarFiltro] = useTransition();
  const [errorFiltro, setErrorFiltro] = useState<string | null>(null);

  // Primer filtro: reclutado → postulado. Es la misma acción de la ficha de Habitudes, para que
  // Administración no tenga que salir del expediente (no tiene `expedientes.postular`).
  const aprobarFiltro = () =>
    iniciarFiltro(async () => {
      const fd = new FormData();

      fd.set("estudiante_id", expediente.id);
      fd.set("decision", "aprobar");
      const r = await filtrarCandidatoHabitudesAction({ estado: "inicial" }, fd);

      if (r.estado === "ok") {
        setErrorFiltro(null);
        router.refresh();
      } else {
        setErrorFiltro(r.estado === "no_encontrado" || r.estado === "invalido" ? r.estado : "error");
      }
    });
  const [modalActivar, setModalActivar] = useState(false);
  const [modalRechazar, setModalRechazar] = useState<"validar" | "academia" | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");

  // Cascada universidad → carrera → pénsum para pasar a becado activo.
  const defaultUni = useMemo(() => {
    if (expediente.universidad_id && arbol?.universidades.some((u) => u.id === expediente.universidad_id)) {
      return expediente.universidad_id;
    }

    return arbol?.universidades.find((u) => u.siglas === "UCATECI")?.id ?? arbol?.universidades[0]?.id ?? "";
  }, [expediente.universidad_id, arbol]);

  const [uniSel, setUniSel] = useState(defaultUni);
  const carrerasDisponibles = useMemo(
    () => (arbol?.carreras ?? []).filter((c) => c.universidad_id === uniSel),
    [arbol, uniSel],
  );
  const [carreraSel, setCarreraSel] = useState(expediente.carrera_id ?? "");
  const carreraActiva = carrerasDisponibles.some((c) => c.id === carreraSel) ? carreraSel : (carrerasDisponibles[0]?.id ?? "");

  const pensumsDisponibles = useMemo(
    () => (arbol?.pensums ?? []).filter((p) => p.carrera_id === carreraActiva),
    [arbol, carreraActiva],
  );
  const [pensumSel, setPensumSel] = useState(expediente.pensum_id ?? "");
  const pensumActivo = pensumsDisponibles.some((p) => p.id === pensumSel)
    ? pensumSel
    : (pensumsDisponibles.find((p) => p.vigente)?.id ?? pensumsDisponibles[0]?.id ?? "");

  const [resValidar, enviarValidar, enviandoValidar] = useActionState<EstadoPipelineAdmin, FormData>(async (prev, fd) => {
    const r = await validarPostuladoAdminAction(prev, fd);

    if (r.estado === "ok") {
      setModalValidar(false);
      setModalRechazar(null);
      setMotivoRechazo("");
      router.refresh();
    }

    return r;
  }, { estado: "inicial" });

  const [resActivar, enviarActivar, enviandoActivar] = useActionState<EstadoPipelineAdmin, FormData>(async (prev, fd) => {
    const r = await activarDesdeAcademiaAction(prev, fd);

    if (r.estado === "ok") {
      setModalActivar(false);
      setModalRechazar(null);
      setMotivoRechazo("");
      router.refresh();
    }

    return r;
  }, { estado: "inicial" });

  if (!["reclutado", "postulado", "academia_liderazgo"].includes(expediente.estado)) return null;

  const pasoActual =
    expediente.estado === "reclutado" ? 1 : expediente.estado === "postulado" ? 2 : 3;

  const pasos = [
    {
      num: 1,
      titulo: t("step1"),
      subtitulo: expediente.reclutado_por_nombre
        ? t("recruitedBy", { name: expediente.reclutado_por_nombre })
        : expediente.liceo_nombre ?? expediente.centro_educativo ?? t("step1Sub"),
      completado: pasoActual > 1 || Boolean(expediente.reclutado_por_nombre),
      activo: pasoActual === 1,
    },
    {
      num: 2,
      titulo: t("step2"),
      subtitulo:
        expediente.filtro_habitudes_por_nombre && expediente.filtro_habitudes_en
          ? t("filteredBy", {
              name: expediente.filtro_habitudes_por_nombre,
              date: fechaCorta(expediente.filtro_habitudes_en, idioma),
            })
          : pasoActual >= 2
            ? t("step2Sub")
            : t("pending"),
      completado: pasoActual >= 2 && (pasoActual > 2 || expediente.estado === "postulado"),
      activo: pasoActual === 1 || pasoActual === 2,
    },
    {
      num: 3,
      titulo: t("step3"),
      subtitulo: expediente.academia_nombre
        ? t("academyCohort", { name: expediente.academia_nombre })
        : expediente.validado_admin_por_nombre && expediente.validado_admin_en
          ? t("validatedBy", {
              name: expediente.validado_admin_por_nombre,
              date: fechaCorta(expediente.validado_admin_en, idioma),
            })
          : t("step3Sub"),
      completado: pasoActual > 3,
      activo: pasoActual === 3,
    },
    {
      num: 4,
      titulo: t("step4"),
      subtitulo: t("step4Sub"),
      completado: false,
      activo: false,
    },
  ];

  const academiaLiderazgoDefault =
    expediente.academia_id ?? academias.find((a) => a.tipo === "liderazgo")?.id ?? academias[0]?.id ?? "";

  return (
    <>
      <section className="space-y-4 rounded-card border border-marca-500/30 bg-marca-50/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-marca-700" aria-hidden />
            <h2 className="texto-titulo-tarjeta">{t("title")}</h2>
          </div>

          {puedeEditar && (expediente.estado === "postulado" || expediente.estado === "reclutado") && (
            <div className="flex flex-wrap gap-2">
              {expediente.estado === "reclutado" ? (
                <Button type="button" size="sm" onClick={aprobarFiltro} disabled={filtrando} className="gap-1.5">
                  {filtrando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Filter className="size-4" aria-hidden />}
                  {t("filterApproveBtn")}
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={() => setModalValidar(true)} className="gap-1.5">
                  <ArrowRight className="size-4" aria-hidden />
                  {t("adminValidateBtn")}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setMotivoRechazo("");
                  setModalRechazar("validar");
                }}
                className="gap-1.5"
              >
                <XCircle className="size-4" aria-hidden />
                {t("adminRejectBtn")}
              </Button>
            </div>
          )}

          {puedeEditar && expediente.estado === "academia_liderazgo" && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => setModalActivar(true)} className="gap-1.5">
                <GraduationCap className="size-4" aria-hidden />
                {t("activateBtn")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setMotivoRechazo("");
                  setModalRechazar("academia");
                }}
                className="gap-1.5"
              >
                <XCircle className="size-4" aria-hidden />
                {t("failAcademyBtn")}
              </Button>
            </div>
          )}
        </div>

        {errorFiltro && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{t(`errors.${errorFiltro}`)}</span>
          </p>
        )}

        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {pasos.map((p) => (
            <li
              key={p.num}
              className={cn(
                "rounded-control border p-3 transition-colors",
                p.activo
                  ? "border-marca-600 bg-card shadow-xs"
                  : p.completado
                    ? "border-linea bg-card/80"
                    : "border-linea/70 bg-background/60 opacity-75",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{p.titulo}</span>
                {p.completado ? (
                  <CheckCircle2 className="size-4 shrink-0 text-status-success-fg" aria-hidden />
                ) : p.activo ? (
                  <Badge variant="marca" className="text-xs">{p.num}/4</Badge>
                ) : (
                  <Circle className="size-3.5 shrink-0 text-tinta-3" aria-hidden />
                )}
              </div>
              <p className="texto-meta mt-1 line-clamp-2">{p.subtitulo}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Modal Etapa 2 → 3: Administración valida postulado → Academia de Liderazgo */}
      {puedeEditar && (
        <Dialog open={modalValidar} onOpenChange={setModalValidar}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("adminValidateTitle")}</DialogTitle>
              <DialogDescription>{t("adminValidateDesc")}</DialogDescription>
            </DialogHeader>

            <form action={enviarValidar} className="space-y-4">
              <input type="hidden" name="estudiante" value={expediente.id} />
              <input type="hidden" name="decision" value="validar" />

              <div className="space-y-1.5">
                <Label htmlFor="val-acad">{t("academySelect")}</Label>
                <select id="val-acad" name="academia_id" defaultValue={academiaLiderazgoDefault} className={CLASE_SELECT}>
                  <option value="">{t("noAcademy")}</option>
                  {academias.map((a) => (
                    <option key={a.id} value={a.id}>{a.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="val-fecha">{t("dateLabel")}</Label>
                <Input id="val-fecha" name="fecha" type="date" defaultValue={hoyRD} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="val-motivo">{t("notesLabel")}</Label>
                <Textarea id="val-motivo" name="motivo" rows={2} maxLength={500} />
              </div>

              {resValidar.estado !== "inicial" && resValidar.estado !== "ok" && (
                <p role="alert" className={ALERTA_RIESGO.contenedor}>
                  <AlertCircle className={ALERTA_RIESGO.icono} />
                  <span className={ALERTA_RIESGO.texto}>{t(`errors.${resValidar.estado}`)}</span>
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setModalValidar(false)}>
                  {t("cancel")}
                </Button>
                <Button type="submit" disabled={enviandoValidar}>
                  {enviandoValidar && <Loader2 className="size-4 animate-spin" />}
                  {t("confirmValidate")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Modal Etapa 3 → 4: Pasa Academia → Becado activo + Universidad y Carrera */}
      {puedeEditar && arbol && (
        <Dialog open={modalActivar} onOpenChange={setModalActivar}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("activateTitle")}</DialogTitle>
              <DialogDescription>{t("activateDesc")}</DialogDescription>
            </DialogHeader>

            <form action={enviarActivar} className="space-y-4">
              <input type="hidden" name="estudiante" value={expediente.id} />
              <input type="hidden" name="decision" value="aprobar" />

              <div className="space-y-1.5">
                <Label htmlFor="act-uni">{t("university")}</Label>
                <select
                  id="act-uni"
                  name="universidad_id"
                  required
                  value={uniSel}
                  onChange={(e) => setUniSel(e.target.value)}
                  className={CLASE_SELECT}
                >
                  <option value="">{t("selectUniversity")}</option>
                  {arbol.universidades.map((u) => (
                    <option key={u.id} value={u.id}>{u.siglas}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-car">{t("career")}</Label>
                <select
                  id="act-car"
                  name="carrera_id"
                  required
                  value={carreraActiva}
                  onChange={(e) => setCarreraSel(e.target.value)}
                  className={CLASE_SELECT}
                >
                  <option value="">{t("selectCareer")}</option>
                  {carrerasDisponibles.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
                {uniSel && carrerasDisponibles.length === 0 && (
                  <p className="texto-meta text-status-warning-fg">{t("noCareers")}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-pen">{t("pensum")}</Label>
                <select
                  id="act-pen"
                  name="pensum_id"
                  required
                  value={pensumActivo}
                  onChange={(e) => setPensumSel(e.target.value)}
                  className={CLASE_SELECT}
                >
                  <option value="">{t("selectPensum")}</option>
                  {pensumsDisponibles.map((p) => (
                    <option key={p.id} value={p.id}>{p.version}</option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="act-mat">{t("matricula")}</Label>
                  <Input
                    id="act-mat"
                    name="matricula"
                    required
                    defaultValue={expediente.matricula ?? ""}
                    maxLength={40}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="act-fecha">{t("entryDate")}</Label>
                  <Input id="act-fecha" name="fecha_ingreso" type="date" defaultValue={hoyRD} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="act-grupo">{t("group")}</Label>
                  <Input
                    id="act-grupo"
                    name="grupo"
                    type="number"
                    min={1}
                    max={999}
                    defaultValue={expediente.grupo ?? ""}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="act-mot">{t("notesLabel")}</Label>
                  <Input id="act-mot" name="motivo" maxLength={500} />
                </div>
              </div>

              {resActivar.estado !== "inicial" && resActivar.estado !== "ok" && (
                <p role="alert" className={ALERTA_RIESGO.contenedor}>
                  <AlertCircle className={ALERTA_RIESGO.icono} />
                  <span className={ALERTA_RIESGO.texto}>{t(`errors.${resActivar.estado}`)}</span>
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setModalActivar(false)}>
                  {t("cancel")}
                </Button>
                <Button type="submit" disabled={enviandoActivar || !carreraActiva || !pensumActivo}>
                  {enviandoActivar && <Loader2 className="size-4 animate-spin" />}
                  {t("confirmActivate")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Modal de rechazo / retiro en etapa de validación o academia */}
      {puedeEditar && (
        <Dialog open={modalRechazar !== null} onOpenChange={(o) => !o && setModalRechazar(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t("rejectTitle")}</DialogTitle>
              <DialogDescription>{t("rejectDesc")}</DialogDescription>
            </DialogHeader>

            <form
              action={modalRechazar === "academia" ? enviarActivar : enviarValidar}
              className="space-y-4"
            >
              <input type="hidden" name="estudiante" value={expediente.id} />
              <input type="hidden" name="decision" value="rechazar" />

              <div className="space-y-1.5">
                <Label htmlFor="pip-rej">{t("notesLabel")}</Label>
                <Textarea
                  id="pip-rej"
                  name="motivo"
                  required
                  rows={3}
                  maxLength={500}
                  value={motivoRechazo}
                  onChange={(e) => setMotivoRechazo(e.target.value)}
                />
              </div>

              {modalRechazar === "validar" && resValidar.estado !== "inicial" && resValidar.estado !== "ok" && (
                <p role="alert" className={ALERTA_RIESGO.contenedor}>
                  <AlertCircle className={ALERTA_RIESGO.icono} />
                  <span className={ALERTA_RIESGO.texto}>{t(`errors.${resValidar.estado}`)}</span>
                </p>
              )}
              {modalRechazar === "academia" && resActivar.estado !== "inicial" && resActivar.estado !== "ok" && (
                <p role="alert" className={ALERTA_RIESGO.contenedor}>
                  <AlertCircle className={ALERTA_RIESGO.icono} />
                  <span className={ALERTA_RIESGO.texto}>{t(`errors.${resActivar.estado}`)}</span>
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setModalRechazar(null)}>
                  {t("cancel")}
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={enviandoValidar || enviandoActivar || !motivoRechazo.trim()}
                >
                  {(enviandoValidar || enviandoActivar) && <Loader2 className="size-4 animate-spin" />}
                  {t("confirmReject")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
