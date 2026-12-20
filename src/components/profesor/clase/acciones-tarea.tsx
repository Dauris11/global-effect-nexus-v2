"use client";

import { useState, useTransition } from "react";
import { BookmarkPlus, Pencil, Save, Trash2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { MenuMasAcciones, type AccionDeMenu } from "@/components/app/menu-mas-acciones";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { OpcionesEntrega } from "@/components/tareas/opciones-entrega";
import { EditorMarkdown } from "@/components/ui/editor-markdown";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import type { PublicacionDeClase } from "@/lib/clase-docente";
import type { OrigenClase } from "@/lib/clases";
import { esModoEntrega, MAXIMO_DESCRIPCION_TAREA } from "@/lib/tareas-entrega";
import { borrarAsignacion360, borrarAsignacionMateria } from "@/server/profesor/acciones";
import { editarTareaClase, guardarPlantillaTarea, type EstadoTarea } from "@/server/profesor/acciones-tareas";

/**
 * El ⋯ de cada publicación de la clase: corregir (tarea o examen), guardarla como plantilla (tarea) y
 * eliminarla (lo destructivo va dentro del menú y con confirmación).
 */
export function MenuPublicacion({ p, origen }: { p: PublicacionDeClase; origen: OrigenClase }) {
  const t = useTranslations("teacherClasses");
  const avisar = useToast();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const evaluable = p.tipo === "tarea" || p.tipo === "examen";

  const acciones: AccionDeMenu[] = [
    ...(evaluable ? [{ etiqueta: t("tasks.edit"), icono: <Pencil aria-hidden />, onClick: () => setEditando(true) }] : []),
    ...(p.tipo === "tarea"
      ? [{
          etiqueta: t("tasks.saveTemplate"),
          icono: <BookmarkPlus aria-hidden />,
          onClick: () =>
            iniciar(async () => {
              const r = await guardarPlantillaTarea(p.id);
              avisar({ titulo: r.estado === "ok" ? t("tasks.templateSaved") : t(`tasks.err.${r.estado}` as never) });
              router.refresh();
            }),
        }]
      : []),
    { etiqueta: t("tasks.delete"), icono: <Trash2 aria-hidden />, peligro: true, onClick: () => setBorrando(true) },
  ];

  return (
    <>
      <MenuMasAcciones compacto acciones={acciones} />
      {editando && <PanelEditarTarea p={p} onCerrar={() => setEditando(false)} />}
      <DialogoConfirmacion
        abierto={borrando}
        alCambiar={setBorrando}
        titulo={t("tasks.deleteTitle", { titulo: p.titulo })}
        mensaje={evaluable && p.entregas > 0 ? t("tasks.deleteWithDeliveries", { n: p.entregas }) : undefined}
        etiquetaConfirmar={t("tasks.delete")}
        destructivo
        cargando={pendiente}
        alConfirmar={() =>
          iniciar(async () => {
            const r = await (origen === "g360" ? borrarAsignacion360 : borrarAsignacionMateria)(p.id);
            setBorrando(false);
            avisar({ titulo: r.estado === "ok" ? t("tasks.deleted") : t("tasks.err.error") });
            router.refresh();
          })
        }
      />
    </>
  );
}

function PanelEditarTarea({ p, onCerrar }: { p: PublicacionDeClase; onCerrar: () => void }) {
  const t = useTranslations("teacherClasses");
  const avisar = useToast();
  const router = useRouter();
  const [error, setError] = useState<EstadoTarea | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const examen = p.tipo === "examen";

  function guardar(datos: FormData) {
    setError(null);
    datos.set("id", p.id);
    iniciar(async () => {
      const r = await editarTareaClase(datos);
      if (r.estado !== "ok") return setError(r.estado);
      avisar({ titulo: t("tasks.saved") });
      onCerrar();
      router.refresh();
    });
  }

  return (
    <SidePanelForm
      open
      onOpenChange={(a) => !a && onCerrar()}
      title={examen ? t("tasks.editExam") : t("tasks.editTitle")}
      submitLabel={t("tasks.saveChanges")}
      submitIcon={<Save aria-hidden />}
      // Mientras el adjunto sube no se guarda: la tarea se quedaría con el archivo de antes.
      pending={pendiente || subiendo}
      action={guardar}
      moreDetails={
        <div className="space-y-2">
          <Label htmlFor="e-pts">{t("tasks.points")}</Label>
          <Input id="e-pts" name="puntaje_maximo" type="number" min={1} max={1000} defaultValue={p.puntaje} />
        </div>
      }
    >
      <div className="space-y-2">
        <Label htmlFor="e-titulo">{t("tasks.name")}</Label>
        <Input id="e-titulo" name="titulo" required maxLength={160} defaultValue={p.titulo} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="e-desc">{examen ? t("tasks.examInstructions") : t("tasks.instructions")}</Label>
        <EditorMarkdown id="e-desc" name="descripcion" rows={5} maxLength={MAXIMO_DESCRIPCION_TAREA} defaultValue={p.descripcion ?? ""} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="e-vence">{examen ? t("tasks.examCloses") : t("tasks.due")}</Label>
        <Input id="e-vence" name="vence" type="datetime-local" defaultValue={p.venceLocal} />
      </div>

      {!examen && (
        <>
          <div className="space-y-2">
            {/* Lo mismo que acepta `revisarAdjunto` (FORMATOS_ADJUNTO y MAXIMO_MB_ADJUNTO). */}
            <CampoArchivo
              name="adjunto"
              tipo="documento"
              etiqueta={p.enlace ? t("tasks.replaceAttachment") : t("tasks.attachment")}
              extensiones={["pdf", "jpg", "jpeg", "png", "docx", "zip"]}
              maxMb={10}
              onSubiendoCambio={setSubiendo}
            />
            {p.enlace && (
              <label className="text-label flex min-h-11 items-center gap-2">
                <input type="checkbox" name="quitar_adjunto" className="size-4 accent-marca-500" />
                {t("tasks.removeAttachment")}
              </label>
            )}
          </div>
          <OpcionesEntrega modoInicial={esModoEntrega(p.modoEntrega) ? p.modoEntrega : "ambos"} formatosIniciales={p.formatos} />
        </>
      )}

      {error && (
        <p role="alert" className="text-body rounded-control bg-tinta p-3 text-background">
          {t(`tasks.err.${error}` as never)}
        </p>
      )}
    </SidePanelForm>
  );
}
