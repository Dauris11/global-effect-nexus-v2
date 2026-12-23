"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  AlertCircle, ChevronLeft, ChevronRight, Circle, CircleStop, Hand, Info, Maximize, MessageSquare, Mic, MicOff, MonitorUp, NotebookPen, PhoneOff, Settings2, SmilePlus, Sparkles, Users, Video, VideoOff, WifiOff,
} from "@/components/ui/icon";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useRouter } from "@/i18n/navigation";
import { REACCIONES_SALA, RECUADROS_POR_PAGINA } from "@/lib/reuniones";
import { cn } from "@/lib/utils";
import { cambiarEstadoLlamadaAction } from "@/server/reuniones/acciones";
import { alternarNotasAction } from "@/server/reuniones/sala-acciones";

import { ICONO_REACCION, Mosaico, Voces } from "./sala/mosaico";
import { Ajustes, Chat, NotasVivas, PanelSala, Personas, type PestanaPanel } from "./sala/panel";
import { Previa } from "./sala/previa";
import { useGrabacion } from "./sala/use-grabacion";
import { useNotas } from "./sala/use-notas";
import { useSala } from "./sala/use-sala";

/**
 * Sala nativa (rehecha el 22 dic 2026): la videollamada del portal. La conexión vive en `sala/use-sala.ts`, las notas
 * de Elly en `sala/use-notas.ts` y la grabación en `sala/use-grabacion.ts`; aquí solo se arma la pantalla.
 *
 * Grabar y tomar notas lo decide quien dirige la reunión, y TODOS lo ven mientras dura, también quien entra después:
 * el aviso sale de Presence, no de un mensaje suelto.
 */
export function SalaNativa({
  reunionId, titulo, horario, yo, servidoresIce, maximo, conServidor, clase, dirige, puedeGrabar, puedeNotas,
}: {
  reunionId: string;
  titulo: string;
  horario: string;
  yo: { id: string; nombre: string };
  servidoresIce: RTCIceServer[];
  maximo: number;
  conServidor: boolean;
  /** Página de la clase, si la sala es de una clase en línea: a dónde se vuelve. */
  clase: string | null;
  dirige: boolean;
  puedeGrabar: boolean;
  puedeNotas: boolean;
}) {
  const t = useTranslations("salaNativa");
  const idioma = useLocale() === "en" ? "en" : "es";
  const router = useRouter();
  const sala = useSala({ reunionId, yo, servidoresIce, maximo, conServidor, discreto: Boolean(clase) && !dirige });
  const { fase, personas, mio } = sala;
  const dentro = fase === "dentro";
  const [panel, setPanel] = useState<PestanaPanel | null>(null);
  const [fijada, setFijada] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  const [leidos, setLeidos] = useState(0);
  const [sinMiVoz, setSinMiVoz] = useState(false);
  const [errorNotas, setErrorNotas] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const escenario = useRef<HTMLDivElement>(null);

  const notasActivas = dentro && personas.some((p) => p.notas);
  const graban = dentro && personas.some((p) => p.graba);
  const notas = useNotas({ reunionId, idioma, activas: notasActivas && !sinMiVoz, micro: mio.mic, pista: sala.pistaMicro, alDecir: sala.decirFrase });
  const grabacion = useGrabacion({ reunionId, personas, alCambiar: (graba) => sala.cambiarMio({ graba }) });

  // Cuando la reunión termina, quien la dirige pasa directo al acta: ahí están la lista, la grabación y la minuta.
  useEffect(() => {
    if (fase !== "terminada") return;
    router.push(clase && !dirige ? clase : `/calendario/reuniones/acta/${reunionId}`);
    // La página de la clase ya se visitó al entrar: sin refrescarla seguiría ofreciendo la clase en vivo.
    router.refresh();
  }, [fase, reunionId, router, clase, dirige]);

  // Cerrar la pestaña grabando pierde el final: el navegador lo pregunta.
  const grabando = grabacion.tipo !== null;

  useEffect(() => {
    if (!grabando) return;
    const frenar = (e: BeforeUnloadEvent) => e.preventDefault();

    window.addEventListener("beforeunload", frenar);

    return () => window.removeEventListener("beforeunload", frenar);
  }, [grabando]);

  // Con mucha gente, la cuadrícula va por páginas: primero quien comparte o tiene la cámara encendida.
  const destacada = personas.find((p) => p.clave === fijada) ?? personas.find((p) => p.pantalla && !p.yo) ?? personas.find((p) => p.pantalla) ?? null;
  const resto = (destacada ? personas.filter((p) => p !== destacada) : personas).toSorted((a, b) => Number(b.yo) - Number(a.yo) || Number(b.cam) - Number(a.cam));
  const paginas = Math.max(1, Math.ceil(resto.length / RECUADROS_POR_PAGINA));
  const pag = Math.min(pagina, paginas - 1);
  const enVista = resto.slice(pag * RECUADROS_POR_PAGINA, (pag + 1) * RECUADROS_POR_PAGINA);
  const fuera = personas.filter((p) => p.habla && !p.yo && p !== destacada && !enVista.includes(p));
  const { mirar } = sala;
  const clavesEnVista = enVista.map((p) => p.clave).join(" ");
  const grande = destacada?.clave ?? null;

  useEffect(() => {
    if (dentro) mirar(clavesEnVista ? clavesEnVista.split(" ") : [], grande);
  }, [dentro, clavesEnVista, grande, mirar]);

  if (!dentro) return <Previa volver={clase} sala={sala} titulo={titulo} horario={horario} nombre={yo.nombre} maximo={maximo} />;

  const sinLeer = panel === "chat" ? 0 : sala.chat.filter((m) => !m.mio).length - leidos;
  const abrir = (cual: PestanaPanel) => {
    // Lo recibido hasta ahora queda leído tanto al abrir el chat como al cerrarlo.
    setLeidos(sala.chat.filter((m) => !m.mio).length);
    setPanel((p) => (p === cual ? null : cual));
  };
  const alternarNotas = async () => {
    const encender = !mio.notas;
    const r = await alternarNotasAction(reunionId, encender).catch(() => ({ error: "error" as const }));

    setErrorNotas(Boolean(r.error));
    if (r.error) return;
    sala.cambiarMio({ notas: encender });
    if (encender) setPanel("notas");
  };
  const colgar = async () => {
    if (grabando) await grabacion.detener();
    if (mio.notas) await alternarNotasAction(reunionId, false).catch(() => undefined);
    sala.cambiarMio({ notas: false });
    sala.salir();
  };
  const terminar = async () => {
    setCerrando(true);
    if (grabando) await grabacion.detener();
    // Primero se cierra en la base: al avisar, los demás vuelven a su clase y ahí ya tiene que salir terminada.
    await cambiarEstadoLlamadaAction(reunionId, "realizada").catch(() => undefined);
    await sala.terminarParaTodos();
    router.refresh();
  };

  const reaccionDe = (clave: string) => sala.reacciones.findLast((r) => r.de === clave)?.reaccion;
  const mosaico = (p: (typeof personas)[number], className?: string) => (
    <Mosaico key={p.clave} persona={p} reaccion={reaccionDe(p.clave)} fijada={fijada === p.clave} alFijar={() => setFijada((f) => (f === p.clave ? null : p.clave))} className={className} />
  );
  const total = personas.length;
  const aviso = grabacion.error ? t(`grabar.errores.${grabacion.error}`) : errorNotas ? t("notas.error") : sala.meSilenciaron ? t("teSilenciaron") : null;

  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[26rem] flex-col gap-3 py-2 max-md:h-[calc(100dvh-11rem)]">
      <Voces personas={personas} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-section truncate font-semibold text-tinta">{titulo}</h1>
          <p className="text-meta text-tinta-2">{t("personas", { n: total, maximo })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="status">
          {sala.reconectando && (
            <span className="text-label flex items-center gap-1.5 rounded-full bg-tinta px-3 py-1 font-medium text-background">
              <WifiOff className="size-4" />
              {t("reconectando")}
            </span>
          )}
          {graban && (
            <span className="text-label flex items-center gap-1.5 rounded-full bg-tinta px-3 py-1 font-medium text-background">
              <Circle className="size-4 fill-current motion-safe:animate-pulse" />
              {t("grabar.aviso")}
              {grabando && <Cronometro desde={grabacion.desde} />}
            </span>
          )}
          {notasActivas && (
            <span className="text-label flex items-center gap-1.5 rounded-full bg-marca-50 px-3 py-1 font-medium text-marca-700">
              <Sparkles className="size-4" />
              {t("notas.aviso")}
            </span>
          )}
        </div>
      </div>

      {aviso && (
        <p role="alert" className="text-label flex flex-wrap items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
          <AlertCircle className="size-4 shrink-0" />
          {aviso}
          {grabacion.rescate && (
            <a href={grabacion.rescate.url} download={grabacion.rescate.nombre} className="font-semibold underline">
              {t("grabar.bajarCopia")}
            </a>
          )}
        </p>
      )}

      <div className="flex min-h-0 flex-1 gap-3">
        <div ref={escenario} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 bg-background">
          {destacada ? (
            <>
              {mosaico(destacada, "flex-1")}
              {enVista.length > 0 && <div className="flex h-24 shrink-0 gap-2 overflow-x-auto md:h-32">{enVista.map((p) => mosaico(p, "aspect-video h-full shrink-0"))}</div>}
            </>
          ) : (
            <div className={cn("grid min-h-0 flex-1 auto-rows-fr gap-2", enVista.length === 1 ? "grid-cols-1" : enVista.length === 2 ? "grid-cols-1 sm:grid-cols-2" : enVista.length <= 4 ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-3")}>
              {enVista.map((p) => mosaico(p))}
            </div>
          )}
          {(paginas > 1 || fuera.length > 0) && (
            <div className="flex shrink-0 items-center justify-center gap-3">
              {paginas > 1 && (
                <>
                  <Button variant="ghost" size="icon-lg" onClick={() => setPagina(pag - 1)} disabled={pag === 0} aria-label={t("paginaAnterior")}>
                    <ChevronLeft />
                  </Button>
                  <span className="text-label text-tinta-2 tabular-nums">{t("pagina", { n: pag + 1, total: paginas })}</span>
                  <Button variant="ghost" size="icon-lg" onClick={() => setPagina(pag + 1)} disabled={pag === paginas - 1} aria-label={t("paginaSiguiente")}>
                    <ChevronRight />
                  </Button>
                </>
              )}
              {fuera.length > 0 && (
                <span className="text-label flex min-w-0 items-center gap-1.5 font-medium text-marca-700">
                  <Mic className="size-4 shrink-0" />
                  <span className="truncate">{t("habla", { nombre: fuera.map((p) => p.nombre).join(", ") })}</span>
                </span>
              )}
            </div>
          )}
          {total === 1 && <p className="text-body text-center text-tinta-2">{t("solo")}</p>}
        </div>

        {panel && (
          <PanelSala pestana={panel} alCerrar={() => abrir(panel)}>
            {panel === "chat" && <Chat mensajes={sala.chat} escribir={sala.escribir} />}
            {panel === "personas" && <Personas sala={sala} reunionId={reunionId} dirige={dirige} />}
            {panel === "ajustes" && <Ajustes sala={sala} />}
            {panel === "notas" && (
              <NotasVivas frases={sala.frases} activas={notasActivas}>
                {notasActivas && (
                  <>
                    <p className="text-meta flex items-start gap-1.5 text-tinta-2">
                      <Info className="mt-0.5 size-4 shrink-0" />
                      {sinMiVoz ? t("notas.sinMiVoz") : !notas.soporta || notas.error ? t("notas.noOye") : !mio.mic ? t("notas.enSilencio") : notas.parcial || t("notas.comoFunciona")}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setSinMiVoz((v) => !v)}>
                      {sinMiVoz ? <Mic className="size-4" /> : <MicOff className="size-4" />}
                      {sinMiVoz ? t("notas.incluirme") : t("notas.excluirme")}
                    </Button>
                  </>
                )}
              </NotasVivas>
            )}
          </PanelSala>
        )}
      </div>

      {/* Controles abajo y centrados, de 44 px, como en cualquier app de llamadas. */}
      <div role="toolbar" aria-label={t("controles")} className="flex flex-wrap items-center justify-center gap-2 md:px-14">
        <Button variant={mio.mic ? "outline" : "default"} size="icon-lg" onClick={sala.alternarMicrofono} title={mio.mic ? t("silenciar") : t("activarMicro")} aria-label={mio.mic ? t("silenciar") : t("activarMicro")} aria-pressed={!mio.mic}>
          {mio.mic ? <Mic /> : <MicOff />}
        </Button>
        <Button variant={mio.cam ? "outline" : "default"} size="icon-lg" onClick={() => void sala.alternarCamara()} title={mio.cam ? t("apagarCamara") : t("encenderCamara")} aria-label={mio.cam ? t("apagarCamara") : t("encenderCamara")} aria-pressed={!mio.cam}>
          {mio.cam ? <Video /> : <VideoOff />}
        </Button>
        <Button variant={mio.pantalla ? "default" : "outline"} size="icon-lg" onClick={() => void sala.alternarPantalla()} title={t("compartir")} aria-label={t("compartir")} aria-pressed={mio.pantalla} className="max-md:hidden">
          <MonitorUp />
        </Button>
        <Button variant={mio.mano ? "default" : "outline"} size="icon-lg" onClick={sala.alternarMano} title={mio.mano ? t("bajarMano") : t("levantarMano")} aria-label={mio.mano ? t("bajarMano") : t("levantarMano")} aria-pressed={Boolean(mio.mano)}>
          <Hand />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon-lg" title={t("reaccionar")} aria-label={t("reaccionar")}>
              <SmilePlus />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="center" className="flex min-w-0 gap-1 rounded-full">
            {REACCIONES_SALA.map((r) => {
              const Icono = ICONO_REACCION[r];

              return (
                <DropdownMenuItem key={r} onSelect={() => sala.reaccionar(r)} aria-label={t(`reacciones.${r}`)} title={t(`reacciones.${r}`)} className="size-11 justify-center rounded-full">
                  <Icono className="size-5" />
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant={panel === "chat" ? "default" : "outline"} size="icon-lg" onClick={() => abrir("chat")} title={t("panel.chat")} aria-label={sinLeer > 0 ? t("chatSinLeer", { n: sinLeer }) : t("panel.chat")} aria-pressed={panel === "chat"} className="relative">
          <MessageSquare />
          {sinLeer > 0 && <span className="text-meta absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-tinta px-1 font-semibold text-background">{sinLeer}</span>}
        </Button>
        <Button variant={panel === "personas" ? "default" : "outline"} size="icon-lg" onClick={() => abrir("personas")} title={dirige ? t("personasYLista") : t("panel.personas")} aria-label={dirige ? t("personasYLista") : t("panel.personas")} aria-pressed={panel === "personas"}>
          <Users />
        </Button>
        {(notasActivas || sala.frases.length > 0) && (
          <Button variant={panel === "notas" ? "default" : "outline"} size="icon-lg" onClick={() => abrir("notas")} title={t("panel.notas")} aria-label={t("panel.notas")} aria-pressed={panel === "notas"}>
            <NotebookPen />
          </Button>
        )}
        <Button variant={panel === "ajustes" ? "default" : "outline"} size="icon-lg" onClick={() => abrir("ajustes")} title={t("panel.ajustes")} aria-label={t("panel.ajustes")} aria-pressed={panel === "ajustes"}>
          <Settings2 />
        </Button>
        <Button variant="outline" size="icon-lg" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : escenario.current?.requestFullscreen?.())} title={t("pantallaCompleta")} aria-label={t("pantallaCompleta")} className="max-md:hidden">
          <Maximize />
        </Button>

        {dirige && puedeNotas && (
          <Button variant={mio.notas ? "default" : "outline"} size="lg" onClick={() => void alternarNotas()} aria-pressed={mio.notas}>
            <Sparkles className="size-4" />
            {mio.notas ? t("notas.parar") : t("notas.empezar")}
          </Button>
        )}
        {puedeGrabar &&
          (grabando ? (
            <Button size="lg" onClick={() => void grabacion.detener()} cargando={grabacion.ocupada}>
              <CircleStop className="size-4" />
              {t("grabar.parar")}
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="lg" cargando={grabacion.ocupada} disabled={graban}>
                  <Circle className="size-4" />
                  {t("grabar.empezar")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="center">
                <DropdownMenuItem onSelect={() => void grabacion.iniciar("video")}>
                  <Video />
                  {t("grabar.video")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void grabacion.iniciar("audio")}>
                  <Mic />
                  {t("grabar.audio")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ))}

        {dirige ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="lg" cargando={cerrando} className="bg-tinta text-background hover:bg-tinta/90">
                <PhoneOff className="size-4" />
                {t("salir")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end">
              <DropdownMenuItem onSelect={() => void colgar()}>{t("salirSolo")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void terminar()}>{t("terminarParaTodos")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button size="lg" onClick={() => void colgar()} className="bg-tinta text-background hover:bg-tinta/90">
            <PhoneOff className="size-4" />
            {t("salir")}
          </Button>
        )}
      </div>
    </div>
  );
}

function Cronometro({ desde }: { desde: number }) {
  const [segundos, setSegundos] = useState(0);

  useEffect(() => {
    const reloj = setInterval(() => setSegundos(Math.floor((Date.now() - desde) / 1000)), 1000);

    return () => clearInterval(reloj);
  }, [desde]);

  return <span className="font-mono tabular-nums">{`${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`}</span>;
}
