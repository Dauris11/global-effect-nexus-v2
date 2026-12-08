"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { OpcionesEntrega } from "@/components/tareas/opciones-entrega";
import { EditorMarkdown } from "@/components/ui/editor-markdown";
import { ClipboardList, FileQuestion, Info } from "@/components/ui/icon";
import { useToast } from "@/components/app/toaster";
import { claveDeClase } from "@/lib/clases";
import { useRouter } from "@/i18n/navigation";
import type { DatosDeClase, PlantillaDeTarea } from "@/lib/clase-docente";
import { esModoEntrega, MAXIMO_DESCRIPCION_TAREA } from "@/lib/tareas-entrega";
import { cn } from "@/lib/utils";
import { publicarMaterialDeClase } from "@/server/profesor/acciones-clase";
import { publicarTarea, publicarTareaMateria, type EstadoAcademico } from "@/server/profesor/acciones";

/**
 * «Crear tarea» y «Subir material»: dos paneles laterales con lo mínimo a la
 * vista (título, y fecha o archivo) y lo demás en «Más detalles». La tarea usa
 * las acciones de siempre; el material con archivo usa la acción nueva que sube
 * el archivo al bucket desde el servidor.
 */
export function PanelTarea({
  datos,
  plantillas = [],
  abierto,
  onCambio,
}: {
  datos: DatosDeClase;
  plantillas?: readonly PlantillaDeTarea[];
  abierto: boolean;
  onCambio: (abierto: boolean) => void;
}) {
  const t = useTranslations("teacherClasses");
  const router = useRouter();
  const avisar = useToast();
  const [tipo, setTipo] = useState<"tarea" | "examen">("tarea");
  const [adjuntoGrande, setAdjuntoGrande] = useState(false);
  // Elegir una plantilla rellena el formulario: la `key` lo vuelve a montar con sus valores.
  const [plantillaId, setPlantillaId] = useState("");
  const plantilla = tipo === "tarea" ? plantillas.find((p) => p.id === plantillaId) : undefined;
  const [estado, enviar, pendiente] = useActionState<EstadoAcademico, FormData>(
    datos.origen === "g360" ? publicarTarea : publicarTareaMateria,
    { estado: "inicial" },
  );
  // Un `useEffect` por resultado: cerrar el panel y avisar solo cuando llega «ok».
  useEffect(() => {
    if (estado.estado === "ok") {
      avisar({ titulo: t("tasks.created") });
      onCambio(false);
      // Un examen recién creado está vacío: el siguiente paso es armar sus preguntas.
      if (estado.examenId) router.push(`/portal/profesor/clases/${claveDeClase(datos.origen, datos.id)}/examen/${estado.examenId}`);
      else router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reaccionar solo al cambio de `estado`
  }, [estado]);

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={onCambio}
      title={t("tasks.new")}
      description={datos.nombre}
      submitLabel={tipo === "examen" ? t("tasks.createExam") : t("tasks.create")}
      pending={pendiente}
      action={enviar}
      moreDetails={
        <div className="space-y-2">
          <Label htmlFor="t-pts">{t("tasks.points")}</Label>
          <Input key={plantilla?.id ?? "-"} id="t-pts" name="puntaje_maximo" type="number" min={1} max={1000} defaultValue={plantilla?.puntaje ?? 100} />
        </div>
      }
    >
      <input type="hidden" name="materia" value={datos.id} />
      <input type="hidden" name="periodo" value={datos.periodoId ?? ""} />
      <input type="hidden" name="tipo" value={tipo} />

      {/* Lo primero es QUÉ se crea: una tarea no se configura como un examen. */}
      <div role="radiogroup" aria-label={t("tasks.type")} className="grid grid-cols-2 gap-2">
        {(["tarea", "examen"] as const).map((k) => {
          const Icono = k === "tarea" ? ClipboardList : FileQuestion;

          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={tipo === k}
              onClick={() => setTipo(k)}
              className={cn(
                "flex min-h-14 items-center gap-2.5 rounded-card border px-3 py-2.5 text-left transicion-control",
                tipo === k ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte text-tinta hover:bg-muted",
              )}
            >
              <Icono aria-hidden className="size-5 shrink-0" />
              <span className="text-label font-semibold">{t(`tasks.types.${k}`)}</span>
            </button>
          );
        })}
      </div>

      {tipo === "tarea" && plantillas.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor="t-plantilla">{t("tasks.fromTemplate")}</Label>
          <select
            id="t-plantilla"
            name="plantilla"
            value={plantillaId}
            onChange={(e) => setPlantillaId(e.target.value)}
            className="h-9 w-full rounded-control border border-linea-fuerte bg-card px-3 text-body outline-none focus-visible:border-marca-500 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">{t("tasks.noTemplate")}</option>
            {plantillas.map((p) => (
              <option key={p.id} value={p.id}>{p.titulo}</option>
            ))}
          </select>
          {plantilla?.conArchivo && <p className="text-meta">{t("tasks.templateFile")}</p>}
        </div>
      )}

      <div key={plantilla?.id ?? "-"} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="t-titulo">{t("tasks.name")}</Label>
        <Input id="t-titulo" name="titulo" required maxLength={160} autoFocus defaultValue={plantilla?.titulo} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="t-desc">{tipo === "examen" ? t("tasks.examInstructions") : t("tasks.instructions")}</Label>
        <EditorMarkdown id="t-desc" name="descripcion" rows={5} maxLength={MAXIMO_DESCRIPCION_TAREA} defaultValue={plantilla?.descripcion ?? ""} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="t-vence">{tipo === "examen" ? t("tasks.examCloses") : t("tasks.due")}</Label>
        <Input id="t-vence" name="vence" type="datetime-local" />
      </div>

      {tipo === "tarea" && (
        <div className="space-y-2">
          <Label htmlFor="t-adjunto">{t("tasks.attachment")}</Label>
          {/* Se avisa aquí: más de 12 MB ni llega a la acción (límite de Next) y el error sería genérico. */}
          <Input id="t-adjunto" name="adjunto" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.zip"
            onChange={(e) => {
              const grande = (e.target.files?.[0]?.size ?? 0) > 10 * 1024 * 1024;
              setAdjuntoGrande(grande);
              if (grande) e.target.value = "";
            }} />
          <p role={adjuntoGrande ? "alert" : undefined} className="text-meta">{adjuntoGrande ? t("tasks.err.muy_grande") : t("tasks.attachmentHint")}</p>
        </div>
      )}

      {tipo === "tarea" ? (
        <OpcionesEntrega
          modoInicial={plantilla && esModoEntrega(plantilla.modoEntrega) ? plantilla.modoEntrega : undefined}
          formatosIniciales={plantilla?.formatos}
        />
      ) : (
        <p className="text-meta flex items-start gap-2 rounded-control bg-marca-50 p-3 text-marca-700">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("tasks.examNext")}
        </p>
      )}

      </div>

      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className="text-body rounded-control bg-tinta p-3 text-background">
          {t(`tasks.err.${estado.estado}` as never)}
        </p>
      )}
    </SidePanelForm>
  );
}

export function PanelMaterial({
  datos,
  abierto,
  onCambio,
}: {
  datos: DatosDeClase;
  abierto: boolean;
  onCambio: (abierto: boolean) => void;
}) {
  const t = useTranslations("teacherClasses");
  const router = useRouter();
  const avisar = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const formulario = e.currentTarget;
    const cuerpo = new FormData(formulario);

    cuerpo.set("origen", datos.origen);
    cuerpo.set("clase", datos.id);
    cuerpo.set("periodo", datos.periodoId ?? "");
    iniciar(async () => {
      const res = await publicarMaterialDeClase(cuerpo);

      if (res.estado === "ok") {
        avisar({ titulo: t("material.created") });
        formulario.reset();
        router.refresh();
        onCambio(false);
      } else {
        setError(t(`material.err.${res.estado}` as never));
      }
    });
  };

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={onCambio}
      title={t("material.new")}
      description={datos.nombre}
      submitLabel={t("material.create")}
      pending={pendiente}
      onSubmit={enviar}
      moreDetails={
        <div className="space-y-2">
          <Label htmlFor="m-desc">{t("tasks.description")}</Label>
          <Textarea id="m-desc" name="descripcion" rows={3} />
        </div>
      }
    >
      <div className="space-y-2">
        <Label htmlFor="m-titulo">{t("tasks.name")}</Label>
        <Input id="m-titulo" name="titulo" required maxLength={160} autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor="m-archivo">{t("material.file")}</Label>
        <Input id="m-archivo" name="archivo" type="file" accept=".pdf,.jpg,.jpeg,.png,.pptx,.docx" />
        <p className="text-meta">{t("material.fileHint")}</p>
      </div>
      {error && (
        <p role="alert" className="text-body rounded-control bg-tinta p-3 text-background">
          {error}
        </p>
      )}
    </SidePanelForm>
  );
}
