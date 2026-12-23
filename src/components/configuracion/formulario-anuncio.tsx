"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Megaphone, Save } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { guardarAnuncio, type EstadoAnuncio } from "@/server/landing/acciones";
import type { AnuncioAdmin } from "@/server/landing/consultas";

/** Lo justo para llenar una pantalla ancha; más solo pesa en el teléfono de quien entra. */
export const FOTO_DE_PORTADA = { lado: 1920, calidad: 0.82 };

/** Alta y edición de un anuncio. En el alta se elige si sale ya en la portada; después se activa u oculta en la lista. */
export function FormularioAnuncio({ abierto, anuncio, alCerrar }: { abierto: boolean; anuncio: AnuncioAdmin | null; alCerrar: () => void }) {
  const t = useTranslations("announcements");
  const [estado, setEstado] = useState<EstadoAnuncio>({ estado: "inicial" });
  const [guardando, iniciar] = useTransition();

  // `onSubmit` y no `action`: React vacía el formulario tras una acción, y un rechazo borraría lo escrito.
  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);

    iniciar(async () => {
      const res = await guardarAnuncio(estado, datos);

      setEstado(res);
      if (res.estado === "ok") alCerrar();
    });
  };

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={(si) => !si && alCerrar()}
      title={t(anuncio ? "editTitle" : "newTitle")}
      icon={Megaphone}
      submitLabel={t("save")}
      submitIcon={<Save className="size-4" />}
      pending={guardando}
      onSubmit={enviar}
    >
      <ErrorPortada estado={estado} />
      <input type="hidden" name="id" value={anuncio?.id ?? ""} />

      <div className="space-y-1.5">
        <Label htmlFor="anuncio-titulo">{t("fieldTitle")} *</Label>
        <Input id="anuncio-titulo" name="titulo" required maxLength={160} defaultValue={anuncio?.titulo ?? ""} aria-invalid={estado.campo === "titulo" || undefined} />
      </div>

      <div className="space-y-3">
        <CampoArchivo name="medio" tipo="portada" etiqueta={t("fieldMedia")} reducirImagenes={FOTO_DE_PORTADA} />
        {anuncio?.medio && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name="quitar_medio" value="1" className="size-5 accent-marca-500" />
            {t("removeMedia")}
          </label>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="anuncio-modo">{t("fieldMode")}</Label>
        <select id="anuncio-modo" name="mostrar_texto" defaultValue={anuncio && !anuncio.mostrarTexto ? "0" : "1"} className="campo w-full">
          <option value="1">{t("modeText")}</option>
          <option value="0">{t("modePoster")}</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="anuncio-texto">{t("fieldText")}</Label>
        <Textarea id="anuncio-texto" name="texto" rows={3} maxLength={400} defaultValue={anuncio?.texto ?? ""} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="anuncio-boton">{t("fieldCtaText")}</Label>
          <Input id="anuncio-boton" name="cta_texto" maxLength={40} defaultValue={anuncio?.boton ?? ""} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="anuncio-enlace">{t("fieldCtaLink")}</Label>
          <Input id="anuncio-enlace" name="cta_enlace" maxLength={500} placeholder="https://" defaultValue={anuncio?.enlace ?? ""} aria-invalid={estado.campo === "enlace" || undefined} />
        </div>
      </div>

      {!anuncio && (
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="activo" value="1" defaultChecked className="size-5 accent-marca-500" />
          {t("showNow")}
        </label>
      )}
    </SidePanelForm>
  );
}

const ERRORES = { titulo: "errTitle", medio: "errMedia", enlace: "errLink", video: "errVideo", foto: "errPhoto" } as const;

export function ErrorPortada({ estado }: { estado: EstadoAnuncio }) {
  const t = useTranslations("announcements");

  if (["inicial", "ok", "eliminado"].includes(estado.estado)) return null;

  return (
    <p role="alert" className="rounded-control bg-tinta px-4 py-3 text-sm text-background">
      {estado.campo
        ? t(ERRORES[estado.campo])
        : t(estado.estado === "no_encontrado" ? "errNotFound" : estado.estado === "no_permitido" ? "errNotAllowed" : "errGeneric")}
    </p>
  );
}
