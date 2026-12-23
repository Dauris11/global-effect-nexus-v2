"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Circle, CircleStop, Hand, Maximize, MessageSquare, Mic, MicOff, MonitorUp, MoreHorizontal, NotebookPen, PhoneOff, Settings2, SmilePlus, Sparkles, Users, Video, VideoOff } from "@/components/ui/icon";
import { REACCIONES_SALA, type TipoGrabacion } from "@/lib/reuniones";

import { Control } from "./control";
import { ICONO_REACCION } from "./mosaico";
import type { PestanaPanel } from "./panel";
import type { Sala } from "./use-sala";

/**
 * La barra de la llamada. Cada botón lleva su nombre. En el teléfono quedan a la vista los cinco que más se usan y lo
 * demás va en «Más»; terminar es el único rojo y el más grande, a todo el ancho en el teléfono.
 */
export function Controles({
  sala, panel, abrir, sinLeer, dirige, notas, grabacion, pantallaCompleta, cerrando, colgar, terminar,
}: {
  sala: Sala;
  panel: PestanaPanel | null;
  abrir: (cual: PestanaPanel) => void;
  sinLeer: number;
  dirige: boolean;
  notas: { puede: boolean; hay: boolean; alternar: () => void };
  grabacion: { puede: boolean; grabando: boolean; ocupada: boolean; otro: boolean; iniciar: (tipo: TipoGrabacion) => void; detener: () => void };
  pantallaCompleta: () => void;
  cerrando: boolean;
  colgar: () => void;
  terminar: () => void;
}) {
  const t = useTranslations("salaNativa");
  const { mio } = sala;
  const rojo = "h-14 min-w-44 px-6 text-base max-sm:col-span-5 max-sm:w-full";
  const opcionesGrabar = (["video", "audio"] as const).map((tipo) => (
    <DropdownMenuItem key={tipo} onSelect={() => grabacion.iniciar(tipo)}>
      {tipo === "video" ? <Video /> : <Mic />}
      {t(`grabar.${tipo}`)}
    </DropdownMenuItem>
  ));
  const reacciones = REACCIONES_SALA.map((r) => {
    const Icono = ICONO_REACCION[r];

    return (
      <DropdownMenuItem key={r} onSelect={() => sala.reaccionar(r)}>
        <Icono />
        {t(`reacciones.${r}`)}
      </DropdownMenuItem>
    );
  });

  return (
    <div role="toolbar" aria-label={t("controles")} className="flex flex-wrap items-center justify-center gap-1.5 max-sm:grid max-sm:grid-cols-5 md:px-14">
      <Control icono={mio.mic ? Mic : MicOff} texto={t("corto.micro")} accion={mio.mic ? t("silenciar") : t("activarMicro")} apagado={!mio.mic} onClick={sala.alternarMicrofono} />
      <Control icono={mio.cam ? Video : VideoOff} texto={t("camara")} accion={mio.cam ? t("apagarCamara") : t("encenderCamara")} apagado={!mio.cam} onClick={() => void sala.alternarCamara()} />
      <Control icono={MonitorUp} texto={t("corto.pantalla")} accion={t("compartir")} activo={mio.pantalla} aria-pressed={mio.pantalla} onClick={() => void sala.alternarPantalla()} className="max-md:hidden" />
      <Control icono={Hand} texto={t("corto.mano")} accion={mio.mano ? t("bajarMano") : t("levantarMano")} activo={Boolean(mio.mano)} onClick={sala.alternarMano} className="max-sm:hidden" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Control icono={SmilePlus} texto={t("reaccionar")} className="max-sm:hidden" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="center">{reacciones}</DropdownMenuContent>
      </DropdownMenu>
      <Control icono={MessageSquare} texto={t("panel.chat")} accion={sinLeer > 0 ? t("chatSinLeer", { n: sinLeer }) : undefined} globo={sinLeer} activo={panel === "chat"} aria-pressed={panel === "chat"} onClick={() => abrir("chat")} />
      <Control icono={Users} texto={t("panel.personas")} accion={dirige ? t("personasYLista") : undefined} activo={panel === "personas"} aria-pressed={panel === "personas"} onClick={() => abrir("personas")} />
      {notas.puede && <Control icono={Sparkles} texto={t("corto.elly")} accion={mio.notas ? t("notas.parar") : t("notas.empezar")} activo={mio.notas} aria-pressed={mio.notas} onClick={notas.alternar} className="max-sm:hidden" />}
      {grabacion.puede &&
        (grabacion.grabando ? (
          <Control icono={CircleStop} texto={t("corto.parar")} accion={t("grabar.parar")} activo cargando={grabacion.ocupada} onClick={grabacion.detener} className="max-sm:hidden" />
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Control icono={Circle} texto={t("grabar.empezar")} cargando={grabacion.ocupada} disabled={grabacion.otro} className="max-sm:hidden" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="center">{opcionesGrabar}</DropdownMenuContent>
          </DropdownMenu>
        ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Control icono={MoreHorizontal} texto={t("corto.mas")} activo={panel === "ajustes" || panel === "notas"} />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="max-h-[70dvh] overflow-y-auto [&_[role=menuitem]]:min-h-11">
          <DropdownMenuItem onSelect={sala.alternarMano} className="sm:hidden">
            <Hand />
            {mio.mano ? t("bajarMano") : t("levantarMano")}
          </DropdownMenuItem>
          {notas.puede && (
            <DropdownMenuItem onSelect={notas.alternar} className="sm:hidden">
              <Sparkles />
              {mio.notas ? t("notas.parar") : t("notas.empezar")}
            </DropdownMenuItem>
          )}
          {grabacion.puede && !grabacion.otro && !grabacion.grabando && (["video", "audio"] as const).map((tipo) => (
            <DropdownMenuItem key={tipo} onSelect={() => grabacion.iniciar(tipo)} className="sm:hidden">
              <Circle />
              {t("corto.grabarTipo", { tipo: t(`grabar.${tipo}`).toLowerCase() })}
            </DropdownMenuItem>
          ))}
          {grabacion.grabando && (
            <DropdownMenuItem onSelect={grabacion.detener} className="sm:hidden">
              <CircleStop />
              {t("grabar.parar")}
            </DropdownMenuItem>
          )}
          {notas.hay && (
            <DropdownMenuItem onSelect={() => abrir("notas")}>
              <NotebookPen />
              {t("panel.notas")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => abrir("ajustes")}>
            <Settings2 />
            {t("panel.ajustes")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={pantallaCompleta} className="max-md:hidden">
            <Maximize />
            {t("pantallaCompleta")}
          </DropdownMenuItem>
          <div className="sm:hidden">{reacciones}</div>
        </DropdownMenuContent>
      </DropdownMenu>

      {dirige ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="danger-solid" cargando={cerrando} className={rojo}>
              <PhoneOff className="size-5" />
              {t("terminarReunion")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" className="[&_[role=menuitem]]:min-h-11">
            <DropdownMenuItem onSelect={terminar} className="font-semibold text-(--btn-danger-fg)">
              <PhoneOff />
              {t("terminarParaTodos")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={colgar}>{t("salirSolo")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button variant="danger-solid" onClick={colgar} className={rojo}>
          <PhoneOff className="size-5" />
          {t("salirReunion")}
        </Button>
      )}
    </div>
  );
}
