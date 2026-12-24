"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Circle, Info, Maximize, Mic, MicOff, Minimize, Minimize2, PictureInPicture2, Sparkles, WifiOff } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import { RECUADROS_POR_PAGINA } from "@/lib/reuniones";
import { cn } from "@/lib/utils";
import { cambiarEstadoLlamadaAction } from "@/server/reuniones/acciones";
import { alternarNotasAction } from "@/server/reuniones/sala-acciones";

import { CompartirEnlace } from "./compartir-enlace";
import { Controles } from "./sala/controles";
import { EnEspera } from "./sala/en-espera";
import { MarcoFlotante, MiniSala } from "./sala/mini-sala";
import { Mosaico, Voces } from "./sala/mosaico";
import { Ajustes, Chat, NotasVivas, PanelSala, Personas, type PestanaPanel } from "./sala/panel";
import { Previa } from "./sala/previa";
import { useGrabacion } from "./sala/use-grabacion";
import { useNotas } from "./sala/use-notas";
import { usePantallaCompleta } from "./sala/use-pantalla-completa";
import { useSala, type FaseSala } from "./sala/use-sala";
import { useVentanaExterna } from "./sala/use-ventana-externa";

/**
 * Sala nativa (rehecha el 22 dic 2026): la videollamada del portal. La conexión vive en `sala/use-sala.ts`, las notas
 * de Elly en `sala/use-notas.ts` y la grabación en `sala/use-grabacion.ts`; aquí solo se arma la pantalla.
 *
 * En el portal la monta `llamada/anfitrion.tsx`, que la mantiene viva al cambiar de pantalla: entera en su página y,
 * con `mini`, en una ventana flotante. Todo lo que no es pintar (conexión, voces, grabación, notas) queda fuera de esa
 * diferencia. Al invitado sin cuenta se la pinta directamente su página.
 *
 * Grabar y tomar notas lo decide quien dirige la reunión, y TODOS lo ven mientras dura, también quien entra después:
 * el aviso sale de Presence, no de un mensaje suelto.
 */
export function SalaNativa({
  reunionId, titulo, horario, yo, servidoresIce, maximo, conServidor, clase, dirige, admite, puedeGrabar, puedeNotas, invitado = false, mini = false, volver, alCambiarFase,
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
  /** Puede compartir el enlace y admitir a quien espera. */
  admite: boolean;
  /** Entró por el enlace sin cuenta: no tiene páginas del portal a las que volver. */
  invitado?: boolean;
  puedeGrabar: boolean;
  puedeNotas: boolean;
  /** Flotando sobre otra pantalla del portal. */
  mini?: boolean;
  /** Abrir de nuevo la página de la sala. */
  volver?: () => void;
  alCambiarFase?: (fase: FaseSala) => void;
}) {
  const t = useTranslations("salaNativa");
  const idioma = useLocale() === "en" ? "en" : "es";
  const router = useRouter();
  const avisar = useToast();
  const sala = useSala({ reunionId, yo, servidoresIce, maximo, conServidor, discreto: Boolean(clase) && !dirige, invitado });
  const { fase, personas, mio } = sala;
  const dentro = fase === "dentro";
  const [panel, setPanel] = useState<PestanaPanel | null>(null);
  const [fijada, setFijada] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  const [leidos, setLeidos] = useState(0);
  const [sinMiVoz, setSinMiVoz] = useState(false);
  const [errorNotas, setErrorNotas] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [ultimaVoz, setUltimaVoz] = useState<string | null>(null);
  const ventana = useVentanaExterna(dentro);
  const { completa, controlesVisibles, alternar: alternarCompleta, sala: marcoSala, gestos } = usePantallaCompleta(dentro && !mini);

  const notasActivas = dentro && personas.some((p) => p.notas);
  const graban = dentro && personas.some((p) => p.graba);
  const notas = useNotas({ reunionId, idioma, activas: notasActivas && !sinMiVoz, micro: mio.mic, pista: sala.pistaMicro, alDecir: sala.decirFrase });
  const grabacion = useGrabacion({ reunionId, personas, alCambiar: (graba) => sala.cambiarMio({ graba }) });

  useEffect(() => alCambiarFase?.(fase), [fase, alCambiarFase]);

  // Flotando no se lleva a nadie a otra pantalla: puede tener un formulario a medias. Se le dice y ya.
  useEffect(() => {
    if (!mini) return;
    if (fase === "terminada") avisar({ titulo: t("espera.termino"), accion: { etiqueta: t("mini.verActa"), href: clase && !dirige ? clase : `/calendario/reuniones/acta/${reunionId}` } });
    else if (fase === "error" || fase === "sin_acceso" || fase === "llena") avisar({ titulo: t("mini.seCorto") });
  }, [mini, fase, avisar, t, clase, dirige, reunionId]);

  // Cuando la reunión termina, quien la dirige pasa directo al acta: ahí están la lista, la grabación y la minuta.
  useEffect(() => {
    if (fase !== "terminada" || invitado || mini) return;
    router.push(clase && !dirige ? clase : `/calendario/reuniones/acta/${reunionId}`);
    // La página de la clase ya se visitó al entrar: sin refrescarla seguiría ofreciendo la clase en vivo.
    router.refresh();
  }, [fase, reunionId, router, clase, dirige, invitado, mini]);

  const grabando = grabacion.tipo !== null;

  // Cerrar la pestaña o recargar corta la llamada (y pierde el final de una grabación): el navegador lo pregunta.
  useEffect(() => {
    if (!dentro) return;
    const frenar = (e: BeforeUnloadEvent) => e.preventDefault();

    window.addEventListener("beforeunload", frenar);

    return () => window.removeEventListener("beforeunload", frenar);
  }, [dentro]);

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
  // En pequeño cabe una persona: quien comparte su pantalla o, si no, quien habla (y se queda la última que habló).
  const voz = personas.find((p) => p.habla && !p.yo)?.clave;

  if (voz && voz !== ultimaVoz) setUltimaVoz(voz);
  const otras = personas.filter((p) => !p.yo);
  const enMini = otras.find((p) => p.pantalla) ?? otras.find((p) => p.clave === ultimaVoz) ?? otras.find((p) => p.cam) ?? otras[0] ?? personas[0];
  const claveMini = enMini.clave;

  useEffect(() => {
    if (!dentro) return;
    // La grabación dibuja lo que se está recibiendo: mientras se graba se sigue pidiendo a todos aunque se vea en pequeño.
    if (mini && !grabando) return mirar([claveMini], null);
    const claves = clavesEnVista ? clavesEnVista.split(" ") : [];

    mirar(ventana.ventana && !claves.includes(claveMini) ? [...claves, claveMini] : claves, grande);
  }, [dentro, clavesEnVista, grande, mirar, mini, grabando, claveMini, ventana.ventana]);

  if (fase === "terminada" && invitado) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <CheckCircle2 className="size-6 text-marca-600" aria-hidden />
        <h1 className="text-page font-semibold text-tinta">{t("espera.termino")}</h1>
        <p className="text-body text-tinta-2">{t("espera.gracias")}</p>
      </div>
    );
  }
  if (!dentro) return <Previa invitado={invitado} volver={clase} sala={sala} titulo={titulo} horario={horario} nombre={yo.nombre} maximo={maximo} />;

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

  const enPequeno = (fuera: boolean) => (
    <MiniSala
      fuera={fuera}
      sala={sala}
      persona={enMini}
      reaccion={reaccionDe(claveMini)}
      titulo={titulo}
      sinLeer={sinLeer}
      graban={graban}
      notas={notasActivas}
      aviso={aviso}
      volver={() => {
        ventana.cerrar();
        window.focus();
        if (mini) volver?.();
      }}
      sacar={!fuera && ventana.soporta ? () => void ventana.abrir() : undefined}
      colgar={() => void colgar()}
    >
      {mini && admite && <EnEspera reunionId={reunionId} />}
    </MiniSala>
  );
  const flotante = cn("transition-opacity duration-200", completa && "absolute z-10", completa && panel && "lg:right-[24rem]", !controlesVisibles && "pointer-events-none opacity-0");
  const pastilla = "text-label flex items-center gap-1.5 rounded-full border border-linea bg-card px-3 py-1 font-medium text-tinta";

  return (
    <>
      <Voces personas={personas} />
      {ventana.ventana && createPortal(enPequeno(true), ventana.ventana.document.body)}
      {mini ? !ventana.ventana && <MarcoFlotante>{enPequeno(false)}</MarcoFlotante> : (
    <div
      ref={marcoSala}
      {...gestos}
      className={cn(
        "escenario-llamada dark flex flex-col gap-2 bg-background text-foreground",
        completa ? cn("fixed inset-0 z-50 p-2", !controlesVisibles && "cursor-none") : "relative h-[calc(100dvh-11.5rem)] min-h-[28rem] rounded-hoja border border-linea p-2 max-md:h-[calc(100dvh-11rem)] sm:p-3",
      )}
    >
      <div data-flotante className={cn("flex items-center justify-between gap-2", flotante, completa && "inset-x-0 top-0 p-4")}>
        <div className={cn("min-w-0 px-1", completa && "rounded-card border border-linea bg-card px-4 py-2")}>
          <h1 className="text-section truncate font-semibold text-tinta">{titulo}</h1>
          <p className="text-meta text-tinta-2">{t("personas", { n: total, maximo })}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {admite && <CompartirEnlace compacto reunionId={reunionId} titulo={titulo} />}
          {ventana.soporta && (
            <Button type="button" variant="outline" size="icon-lg" onClick={() => void ventana.abrir()} aria-label={t("mini.sacar")} title={t("mini.sacar")} aria-pressed={Boolean(ventana.ventana)}>
              <PictureInPicture2 />
            </Button>
          )}
          {!invitado && (
            <Button type="button" variant="outline" size="icon-lg" onClick={() => router.push(clase ?? "/calendario/reuniones")} aria-label={t("mini.seguir")} title={t("mini.seguir")}>
              <Minimize2 />
            </Button>
          )}
          <Button type="button" variant="outline" size={completa ? "lg" : "icon-lg"} className={completa ? "max-sm:w-11 max-sm:px-0" : undefined} onClick={alternarCompleta} aria-label={completa ? undefined : t("pantallaCompleta")} title={completa ? undefined : t("pantallaCompleta")}>
            {completa ? <Minimize /> : <Maximize />}
            {completa && <span className="max-sm:sr-only">{t("salirCompleta")}</span>}
          </Button>
        </div>
      </div>

      {/* Que se graba o se toman notas se tiene que ver SIEMPRE: no se esconde con los controles. */}
      <div className={cn("flex flex-wrap items-center gap-2 empty:hidden", completa && "pointer-events-none absolute top-24 left-4 z-10")} role="status">
        {sala.reconectando && (
          <span className={pastilla}>
            <WifiOff className="size-4" />
            {t("reconectando")}
          </span>
        )}
        {graban && (
          <span className={pastilla}>
            <Circle className="size-4 fill-current motion-safe:animate-pulse" />
            {t("grabar.aviso")}
            {grabando && <Cronometro desde={grabacion.desde} />}
          </span>
        )}
        {notasActivas && (
          <span className={cn(pastilla, "text-marca-700")}>
            <Sparkles className="size-4" />
            {t("notas.aviso")}
          </span>
        )}
      </div>

      {admite && <EnEspera reunionId={reunionId} />}
      {aviso && (
        <p role="alert" className="text-label flex flex-wrap items-center gap-2 rounded-control border border-linea bg-card px-3 py-2 text-tinta">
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
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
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
            {panel === "personas" && <Personas sala={sala} reunionId={reunionId} dirige={dirige} admite={admite} />}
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

      <div data-flotante className={cn(flotante, completa ? "inset-x-0 bottom-0 flex justify-center p-4 max-sm:p-2" : undefined)}>
      <div className={cn(completa && "rounded-hoja border border-linea bg-card p-2 max-sm:w-full")}>
      <Controles
        sala={sala}
        panel={panel}
        abrir={abrir}
        sinLeer={sinLeer}
        dirige={dirige}
        notas={{ puede: dirige && puedeNotas, hay: notasActivas || sala.frases.length > 0, alternar: () => void alternarNotas() }}
        grabacion={{ puede: puedeGrabar, grabando, ocupada: grabacion.ocupada, otro: graban, iniciar: (tipo) => void grabacion.iniciar(tipo), detener: () => void grabacion.detener() }}
        cerrando={cerrando}
        colgar={() => void colgar()}
        terminar={() => void terminar()}
      />
      </div>
      </div>
    </div>
      )}
    </>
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
