"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { SelectorTipo } from "@/components/examenes/selector-tipo";
import { OpcionesEntrega } from "@/components/tareas/opciones-entrega";
import { EditorMarkdown } from "@/components/ui/editor-markdown";
import { ClipboardList, FileQuestion, Info } from "@/components/ui/icon";
import { useToast } from "@/components/app/toaster";
import { claveDeClase } from "@/lib/clases";
import { useRouter } from "@/i18n/navigation";
import type { DatosDeClase, PlantillaDeTarea } from "@/lib/clase-docente";
import type { TipoPregunta } from "@/lib/examenes";
import { esModoEntrega, MAXIMO_DESCRIPCION_TAREA } from "@/lib/tareas-entrega";
import { cn } from "@/lib/utils";
import { publicarMaterialDeClase } from "@/server/profesor/acciones-clase";
import { publicarTarea, publicarTareaMateria, type EstadoAcademico } from "@/server/profesor/acciones";

/**
 * «Crear tarea» y «Subir material»: dos paneles laterales con lo mínimo a la
 * vista (título, y fecha o archivo) y lo demás en «Más detalles». La tarea usa
 * las acciones de siempre; el material con archivo usa la acción nueva que lo
 * guarda en el bucket desde el servidor. Los dos archivos suben antes, directo a
 * Storage con su barra de progreso (`CampoArchivo`), y al enviar viaja solo su referencia.
 */
export function PanelTarea({
  datos,
  plantillas = [],
  tipoInicial = "tarea",
  abierto,
  onCambio,
}: {
  datos: DatosDeClase;
  plantillas?: readonly PlantillaDeTarea[];
  tipoInicial?: "tarea" | "examen";
  abierto: boolean;
  onCambio: (abierto: boolean) => void;
}) {
  const t = useTranslations("teacherClasses");
  const router = useRouter();
  const avisar = useToast();
  const [tipo, setTipo] = useState<"tarea" | "examen">(tipoInicial);
  const [tipoPregunta, setTipoPregunta] = useState<TipoPregunta>("seleccion_unica");
  const [subiendo, setSubiendo] = useState(false);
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
      avisar({ titulo: estado.examenId ? t("tasks.examCreated") : t("tasks.created") });
      onCambio(false);
      // Un examen recién creado está vacío: el siguiente paso es armar sus preguntas.
      if (estado.examenId) router.push(`/portal/profesor/clases/${claveDeClase(datos.origen, datos.id)}/examen/${estado.examenId}?pregunta=${tipoPregunta}`);
      else router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reaccionar solo al cambio de `estado`
  }, [estado]);

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={onCambio}
      title={tipo === "examen" ? t("tasks.createExam") : t("tasks.new")}
      description={datos.nombre}
      submitLabel={tipo === "examen" ? t("tasks.createExamNext") : t("tasks.create")}
      // Mientras el adjunto sube no se publica: la tarea saldría sin su archivo.
      pending={pendiente || subiendo}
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
              onClick={() => {
                setTipo(k);
                // Un examen no lleva adjunto: el campo se desmonta y una subida a medias deja de contar.
                if (k === "examen") setSubiendo(false);
              }}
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
            className="campo w-full"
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
      {/* Antes que las instrucciones: es lo que el docente viene a buscar, y más abajo quedaba fuera de la vista. */}
      {tipo === "examen" && (
        <div className="space-y-2">
          <p className="text-label font-medium">{t("tasks.examFirst")}</p>
          <SelectorTipo valor={tipoPregunta} onElegir={setTipoPregunta} />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="t-desc">{tipo === "examen" ? t("tasks.examInstructions") : t("tasks.instructions")}</Label>
        <EditorMarkdown id="t-desc" name="descripcion" rows={5} maxLength={MAXIMO_DESCRIPCION_TAREA} defaultValue={plantilla?.descripcion ?? ""} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="t-vence">{tipo === "examen" ? t("tasks.examCloses") : t("tasks.due")}</Label>
        <Input id="t-vence" name="vence" type="datetime-local" />
      </div>

      {tipo === "tarea" && (
        // Lo mismo que acepta `revisarAdjunto` (FORMATOS_ADJUNTO y MAXIMO_MB_ADJUNTO).
        <CampoArchivo
          name="adjunto"
          tipo="documento"
          etiqueta={t("tasks.attachment")}
          extensiones={["pdf", "jpg", "jpeg", "png", "docx", "zip"]}
          maxMb={10}
          onSubiendoCambio={setSubiendo}
        />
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
  const [subiendo, setSubiendo] = useState(false);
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
      pending={pendiente || subiendo}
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
      {/* Lo mismo que acepta `publicarMaterialDeClase` (TIPOS_MATERIAL, MAXIMO_MATERIAL de 20 MB). */}
      <CampoArchivo
        name="archivo"
        tipo="documento"
        etiqueta={t("material.file")}
        extensiones={["pdf", "jpg", "jpeg", "png", "pptx", "docx"]}
        maxMb={20}
        onSubiendoCambio={setSubiendo}
      />
      {error && (
        <p role="alert" className="text-body rounded-control bg-tinta p-3 text-background">
          {error}
        </p>
      )}
    </SidePanelForm>
  );
}
