"use client";

import { Suspense, useActionState, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Link2,
  Loader2,
  MonitorPlay,
  Pencil,
  Plus,
  Presentation,
  Save,
  Trash2,
  UserRound,
  X,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { EmptyState } from "@/components/app/empty-state";
import { FilterBar, type ChipEstado, type SelectorFiltro } from "@/components/app/filter-bar";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { TIPOS_MATERIAL_ACADEMIA, type TipoMaterialAcademia } from "@/lib/academias";
import { ALERTA_RIESGO, TARJETA } from "@/lib/paleta";
import {
  descargarMaterial,
  eliminarMaterial,
  guardarMaterial,
  type EstadoAcademias,
} from "@/server/academias/acciones";
import type { MaterialFila } from "@/server/academias/consultas";

const SELECT =
  "campo w-full";

const ICONO = {
  documento: FileText,
  presentacion: Presentation,
  video: MonitorPlay,
  enlace: Link2,
  otro: Layers,
} as const;

export type Academia = { id: string; nombre: string; estado: string };

export function GestionMateriales({
  materiales,
  academias,
  conteosTipo,
  totalSinFiltro,
  puedeEscribir,
  puedeVerHub,
  hayFiltro,
  subnav,
}: {
  /** Selector Habitudes · Academias de la pantalla Materiales (va bajo el encabezado). */
  subnav?: React.ReactNode;
  materiales: readonly MaterialFila[];
  academias: readonly Academia[];
  conteosTipo: Record<TipoMaterialAcademia, number>;
  totalSinFiltro: number;
  puedeEscribir: boolean;
  puedeVerHub: boolean;
  hayFiltro: boolean;
}) {
  const t = useTranslations("academies");
  const tNav = useTranslations("nav");
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [editando, setEditando] = useState<MaterialFila | null>(null);
  const [borrando, setBorrando] = useState<MaterialFila | null>(null);

  const sinProgramas = academias.length === 0;
  const academiasPorId = new Map(academias.map((a) => [a.id, a]));

  const abrirNuevo = () => {
    setEditando(null);
    setPanelAbierto(true);
  };

  const abrirEditar = (fila: MaterialFila) => {
    setEditando(fila);
    setPanelAbierto(true);
  };

  const grupos = new Map<string, MaterialFila[]>();
  for (const fila of materiales) {
    const grupo = grupos.get(fila.academia_id);
    if (grupo) grupo.push(fila);
    else grupos.set(fila.academia_id, [fila]);
  }

  const chips: ChipEstado[] = TIPOS_MATERIAL_ACADEMIA.map((valor) => ({
    value: valor,
    label: t(`materialType.${valor}`),
    count: conteosTipo[valor],
  }));

  const selectores: SelectorFiltro[] = [
    {
      param: "academia",
      label: t("field.program"),
      todos: t("allPrograms"),
      opciones: academias.map((a) => ({ value: a.id, label: a.nombre })),
    },
  ];

  return (
    <PageContainer className="animate-entrada space-y-6 pb-10">
      <PageHeader
        title={t("materials.title")}
        primaryAction={
          puedeEscribir && !sinProgramas ? (
            <Button type="button" onClick={abrirNuevo}>
              <Plus className="size-4" aria-hidden />
              {t("materials.new")}
            </Button>
          ) : undefined
        }
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href="/proyectos/tablero">
                <Presentation className="size-4" aria-hidden />
                {tNav("tab.programs")}
              </Link>
            </Button>
            {puedeVerHub && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/habitudes/materiales">
                  <BookOpen className="size-4" aria-hidden />
                  {tNav("tab.hub")}
                </Link>
              </Button>
            )}
          </div>
        }
      />
      {subnav}

      {!sinProgramas && (
        <Suspense fallback={null}>
          <FilterBar
            chips={chips}
            totalChips={totalSinFiltro}
            chipParam="tipo"
            placeholder={t("materials.searchPlaceholder")}
            selectores={selectores}
          />
        </Suspense>
      )}

      {sinProgramas ? (
        puedeEscribir ? (
          <EmptyState
            icon={Presentation}
            title={t("materials.noPrograms")}
            description={t("materials.noProgramsHint")}
            action={
              <Button asChild>
                <Link href="/proyectos/tablero">
                  <Plus className="size-4" aria-hidden />
                  {t("programs.new")}
                </Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Presentation}
            title={t("materials.noPrograms")}
            description={t("materials.noProgramsHint")}
            readOnly
          />
        )
      ) : materiales.length === 0 ? (
        hayFiltro ? (
          <EmptyState
            icon={Layers}
            title={t("materials.noMatches")}
            description={t("materials.noMatchesHint")}
            action={
              <Button asChild variant="secondary" size="sm">
                <Link href="/habitudes/materiales">
                  <X className="size-4" aria-hidden />
                  {t("clear")}
                </Link>
              </Button>
            }
          />
        ) : puedeEscribir ? (
          <EmptyState
            icon={Layers}
            title={t("materials.empty")}
            description={t("materials.emptyHint")}
            action={
              <Button type="button" onClick={abrirNuevo}>
                <Plus className="size-4" aria-hidden />
                {t("materials.new")}
              </Button>
            }
          />
        ) : (
          <EmptyState icon={Layers} title={t("materials.empty")} readOnly />
        )
      ) : (
        <div className="space-y-4">
          {[...grupos.values()].map((grupo) => {
            const academiaInfo = academiasPorId.get(grupo[0].academia_id);
            const statusKey =
              academiaInfo?.estado === "activa"
                ? "activo"
                : academiaInfo?.estado === "planificada"
                  ? "planificacion"
                  : "inactivo";

            return (
              <Card key={grupo[0].academia_id} className={TARJETA.contenido}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea pb-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="text-section truncate text-tinta">{grupo[0].academia}</p>
                      {academiaInfo && (
                        <StatusBadge
                          status={statusKey}
                          label={t(`state.${academiaInfo.estado}` as never)}
                        />
                      )}
                    </div>
                    <Badge variant="outline" className="tabular-nums">
                      {t("materials.count", { count: grupo.length })}
                    </Badge>
                  </div>

                  <ul className="divide-y divide-linea">
                    {grupo.map((fila) => {
                      const Icono = ICONO[fila.tipo as keyof typeof ICONO] ?? Layers;

                      return (
                        <li
                          key={fila.id}
                          className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-1 last:pb-0"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
                              <Icono className="size-4" aria-hidden />
                            </span>

                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-tinta break-words">
                                {fila.titulo}
                              </p>

                              {fila.descripcion && (
                                <p className="text-meta mt-0.5 line-clamp-2 text-xs leading-relaxed">
                                  {fila.descripcion}
                                </p>
                              )}

                              <div className="text-meta mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                <span className="font-medium text-tinta-2">
                                  {t(`materialType.${fila.tipo}` as never)}
                                </span>

                                {fila.autor && (
                                  <span className="inline-flex items-center gap-1">
                                    <UserRound className="size-4 shrink-0" aria-hidden />
                                    {fila.autor}
                                  </span>
                                )}

                                {fila.archivo_nombre && (
                                  <span className="truncate font-mono text-xs">
                                    {fila.archivo_nombre}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {fila.storage_key && (
                              <form action={descargarMaterial}>
                                <input type="hidden" name="id" value={fila.id} />
                                <Button
                                  type="submit"
                                  variant="secondary"
                                  size="sm"
                                  title={t("materials.download")}
                                >
                                  <Download className="size-4" aria-hidden />
                                  <span className="hidden sm:inline">{t("materials.download")}</span>
                                </Button>
                              </form>
                            )}

                            {fila.enlace_url && (
                              <Button asChild variant="secondary" size="sm">
                                <a
                                  href={fila.enlace_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={t("materials.open")}
                                >
                                  <ExternalLink className="size-4" aria-hidden />
                                  <span className="hidden sm:inline">{t("materials.open")}</span>
                                </a>
                              </Button>
                            )}

                            {puedeEscribir && (
                              <MenuMasAcciones
                                compacto
                                acciones={[
                                  {
                                    etiqueta: t("materials.edit"),
                                    icono: <Pencil className="size-4" aria-hidden />,
                                    onClick: () => abrirEditar(fila),
                                  },
                                  {
                                    etiqueta: t("materials.delete"),
                                    icono: <Trash2 className="size-4" aria-hidden />,
                                    peligro: true,
                                    onClick: () => setBorrando(fila),
                                  },
                                ]}
                              />
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {puedeEscribir && !sinProgramas && (
        <PanelMaterial
          key={panelAbierto ? editando?.id ?? "nuevo" : "cerrado"}
          abierto={panelAbierto}
          material={editando}
          academias={academias}
          onOpenChange={setPanelAbierto}
        />
      )}

      {borrando && (
        <DialogoBorrado fila={borrando} onCerrar={() => setBorrando(null)} />
      )}
    </PageContainer>
  );
}

function PanelMaterial({
  abierto,
  material,
  academias,
  onOpenChange,
}: {
  abierto: boolean;
  material: MaterialFila | null;
  academias: readonly Academia[];
  onOpenChange: (v: boolean) => void;
}) {
  const t = useTranslations("academies");
  const [subiendo, setSubiendo] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoAcademias, FormData>(
    async (previo, datos) => {
      const resultado = await guardarMaterial(previo, datos);
      if (resultado.estado === "ok") onOpenChange(false);
      return resultado;
    },
    { estado: "inicial" },
  );

  const clave = material?.id ?? "nuevo";

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={onOpenChange}
      title={material ? t("materials.editTitle") : t("materials.newTitle")}
      description={t("materials.formSubtitle")}
      action={enviar}
      // Mientras el archivo sube no se guarda: el material quedaría sin él.
      pending={enviando || subiendo}
      submitIcon={<Save className="size-4" aria-hidden />}
      submitLabel={
        enviando
          ? material
            ? t("form.saving")
            : t("form.creating")
          : material
            ? t("form.save")
            : t("form.create")
      }
      moreDetails={
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`m-autor-${clave}`}>{t("field.author")}</Label>
            <Input
              id={`m-autor-${clave}`}
              name="autor"
              defaultValue={material?.autor ?? ""}
              maxLength={160}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`m-desc-${clave}`}>{t("field.description")}</Label>
            <Textarea
              id={`m-desc-${clave}`}
              name="descripcion"
              defaultValue={material?.descripcion ?? ""}
              maxLength={900}
              rows={3}
            />
          </div>
        </div>
      }
    >
      <input type="hidden" name="id" value={material?.id ?? ""} />

      <div className="space-y-1.5">
        <Label htmlFor={`m-titulo-${clave}`}>{t("field.title")}</Label>
        <Input
          id={`m-titulo-${clave}`}
          name="titulo"
          defaultValue={material?.titulo}
          required
          maxLength={200}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`m-academia-${clave}`}>{t("field.program")}</Label>
          <select
            id={`m-academia-${clave}`}
            name="academia_id"
            defaultValue={material?.academia_id ?? academias[0]?.id ?? ""}
            required
            className={SELECT}
          >
            {academias.map((academia) => (
              <option key={academia.id} value={academia.id}>
                {academia.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`m-tipo-${clave}`}>{t("field.type")}</Label>
          <select
            id={`m-tipo-${clave}`}
            name="tipo"
            defaultValue={material?.tipo ?? "documento"}
            className={SELECT}
          >
            {TIPOS_MATERIAL_ACADEMIA.map((valor) => (
              <option key={valor} value={valor}>
                {t(`materialType.${valor}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`m-enlace-${clave}`}>{t("field.link")}</Label>
        <Input
          id={`m-enlace-${clave}`}
          name="enlace_url"
          type="url"
          inputMode="url"
          defaultValue={material?.enlace_url ?? ""}
          maxLength={500}
          placeholder="https://"
        />
      </div>

      <div className="space-y-1.5">
        {/* Lo mismo que acepta `guardarMaterial` (TIPOS_MATERIAL, MAXIMO_MATERIAL de 20 MB). */}
        <CampoArchivo
          name="archivo"
          tipo="documento"
          etiqueta={t("field.file")}
          extensiones={["pdf", "png", "jpg", "jpeg", "pptx", "docx"]}
          maxMb={20}
          onSubiendoCambio={setSubiendo}
        />
        {material?.archivo_nombre && (
          <p className="text-meta text-xs">
            {t("field.fileReplaceHint", { name: material.archivo_nombre })}
          </p>
        )}
      </div>

      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>
            {estado.estado === "nombre_vacio"
              ? t("form.titleRequired")
              : estado.estado === "sin_contenido"
                ? t("form.contentRequired")
                : estado.estado === "enlace_invalido"
                  ? t("form.linkInvalid")
                  : estado.estado === "archivo_invalido"
                    ? t("form.fileInvalid")
                    : estado.estado === "archivo_grande"
                      ? t("form.fileTooBig")
                      : t("form.error")}
          </span>
        </p>
      )}
    </SidePanelForm>
  );
}

function DialogoBorrado({
  fila,
  onCerrar,
}: {
  fila: MaterialFila;
  onCerrar: () => void;
}) {
  const t = useTranslations("academies");
  const [estado, enviar, enviando] = useActionState<EstadoAcademias, FormData>(
    async (previo, datos) => {
      const resultado = await eliminarMaterial(previo, datos);
      if (resultado.estado === "ok") onCerrar();
      return resultado;
    },
    { estado: "inicial" },
  );

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("materials.confirmTitle", { name: fila.titulo })}</DialogTitle>
        </DialogHeader>

        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{t("form.error")}</span>
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCerrar}>
            {t("form.cancel")}
          </Button>

          <form action={enviar}>
            <input type="hidden" name="id" value={fila.id} />
            <Button type="submit" variant="danger-solid" cargando={enviando}>
              {enviando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              {enviando ? t("materials.deleting") : t("materials.delete")}
            </Button>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
