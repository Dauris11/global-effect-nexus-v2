"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { AvatarPersona } from "@/components/app/avatar-persona";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowLeft, Mic, MicOff, Video, VideoOff } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { clasesDeClave } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

import { Control } from "./control";
import type { Sala } from "./use-sala";

/** Antes de entrar: verse, comprobar que el micrófono oye y elegir con qué cámara y micrófono. */
export function Previa({ sala, titulo, horario, nombre, maximo, volver, invitado }: { invitado: boolean; sala: Sala; volver: string | null; titulo: string; horario: string; nombre: string; maximo: number }) {
  const t = useTranslations("salaNativa");
  const video = useRef<HTMLVideoElement>(null);
  const { fase, permiso, local, mio, nivelPropio } = sala;
  const cerrada = fase === "llena" || fase === "sin_acceso";
  const aviso =
    fase === "llena" ? t("llena", { n: maximo })
    : fase === "sin_acceso" ? t(invitado ? "teSacaron" : "sinAcceso")
    : fase === "error" ? t("error")
    : permiso === "sin_micro" ? t("sinMicro")
    : permiso === "sin_camara" ? t("sinCamara")
    : null;

  useEffect(() => {
    if (video.current && video.current.srcObject !== local) video.current.srcObject = local;
  }, [local]);

  return (
    <div className="mx-auto grid max-w-4xl items-center gap-6 py-6 md:grid-cols-[3fr_2fr]">
      <div className="space-y-3">
        <div className="escenario-llamada dark relative aspect-video overflow-hidden rounded-hoja bg-card text-foreground">
          <video ref={video} autoPlay playsInline muted className={cn("size-full -scale-x-100 object-cover", !mio.cam && "invisible")} />
          {!mio.cam && (
            <div className={cn("absolute inset-0 flex items-center justify-center", clasesDeClave(nombre).suave)}>
              <AvatarPersona nombre={nombre} url={null} tamano="lg" className="scale-[2]" />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
            <Control icono={mio.mic ? Mic : MicOff} texto={t("corto.micro")} accion={mio.mic ? t("silenciar") : t("activarMicro")} apagado={!mio.mic} onClick={sala.alternarMicrofono} />
            <Control icono={mio.cam ? Video : VideoOff} texto={t("camara")} accion={mio.cam ? t("apagarCamara") : t("encenderCamara")} apagado={!mio.cam} onClick={() => void sala.alternarCamara()} />
          </div>
        </div>
        <Nivel leer={nivelPropio} etiqueta={t("nivelMicro")} />
        <Dispositivos sala={sala} />
      </div>

      <div className="flex flex-col gap-4">
        <div className="space-y-1">
          <h1 className="text-page font-semibold text-tinta">{titulo}</h1>
          <p className="text-body text-tinta-2">{horario}</p>
        </div>
        <p className="text-body text-tinta-2">{t("previa", { n: maximo })}</p>
        {aviso && (
          <p role="alert" className="flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-sm text-background">
            <AlertCircle className="size-4 shrink-0" />
            {aviso}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {!cerrada && (
            <Button size="lg" onClick={() => void sala.entrar()} cargando={fase === "entrando"} disabled={permiso === "pidiendo"}>
              <Video className="size-4" />
              {permiso === "sin_micro" ? t("entrarAOir") : t("entrar")}
            </Button>
          )}
          {permiso === "sin_micro" && !cerrada && (
            <Button size="lg" variant="outline" onClick={() => void sala.reintentarMedios()}>
              {t("reintentarPermiso")}
            </Button>
          )}
          {!invitado && (
          <Button asChild variant="outline" size="lg">
            <Link href={volver ?? "/calendario/reuniones"}>
              <ArrowLeft className="size-4" />
              {volver ? t("volverClase") : t("volver")}
            </Link>
          </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Barra del micrófono. Se pinta directo en el DOM: diez cambios por segundo no tienen por qué pasar por React. */
function Nivel({ leer, etiqueta }: { leer: () => number; etiqueta: string }) {
  const barra = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const reloj = setInterval(() => {
      if (barra.current) barra.current.style.transform = `scaleX(${Math.min(1, leer() * 6)})`;
    }, 100);

    return () => clearInterval(reloj);
  }, [leer]);

  return (
    <div className="flex items-center gap-2 text-tinta-2">
      <Mic className="size-4" aria-hidden />
      <span role="img" aria-label={etiqueta} className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <span ref={barra} className="block h-full origin-left bg-marca-500 transition-transform duration-100" style={{ transform: "scaleX(0)" }} />
      </span>
    </div>
  );
}

export function Dispositivos({ sala }: { sala: Sala }) {
  const t = useTranslations("salaNativa");
  const actual = (tipo: "audio" | "video") => (tipo === "audio" ? sala.local?.getAudioTracks() : sala.local?.getVideoTracks())?.[0]?.getSettings().deviceId ?? "";

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {([["audioinput", "microfono", "audio"], ["videoinput", "camara", "video"]] as const).map(([clase, clave, tipo]) => {
        const lista = sala.dispositivos.filter((d) => d.kind === clase);

        if (lista.length === 0) return null;

        return (
          <label key={clase} className="text-label block space-y-1 text-tinta-2">
            <span>{t(clave)}</span>
            <select className="campo w-full" value={actual(tipo)} onChange={(e) => void sala.elegir(clase, e.target.value)}>
              {!actual(tipo) && <option value="">{t("elegirDispositivo")}</option>}
              {lista.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `${t(clave)} ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </div>
  );
}
