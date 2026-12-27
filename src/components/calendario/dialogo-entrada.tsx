"use client";

import { Link } from "@/i18n/navigation";
import { useState, useTransition } from "react";
import { AlertCircle, CalendarDays, PenLine, Save, Trash2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { ORIGEN_VISUAL, type Entrada } from "@/lib/calendario";
import { visualPrioridad } from "@/lib/estados-trabajo";
import { useDetalleLegible } from "@/components/calendario/usar-detalle-legible";
import { cn } from "@/lib/utils";
import { eliminarEvento, guardarEvento } from "@/server/calendario/acciones";

const TIPOS_EVENTO = [
  "academico",
  "administrativo",
  "social",
  "reunion",
  "otro",
] as const;

export { TIPOS_EVENTO };

export function DialogoEntrada({
  entrada,
  onCerrar,
  puedeCrear,
}: {
  entrada: Entrada | null;
  onCerrar: () => void;
  puedeCrear: boolean;
}) {
  const detalleLegible = useDetalleLegible();
  const t = useTranslations("calendar");
  const [guardando, transicion] = useTransition();
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [editando, setEditando] = useState(false);

  if (!entrada) return null;

  const editableComoEvento = entrada.origen === "evento" && puedeCrear;
  const IconoOrigen = ORIGEN_VISUAL[entrada.origen].icono;
  const visPri =
    (entrada.origen === "tarea" || entrada.origen === "actividad") && entrada.prioridad
      ? visualPrioridad(entrada.prioridad)
      : null;
  const IconoPri = visPri?.icono;

  // La edición ya no va incrustada en el detalle: el detalle se cierra y abre el panel lateral
  // (docs/ux-rules.md §6), para no apilar un panel modal sobre un diálogo modal.
  if (editando && editableComoEvento) {
    return (
      <FormularioEvento
        entrada={entrada}
        onTerminar={() => {
          setEditando(false);
          onCerrar();
        }}
      />
    );
  }

  return (
    <>
      <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{entrada.origen === "reunion_mensual" ? t("origin.monthlyMeeting") : entrada.titulo}</DialogTitle>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <Badge variant="neutra" className="gap-1">
                <IconoOrigen className="size-3" aria-hidden />
                {t(`origin.${ORIGEN_VISUAL[entrada.origen].llave}`)}
              </Badge>
              <StatusBadge status={entrada.estado} />
              {visPri && entrada.prioridad && IconoPri && (
                <span
                  className={cn(
                    "inline-flex h-[22px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold",
                    visPri.suave,
                    visPri.texto,
                  )}
                >
                  <IconoPri className="size-4" aria-hidden />
                  {t(`priority.${entrada.prioridad}`)}
                </span>
              )}
            </div>
          </DialogHeader>

          {entrada.flyer && (
            // eslint-disable-next-line @next/next/no-img-element -- imagen pública de Storage, ya reducida al subirla
            <img src={entrada.flyer.url} alt={entrada.flyer.alt ?? t("monthlyMeeting.flyer")} className="mx-auto max-h-80 rounded-control" />
          )}

          <dl className="space-y-2 text-sm">
            <div className="flex gap-2">
              <dt className="text-tinta-3 w-24 shrink-0">
                {t("event.date")}
              </dt>
              <dd>
                {entrada.dia}
                {entrada.hora ? ` · ${entrada.hora.slice(0, 5)}` : ` · ${t("allDay")}`}
                {entrada.horaFin ? `–${entrada.horaFin.slice(0, 5)}` : ""}
              </dd>
            </div>

            {entrada.detalle && (
              <div className="flex gap-2">
                <dt className="text-tinta-3 w-24 shrink-0">
                  {t("event.type")}
                </dt>
                <dd>{detalleLegible(entrada)}</dd>
              </div>
            )}

            {entrada.ubicacion && (
              <div className="flex gap-2">
                <dt className="text-tinta-3 w-24 shrink-0">
                  {t("event.place")}
                </dt>
                <dd>{entrada.ubicacion}</dd>
              </div>
            )}

            {entrada.descripcion && (
              <div className="flex gap-2">
                <dt className="text-tinta-3 w-24 shrink-0">
                  {t("event.description")}
                </dt>
                <dd className="min-w-0">{entrada.descripcion}</dd>
              </div>
            )}
          </dl>

          <DialogFooter>
            {editableComoEvento && (
              <Button
                variant="destructive"
                size="sm"
                cargando={guardando}
                onClick={() => setConfirmarEliminar(true)}
              >
                <Trash2 className="size-4" />
                {guardando ? t("deleting") : t("deleteEvent")}
              </Button>
            )}

            {editableComoEvento && (
              <Button variant="outline" size="sm" onClick={() => setEditando(true)}>
                <PenLine className="size-4" />
                {t("editEvent")}
              </Button>
            )}

            <Button variant="outline" size="sm" onClick={onCerrar}>
              {t("close")}
            </Button>

            {entrada.href && (
              <Button asChild size="sm">
                <Link href={entrada.href}>{t(entrada.origen === "reunion_mensual" ? "openMonthlyMeeting" : "openClass")}</Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DialogoConfirmacion
        abierto={confirmarEliminar}
        alCambiar={setConfirmarEliminar}
        titulo={t("deleteEvent")}
        mensaje={t("deleteConfirm")}
        etiquetaConfirmar={t("deleteEvent")}
        destructivo
        cargando={guardando}
        alConfirmar={() => {
          const datos = new FormData();
          datos.set("id", entrada.id);

          transicion(async () => {
            await eliminarEvento({ estado: "inicial" }, datos);
            setConfirmarEliminar(false);
            onCerrar();
          });
        }}
      />
    </>
  );
}

/** Alta de un evento en un día concreto. */
export function DialogoAlta({
  dia,
  onCerrar,
}: {
  dia: string | null;
  onCerrar: () => void;
}) {
  if (!dia) return null;

  return <FormularioEvento dia={dia} onTerminar={onCerrar} />;
}

/**
 * Formulario de evento en panel lateral (docs/ux-rules.md §6–7), para alta y para edición.
 *
 * Un `form` de verdad contra la Server Action: guardar no depende de que haya
 * JavaScript cargado, y el servidor vuelve a comprobar el permiso y el tipo.
 *
 * En el alta solo título y fecha quedan a la vista (lo único que la acción exige); lo demás
 * va en «Más detalles». En la edición todo va a la vista: «Más detalles» no monta sus campos
 * mientras está plegado, y la acción guarda vacío lo que no llega, así que plegarlos borraría
 * la hora, el lugar y la descripción del evento al guardar.
 */
function FormularioEvento({
  entrada,
  dia,
  onTerminar,
}: {
  entrada?: Entrada;
  dia?: string;
  onTerminar: () => void;
}) {
  const t = useTranslations("calendar");
  const [guardando, transicion] = useTransition();
  const [error, setError] = useState(false);

  const opcionales = (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="ev-tipo">{t("event.type")}</Label>
        <select
          id="ev-tipo"
          name="tipo"
          defaultValue={entrada?.detalle ?? "otro"}
          className="campo w-full"
        >
          {TIPOS_EVENTO.map((tipo) => (
            <option key={tipo} value={tipo}>
              {t(`eventType.${tipo}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ev-inicio">{t("event.start")}</Label>
          <Input
            id="ev-inicio"
            name="hora_inicio"
            type="time"
            defaultValue={entrada?.hora?.slice(0, 5) ?? ""}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-fin">{t("event.end")}</Label>
          <Input
            id="ev-fin"
            name="hora_fin"
            type="time"
            defaultValue={entrada?.horaFin?.slice(0, 5) ?? ""}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ev-lugar">{t("event.place")}</Label>
        <Input
          id="ev-lugar"
          name="ubicacion"
          defaultValue={entrada?.ubicacion ?? ""}
          maxLength={160}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ev-desc">{t("event.description")}</Label>
        <Textarea
          id="ev-desc"
          name="descripcion"
          defaultValue={entrada?.descripcion ?? ""}
          maxLength={600}
          rows={2}
        />
      </div>
    </>
  );

  return (
    <SidePanelForm
      open
      onOpenChange={(abierto) => !abierto && onTerminar()}
      title={entrada ? t("editEvent") : t("newEvent.title")}
      icon={CalendarDays}
      submitLabel={entrada ? t("saveEvent") : t("newEvent.create")}
      submitIcon={<Save className="size-4" />}
      pending={guardando}
      action={(datos) =>
        transicion(async () => {
          const resultado = await guardarEvento({ estado: "inicial" }, datos);

          if (resultado.estado === "ok") onTerminar();
          else setError(true);
        })
      }
      moreDetails={entrada ? undefined : opcionales}
    >
      <input type="hidden" name="id" value={entrada?.id ?? ""} />

      <div className="space-y-1.5">
        <Label htmlFor="ev-titulo">{t("event.title")}</Label>
        <Input
          id="ev-titulo"
          name="titulo"
          defaultValue={entrada?.titulo}
          required
          maxLength={160}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ev-fecha">{t("event.date")}</Label>
        <Input
          id="ev-fecha"
          name="fecha"
          type="date"
          defaultValue={entrada?.dia ?? dia}
          required
        />
      </div>

      {entrada && opcionales}

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-xs font-medium text-background"
        >
          <AlertCircle className="size-4 shrink-0" />
          {t("newEvent.error")}
        </p>
      )}
    </SidePanelForm>
  );
}
