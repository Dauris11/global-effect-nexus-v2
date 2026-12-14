"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  BookOpen,
  Camera,
  Download,
  Eye,
  FileCheck,
  FileText,
  Image as ImageIcon,
  Layers,
  Library,
  Loader2,
  Plus,
  Presentation,
  Search,
  Trash2,
  UploadCloud,
  UserPlus,
  X,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import type { HabitudesRecurso } from "@/lib/habitudes";
import { ALERTA_RIESGO, PILDORA_FILTRO } from "@/lib/paleta";
import { seAbreEnNavegador, tipoDeRecurso, VISUAL_TIPO } from "@/lib/recurso-tipo";
import { CLASES_TOKEN } from "@/lib/status-map";
import { cn } from "@/lib/utils";
import {
  eliminarRecursoHabitudesAction,
  incrementarDescargaRecursoAction,
  limpiarRecursosHabitudesAction,
  subirRecursoHabitudesAction,
} from "@/server/habitudes/acciones";

interface HubRecursosProps {
  recursosIniciales: HabitudesRecurso[];
  usuarioId?: string;
  puedeSubir: boolean;
  puedeSupervisar?: boolean;
  puedeVerAcademias?: boolean;
  puedeRegistrarVisita?: boolean;
  puedePostular?: boolean;
}

function TipoBadge({ recurso }: { recurso: HabitudesRecurso }) {
  const t = useTranslations("habitudes");
  const tipo = tipoDeRecurso(recurso);
  const { token, icono: Icono } = VISUAL_TIPO[tipo];

  return (
    <span
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap",
        CLASES_TOKEN[token].pastilla,
      )}
    >
      <Icono aria-hidden className={cn("size-4", CLASES_TOKEN[token].icono)} />
      {t(`type_${tipo}`)}
    </span>
  );
}

const ICONO_CATEGORIA = {
  todas: Layers,
  diapositiva: Presentation,
  guia_facilitador: BookOpen,
  infografia_didactica: ImageIcon,
  dinamica_taller: FileText,
  evaluacion: FileCheck,
} as const;

export function HubRecursos({
  recursosIniciales,
  usuarioId,
  puedeSubir,
  puedeSupervisar = false,
  puedeVerAcademias = false,
  puedeRegistrarVisita = false,
  puedePostular = false,
  subnav,
}: HubRecursosProps & {
  /** Selector Habitudes · Academias de la pantalla Materiales (va bajo el encabezado). */
  subnav?: React.ReactNode;
}) {
  const t = useTranslations("habitudes");
  const tNav = useTranslations("nav");

  const [descargasExtra, setDescargasExtra] = useState<Record<string, number>>({});
  const [eliminadosIds, setEliminadosIds] = useState<string[]>([]);
  const [limpiezaGlobal, setLimpiezaGlobal] = useState<string | null>(null);
  const recursos = recursosIniciales
    .filter((r) => !eliminadosIds.includes(r.id))
    .filter((r) => !limpiezaGlobal || (limpiezaGlobal !== "todas" && r.categoria !== limpiezaGlobal))
    .map((r) =>
      descargasExtra[r.id]
        ? { ...r, descargas_conteo: r.descargas_conteo + descargasExtra[r.id] }
        : r,
    );
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>("todas");
  const [busqueda, setBusqueda] = useState<string>("");
  const [panelSubirAbierto, setPanelSubirAbierto] = useState<boolean>(false);
  const [vistazoDe, setVistazoDe] = useState<HabitudesRecurso | null>(null);
  const [borrandoRecurso, setBorrandoRecurso] = useState<HabitudesRecurso | null>(null);
  const [modalLimpiarAbierto, setModalLimpiarAbierto] = useState<boolean>(false);
  const [alcanceLimpieza, setAlcanceLimpieza] = useState<string>("todas");
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const puedeBorrarRecurso = (rec: HabitudesRecurso) =>
    puedeSupervisar || (puedeSubir && Boolean(usuarioId && rec.subido_por_id === usuarioId));

  const hayFiltro = Boolean(busqueda.trim() || categoriaFiltro !== "todas");

  const recursosFiltrados = recursos.filter((rec) => {
    const coincideCategoria =
      categoriaFiltro === "todas" || rec.categoria === categoriaFiltro;
    const texto = busqueda.trim().toLowerCase();
    const coincideTexto =
      !texto ||
      rec.titulo.toLowerCase().includes(texto) ||
      (rec.descripcion && rec.descripcion.toLowerCase().includes(texto)) ||
      rec.formato.toLowerCase().includes(texto);
    return coincideCategoria && coincideTexto;
  });

  const manejarDescarga = (recurso: HabitudesRecurso) => {
    setDescargasExtra((prev) => ({ ...prev, [recurso.id]: (prev[recurso.id] ?? 0) + 1 }));
    void incrementarDescargaRecursoAction(recurso.id);
  };

  const abrirSubida = () => {
    setErrorValidacion(null);
    setArchivoSeleccionado(null);
    setPanelSubirAbierto(true);
  };

  const manejarEnvioRecurso = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorValidacion(null);

    if (!archivoSeleccionado) {
      setErrorValidacion(t("errFileRequired"));
      return;
    }

    const formData = new FormData(e.currentTarget);
    const tamanoMb = (archivoSeleccionado.size / (1024 * 1024)).toFixed(2);
    const ext = archivoSeleccionado.name.split(".").pop()?.toLowerCase() ?? "bin";

    formData.set("archivo", archivoSeleccionado);
    formData.set("archivo_nombre", archivoSeleccionado.name);
    formData.set("formato", ext);
    formData.set("tamano_mb", tamanoMb);

    startTransition(async () => {
      const res = await subirRecursoHabitudesAction(formData);
      if (res.ok) {
        setPanelSubirAbierto(false);
        setArchivoSeleccionado(null);
      } else {
        setErrorValidacion(res.mensaje ?? t("resourceUploadError"));
      }
    });
  };

  const confirmarEliminacion = () => {
    if (!borrandoRecurso) return;
    const objetivo = borrandoRecurso;
    setErrorAccion(null);

    startTransition(async () => {
      const res = await eliminarRecursoHabitudesAction(objetivo.id);
      if (res.ok) {
        setEliminadosIds((prev) => [...prev, objetivo.id]);
        if (vistazoDe?.id === objetivo.id) setVistazoDe(null);
        setBorrandoRecurso(null);
      } else {
        setErrorAccion(res.mensaje ?? t("deleteResourceError"));
      }
    });
  };

  const confirmarLimpieza = () => {
    setErrorAccion(null);
    const cat = alcanceLimpieza === "todas" ? undefined : alcanceLimpieza;

    startTransition(async () => {
      const res = await limpiarRecursosHabitudesAction(cat);
      if (res.ok) {
        setLimpiezaGlobal(alcanceLimpieza);
        setVistazoDe(null);
        setModalLimpiarAbierto(false);
      } else {
        setErrorAccion(res.mensaje ?? t("cleanHubError"));
      }
    });
  };

  const categorias = [
    { id: "todas", etiqueta: t("catAll"), conteo: recursos.length },
    {
      id: "diapositiva",
      etiqueta: t("catSlides"),
      conteo: recursos.filter((r) => r.categoria === "diapositiva").length,
    },
    {
      id: "guia_facilitador",
      etiqueta: t("catGuides"),
      conteo: recursos.filter((r) => r.categoria === "guia_facilitador").length,
    },
    {
      id: "dinamica_taller",
      etiqueta: t("catWorkshops"),
      conteo: recursos.filter((r) => r.categoria === "dinamica_taller").length,
    },
    {
      id: "infografia_didactica",
      etiqueta: t("catInfographics"),
      conteo: recursos.filter((r) => r.categoria === "infografia_didactica").length,
    },
    {
      id: "evaluacion",
      etiqueta: t("catEvaluations"),
      conteo: recursos.filter((r) => r.categoria === "evaluacion").length,
    },
  ] as const;

  return (
    <PageContainer className="animate-entrada space-y-6 pb-10">
      <PageHeader
        title={t("tabResources")}
        primaryAction={
          puedeSubir ? (
            <Button type="button" onClick={abrirSubida}>
              <Plus className="size-4" aria-hidden />
              {t("uploadResourceButton")}
            </Button>
          ) : undefined
        }
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {puedeVerAcademias && (
              <>
                <Button asChild variant="secondary" size="sm">
                  <Link href="/proyectos/tablero">
                    <Presentation className="size-4" aria-hidden />
                    {tNav("tab.programs")}
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="sm">
                  <Link href="/habitudes/materiales">
                    <Library className="size-4" aria-hidden />
                    {tNav("tab.materials")}
                  </Link>
                </Button>
              </>
            )}
            {puedeRegistrarVisita && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/habitudes/visitas/registrar">
                  <Camera className="size-4" aria-hidden />
                  {t("tabLogVisitShort")}
                </Link>
              </Button>
            )}
            {puedePostular && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/habitudes/visitas/reclutamiento/nuevo">
                  <UserPlus className="size-4" aria-hidden />
                  {t("recruitment.newBtn")}
                </Link>
              </Button>
            )}
            {/* Lo destructivo no va a la vista en el encabezado: dentro de ⋯, y el diálogo nombra qué se borra. */}
            {puedeSupervisar && recursos.length > 0 && (
              <MenuMasAcciones
                acciones={[
                  {
                    etiqueta: t("cleanHubButton"),
                    icono: <Trash2 aria-hidden />,
                    peligro: true,
                    onClick: () => {
                      setErrorAccion(null);
                      setAlcanceLimpieza(categoriaFiltro !== "todas" ? categoriaFiltro : "todas");
                      setModalLimpiarAbierto(true);
                    },
                  },
                ]}
              />
            )}
          </div>
        }
      />
      {subnav}

      {/* Buscador en vivo y chips de categoría */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="text-tinta-3 pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categorias.map((cat) => {
            const activa = categoriaFiltro === cat.id;
            const IconoCat =
              ICONO_CATEGORIA[cat.id as keyof typeof ICONO_CATEGORIA] ?? Layers;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={activa}
                onClick={() => setCategoriaFiltro(cat.id)}
                className={cn(
                  PILDORA_FILTRO.base,
                  activa ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva,
                )}
              >
                <IconoCat className="size-4" aria-hidden />
                <span>{cat.etiqueta}</span>
                <span className="text-[12px] font-semibold opacity-70 tabular-nums">
                  {cat.conteo}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Rejilla de Recursos Pedagógicos */}
      {recursosFiltrados.length === 0 ? (
        hayFiltro ? (
          <EmptyState
            icon={Presentation}
            title={t("emptyResourcesTitle")}
            description={t("emptyResourcesSubtitle")}
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setBusqueda("");
                  setCategoriaFiltro("todas");
                }}
              >
                <X className="size-4" aria-hidden />
                {t("clearFilters")}
              </Button>
            }
          />
        ) : puedeSubir ? (
          <EmptyState
            icon={Presentation}
            title={t("emptyResourcesTitle")}
            description={t("emptyResourcesSubtitle")}
            action={
              <Button type="button" onClick={abrirSubida}>
                <Plus className="size-4" aria-hidden />
                {t("uploadResourceButton")}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Presentation}
            title={t("emptyResourcesTitle")}
            description={t("emptyResourcesSubtitle")}
            readOnly
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {recursosFiltrados.map((rec) => {
            const Icono =
              ICONO_CATEGORIA[rec.categoria as keyof typeof ICONO_CATEGORIA] ??
              Presentation;
            return (
              <Card
                key={rec.id}
                className="flex flex-col justify-between overflow-hidden border-linea bg-card p-0 transition-colors hover:border-marca-500/40"
              >
                <button
                  type="button"
                  onClick={() => setVistazoDe(rec)}
                  aria-label={t("previewOpen", { title: rec.titulo })}
                  className="group relative block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <PortadaRecurso
                    rec={rec}
                    Icono={Icono}
                    etiquetaCategoria={t(`cat_${rec.categoria}`)}
                  />
                  <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-tinta px-3 py-1.5 text-xs font-semibold text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Eye className="size-4" aria-hidden />
                    {t("previewButton")}
                  </span>
                </button>

                <div className="p-5 pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <TipoBadge recurso={rec} />
                    <div className="flex items-center gap-1.5">
                      <span className="text-meta font-mono uppercase tabular-nums">
                        .{rec.formato} · {rec.tamano_mb} MB
                      </span>
                      {puedeBorrarRecurso(rec) && (
                        <MenuMasAcciones
                          compacto
                          acciones={[
                            {
                              etiqueta: t("deleteResourceButton"),
                              icono: <Trash2 className="size-4" aria-hidden />,
                              peligro: true,
                              onClick: () => {
                                setErrorAccion(null);
                                setBorrandoRecurso(rec);
                              },
                            },
                          ]}
                        />
                      )}
                    </div>
                  </div>

                  <h3 className="mt-3 line-clamp-2 text-sm leading-snug font-semibold text-tinta">
                    {rec.titulo}
                  </h3>

                  {rec.descripcion && (
                    <p className="text-meta mt-1.5 line-clamp-2 text-xs leading-relaxed">
                      {rec.descripcion}
                    </p>
                  )}
                </div>

                <div className="m-5 mt-4 flex items-center justify-between gap-2 border-t border-linea pt-3 text-xs">
                  <span className="text-meta truncate">
                    {rec.subido_por_nombre ?? t("anonymousAuthor")} ·{" "}
                    {t("downloadsCount", { n: rec.descargas_conteo })}
                  </span>

                  <Button asChild variant="secondary" size="sm">
                    <a
                      href={rec.archivo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => manejarDescarga(rec)}
                    >
                      <Download className="size-4" aria-hidden />
                      <span>
                        {seAbreEnNavegador(rec.formato)
                          ? t("openButton")
                          : t("downloadButton")}
                      </span>
                    </a>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <VistazoDialogo
        rec={vistazoDe}
        onCerrar={() => setVistazoDe(null)}
        alDescargar={manejarDescarga}
      />

      {borrandoRecurso && (
        <Dialog
          open
          onOpenChange={(abierto) => {
            if (!abierto && !isPending) setBorrandoRecurso(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {t("deleteResourceTitle", { title: borrandoRecurso.titulo })}
              </DialogTitle>
              <DialogDescription>{t("deleteResourceDesc")}</DialogDescription>
            </DialogHeader>

            {errorAccion && (
              <p role="alert" className={ALERTA_RIESGO.contenedor}>
                <AlertCircle className={ALERTA_RIESGO.icono} />
                <span className={ALERTA_RIESGO.texto}>{errorAccion}</span>
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={isPending}
                onClick={() => setBorrandoRecurso(null)}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                variant="danger-solid"
                cargando={isPending}
                onClick={confirmarEliminacion}
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Trash2 className="size-4" aria-hidden />
                )}
                {t("deleteResourceButton")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {puedeSupervisar && modalLimpiarAbierto && (
        <Dialog
          open
          onOpenChange={(abierto) => {
            if (!abierto && !isPending) setModalLimpiarAbierto(false);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t("cleanHubTitle")}</DialogTitle>
              <DialogDescription>{t("cleanHubDesc")}</DialogDescription>
            </DialogHeader>

            <div className="space-y-2 py-1">
              <Label htmlFor="alcance-limpieza">{t("cleanHubScopeLabel")}</Label>
              <select
                id="alcance-limpieza"
                value={alcanceLimpieza}
                onChange={(e) => setAlcanceLimpieza(e.target.value)}
                disabled={isPending}
                className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-campo border bg-card px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
              >
                <option value="todas">
                  {t("cleanHubAllOption", { count: recursos.length })}
                </option>
                {categorias
                  .filter((c) => c.id !== "todas" && c.conteo > 0)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {t("cleanHubCategoryOption", { category: c.etiqueta, count: c.conteo })}
                    </option>
                  ))}
              </select>
            </div>

            {errorAccion && (
              <p role="alert" className={ALERTA_RIESGO.contenedor}>
                <AlertCircle className={ALERTA_RIESGO.icono} />
                <span className={ALERTA_RIESGO.texto}>{errorAccion}</span>
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={isPending}
                onClick={() => setModalLimpiarAbierto(false)}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                variant="danger-solid"
                cargando={isPending}
                onClick={confirmarLimpieza}
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Trash2 className="size-4" aria-hidden />
                )}
                {t("cleanHubConfirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {puedeSubir && (
        <SidePanelForm
          key={panelSubirAbierto ? "abierto" : "cerrado"}
          open={panelSubirAbierto}
          onOpenChange={setPanelSubirAbierto}
          title={t("uploadModalTitle")}
          onSubmit={manejarEnvioRecurso}
          pending={isPending}
          submitIcon={<UploadCloud className="size-4" aria-hidden />}
          submitLabel={t("publishResourceButton")}
          moreDetails={
            <div className="space-y-1.5">
              <Label htmlFor="hub-descripcion">{t("descriptionLabel")}</Label>
              <Textarea
                id="hub-descripcion"
                name="descripcion"
                rows={3}
                maxLength={600}
              />
            </div>
          }
        >
          <div className="space-y-1.5">
            <Label htmlFor="hub-titulo">{t("resourceTitleLabel")}</Label>
            <Input
              id="hub-titulo"
              name="titulo"
              required
              placeholder={t("resourceTitlePlaceholder")}
              maxLength={160}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hub-categoria">{t("categoryLabel")}</Label>
            <select
              id="hub-categoria"
              name="categoria"
              defaultValue="diapositiva"
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-campo border bg-card px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
            >
              <option value="diapositiva">{t("catSlides")}</option>
              <option value="guia_facilitador">{t("catGuides")}</option>
              <option value="dinamica_taller">{t("catWorkshops")}</option>
              <option value="infografia_didactica">{t("catInfographics")}</option>
              <option value="evaluacion">{t("catEvaluations")}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label>{t("fileLabel")}</Label>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-linea-fuerte bg-muted/40 px-4 py-3 text-xs font-semibold text-tinta hover:bg-muted">
              <UploadCloud className="size-4 shrink-0 text-marca-500" aria-hidden />
              <input
                type="file"
                className="sr-only"
                accept=".pptx,.pdf,.docx,.png,.jpg,.xlsx"
                onChange={(e) => setArchivoSeleccionado(e.target.files?.[0] ?? null)}
              />
              <span className="truncate">
                {archivoSeleccionado ? archivoSeleccionado.name : t("selectFileButton")}
              </span>
            </label>
          </div>

          {errorValidacion && (
            <p role="alert" className={ALERTA_RIESGO.contenedor}>
              <AlertCircle className={ALERTA_RIESGO.icono} />
              <span className={ALERTA_RIESGO.texto}>{errorValidacion}</span>
            </p>
          )}
        </SidePanelForm>
      )}
    </PageContainer>
  );
}

function PortadaRecurso({
  rec,
  Icono,
  etiquetaCategoria,
}: {
  rec: HabitudesRecurso;
  Icono: React.ComponentType<{ className?: string }>;
  etiquetaCategoria: string;
}) {
  if (rec.portada_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- enlace firmado de vida corta: no pasa por el optimizador
      <img
        src={rec.portada_url}
        alt=""
        className="aspect-[16/10] w-full bg-muted object-cover object-top"
        loading="lazy"
      />
    );
  }

  const resumen = rec.vistazo?.puntos?.length
    ? rec.vistazo.puntos.slice(0, 3).join(" · ")
    : rec.vistazo?.texto || rec.descripcion || "";

  return (
    <div className="flex aspect-[16/10] w-full flex-col justify-between bg-marca-50 p-4">
      <div className="flex items-center justify-between">
        <span className="flex size-9 items-center justify-center rounded-xl bg-background text-marca-700">
          <Icono className="size-5" aria-hidden />
        </span>
        <span className="rounded-full bg-background px-2.5 py-0.5 font-mono text-[10px] font-semibold text-marca-700 uppercase">
          .{rec.formato}
        </span>
      </div>
      <div className="space-y-1">
        <p className="text-[11px] font-semibold text-marca-700">
          {etiquetaCategoria}
        </p>
        <p className="line-clamp-3 text-xs leading-relaxed text-tinta-2">{resumen}</p>
      </div>
    </div>
  );
}

function VistazoDialogo({
  rec,
  onCerrar,
  alDescargar,
}: {
  rec: HabitudesRecurso | null;
  onCerrar: () => void;
  alDescargar: (r: HabitudesRecurso) => void;
}) {
  const t = useTranslations("habitudes");
  const Icono = rec
    ? (ICONO_CATEGORIA[rec.categoria as keyof typeof ICONO_CATEGORIA] ?? Presentation)
    : Presentation;
  const v = rec?.vistazo;
  const unidad =
    rec?.formato === "pptx" ? "slides" : rec?.formato === "xlsx" ? "sheets" : "pages";

  return (
    <Dialog open={rec !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="max-h-[calc(100dvh-4rem)] max-w-2xl overflow-y-auto p-0">
        {rec && (
          <>
            <div className="overflow-hidden rounded-t-hoja">
              <PortadaRecurso
                rec={rec}
                Icono={Icono}
                etiquetaCategoria={t(`cat_${rec.categoria}`)}
              />
            </div>
            <div className="space-y-4 px-6 pb-6">
              <DialogHeader>
                <DialogTitle className="text-lg leading-snug">{rec.titulo}</DialogTitle>
              </DialogHeader>

              <p className="texto-meta">
                .{rec.formato.toUpperCase()} · {rec.tamano_mb} MB
                {v?.paginas ? ` · ${t(`${unidad}Count`, { count: v.paginas })}` : ""}
                {rec.subido_por_nombre ? ` · ${rec.subido_por_nombre}` : ""}
              </p>

              {rec.descripcion && <p className="text-sm text-tinta-2">{rec.descripcion}</p>}

              {v?.puntos && v.puntos.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">{t("previewContents")}</h4>
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-tinta-2">
                    {v.puntos.map((p, i) => (
                      <li key={`${i}-${p}`}>{p}</li>
                    ))}
                  </ol>
                </div>
              )}

              {v?.texto && (
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">{t("previewFirstLines")}</h4>
                  <p className="rounded-control bg-muted p-3 text-sm leading-relaxed text-tinta-2">
                    {v.texto}
                  </p>
                </div>
              )}

              {!v?.texto && !(v?.puntos && v.puntos.length > 0) && !rec.portada_url && (
                <p className="texto-meta">{t("previewNone")}</p>
              )}

              <Button asChild className="w-full sm:w-auto">
                <a
                  href={rec.archivo_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => alDescargar(rec)}
                >
                  <Download className="size-4" aria-hidden />
                  {t("previewOpenFile")}
                </a>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
