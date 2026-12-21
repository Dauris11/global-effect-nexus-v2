"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { AvatarPersona } from "@/components/app/avatar-persona";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  ArrowLeft,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
} from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/**
 * Sala nativa (21 dic 2026): videollamada de navegador a navegador, sin Meet ni Zoom.
 *
 * - Cada par de personas tiene su `RTCPeerConnection` (malla): por eso el tope de `maximo`, cada uno sube su video a
 *   todos los demás.
 * - La señal (ofertas, respuestas, candidatos) viaja por el canal PRIVADO `sala:<reunión>` de Supabase Realtime, que
 *   la base solo abre a los convocados (0213). Quién está dentro lo dice Presence.
 * - Negociación «educada» (patrón perfect negotiation): los dos lados pueden ofrecer; si chocan, cede el educado (el
 *   de clave mayor). Así no hay que decidir quién llama primero.
 * - Al salir o cerrar la página se paran cámara y micrófono y se cierran las conexiones.
 */

type Par = {
  pc: RTCPeerConnection;
  nombre: string;
  educado: boolean;
  ofreciendo: boolean;
  ignorarOferta: boolean;
  stream: MediaStream | null;
  estado: RTCPeerConnectionState;
};

type VistaPar = { clave: string; nombre: string; stream: MediaStream | null; estado: RTCPeerConnectionState };

type Senal = { de: string; para: string; descripcion?: RTCSessionDescriptionInit; candidato?: RTCIceCandidateInit };

type Fase = "previa" | "entrando" | "dentro" | "llena" | "sin_acceso" | "sin_camara" | "error";

export function SalaNativa({
  reunionId,
  titulo,
  horario,
  yo,
  servidoresIce,
  maximo,
}: {
  reunionId: string;
  titulo: string;
  horario: string;
  yo: { id: string; nombre: string };
  servidoresIce: RTCIceServer[];
  maximo: number;
}) {
  const t = useTranslations("salaNativa");
  const [fase, setFase] = useState<Fase>("previa");
  const [vista, setVista] = useState<VistaPar[]>([]);
  const [microfono, setMicrofono] = useState(true);
  const [camara, setCamara] = useState(true);
  const [compartiendo, setCompartiendo] = useState(false);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [tieneCamara, setTieneCamara] = useState(true);

  // Lo vivo de la llamada va en refs: cambia en eventos de red, no en el render.
  const pares = useRef(new Map<string, Par>());
  const canal = useRef<RealtimeChannel | null>(null);
  const flujoLocal = useRef<MediaStream | null>(null);
  const pantalla = useRef<MediaStreamTrack | null>(null);
  // Una entrada = una presencia: la misma persona en dos pestañas son dos participantes distintos. Se crea al entrar.
  const miClave = useRef("");

  const refrescar = () =>
    setVista([...pares.current.entries()].map(([clave, p]) => ({ clave, nombre: p.nombre, stream: p.stream, estado: p.estado })));

  const enviar = (para: string, datos: Omit<Senal, "de" | "para">) => {
    void canal.current?.send({ type: "broadcast", event: "senal", payload: { de: miClave.current, para, ...datos } });
  };

  const cerrarPar = (clave: string) => {
    pares.current.get(clave)?.pc.close();
    pares.current.delete(clave);
    refrescar();
  };

  const crearPar = (clave: string, nombre: string): Par => {
    const pc = new RTCPeerConnection({ iceServers: servidoresIce });
    const par: Par = { pc, nombre, educado: miClave.current > clave, ofreciendo: false, ignorarOferta: false, stream: null, estado: "new" };

    pares.current.set(clave, par);
    const flujo = flujoLocal.current;
    if (flujo) for (const pista of flujo.getTracks()) pc.addTrack(pista, flujo);
    // Si ya se comparte pantalla al entrar alguien nuevo, le llega la pantalla en lugar de la cámara.
    if (pantalla.current) {
      const emisor = pc.getSenders().find((s) => s.track?.kind === "video");
      if (emisor) void emisor.replaceTrack(pantalla.current);
      else if (flujo) pc.addTrack(pantalla.current, flujo);
    }

    pc.ontrack = ({ streams }) => {
      par.stream = streams[0] ?? null;
      refrescar();
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) enviar(clave, { candidato: candidate.toJSON() });
    };
    pc.onnegotiationneeded = async () => {
      try {
        par.ofreciendo = true;
        await pc.setLocalDescription();
        if (pc.localDescription) enviar(clave, { descripcion: pc.localDescription.toJSON() });
      } catch (error) {
        console.error("[sala] no se pudo ofrecer", error);
      } finally {
        par.ofreciendo = false;
      }
    };
    pc.onconnectionstatechange = () => {
      par.estado = pc.connectionState;
      // Un corte de red se intenta reparar antes de dar por perdida la conexión.
      if (pc.connectionState === "failed") pc.restartIce();
      refrescar();
    };
    refrescar();

    return par;
  };

  const recibir = async (senal: Senal, nombres: Map<string, string>) => {
    if (senal.para !== miClave.current) return;
    const par = pares.current.get(senal.de) ?? crearPar(senal.de, nombres.get(senal.de) ?? "");
    const { pc } = par;

    try {
      if (senal.descripcion) {
        const choque = senal.descripcion.type === "offer" && (par.ofreciendo || pc.signalingState !== "stable");

        par.ignorarOferta = !par.educado && choque;
        if (par.ignorarOferta) return;
        await pc.setRemoteDescription(senal.descripcion);
        if (senal.descripcion.type === "offer") {
          await pc.setLocalDescription();
          if (pc.localDescription) enviar(senal.de, { descripcion: pc.localDescription.toJSON() });
        }
      } else if (senal.candidato) {
        try {
          await pc.addIceCandidate(senal.candidato);
        } catch (error) {
          if (!par.ignorarOferta) throw error;
        }
      }
    } catch (error) {
      console.error("[sala] señal no aplicada", error);
    }
  };

  const salir = () => {
    for (const clave of [...pares.current.keys()]) cerrarPar(clave);
    for (const pista of flujoLocal.current?.getTracks() ?? []) pista.stop();
    pantalla.current?.stop();
    pantalla.current = null;
    flujoLocal.current = null;
    setLocal(null);
    if (canal.current) {
      void crearClienteNavegador().removeChannel(canal.current);
      canal.current = null;
    }
  };

  // Al cerrar la pestaña o navegar fuera, la cámara se apaga y los demás ven que salió.
  useEffect(() => {
    const alCerrar = () => salir();

    window.addEventListener("pagehide", alCerrar);

    return () => {
      window.removeEventListener("pagehide", alCerrar);
      alCerrar();
    };
    // `salir` solo toca refs: no hace falta volver a suscribir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const entrar = async () => {
    setFase("entrando");
    miClave.current = `${yo.id}:${crypto.randomUUID().slice(0, 8)}`;
    let flujo: MediaStream;

    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: { ideal: 640 }, height: { ideal: 480 } } });
    } catch {
      try {
        // Sin cámara (o con la cámara ocupada) se entra solo con micrófono.
        flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
        setCamara(false);
        setTieneCamara(false);
      } catch {
        setFase("sin_camara");
        return;
      }
    }
    flujoLocal.current = flujo;
    setLocal(flujo);

    const supabase = crearClienteNavegador();

    // El canal privado se autoriza con la sesión de quien entra: sin esto Realtime lo trataría como anónimo.
    await supabase.realtime.setAuth();
    const nuevo = supabase.channel(`sala:${reunionId}`, {
      config: { private: true, broadcast: { self: false }, presence: { key: miClave.current } },
    });
    canal.current = nuevo;
    const nombres = new Map<string, string>();

    nuevo.on("presence", { event: "sync" }, () => {
      const estado = nuevo.presenceState<{ nombre: string; en: number }>();
      const dentro = Object.entries(estado)
        .map(([clave, metas]) => ({ clave, nombre: metas[0]?.nombre ?? "", en: metas[0]?.en ?? 0 }))
        .sort((a, b) => a.en - b.en || a.clave.localeCompare(b.clave));

      for (const p of dentro) nombres.set(p.clave, p.nombre);
      // Los primeros en llegar se quedan; quien pasa del tope ve el aviso y sale.
      if (dentro.findIndex((p) => p.clave === miClave.current) >= maximo) {
        salir();
        setFase("llena");
        return;
      }
      const presentes = new Set(dentro.slice(0, maximo).map((p) => p.clave));

      for (const clave of [...pares.current.keys()]) if (!presentes.has(clave)) cerrarPar(clave);
      // Ofrece quien llegó después: el que ya estaba espera la oferta (y si chocan, la negociación lo resuelve).
      const yoEn = dentro.find((p) => p.clave === miClave.current)?.en ?? 0;

      for (const p of dentro) {
        if (!presentes.has(p.clave) || p.clave === miClave.current || pares.current.has(p.clave)) continue;
        if (p.en < yoEn || (p.en === yoEn && p.clave < miClave.current)) crearPar(p.clave, p.nombre);
      }
    });
    nuevo.on("broadcast", { event: "senal" }, ({ payload }) => void recibir(payload as Senal, nombres));
    nuevo.subscribe(async (estado) => {
      if (estado === "SUBSCRIBED") {
        await nuevo.track({ nombre: yo.nombre, en: Date.now() });
        setFase("dentro");
      } else if (estado === "CHANNEL_ERROR") {
        salir();
        setFase("sin_acceso");
      } else if (estado === "TIMED_OUT") {
        salir();
        setFase("error");
      }
    });
  };

  const alternarMicrofono = () => {
    const activo = !microfono;

    for (const pista of flujoLocal.current?.getAudioTracks() ?? []) pista.enabled = activo;
    setMicrofono(activo);
  };

  const alternarCamara = () => {
    const activo = !camara;

    for (const pista of flujoLocal.current?.getVideoTracks() ?? []) pista.enabled = activo;
    setCamara(activo);
  };

  const ponerVideo = async (pista: MediaStreamTrack | null) => {
    for (const par of pares.current.values()) {
      const emisor = par.pc.getSenders().find((s) => s.track?.kind === "video" || (s.track === null && pista));

      if (emisor) await emisor.replaceTrack(pista);
      else if (pista && flujoLocal.current) par.pc.addTrack(pista, flujoLocal.current);
    }
  };

  const alternarPantalla = async () => {
    if (pantalla.current) {
      pantalla.current.stop();
      pantalla.current = null;
      await ponerVideo(flujoLocal.current?.getVideoTracks()[0] ?? null);
      setCompartiendo(false);
      return;
    }
    try {
      const captura = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const pista = captura.getVideoTracks()[0];

      pantalla.current = pista;
      // Cuando se deja de compartir desde el aviso del navegador, vuelve la cámara.
      pista.onended = () => {
        if (pantalla.current === pista) void alternarPantalla();
      };
      await ponerVideo(pista);
      setCompartiendo(true);
    } catch {
      // Cancelar el selector de pantalla no es un error.
    }
  };

  const colgar = () => {
    salir();
    setFase("previa");
    setVista([]);
  };

  const volver = (
    <Button asChild variant="outline">
      <Link href="/calendario/reuniones">
        <ArrowLeft className="size-4" />
        {t("volver")}
      </Link>
    </Button>
  );

  if (fase !== "dentro") {
    const aviso = fase === "llena" ? t("llena", { n: maximo }) : fase === "sin_acceso" ? t("sinAcceso") : fase === "sin_camara" ? t("sinCamara") : fase === "error" ? t("error") : null;

    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-5 py-12 text-center">
        <span aria-hidden className="flex size-16 items-center justify-center rounded-full bg-marca-50 text-marca-700">
          <Video className="size-7" />
        </span>
        <div className="space-y-1">
          <h1 className="text-page font-semibold text-tinta">{titulo}</h1>
          <p className="text-body text-tinta-2">{horario}</p>
        </div>
        <p className="text-body text-tinta-2">{t("previa", { n: maximo })}</p>
        {aviso && (
          <p role="alert" className="flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-left text-sm text-background">
            <AlertCircle className="size-4 shrink-0" />
            {aviso}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          {volver}
          {fase !== "llena" && fase !== "sin_acceso" && (
            <Button size="lg" onClick={() => void entrar()} cargando={fase === "entrando"}>
              <Video className="size-4" />
              {t("entrar")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const total = vista.length + 1;

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col gap-3 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-section truncate font-semibold text-tinta">{titulo}</h1>
          <p className="text-meta text-tinta-2">{t("personas", { n: total, maximo })}</p>
        </div>
      </div>

      <div
        className={cn(
          "grid flex-1 auto-rows-fr gap-2",
          total === 1 ? "grid-cols-1" : total <= 4 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 lg:grid-cols-3",
        )}
      >
        <Mosaico stream={local} nombre={yo.nombre} etiqueta={t("tu")} silenciado espejo={!compartiendo} sinVideo={!camara && !compartiendo} />
        {vista.map((p) => (
          <Mosaico
            key={p.clave}
            stream={p.stream}
            nombre={p.nombre}
            aviso={p.estado === "failed" ? t("sinConexion") : p.estado !== "connected" ? t("conectando") : null}
          />
        ))}
      </div>

      {vista.length === 0 && <p className="text-body text-center text-tinta-2">{t("solo")}</p>}

      {/* Controles abajo y centrados, de 44 px, como en cualquier app de llamadas. */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] flex justify-center gap-2 md:bottom-3">
        <Button variant={microfono ? "outline" : "default"} size="icon-lg" onClick={alternarMicrofono} aria-label={microfono ? t("silenciar") : t("activarMicro")} aria-pressed={!microfono}>
          {microfono ? <Mic /> : <MicOff />}
        </Button>
        <Button variant={camara ? "outline" : "default"} size="icon-lg" onClick={alternarCamara} aria-label={camara ? t("apagarCamara") : t("encenderCamara")} aria-pressed={!camara} disabled={!tieneCamara}>
          {camara ? <Video /> : <VideoOff />}
        </Button>
        <Button variant={compartiendo ? "default" : "outline"} size="icon-lg" onClick={() => void alternarPantalla()} aria-label={t("compartir")} aria-pressed={compartiendo} className="max-md:hidden">
          <MonitorUp />
        </Button>
        <Button size="lg" onClick={colgar} className="bg-tinta text-background hover:bg-tinta/90">
          <PhoneOff className="size-4" />
          {t("salir")}
        </Button>
      </div>
    </div>
  );
}

/** Un recuadro de la llamada: el video, o la cara de la persona si no hay video. */
function Mosaico({
  stream,
  nombre,
  etiqueta,
  silenciado = false,
  espejo = false,
  sinVideo = false,
  aviso = null,
}: {
  stream: MediaStream | null;
  nombre: string;
  etiqueta?: string;
  silenciado?: boolean;
  espejo?: boolean;
  sinVideo?: boolean;
  aviso?: string | null;
}) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (video.current && video.current.srcObject !== stream) video.current.srcObject = stream;
  }, [stream]);

  return (
    <div className="relative min-h-40 overflow-hidden rounded-card bg-tinta">
      <video
        ref={video}
        autoPlay
        playsInline
        muted={silenciado}
        className={cn("size-full object-cover", espejo && "-scale-x-100", (sinVideo || !stream) && "invisible")}
      />
      {(sinVideo || !stream) && (
        <div className="absolute inset-0 flex items-center justify-center">
          <AvatarPersona nombre={nombre} url={null} tamano="lg" />
        </div>
      )}
      <span className="text-meta absolute bottom-2 left-2 rounded-full bg-tinta/70 px-2.5 py-1 font-medium text-background">
        {etiqueta ?? nombre}
      </span>
      {aviso && (
        <span className="text-meta absolute top-2 left-2 rounded-full bg-background/90 px-2.5 py-1 font-medium text-tinta">{aviso}</span>
      )}
    </div>
  );
}
