"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  Eye,
  HeartPulse,
  Home,
  Loader2,
  Pencil,
  Save,
  Search,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BANO, CASA_PROPIA, FAMILIA_FIJA, GENEROS } from "@/lib/expedientes";
import { MUNICIPIOS_LA_VEGA } from "@/lib/la-vega-geografia";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { CLASES_TOKEN, tokenDeEstado } from "@/lib/status-map";
import { cn } from "@/lib/utils";
import {
  filtrarCandidatoHabitudesAction,
  guardarReclutadoHabitudesAction,
  type EstadoReclutamiento,
} from "@/server/habitudes/reclutamiento-acciones";
import type {
  CandidatoReclutamiento,
  DatosReclutamientoHabitudes,
} from "@/server/habitudes/reclutamiento";

const ESTADOS_FILTRO = ["todos", "reclutado", "postulado", "academia_liderazgo", "retirado"] as const;
const PADRE_MADRE_TUTOR = FAMILIA_FIJA.slice(0, 3);

/**
 * Espacio de reclutamiento de Habitudes:
 *  - Profesor reclutador / docente en el liceo: registra y actualiza candidatos en
 *    estado `reclutado` con toda la información recolectada en la visita (vida,
 *    familia, economía, vivienda y liceo).
 *  - Director de Habitudes: revisa la ficha completa y aplica el primer filtro
 *    (`reclutado` → `postulado` o devolución con motivo).
 */
export function PanelReclutamientoHabitudes({
  datos,
  abrirNuevoInicial = false,
  liceoInicialId = "",
}: {
  datos: DatosReclutamientoHabitudes;
  abrirNuevoInicial?: boolean;
  liceoInicialId?: string;
}) {
  const router = useRouter();
  const avisar = useToast();
  const t = useTranslations("habitudes.recruitment");
  const tr = useTranslations("records");
  const te = useTranslations("estados");

  const [estadoFiltro, setEstadoFiltro] = useState<(typeof ESTADOS_FILTRO)[number]>("todos");
  const [buscar, setBuscar] = useState("");
  const [editando, setEditando] = useState<CandidatoReclutamiento | null>(null);
  const [modalForm, setModalForm] = useState(abrirNuevoInicial);
  const [viendo, setViendo] = useState<CandidatoReclutamiento | null>(null);
  const [rechazando, setRechazando] = useState<CandidatoReclutamiento | null>(null);
  const [aprobando, setAprobando] = useState<CandidatoReclutamiento | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");

  const liceoDefault = useMemo(() => {
    if (liceoInicialId && datos.liceos.some((l) => l.id === liceoInicialId)) return liceoInicialId;

    return datos.liceos[0]?.id ?? "";
  }, [liceoInicialId, datos.liceos]);

  const [resForm, enviarForm, enviandoForm] = useActionState<EstadoReclutamiento, FormData>(async (prev, fd) => {
    const r = await guardarReclutadoHabitudesAction(prev, fd);

    if (r.estado === "ok") {
      setModalForm(false);
      setEditando(null);
      avisar({ titulo: t("savedOk") });
      router.refresh();
    }

    return r;
  }, { estado: "inicial" });

  const [resFiltro, enviarFiltro, enviandoFiltro] = useActionState<EstadoReclutamiento, FormData>(async (prev, fd) => {
    const r = await filtrarCandidatoHabitudesAction(prev, fd);

    if (r.estado === "ok") {
      setRechazando(null);
      setAprobando(null);
      setMotivoRechazo("");
      avisar({ titulo: t("filteredOk") });
      router.refresh();
    }

    return r;
  }, { estado: "inicial" });

  const conteos = useMemo(() => {
    const c = { todos: datos.candidatos.length, reclutado: 0, postulado: 0, academia_liderazgo: 0, retirado: 0 };

    for (const item of datos.candidatos) {
      if (item.estado in c) c[item.estado as keyof typeof c]++;
    }

    return c;
  }, [datos.candidatos]);

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();

    return datos.candidatos.filter((c) => {
      if (estadoFiltro !== "todos" && c.estado !== estadoFiltro) return false;
      if (!q) return true;

      return [c.nombre, c.centro_educativo, c.reclutado_por_nombre, c.facilitador_habitudes]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
  }, [datos.candidatos, estadoFiltro, buscar]);

  const confirmarAprobacion = async () => {
    if (!aprobando) return;
    const fd = new FormData();

    fd.set("estudiante_id", aprobando.id);
    fd.set("decision", "aprobar");
    const r = await filtrarCandidatoHabitudesAction({ estado: "inicial" }, fd);

    if (r.estado === "ok") {
      setAprobando(null);
      avisar({ titulo: t("filteredOk") });
      router.refresh();
    } else {
      avisar({ titulo: t(`errors.${r.estado}`) });
    }
  };

  return (
    <div className="space-y-6">
      {/* Barra superior: búsqueda + botón de reclutamiento */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-tinta-3" />
          <Input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="pl-10"
          />
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditando(null);
            setModalForm(true);
          }}
          className="gap-1.5"
        >
          <UserPlus className="size-4" aria-hidden />
          {t("newBtn")}
        </Button>
      </div>

      {/* Chips de estado con colores semánticos oficiales */}
      <div role="group" className="sin-barra flex flex-nowrap gap-2 overflow-x-auto pb-1">
        {ESTADOS_FILTRO.map((k) => {
          const activo = estadoFiltro === k;
          const esEstado = k !== "todos";
          const clasesEstado = esEstado ? CLASES_TOKEN[tokenDeEstado(k)] : null;
          const etiqueta = k === "todos" ? t("all") : te(k);

          return (
            <button
              key={k}
              type="button"
              onClick={() => setEstadoFiltro(k)}
              aria-pressed={activo}
              className={cn(
                "inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-all",
                clasesEstado
                  ? cn(clasesEstado.pastilla, activo ? "font-semibold ring-2 ring-current/35 shadow-xs" : "opacity-85 hover:opacity-100")
                  : activo
                    ? "border-tinta bg-tinta text-background"
                    : "border-linea-fuerte bg-background text-tinta-2 hover:border-tinta hover:text-tinta",
              )}
            >
              {clasesEstado && <span aria-hidden className={cn(activo ? "size-2" : "size-1.5", "rounded-full bg-current", clasesEstado.icono)} />}
              {etiqueta}
              <span className="text-xs font-semibold tabular-nums opacity-75">{conteos[k]}</span>
            </button>
          );
        })}
      </div>

      {/* Lista de candidatos */}
      {visibles.length === 0 ? (
        <div className="rounded-card border border-linea bg-card p-8 text-center">
          <p className="texto-meta">{t("empty")}</p>
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {visibles.map((c) => {
            const puedeEditarFicha =
              c.estado === "reclutado" || (datos.esDirector && c.estado === "postulado");
            const padre = c.familiares.padre?.nombre;
            const madre = c.familiares.madre?.nombre;
            const tutor = c.familiares.tutor?.nombre;
            const resumenFamilia = [padre && `${tr("relation.padre")}: ${padre}`, madre && `${tr("relation.madre")}: ${madre}`, tutor && `${tr("relation.tutor")}: ${tutor}`]
              .filter(Boolean)
              .join(" · ");

            return (
              <li key={c.id} className="flex flex-col justify-between gap-4 rounded-card border border-linea bg-card p-5 shadow-card">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold">{c.nombre}</h3>
                      <p className="texto-meta mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {c.centro_educativo && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="size-3.5" aria-hidden />
                            {c.centro_educativo}
                          </span>
                        )}
                        {c.grado && (
                          <span>· {t("gradeSection", { grade: c.grado, section: c.seccion ?? "A" })}</span>
                        )}
                      </p>
                    </div>

                    <StatusBadge status={c.estado} />
                  </div>

                  <div className="space-y-1.5 text-sm text-tinta-2">
                    {c.historia_de_vida && (
                      <p className="line-clamp-2">
                        <span className="font-medium text-tinta">{t("fields.lifeStory")}: </span>
                        {c.historia_de_vida}
                      </p>
                    )}
                    {(resumenFamilia || c.situacion_familiar) && (
                      <p className="line-clamp-1">
                        <span className="font-medium text-tinta">{t("sections.family")}: </span>
                        {resumenFamilia || c.situacion_familiar}
                      </p>
                    )}
                    {c.situacion_economica && (
                      <p className="line-clamp-2">
                        <span className="font-medium text-tinta">{t("fields.economicSituation")}: </span>
                        {c.situacion_economica}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs text-tinta-3">
                    {(c.reclutado_por_nombre || c.facilitador_habitudes) && (
                      <Badge variant="neutra">{t("recruitedBy", { name: c.reclutado_por_nombre ?? c.facilitador_habitudes ?? "" })}</Badge>
                    )}
                    {c.filtro_habitudes_por_nombre && c.filtro_habitudes_en && (
                      <Badge variant="neutra">{t("filteredBy", { name: c.filtro_habitudes_por_nombre, date: c.filtro_habitudes_en })}</Badge>
                    )}
                    {c.validado_admin_por_nombre && c.validado_admin_en && (
                      <Badge variant="marca">{t("validatedBy", { name: c.validado_admin_por_nombre, date: c.validado_admin_en })}</Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linea pt-3">
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setViendo(c)} className="gap-1.5">
                      <Eye className="size-3.5" aria-hidden />
                      {t("viewBtn")}
                    </Button>
                    {puedeEditarFicha && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditando(c);
                          setModalForm(true);
                        }}
                        className="gap-1.5 text-marca-700"
                      >
                        <Pencil className="size-3.5" aria-hidden />
                        {t("editBtn")}
                      </Button>
                    )}
                  </div>

                  {datos.esDirector && c.estado === "reclutado" && (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={() => setAprobando(c)} disabled={enviandoFiltro} className="gap-1.5">
                        <CheckCircle2 className="size-3.5" aria-hidden />
                        {t("filterPassBtn")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setMotivoRechazo("");
                          setRechazando(c);
                        }}
                        disabled={enviandoFiltro}
                        className="gap-1.5"
                      >
                        <XCircle className="size-3.5" aria-hidden />
                        {t("filterRejectBtn")}
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal: recolectar / editar ficha del reclutado */}
      <Dialog open={modalForm} onOpenChange={setModalForm}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editando ? t("modalEditTitle") : t("modalRecruitTitle")}</DialogTitle>
            <DialogDescription>{t("modalRecruitDesc")}</DialogDescription>
          </DialogHeader>

          <form key={editando?.id ?? `nuevo-${liceoDefault}`} action={enviarForm} className="space-y-6">
            {editando && <input type="hidden" name="id" value={editando.id} />}

            {/* 1. Estudiante y liceo */}
            <fieldset className="space-y-3 rounded-card border border-linea p-4">
              <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-marca-700">
                <Building2 className="size-4" aria-hidden />
                {t("sections.studentSchool")}
              </legend>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="rec-liceo">{t("fields.school")}</Label>
                  <select id="rec-liceo" name="liceo_id" required defaultValue={editando?.liceo_id ?? liceoDefault} className={CLASE_SELECT}>
                    {datos.liceos.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nombre}
                        {l.asignadoAMi ? ` ${t("fields.schoolAssigned")}` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rec-grado">{t("fields.grade")}</Label>
                  <Input id="rec-grado" name="grado" defaultValue={editando?.grado ?? "5to Secundaria"} maxLength={40} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-seccion">{t("fields.section")}</Label>
                  <Input id="rec-seccion" name="seccion" defaultValue={editando?.seccion ?? "A"} maxLength={20} />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="rec-nombre">{t("fields.name")}</Label>
                  <Input id="rec-nombre" name="nombre" required defaultValue={editando?.nombre ?? ""} maxLength={160} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rec-tel">{t("fields.phone")}</Label>
                  <Input id="rec-tel" name="telefono" defaultValue={editando?.telefono ?? ""} maxLength={40} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-ced">{t("fields.cedula")}</Label>
                  <Input id="rec-ced" name="cedula" defaultValue={editando?.cedula ?? ""} maxLength={40} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-email">{t("fields.email")}</Label>
                  <Input id="rec-email" name="email" type="email" defaultValue={editando?.email ?? ""} maxLength={160} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-nac">{t("fields.birthDate")}</Label>
                  <Input id="rec-nac" name="fecha_nacimiento" type="date" defaultValue={editando?.fecha_nacimiento ?? ""} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-gen">{t("fields.gender")}</Label>
                  <select id="rec-gen" name="genero" defaultValue={editando?.genero ?? ""} className={CLASE_SELECT}>
                    <option value="">—</option>
                    {GENEROS.map((g) => (
                      <option key={g} value={g}>{tr(`gender.${g}`)}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-sexo-doc">{t("fields.docSex")}</Label>
                  <Input id="rec-sexo-doc" name="sexo_documento" defaultValue={editando?.sexo_documento ?? ""} maxLength={30} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-lugar-nac">{t("fields.birthPlace")}</Label>
                  <Input id="rec-lugar-nac" name="lugar_nacimiento" defaultValue={editando?.lugar_nacimiento ?? ""} maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-nac-pais">{t("fields.nationality")}</Label>
                  <Input id="rec-nac-pais" name="nacionalidad" defaultValue={editando?.nacionalidad ?? "Dominicana"} maxLength={80} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-rel">{t("fields.religion")}</Label>
                  <Input id="rec-rel" name="religion" defaultValue={editando?.religion ?? ""} maxLength={80} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="rec-prog">{t("fields.programInterest")}</Label>
                  <Input id="rec-prog" name="programa" placeholder={t("fields.programInterestPlaceholder")} defaultValue={editando?.programa ?? ""} maxLength={160} />
                </div>
              </div>
            </fieldset>

            {/* 2. Historia de vida y metas */}
            <fieldset className="space-y-3 rounded-card border border-linea p-4">
              <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-marca-700">
                <BookOpen className="size-4" aria-hidden />
                {t("sections.lifeStory")}
              </legend>

              <div className="space-y-1.5">
                <Label htmlFor="rec-hist">{t("fields.lifeStory")}</Label>
                <Textarea id="rec-hist" name="historia_de_vida" rows={3} maxLength={4000} defaultValue={editando?.historia_de_vida ?? ""} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-obs-hab">{t("fields.habitudesNotes")}</Label>
                <Textarea id="rec-obs-hab" name="breve_historia_habitudes" rows={2} maxLength={2000} defaultValue={editando?.breve_historia_habitudes ?? ""} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-motivo">{t("fields.scholarshipReason")}</Label>
                  <Textarea id="rec-motivo" name="motivo_beca" rows={2} maxLength={1000} defaultValue={editando?.motivo_beca ?? ""} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-metas">{t("fields.academicGoals")}</Label>
                  <Textarea id="rec-metas" name="metas_academicas" rows={2} maxLength={1000} defaultValue={editando?.metas_academicas ?? ""} />
                </div>
              </div>
            </fieldset>

            {/* 3. Familia */}
            <fieldset className="space-y-4 rounded-card border border-linea p-4">
              <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-marca-700">
                <Users className="size-4" aria-hidden />
                {t("sections.family")}
              </legend>

              <div className="space-y-1.5">
                <Label htmlFor="rec-sit-fam">{t("fields.familySituation")}</Label>
                <Textarea id="rec-sit-fam" name="situacion_familiar" rows={2} maxLength={2000} defaultValue={editando?.situacion_familiar ?? ""} />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-vive">{t("fields.livesWith")}</Label>
                  <Input id="rec-vive" name="con_quien_vive" defaultValue={editando?.con_quien_vive ?? ""} maxLength={200} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-por-vive">{t("fields.whyLivesWith")}</Label>
                  <Input id="rec-por-vive" name="por_que_vive_con_esa_persona" defaultValue={editando?.por_que_vive_con_esa_persona ?? ""} maxLength={500} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-hermanos">{t("fields.siblings")}</Label>
                  <Input id="rec-hermanos" name="hermanos_cantidad" type="number" min={0} max={30} defaultValue={editando?.hermanos_cantidad ?? ""} />
                </div>
              </div>

              <div className="space-y-3">
                {PADRE_MADRE_TUTOR.map((p) => {
                  const fam = editando?.familiares[p];

                  return (
                    <div key={p} className="grid gap-2 rounded-control bg-muted/30 p-3 sm:grid-cols-4">
                      <div className="sm:col-span-4">
                        <p className="text-xs font-semibold text-tinta-2">{tr(`relation.${p}`)}</p>
                      </div>
                      <Input name={`${p}_nombre`} placeholder={tr("family.name")} defaultValue={fam?.nombre ?? ""} maxLength={160} />
                      <Input name={`${p}_edad`} type="number" min={0} max={120} placeholder={tr("family.age")} defaultValue={fam?.edad ?? ""} />
                      <Input name={`${p}_telefono`} placeholder={tr("family.phone")} defaultValue={fam?.telefono ?? ""} maxLength={40} />
                      <Input name={`${p}_profesion`} placeholder={tr("family.occupation")} defaultValue={fam?.profesion ?? ""} maxLength={120} />
                    </div>
                  );
                })}

                <details className="rounded-control border border-linea p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-marca-700">
                    {t("fields.moreFamily")}
                  </summary>
                  <div className="mt-3 space-y-3">
                    {FAMILIA_FIJA.slice(3).map((p) => {
                      const fam = editando?.familiares[p];

                      return (
                        <div key={p} className="grid gap-2 rounded-control bg-muted/30 p-3 sm:grid-cols-4">
                          <div className="sm:col-span-4">
                            <p className="text-xs font-semibold text-tinta-2">{tr(`relation.${p}`)}</p>
                          </div>
                          <Input name={`${p}_nombre`} placeholder={tr("family.name")} defaultValue={fam?.nombre ?? ""} maxLength={160} />
                          <Input name={`${p}_edad`} type="number" min={0} max={120} placeholder={tr("family.age")} defaultValue={fam?.edad ?? ""} />
                          <Input name={`${p}_telefono`} placeholder={tr("family.phone")} defaultValue={fam?.telefono ?? ""} maxLength={40} />
                          <Input name={`${p}_profesion`} placeholder={tr("family.occupation")} defaultValue={fam?.profesion ?? ""} maxLength={120} />
                        </div>
                      );
                    })}
                  </div>
                </details>
              </div>
            </fieldset>

            {/* 4. Economía y vivienda */}
            <fieldset className="space-y-3 rounded-card border border-linea p-4">
              <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-marca-700">
                <Wallet className="size-4" aria-hidden />
                {t("sections.economicsHousing")}
              </legend>

              <div className="space-y-1.5">
                <Label htmlFor="rec-econ">{t("fields.economicSituation")}</Label>
                <Textarea id="rec-econ" name="situacion_economica" rows={3} maxLength={2000} defaultValue={editando?.situacion_economica ?? ""} />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-casa">{t("fields.ownHouse")}</Label>
                  <select id="rec-casa" name="casa_propia" defaultValue={editando?.casa_propia ?? ""} className={CLASE_SELECT}>
                    <option value="">—</option>
                    {CASA_PROPIA.map((v) => (
                      <option key={v} value={v}>{tr(`house.${v}`)}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-tipo-casa">{t("fields.houseType")}</Label>
                  <Input id="rec-tipo-casa" name="tipo_casa" defaultValue={editando?.tipo_casa ?? ""} maxLength={100} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-bano">{t("fields.bathroom")}</Label>
                  <select id="rec-bano" name="bano_dentro" defaultValue={editando?.bano_dentro ?? ""} className={CLASE_SELECT}>
                    <option value="">—</option>
                    {BANO.map((v) => (
                      <option key={v} value={v}>{tr(`bathroom.${v}`)}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-hab">{t("fields.rooms")}</Label>
                  <Input id="rec-hab" name="habitaciones" type="number" min={0} max={30} defaultValue={editando?.habitaciones ?? ""} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-camas">{t("fields.beds")}</Label>
                  <Input id="rec-camas" name="camas" type="number" min={0} max={30} defaultValue={editando?.camas ?? ""} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-duermen">{t("fields.bedSharing")}</Label>
                  <Input id="rec-duermen" name="quienes_duermen_cama" defaultValue={editando?.quienes_duermen_cama ?? ""} maxLength={300} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-mun">{t("fields.municipality")}</Label>
                  <select id="rec-mun" name="municipio" defaultValue={editando?.municipio ?? MUNICIPIOS_LA_VEGA[0].nombre} className={CLASE_SELECT}>
                    {MUNICIPIOS_LA_VEGA.map((m) => (
                      <option key={m.nombre} value={m.nombre}>{m.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-sec">{t("fields.sector")}</Label>
                  <Input id="rec-sec" name="sector" defaultValue={editando?.sector ?? ""} maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-com">{t("fields.community")}</Label>
                  <Input id="rec-com" name="comunidad" defaultValue={editando?.comunidad ?? ""} maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-ciu">{t("fields.city")}</Label>
                  <Input id="rec-ciu" name="ciudad_residencia" defaultValue={editando?.ciudad_residencia ?? ""} maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-pais">{t("fields.country")}</Label>
                  <Input id="rec-pais" name="pais_residencia" defaultValue={editando?.pais_residencia ?? "República Dominicana"} maxLength={80} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="rec-dir">{t("fields.address")}</Label>
                  <Input id="rec-dir" name="direccion" defaultValue={editando?.direccion ?? ""} maxLength={300} />
                </div>
              </div>
            </fieldset>

            {/* 5. Salud, contacto de emergencia y notas adicionales */}
            <fieldset className="space-y-3 rounded-card border border-linea p-4">
              <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-marca-700">
                <HeartPulse className="size-4" aria-hidden />
                {t("sections.healthEmergency")}
              </legend>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rec-emg-nom">{t("fields.emergencyContact")}</Label>
                  <Input id="rec-emg-nom" name="contacto_emergencia_nombre" defaultValue={editando?.contacto_emergencia_nombre ?? ""} maxLength={160} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-emg-tel">{t("fields.emergencyPhone")}</Label>
                  <Input id="rec-emg-tel" name="contacto_emergencia_telefono" defaultValue={editando?.contacto_emergencia_telefono ?? ""} maxLength={40} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-enf">{t("fields.conditions")}</Label>
                  <Textarea id="rec-enf" name="enfermedades" rows={2} maxLength={1000} defaultValue={editando?.enfermedades ?? ""} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rec-ale">{t("fields.allergies")}</Label>
                  <Textarea id="rec-ale" name="alergias" rows={2} maxLength={1000} defaultValue={editando?.alergias ?? ""} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="rec-notas-adic">{t("fields.additionalNotes")}</Label>
                  <Textarea id="rec-notas-adic" name="notas_adicionales" rows={2} maxLength={2000} defaultValue={editando?.notas_adicionales ?? ""} />
                </div>
              </div>
            </fieldset>

            {resForm.estado !== "inicial" && resForm.estado !== "ok" && (
              <p role="alert" className={ALERTA_RIESGO.contenedor}>
                <AlertCircle className={ALERTA_RIESGO.icono} />
                <span className={ALERTA_RIESGO.texto}>{t(`errors.${resForm.estado}`)}</span>
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setModalForm(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={enviandoForm}>
                {enviandoForm ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                {t("saveBtn")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: vista completa de ficha para revisión / primer filtro */}
      <Dialog open={viendo !== null} onOpenChange={(o) => !o && setViendo(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {viendo && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>{viendo.nombre}</DialogTitle>
                  <StatusBadge status={viendo.estado} />
                </div>
                <DialogDescription>{t("modalViewDesc")}</DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <section className="space-y-1.5 rounded-control border border-linea p-3.5">
                  <h4 className="flex items-center gap-1.5 font-semibold text-marca-700">
                    <Building2 className="size-4" aria-hidden />
                    {t("sections.studentSchool")}
                  </h4>
                  <p>{viendo.centro_educativo ?? "—"} · {viendo.grado ?? "—"} {viendo.seccion ?? ""}</p>
                  <p className="texto-meta">{[viendo.telefono, viendo.email, viendo.cedula].filter(Boolean).join(" · ") || "—"}</p>
                  {(viendo.nacionalidad || viendo.lugar_nacimiento || viendo.programa) && (
                    <p className="texto-meta">
                      {[viendo.nacionalidad, viendo.lugar_nacimiento, viendo.programa].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </section>

                <section className="space-y-1.5 rounded-control border border-linea p-3.5">
                  <h4 className="flex items-center gap-1.5 font-semibold text-marca-700">
                    <BookOpen className="size-4" aria-hidden />
                    {t("sections.lifeStory")}
                  </h4>
                  <p className="whitespace-pre-wrap">{viendo.historia_de_vida ?? viendo.breve_historia_habitudes ?? "—"}</p>
                  {viendo.motivo_beca && <p className="texto-meta"><b>{t("fields.scholarshipReason")}:</b> {viendo.motivo_beca}</p>}
                  {viendo.metas_academicas && <p className="texto-meta"><b>{t("fields.academicGoals")}:</b> {viendo.metas_academicas}</p>}
                </section>

                <section className="space-y-1.5 rounded-control border border-linea p-3.5">
                  <h4 className="flex items-center gap-1.5 font-semibold text-marca-700">
                    <Users className="size-4" aria-hidden />
                    {t("sections.family")}
                  </h4>
                  <p className="whitespace-pre-wrap">{viendo.situacion_familiar ?? "—"}</p>
                  <ul className="space-y-1">
                    {FAMILIA_FIJA.map((p) => {
                      const fam = viendo.familiares[p];

                      if (!fam?.nombre) return null;

                      return (
                        <li key={p} className="texto-meta">
                          <b>{tr(`relation.${p}`)}:</b> {fam.nombre}
                          {fam.edad != null ? ` (${fam.edad})` : ""}
                          {fam.profesion ? ` · ${fam.profesion}` : ""}
                          {fam.telefono ? ` · ${fam.telefono}` : ""}
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section className="space-y-1.5 rounded-control border border-linea p-3.5">
                  <h4 className="flex items-center gap-1.5 font-semibold text-marca-700">
                    <Home className="size-4" aria-hidden />
                    {t("sections.economicsHousing")}
                  </h4>
                  <p className="whitespace-pre-wrap">{viendo.situacion_economica ?? "—"}</p>
                  <p className="texto-meta">
                    {[viendo.direccion, viendo.comunidad, viendo.sector, viendo.ciudad_residencia, viendo.municipio].filter(Boolean).join(", ") || "—"}
                    {viendo.casa_propia ? ` · ${tr(`house.${viendo.casa_propia}`)}` : ""}
                  </p>
                </section>

                {(viendo.contacto_emergencia_nombre || viendo.enfermedades || viendo.alergias || viendo.notas_adicionales) && (
                  <section className="space-y-1.5 rounded-control border border-linea p-3.5">
                    <h4 className="flex items-center gap-1.5 font-semibold text-marca-700">
                      <HeartPulse className="size-4" aria-hidden />
                      {t("sections.healthEmergency")}
                    </h4>
                    {viendo.contacto_emergencia_nombre && (
                      <p className="texto-meta">
                        <b>{t("fields.emergencyContact")}:</b> {viendo.contacto_emergencia_nombre}
                        {viendo.contacto_emergencia_telefono ? ` (${viendo.contacto_emergencia_telefono})` : ""}
                      </p>
                    )}
                    {viendo.enfermedades && <p className="texto-meta"><b>{t("fields.conditions")}:</b> {viendo.enfermedades}</p>}
                    {viendo.alergias && <p className="texto-meta"><b>{t("fields.allergies")}:</b> {viendo.alergias}</p>}
                    {viendo.notas_adicionales && <p className="whitespace-pre-wrap text-xs text-tinta-2">{viendo.notas_adicionales}</p>}
                  </section>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmación de primer filtro (aprobar → postulado) */}
      <DialogoConfirmacion
        abierto={aprobando !== null}
        alCambiar={(o) => !o && setAprobando(null)}
        titulo={t("confirmApproveTitle")}
        mensaje={aprobando ? t("confirmApproveDesc", { name: aprobando.nombre }) : ""}
        etiquetaConfirmar={t("filterPassBtn")}
        etiquetaCancelar={t("cancel")}
        cargando={enviandoFiltro}
        alConfirmar={confirmarAprobacion}
      />

      {/* Modal de devolución/rechazo en primer filtro */}
      <Dialog open={rechazando !== null} onOpenChange={(o) => !o && setRechazando(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("modalRejectTitle")}</DialogTitle>
            <DialogDescription>{t("modalRejectDesc")}</DialogDescription>
          </DialogHeader>

          <form action={enviarFiltro} className="space-y-4">
            <input type="hidden" name="estudiante_id" value={rechazando?.id ?? ""} />
            <input type="hidden" name="decision" value="rechazar" />

            <div className="space-y-1.5">
              <Label htmlFor="rec-motivo-rej">{t("rejectReasonLabel")}</Label>
              <Textarea
                id="rec-motivo-rej"
                name="motivo"
                required
                rows={3}
                maxLength={500}
                value={motivoRechazo}
                onChange={(e) => setMotivoRechazo(e.target.value)}
                placeholder={t("rejectReasonPlaceholder")}
              />
            </div>

            {resFiltro.estado !== "inicial" && resFiltro.estado !== "ok" && (
              <p role="alert" className={ALERTA_RIESGO.contenedor}>
                <AlertCircle className={ALERTA_RIESGO.icono} />
                <span className={ALERTA_RIESGO.texto}>{t(`errors.${resFiltro.estado}`)}</span>
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRechazando(null)}>
                {t("cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={enviandoFiltro || !motivoRechazo.trim()}>
                {enviandoFiltro && <Loader2 className="size-4 animate-spin" />}
                {t("filterRejectBtn")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
