"use client";

import { Suspense, useActionState, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  Compass,
  Layers,
  Library,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  Presentation,
  Save,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar, type ChipEstado, type SelectorFiltro } from "@/components/app/filter-bar";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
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
import { ESTADOS_ACADEMIA, TIPOS_ACADEMIA } from "@/lib/academias";
import { ALERTA_RIESGO, TARJETA } from "@/lib/paleta";
import { cn } from "@/lib/utils";
import {
  eliminarAcademia,
  guardarAcademia,
  type EstadoAcademias,
} from "@/server/academias/acciones";
import type { AcademiaFila } from "@/server/academias/consultas";

const SELECT =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-card px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]";

const ICONO = {
  liderazgo: Compass,
  habilidades: Lightbulb,
  otro: Layers,
} as const;

export function GestionProgramas({
  academias,
  conteosEstado,
  totalSinFiltro,
  puedeEscribir,
  puedeVerHub,
  hayFiltro,
}: {
  academias: readonly AcademiaFila[];
  conteosEstado: { activa: number; planificada: number; inactiva: number };
  totalSinFiltro: number;
  puedeEscribir: boolean;
  puedeVerHub: boolean;
  hayFiltro: boolean;
}) {
  const t = useTranslations("academies");
  const tNav = useTranslations("nav");
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [editando, setEditando] = useState<AcademiaFila | null>(null);
  const [borrando, setBorrando] = useState<AcademiaFila | null>(null);

  const abrirNuevo = () => {
    setEditando(null);
    setPanelAbierto(true);
  };

  const abrirEditar = (fila: AcademiaFila) => {
    setEditando(fila);
    setPanelAbierto(true);
  };

  const chips: ChipEstado[] = [
    { value: "activa", label: t("state.activa"), count: conteosEstado.activa, status: "activo" },
    {
      value: "planificada",
      label: t("state.planificada"),
      count: conteosEstado.planificada,
      status: "planificacion",
    },
    {
      value: "inactiva",
      label: t("state.inactiva"),
      count: conteosEstado.inactiva,
      status: "inactivo",
    },
  ];

  const selectores: SelectorFiltro[] = [
    {
      param: "tipo",
      label: t("field.type"),
      todos: t("allTypes"),
      opciones: TIPOS_ACADEMIA.map((valor) => ({ value: valor, label: t(`type.${valor}`) })),
    },
  ];

  return (
    <PageContainer className="animate-entrada space-y-6 pb-10">
      <PageHeader
        title={t("programs.title")}
        primaryAction={
          puedeEscribir ? (
            <Button type="button" onClick={abrirNuevo}>
              <Plus className="size-4" aria-hidden />
              {t("programs.new")}
            </Button>
          ) : undefined
        }
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href="/habitudes/materiales">
                <Library className="size-4" aria-hidden />
                {tNav("tab.materials")}
              </Link>
            </Button>
            {puedeVerHub && (
              <Button asChild variant="secondary" size="sm">
                <Link href="/habitudes/recursos">
                  <BookOpen className="size-4" aria-hidden />
                  {tNav("tab.hub")}
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <Suspense fallback={null}>
        <FilterBar
          chips={chips}
          totalChips={totalSinFiltro}
          chipParam="estado"
          placeholder={t("programs.searchPlaceholder")}
          selectores={selectores}
        />
      </Suspense>

      {academias.length === 0 ? (
        hayFiltro ? (
          <EmptyState
            icon={Presentation}
            title={t("programs.noMatches")}
            description={t("programs.noMatchesHint")}
            action={
              <Button asChild variant="secondary" size="sm">
                <Link href="/habitudes/programas">
                  <X className="size-4" aria-hidden />
                  {t("clear")}
                </Link>
              </Button>
            }
          />
        ) : puedeEscribir ? (
          <EmptyState
            icon={Presentation}
            title={t("programs.empty")}
            description={t("programs.emptyHint")}
            action={
              <Button type="button" onClick={abrirNuevo}>
                <Plus className="size-4" aria-hidden />
                {t("programs.new")}
              </Button>
            }
          />
        ) : (
          <EmptyState icon={Presentation} title={t("programs.empty")} readOnly />
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {academias.map((fila) => {
            const Icono = ICONO[fila.tipo as keyof typeof ICONO] ?? Layers;
            const statusKey =
              fila.estado === "activa"
                ? "activo"
                : fila.estado === "planificada"
                  ? "planificacion"
                  : "inactivo";

            return (
              <Card
                key={fila.id}
                className={cn(
                  "group flex flex-col justify-between transition-colors hover:border-marca-500/40",
                  TARJETA.contenido,
                )}
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-5">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
                        <Icono className="size-4" aria-hidden />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-tinta break-words">{fila.nombre}</p>
                        <p className="text-meta">{t(`type.${fila.tipo}` as never)}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <StatusBadge status={statusKey} label={t(`state.${fila.estado}` as never)} />
                        {puedeEscribir && (
                          <MenuMasAcciones
                            compacto
                            acciones={[
                              {
                                etiqueta: t("programs.edit"),
                                icono: <Pencil className="size-4" aria-hidden />,
                                onClick: () => abrirEditar(fila),
                              },
                              {
                                etiqueta: t("programs.delete"),
                                icono: <Trash2 className="size-4" aria-hidden />,
                                peligro: true,
                                onClick: () => setBorrando(fila),
                              },
                            ]}
                          />
                        )}
                      </div>
                    </div>

                    {fila.descripcion && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-tinta-2">
                        {fila.descripcion}
                      </p>
                    )}

                    <div className="text-meta flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      {fila.facilitador && (
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="size-3.5 shrink-0" aria-hidden />
                          {fila.facilitador}
                        </span>
                      )}

                      {(fila.fecha_inicio || fila.fecha_fin) && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                          {fila.fecha_inicio ?? "—"} → {fila.fecha_fin ?? "—"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linea pt-3 text-xs">
                    <span className="text-meta inline-flex items-center gap-1.5 tabular-nums">
                      <Users className="size-3.5 shrink-0" aria-hidden />
                      {t("programs.participants", { count: fila.participantes })}
                    </span>

                    <Link
                      href={`/habitudes/materiales?academia=${fila.id}`}
                      className="inline-flex items-center gap-1.5 font-medium text-marca-700 hover:underline tabular-nums"
                    >
                      <Library className="size-3.5 shrink-0" aria-hidden />
                      {t("programs.materials", { count: fila.materiales })}
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {puedeEscribir && (
        <PanelPrograma
          key={panelAbierto ? editando?.id ?? "nuevo" : "cerrado"}
          abierto={panelAbierto}
          academia={editando}
          onOpenChange={setPanelAbierto}
        />
      )}

      {borrando && (
        <DialogoBorrado
          fila={borrando}
          onCerrar={() => setBorrando(null)}
        />
      )}
    </PageContainer>
  );
}

function PanelPrograma({
  abierto,
  academia,
  onOpenChange,
}: {
  abierto: boolean;
  academia: AcademiaFila | null;
  onOpenChange: (v: boolean) => void;
}) {
  const t = useTranslations("academies");
  const [estado, enviar, enviando] = useActionState<EstadoAcademias, FormData>(
    async (previo, datos) => {
      const resultado = await guardarAcademia(previo, datos);
      if (resultado.estado === "ok") onOpenChange(false);
      return resultado;
    },
    { estado: "inicial" },
  );

  const clave = academia?.id ?? "nuevo";

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={onOpenChange}
      title={academia ? t("programs.editTitle") : t("programs.newTitle")}
      description={t("programs.formSubtitle")}
      action={enviar}
      pending={enviando}
      submitIcon={<Save className="size-4" aria-hidden />}
      submitLabel={
        enviando
          ? academia
            ? t("form.saving")
            : t("form.creating")
          : academia
            ? t("form.save")
            : t("form.create")
      }
      moreDetails={
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`a-desc-${clave}`}>{t("field.description")}</Label>
            <Textarea
              id={`a-desc-${clave}`}
              name="descripcion"
              defaultValue={academia?.descripcion ?? ""}
              maxLength={900}
              rows={3}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`a-facilitador-${clave}`}>{t("field.facilitator")}</Label>
              <Input
                id={`a-facilitador-${clave}`}
                name="facilitador"
                defaultValue={academia?.facilitador ?? ""}
                maxLength={160}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`a-participantes-${clave}`}>{t("field.participants")}</Label>
              <Input
                id={`a-participantes-${clave}`}
                name="participantes"
                type="number"
                min={0}
                step={1}
                defaultValue={academia?.participantes ?? 0}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`a-inicio-${clave}`}>{t("field.start")}</Label>
              <Input
                id={`a-inicio-${clave}`}
                name="fecha_inicio"
                type="date"
                defaultValue={academia?.fecha_inicio ?? ""}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`a-fin-${clave}`}>{t("field.end")}</Label>
              <Input
                id={`a-fin-${clave}`}
                name="fecha_fin"
                type="date"
                defaultValue={academia?.fecha_fin ?? ""}
              />
            </div>
          </div>
        </div>
      }
    >
      <input type="hidden" name="id" value={academia?.id ?? ""} />

      <div className="space-y-1.5">
        <Label htmlFor={`a-nombre-${clave}`}>{t("field.name")}</Label>
        <Input
          id={`a-nombre-${clave}`}
          name="nombre"
          defaultValue={academia?.nombre}
          required
          maxLength={160}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`a-tipo-${clave}`}>{t("field.type")}</Label>
          <select
            id={`a-tipo-${clave}`}
            name="tipo"
            defaultValue={academia?.tipo ?? "liderazgo"}
            className={SELECT}
          >
            {TIPOS_ACADEMIA.map((valor) => (
              <option key={valor} value={valor}>
                {t(`type.${valor}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`a-estado-${clave}`}>{t("field.state")}</Label>
          <select
            id={`a-estado-${clave}`}
            name="estado"
            defaultValue={academia?.estado ?? "activa"}
            className={SELECT}
          >
            {ESTADOS_ACADEMIA.map((valor) => (
              <option key={valor} value={valor}>
                {t(`state.${valor}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>
            {estado.estado === "nombre_vacio"
              ? t("form.nameRequired")
              : estado.estado === "fechas_incoherentes"
                ? t("form.datesInvalid")
                : estado.estado === "participantes_invalido"
                  ? t("form.participantsInvalid")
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
  fila: AcademiaFila;
  onCerrar: () => void;
}) {
  const t = useTranslations("academies");
  const [estado, enviar, enviando] = useActionState<EstadoAcademias, FormData>(
    async (previo, datos) => {
      const resultado = await eliminarAcademia(previo, datos);
      if (resultado.estado === "ok") onCerrar();
      return resultado;
    },
    { estado: "inicial" },
  );

  const enUso = estado.estado === "tiene_materiales";

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {enUso
              ? t("programs.inUseTitle", { name: fila.nombre })
              : t("programs.confirmTitle", { name: fila.nombre })}
          </DialogTitle>
        </DialogHeader>

        {estado.estado !== "inicial" && estado.estado !== "ok" && !enUso && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{t("form.error")}</span>
          </p>
        )}

        <DialogFooter>
          {enUso ? (
            <Button type="button" onClick={onCerrar}>
              {t("programs.understood")}
            </Button>
          ) : (
            <>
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
                  {enviando ? t("programs.deleting") : t("programs.delete")}
                </Button>
              </form>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
