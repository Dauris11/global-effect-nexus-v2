"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { BotonAccion } from "@/components/configuracion/boton-accion-portada";
import { ErrorPortada, FOTO_DE_PORTADA } from "@/components/configuracion/formulario-anuncio";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Pencil, RotateCcw, Save, Video } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { EXTENSIONES_IMAGEN, EXTENSIONES_VIDEO, type FondoPortada } from "@/lib/landing";
import { guardarFondo, type EstadoAnuncio } from "@/server/landing/acciones";

/** Lo que se ve detrás de los anuncios, o solo si no hay ninguno. */
export function FondoHero({ fondo }: { fondo: FondoPortada }) {
  const t = useTranslations("announcements");
  const [abierto, setAbierto] = useState(false);
  const [vez, setVez] = useState(0);
  const propio = fondo.tipo === "foto" || fondo.video !== null || fondo.foto !== null;

  return (
    <section className="space-y-3">
      <h2 className="text-section font-semibold text-tinta">{t("bgTitle")}</h2>
      <Card className="flex-row flex-wrap items-center gap-4 p-4">
        {/* La foto del fondo: la propia o la original del portal. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={fondo.foto ?? "/media/landing/hero-desktop-poster.jpg"} alt="" loading="lazy" className="h-16 w-28 shrink-0 rounded-control object-cover" />
        <p className="min-w-0 flex-1 basis-48 font-semibold text-tinta">
          {t(fondo.tipo === "video" ? (fondo.video ? "bgVideoOwn" : "bgVideoOriginal") : fondo.foto ? "bgPhotoOwn" : "bgPhotoOriginal")}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {propio && <BotonAccion accion={guardarFondo} campos={{ original: "1" }} etiqueta={t("bgReset")} icono={RotateCcw} confirmacion={t("bgResetConfirm")} />}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setVez((v) => v + 1);
              setAbierto(true);
            }}
          >
            <Pencil className="size-4" />
            {t("bgChange")}
          </Button>
        </div>
      </Card>
      <FormularioFondo key={vez} abierto={abierto} fondo={fondo} alCerrar={() => setAbierto(false)} />
    </section>
  );
}

function FormularioFondo({ abierto, fondo, alCerrar }: { abierto: boolean; fondo: FondoPortada; alCerrar: () => void }) {
  const t = useTranslations("announcements");
  const [tipo, setTipo] = useState(fondo.tipo);
  const [conVideoNuevo, setConVideoNuevo] = useState(false);
  const [estado, setEstado] = useState<EstadoAnuncio>({ estado: "inicial" });
  const [guardando, iniciar] = useTransition();

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);

    iniciar(async () => {
      const res = await guardarFondo(estado, datos);

      setEstado(res);
      if (res.estado === "ok") alCerrar();
    });
  };

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={(si) => !si && alCerrar()}
      title={t("bgTitle")}
      icon={Video}
      submitLabel={t("save")}
      submitIcon={<Save className="size-4" />}
      pending={guardando}
      onSubmit={enviar}
    >
      <ErrorPortada estado={estado} />
      <div className="space-y-1.5">
        <Label htmlFor="fondo-tipo">{t("bgType")}</Label>
        <select id="fondo-tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value === "foto" ? "foto" : "video")} className="campo w-full">
          <option value="video">{t("bgVideo")}</option>
          <option value="foto">{t("bgPhoto")}</option>
        </select>
      </div>
      {tipo === "video" && <CampoArchivo name="video" tipo="portada" extensiones={EXTENSIONES_VIDEO} etiqueta={t("bgVideoFile")} onCambio={(r) => setConVideoNuevo(r.length > 0)} />}
      <CampoArchivo name="foto" tipo="portada" extensiones={EXTENSIONES_IMAGEN} etiqueta={t(tipo === "video" ? "bgPosterFile" : "bgPhotoFile")} requerido={tipo === "video" && conVideoNuevo && !fondo.foto} reducirImagenes={FOTO_DE_PORTADA} />
    </SidePanelForm>
  );
}
