"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { LATIDO_SALA_MS, REACCIONES_SALA, type ReaccionSala } from "@/lib/reuniones";
import { crearClienteNavegador } from "@/lib/supabase/client";

/**
 * La conexión de la sala nativa: videollamada de navegador a navegador, sin Meet ni Zoom.
 *
 * - Cada par de personas tiene su `RTCPeerConnection` (malla): por eso el tope de `maximo`, cada uno sube su video a
 *   todos los demás. La calidad de lo que se sube baja según cuántos son (`CALIDAD`).
 * - La señal, el chat y las reacciones viajan por el canal PRIVADO `sala:<reunión>` de Supabase Realtime, que la base
 *   solo abre a los convocados (0213). Quién está y cómo está (micrófono, cámara, mano) lo dice Presence, así quien
 *   llega tarde también lo ve.
 * - Negociación «educada» (perfect negotiation): los dos lados pueden ofrecer; si chocan, cede el de clave mayor.
 * - Un corte del canal NO saca a nadie: el audio y el video no pasan por él. Se avisa y se espera a que vuelva.
 * - La asistencia la anota el servidor con la sesión de cada quien: entrada, un latido cada 30 s y salida.
 */

/** Lo que cada quien publica de sí mismo. */
export type Presencia = { nombre: string; en: number; mic: boolean; cam: boolean; mano: number | null; pantalla: boolean; graba: boolean; notas: boolean };

export type Persona = Presencia & {
  clave: string;
  yo: boolean;
  /** Lo que se ve: la cámara o la pantalla compartida. */
  stream: MediaStream | null;
  /** Lo que se oye (en quien comparte su pantalla, sigue siendo su micrófono). */
  voz: MediaStream | null;
  estado: RTCPeerConnectionState;
  habla: boolean;
  debil: boolean;
};

export type MensajeChat = { id: string; de: string; nombre: string; texto: string; hora: number; mio: boolean };
export type FraseViva = { id: string; nombre: string; texto: string };
export type FaseSala = "previa" | "entrando" | "dentro" | "llena" | "sin_acceso" | "error" | "terminada";

type Par = { pc: RTCPeerConnection; educado: boolean; ofreciendo: boolean; ignorarOferta: boolean; stream: MediaStream; estado: RTCPeerConnectionState; debil: boolean; perdidos: number; recibidos: number };
type Senal = { de: string; para: string; descripcion?: RTCSessionDescriptionInit; candidato?: RTCIceCandidateInit };
type Evento =
  | { tipo: "chat"; de: string; texto: string }
  | { tipo: "reaccion"; de: string; reaccion: ReaccionSala }
  | { tipo: "frase"; de: string; texto: string }
  | { tipo: "estado"; de: string; estado: Presencia }
  | { tipo: "adios"; de: string }
  | { tipo: "silenciar"; de: string }
  | { tipo: "terminar"; de: string };

/** Tope de subida POR PERSONA según a cuántos se envía. Con 5, subir 720p a todos serían 7 Mbps: casi nadie los tiene. */
const CALIDAD = [
  { hasta: 1, bps: 1_800_000, escala: 1 },
  { hasta: 2, bps: 900_000, escala: 1.5 },
  { hasta: 3, bps: 600_000, escala: 2 },
  { hasta: 99, bps: 350_000, escala: 2.5 },
];

const VIDEO: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } };
const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

/** Lo que se espera a alguien que desaparece del canal antes de cerrar su conexión: suele ser un corte breve. */
const GRACIA_MS = 15_000;
const ESPERA_ENTRADA_MS = 20_000;
const UMBRAL_VOZ = 0.02;

const conDispositivo = (base: MediaTrackConstraints, id?: string): MediaTrackConstraints => (id ? { ...base, deviceId: { exact: id } } : base);

export function useSala({ reunionId, yo, servidoresIce, maximo }: { reunionId: string; yo: { id: string; nombre: string }; servidoresIce: RTCIceServer[]; maximo: number }) {
  const [fase, setFase] = useState<FaseSala>("previa");
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [miPantalla, setMiPantalla] = useState<MediaStream | null>(null);
  const [mio, setMio] = useState<Presencia>({ nombre: yo.nombre, en: 0, mic: true, cam: true, mano: null, pantalla: false, graba: false, notas: false });
  const [clave, setClave] = useState("");
  const [presentes, setPresentes] = useState<Record<string, Presencia>>({});
  const [pares, setPares] = useState<Record<string, { stream: MediaStream; estado: RTCPeerConnectionState; debil: boolean }>>({});
  const [hablan, setHablan] = useState<readonly string[]>([]);
  const [reconectando, setReconectando] = useState(false);
  const [dispositivos, setDispositivos] = useState<MediaDeviceInfo[]>([]);
  const [permiso, setPermiso] = useState<"pidiendo" | "ok" | "sin_camara" | "sin_micro">("pidiendo");
  const [chat, setChat] = useState<MensajeChat[]>([]);
  const [frases, setFrases] = useState<FraseViva[]>([]);
  const [reacciones, setReacciones] = useState<{ id: string; de: string; reaccion: ReaccionSala }[]>([]);
  const [meSilenciaron, setMeSilenciaron] = useState(false);

  // Lo vivo de la llamada va en refs: cambia en eventos de red, no en el render.
  const mapa = useRef(new Map<string, Par>());
  const canal = useRef<RealtimeChannel | null>(null);
  const flujo = useRef<MediaStream | null>(null);
  const pantalla = useRef<MediaStreamTrack | null>(null);
  const miClave = useRef("");
  const miEstado = useRef(mio);
  const nombres = useRef(new Map<string, string>());
  const ausentes = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const relojes = useRef<ReturnType<typeof setInterval>[]>([]);
  const audio = useRef<AudioContext | null>(null);
  const medidor = useRef<AnalyserNode | null>(null);
  const oidos = useRef(new Map<string, number>());

  const refrescar = () => setPares(Object.fromEntries([...mapa.current].map(([k, p]) => [k, { stream: p.stream, estado: p.estado, debil: p.debil }])));
  const publicarLocal = () => setLocal(flujo.current ? new MediaStream(flujo.current.getTracks()) : null);

  const cambiarMio = useCallback((parte: Partial<Presencia>) => {
    miEstado.current = { ...miEstado.current, ...parte };
    setMio(miEstado.current);
    if (!canal.current || !miEstado.current.en) return;
    // Presence tarda 2 o 3 segundos en repartirse; el mensaje directo llega al momento. Presence queda para quien entra luego.
    void canal.current.send({ type: "broadcast", event: "sala", payload: { tipo: "estado", de: miClave.current, estado: miEstado.current } satisfies Evento });
    void canal.current.track(miEstado.current);
  }, []);

  const emitir = useCallback((evento: Evento) => void canal.current?.send({ type: "broadcast", event: "sala", payload: evento }), []);
  const enviar = (para: string, datos: Omit<Senal, "de" | "para">) => void canal.current?.send({ type: "broadcast", event: "senal", payload: { de: miClave.current, para, ...datos } });

  /** Entrada, latido y salida. La salida va con `sendBeacon`, que sobrevive a cerrar la pestaña. */
  const anotar = (evento: "entra" | "late" | "sale") => {
    const cuerpo = new Blob([JSON.stringify({ evento, sesion: miClave.current.slice(-8) })], { type: "application/json" });
    const ruta = `/api/reuniones/${reunionId}/asistencia`;

    if (evento === "sale" && navigator.sendBeacon(ruta, cuerpo)) return;
    void fetch(ruta, { method: "POST", body: cuerpo, keepalive: true }).catch(() => undefined);
  };

  // ── Calidad ─────────────────────────────────────────────────────────────────

  const ajustarCalidad = () => {
    const nivel = CALIDAD.find((c) => mapa.current.size <= c.hasta)!;

    for (const { pc } of mapa.current.values()) {
      for (const emisor of pc.getSenders()) {
        if (emisor.track?.kind !== "video") continue;
        const p = emisor.getParameters();

        if (!p.encodings?.length) continue;
        // La pantalla lleva texto: se manda entera y con más datos aunque sean varios.
        p.encodings[0].maxBitrate = pantalla.current ? Math.max(nivel.bps, 1_000_000) : nivel.bps;
        p.encodings[0].scaleResolutionDownBy = pantalla.current ? 1 : nivel.escala;
        void emisor.setParameters(p).catch(() => undefined);
      }
    }
  };

  const ponerPista = async (pc: RTCPeerConnection, tipo: "audio" | "video", pista: MediaStreamTrack | null) => {
    const tr = pc.getTransceivers().find((x) => x.receiver.track.kind === tipo && x.currentDirection !== "stopped");

    if (tr) {
      await tr.sender.replaceTrack(pista);
      if (pista && (tr.direction === "recvonly" || tr.direction === "inactive")) tr.direction = tr.direction === "recvonly" ? "sendrecv" : "sendonly";
    } else if (pista && flujo.current) pc.addTrack(pista, flujo.current);
  };

  const ponerEnTodos = async (tipo: "audio" | "video", pista: MediaStreamTrack | null) => {
    await Promise.all([...mapa.current.values()].map((p) => ponerPista(p.pc, tipo, pista).catch((e) => console.error("[sala] pista", e))));
    ajustarCalidad();
  };

  // ── Conexiones ──────────────────────────────────────────────────────────────

  const cerrarPar = (k: string) => {
    mapa.current.get(k)?.pc.close();
    mapa.current.delete(k);
    oidos.current.delete(k);
    refrescar();
    ajustarCalidad();
  };

  const crearPar = (k: string, ofrezco: boolean): Par => {
    const pc = new RTCPeerConnection({ iceServers: servidoresIce, bundlePolicy: "max-bundle" });
    const par: Par = { pc, educado: miClave.current > k, ofreciendo: false, ignorarOferta: false, stream: new MediaStream(), estado: "new", debil: false, perdidos: 0, recibidos: 0 };

    mapa.current.set(k, par);
    const mic = flujo.current?.getAudioTracks()[0];
    const video = pantalla.current ?? flujo.current?.getVideoTracks()[0];

    if (mic && flujo.current) pc.addTrack(mic, flujo.current);
    if (video && flujo.current) pc.addTrack(video, flujo.current);
    // Sin micrófono o sin cámara hay que pedir igual los de la otra persona; si no, no llegaría a verla ni oírla.
    if (ofrezco && !mic) pc.addTransceiver("audio", { direction: "recvonly" });
    if (ofrezco && !video) pc.addTransceiver("video", { direction: "recvonly" });

    pc.ontrack = ({ track }) => {
      for (const vieja of par.stream.getTracks()) if (vieja.kind === track.kind && vieja !== track) par.stream.removeTrack(vieja);
      par.stream.addTrack(track);
      refrescar();
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) enviar(k, { candidato: candidate.toJSON() });
    };
    pc.onnegotiationneeded = async () => {
      try {
        par.ofreciendo = true;
        await pc.setLocalDescription();
        if (pc.localDescription) enviar(k, { descripcion: pc.localDescription.toJSON() });
      } catch (error) {
        console.error("[sala] no se pudo ofrecer", error);
      } finally {
        par.ofreciendo = false;
      }
    };
    pc.onconnectionstatechange = () => {
      par.estado = pc.connectionState;
      // Un corte de red (pasar de Wi-Fi a datos) se intenta reparar antes de dar por perdida la conexión.
      if (pc.connectionState === "failed") pc.restartIce();
      if (pc.connectionState === "connected") ajustarCalidad();
      refrescar();
    };
    refrescar();

    return par;
  };

  const recibir = async (s: Senal) => {
    if (s.para !== miClave.current) return;
    const par = mapa.current.get(s.de) ?? crearPar(s.de, false);
    const { pc } = par;

    try {
      if (s.descripcion) {
        const choque = s.descripcion.type === "offer" && (par.ofreciendo || pc.signalingState !== "stable");

        par.ignorarOferta = !par.educado && choque;
        if (par.ignorarOferta) return;
        await pc.setRemoteDescription(s.descripcion);
        if (s.descripcion.type === "offer") {
          await pc.setLocalDescription();
          if (pc.localDescription) enviar(s.de, { descripcion: pc.localDescription.toJSON() });
        }
      } else if (s.candidato) {
        await pc.addIceCandidate(s.candidato).catch((e) => {
          if (!par.ignorarOferta) throw e;
        });
      }
    } catch (error) {
      console.error("[sala] señal no aplicada", error);
    }
  };

  // ── Entrar y salir ──────────────────────────────────────────────────────────

  /** Suelta la llamada. `todo` también apaga cámara y micrófono (salir de la página); si no, queda la vista previa. */
  const soltar = (todo: boolean) => {
    if (canal.current) {
      emitir({ tipo: "adios", de: miClave.current });
      if (miEstado.current.en) anotar("sale");
      void crearClienteNavegador().removeChannel(canal.current);
      canal.current = null;
    }
    for (const r of relojes.current) clearInterval(r);
    relojes.current = [];
    for (const r of ausentes.current.values()) clearTimeout(r);
    ausentes.current.clear();
    for (const p of mapa.current.values()) p.pc.close();
    mapa.current.clear();
    pantalla.current?.stop();
    pantalla.current = null;
    miEstado.current = { ...miEstado.current, en: 0, mano: null, pantalla: false, graba: false };
    if (todo) {
      for (const pista of flujo.current?.getTracks() ?? []) pista.stop();
      flujo.current = null;
      void audio.current?.close().catch(() => undefined);
      audio.current = null;
      medidor.current = null;
    }
  };

  const limpiarVista = () => {
    setMio(miEstado.current);
    setMiPantalla(null);
    setPares({});
    setPresentes({});
    setHablan([]);
    setReconectando(false);
  };

  const salir = (fin: FaseSala = "previa") => {
    soltar(fin !== "previa");
    limpiarVista();
    if (fin !== "previa") setLocal(null);
    setFase(fin);
  };

  /** Mide el micrófono propio (barra de la vista previa y «quién habla»). */
  const medir = () => {
    const pista = flujo.current?.getAudioTracks()[0];

    medidor.current?.disconnect();
    medidor.current = null;
    if (!pista) return;
    audio.current ??= new AudioContext();
    void audio.current.resume().catch(() => undefined);
    const nodo = audio.current.createAnalyser();

    nodo.fftSize = 512;
    audio.current.createMediaStreamSource(new MediaStream([pista])).connect(nodo);
    medidor.current = nodo;
  };

  const nivelPropio = useCallback((): number => {
    const nodo = medidor.current;

    if (!nodo || !miEstado.current.mic) return 0;
    const datos = new Float32Array(nodo.fftSize);

    nodo.getFloatTimeDomainData(datos);

    return Math.sqrt(datos.reduce((s, v) => s + v * v, 0) / datos.length);
  }, []);

  const listar = async () => setDispositivos((await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.deviceId && d.kind !== "audiooutput"));

  /** Pide cámara y micrófono; sin cámara se entra con voz, y sin nada se puede entrar a escuchar. */
  const prepararMedios = async () => {
    setPermiso("pidiendo");
    let nuevo: MediaStream | null = null;
    let resultado: typeof permiso = "ok";

    try {
      nuevo = await navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: VIDEO });
    } catch {
      try {
        nuevo = await navigator.mediaDevices.getUserMedia({ audio: AUDIO });
        resultado = "sin_camara";
      } catch {
        resultado = "sin_micro";
      }
    }
    for (const pista of flujo.current?.getTracks() ?? []) pista.stop();
    flujo.current = nuevo ?? new MediaStream();
    miEstado.current = { ...miEstado.current, mic: resultado !== "sin_micro", cam: resultado === "ok" };
    setMio(miEstado.current);
    setPermiso(resultado);
    publicarLocal();
    medir();
    await listar();
  };

  const vigilar = () => {
    // Quién habla: el nivel de lo que llega de cada persona, y el del propio micrófono.
    const voces = setInterval(() => {
      const ahora = Date.now();

      if (nivelPropio() > UMBRAL_VOZ) oidos.current.set(miClave.current, ahora);
      for (const [k, { pc }] of mapa.current) {
        const receptor = pc.getReceivers().find((r) => r.track.kind === "audio");
        const nivel = receptor?.getSynchronizationSources?.()[0]?.audioLevel ?? 0;

        if (nivel > UMBRAL_VOZ) oidos.current.set(k, ahora);
      }
      const ahoraHablan = [...oidos.current].filter(([, t]) => ahora - t < 900).map(([k]) => k).sort();

      setHablan((antes) => (antes.join() === ahoraHablan.join() ? antes : ahoraHablan));
    }, 250);
    const red = setInterval(async () => {
      let cambio = false;

      for (const par of mapa.current.values()) {
        let rtt = 0;
        let perdidos = 0;
        let recibidos = 0;

        for (const s of (await par.pc.getStats().catch(() => new Map())).values()) {
          if (s.type === "candidate-pair" && s.nominated) rtt = s.currentRoundTripTime ?? 0;
          if (s.type === "inbound-rtp") {
            perdidos += s.packetsLost ?? 0;
            recibidos += s.packetsReceived ?? 0;
          }
        }
        const p = perdidos - par.perdidos;
        const r = recibidos - par.recibidos;
        const debil = rtt > 0.4 || (p + r > 50 && p / (p + r) > 0.06);

        par.perdidos = perdidos;
        par.recibidos = recibidos;
        cambio ||= debil !== par.debil;
        par.debil = debil;
      }
      if (cambio) refrescar();
    }, 5000);
    const latido = setInterval(() => anotar("late"), LATIDO_SALA_MS);

    relojes.current.push(voces, red, latido);
  };

  const alCambiarPresencia = (c: RealtimeChannel) => {
    const estado = c.presenceState<Presencia>();
    const dentro = Object.entries(estado)
      .map(([k, metas]) => ({ k, meta: metas[metas.length - 1] as Presencia }))
      .sort((a, b) => a.meta.en - b.meta.en || a.k.localeCompare(b.k));

    for (const p of dentro) nombres.current.set(p.k, p.meta.nombre);
    // Los primeros en llegar se quedan; quien pasa del tope ve el aviso y sale.
    if (dentro.findIndex((p) => p.k === miClave.current) >= maximo) return salir("llena");
    const caben = new Map(dentro.slice(0, maximo).map((p) => [p.k, p.meta]));

    for (const k of mapa.current.keys()) {
      if (caben.has(k)) {
        clearTimeout(ausentes.current.get(k));
        ausentes.current.delete(k);
      } else if (!ausentes.current.has(k)) {
        // Sigue llegando su audio y video: solo se cortó su canal, se le espera. Si tampoco llegan, cerró la pestaña.
        const irse = () => {
          ausentes.current.delete(k);
          cerrarPar(k);
          setPresentes((antes) => Object.fromEntries(Object.entries(antes).filter(([x]) => x !== k)));
        };

        ausentes.current.set(k, setTimeout(() => {
          if (mapa.current.get(k)?.estado !== "connected") irse();
          else ausentes.current.set(k, setTimeout(irse, GRACIA_MS));
        }, 2000));
      }
    }
    setPresentes((antes) => ({ ...Object.fromEntries(Object.entries(antes).filter(([k]) => mapa.current.has(k))), ...Object.fromEntries(caben) }));
    // Ofrece quien llegó después: el que ya estaba espera la oferta (y si chocan, la negociación lo resuelve).
    const { en } = miEstado.current;

    for (const [k, meta] of caben) {
      if (k === miClave.current || mapa.current.has(k)) continue;
      if (meta.en < en || (meta.en === en && k < miClave.current)) crearPar(k, true);
    }
  };

  const alRecibirEvento = (e: Evento) => {
    const nombre = nombres.current.get(e.de) ?? "";
    const id = crypto.randomUUID();

    if (e.tipo === "chat") setChat((c) => [...c, { id, de: e.de, nombre, texto: String(e.texto).slice(0, 1000), hora: Date.now(), mio: false }].slice(-300));
    else if (e.tipo === "frase") setFrases((f) => [...f, { id, nombre, texto: String(e.texto).slice(0, 4000) }].slice(-300));
    else if (e.tipo === "reaccion" && REACCIONES_SALA.includes(e.reaccion)) mostrarReaccion(e.de, e.reaccion);
    else if (e.tipo === "estado") setPresentes((antes) => (antes[e.de] ? { ...antes, [e.de]: { ...antes[e.de], ...e.estado } } : antes));
    else if (e.tipo === "adios") {
      cerrarPar(e.de);
      setPresentes((antes) => Object.fromEntries(Object.entries(antes).filter(([k]) => k !== e.de)));
    } else if (e.tipo === "silenciar") {
      if (!miEstado.current.mic) return;
      ponerMicrofono(false);
      setMeSilenciaron(true);
    } else if (e.tipo === "terminar") salir("terminada");
  };

  const entrar = async () => {
    setFase("entrando");
    miClave.current = `${yo.id}:${crypto.randomUUID().slice(0, 8)}`;
    setClave(miClave.current);
    void audio.current?.resume().catch(() => undefined);
    const supabase = crearClienteNavegador();

    // El canal privado se autoriza con la sesión de quien entra: sin esto Realtime lo trataría como anónimo.
    await supabase.realtime.setAuth();
    const nuevo = supabase.channel(`sala:${reunionId}`, { config: { private: true, broadcast: { self: false }, presence: { key: miClave.current } } });

    canal.current = nuevo;
    let entro = false;
    let motivo: FaseSala = "error";
    // Un error AL ENTRAR suele ser pasajero (Realtime arrancando): la librería reintenta sola. Solo se da por fallida
    // la entrada si pasan 20 s; antes el primer error echaba a la persona con «no tienes acceso».
    const limite = setTimeout(() => {
      if (!entro && canal.current === nuevo) salir(motivo);
    }, ESPERA_ENTRADA_MS);

    nuevo.on("presence", { event: "sync" }, () => canal.current === nuevo && miEstado.current.en > 0 && alCambiarPresencia(nuevo));
    nuevo.on("broadcast", { event: "senal" }, ({ payload }) => void recibir(payload as Senal));
    nuevo.on("broadcast", { event: "sala" }, ({ payload }) => alRecibirEvento(payload as Evento));
    nuevo.subscribe(async (estado, error) => {
      if (canal.current !== nuevo) return;
      if (estado === "SUBSCRIBED") {
        clearTimeout(limite);
        // La hora de llegada se conserva al reconectar: decide quién ofrece y quién cabe.
        miEstado.current = { ...miEstado.current, en: miEstado.current.en || Date.now() };
        setMio(miEstado.current);
        await nuevo.track(miEstado.current);
        setReconectando(false);
        if (entro) return;
        entro = true;
        anotar("entra");
        vigilar();
        setFase("dentro");
      } else if (estado === "CHANNEL_ERROR" || estado === "TIMED_OUT") {
        console.warn("[sala] canal", estado, error?.message ?? "");
        if (/permission|unauthorized/i.test(error?.message ?? "")) motivo = "sin_acceso";
        if (entro) setReconectando(true);
      }
    });
  };

  // ── Controles ───────────────────────────────────────────────────────────────

  const ponerMicrofono = (activo: boolean) => {
    for (const pista of flujo.current?.getAudioTracks() ?? []) pista.enabled = activo;
    if (activo) setMeSilenciaron(false);
    cambiarMio({ mic: activo });
  };

  const alternarMicrofono = () => {
    if (flujo.current?.getAudioTracks().length) ponerMicrofono(!miEstado.current.mic);
    else void elegir("audioinput");
  };

  /** Cambia de cámara o de micrófono sin cortar la llamada (o los enciende si no había). */
  const elegir = async (tipo: "audioinput" | "videoinput", id?: string) => {
    const esAudio = tipo === "audioinput";

    try {
      const pista = (await navigator.mediaDevices.getUserMedia(esAudio ? { audio: conDispositivo(AUDIO, id) } : { video: conDispositivo(VIDEO, id) })).getTracks()[0];

      flujo.current ??= new MediaStream();
      for (const vieja of esAudio ? flujo.current.getAudioTracks() : flujo.current.getVideoTracks()) {
        vieja.stop();
        flujo.current.removeTrack(vieja);
      }
      flujo.current.addTrack(pista);
      if (esAudio) medir();
      if (esAudio || !pantalla.current) await ponerEnTodos(esAudio ? "audio" : "video", pista);
      cambiarMio(esAudio ? { mic: true } : { cam: true });
      setPermiso((p) => (esAudio && p === "sin_micro" ? "sin_camara" : !esAudio && p === "sin_camara" ? "ok" : p));
      publicarLocal();
      await listar();
    } catch (error) {
      console.warn("[sala] dispositivo", error);
    }
  };

  /** Apagar la cámara la SUELTA (se apaga la luz), no solo la pone en negro. */
  const alternarCamara = async () => {
    if (!miEstado.current.cam) return elegir("videoinput");
    for (const pista of flujo.current?.getVideoTracks() ?? []) {
      pista.stop();
      flujo.current?.removeTrack(pista);
    }
    cambiarMio({ cam: false });
    publicarLocal();
    if (!pantalla.current) await ponerEnTodos("video", null);
  };

  const dejarPantalla = async () => {
    pantalla.current?.stop();
    pantalla.current = null;
    setMiPantalla(null);
    cambiarMio({ pantalla: false });
    await ponerEnTodos("video", flujo.current?.getVideoTracks()[0] ?? null);
  };

  const alternarPantalla = async () => {
    if (pantalla.current) return dejarPantalla();
    try {
      const pista = (await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { max: 15 } } })).getVideoTracks()[0];

      pista.contentHint = "detail";
      pantalla.current = pista;
      // Cuando se deja de compartir desde el aviso del navegador, vuelve la cámara.
      pista.onended = () => {
        if (pantalla.current === pista) void dejarPantalla();
      };
      setMiPantalla(new MediaStream([pista]));
      cambiarMio({ pantalla: true });
      await ponerEnTodos("video", pista);
    } catch {
      // Cancelar el selector de pantalla no es un error.
    }
  };

  const mostrarReaccion = (de: string, reaccion: ReaccionSala) => {
    const id = crypto.randomUUID();

    setReacciones((r) => [...r, { id, de, reaccion }].slice(-12));
    setTimeout(() => setReacciones((r) => r.filter((x) => x.id !== id)), 4000);
  };

  const reaccionar = (reaccion: ReaccionSala) => {
    emitir({ tipo: "reaccion", de: miClave.current, reaccion });
    mostrarReaccion(miClave.current, reaccion);
  };

  const escribir = (texto: string) => {
    const limpio = texto.trim().slice(0, 1000);

    if (!limpio) return;
    emitir({ tipo: "chat", de: miClave.current, texto: limpio });
    setChat((c) => [...c, { id: crypto.randomUUID(), de: miClave.current, nombre: yo.nombre, texto: limpio, hora: Date.now(), mio: true }].slice(-300));
  };

  const decirFrase = useCallback(
    (texto: string) => {
      emitir({ tipo: "frase", de: miClave.current, texto });
      setFrases((f) => [...f, { id: crypto.randomUUID(), nombre: yo.nombre, texto }].slice(-300));
    },
    [emitir, yo.nombre],
  );

  const terminarParaTodos = async () => {
    await canal.current?.send({ type: "broadcast", event: "sala", payload: { tipo: "terminar", de: miClave.current } satisfies Evento });
    salir("terminada");
  };

  // La vista previa pide cámara y micrófono al abrir la página, como cualquier app de llamadas. Al cerrar la pestaña o
  // navegar fuera se apagan y los demás ven que salió.
  const vivo = useRef({ prepararMedios, soltar, listar });

  useEffect(() => {
    vivo.current = { prepararMedios, soltar, listar };
  });
  useEffect(() => {
    const alCerrar = () => vivo.current.soltar(true);
    const alConectar = () => void vivo.current.listar();
    const arranque = setTimeout(() => void vivo.current.prepararMedios(), 0);

    window.addEventListener("pagehide", alCerrar);
    navigator.mediaDevices?.addEventListener("devicechange", alConectar);

    return () => {
      clearTimeout(arranque);
      window.removeEventListener("pagehide", alCerrar);
      navigator.mediaDevices?.removeEventListener("devicechange", alConectar);
      alCerrar();
    };
  }, []);

  const pistaMicro = useCallback(() => flujo.current?.getAudioTracks()[0] ?? null, []);

  const yoMismo: Persona = { ...mio, clave, yo: true, stream: miPantalla ?? local, voz: local, estado: "connected", habla: hablan.includes(clave), debil: false };
  const personas: Persona[] = [
    yoMismo,
    ...Object.entries(presentes)
      .filter(([k]) => k !== clave)
      .sort(([, a], [, b]) => a.en - b.en)
      .map(([k, p]) => ({ ...p, clave: k, yo: false, stream: pares[k]?.stream ?? null, voz: pares[k]?.stream ?? null, estado: pares[k]?.estado ?? ("new" as const), habla: hablan.includes(k), debil: pares[k]?.debil ?? false })),
  ];

  return {
    fase, permiso, local, mio, personas, dispositivos, reconectando, chat, frases, reacciones, meSilenciaron,
    entrar, salir, terminarParaTodos, reintentarMedios: prepararMedios, nivelPropio, pistaMicro,
    alternarMicrofono, alternarCamara, alternarPantalla, elegir,
    alternarMano: () => cambiarMio({ mano: miEstado.current.mano ? null : Date.now() }),
    silenciarATodos: () => emitir({ tipo: "silenciar", de: miClave.current }),
    reaccionar, escribir, decirFrase, cambiarMio,
  };
}

export type Sala = ReturnType<typeof useSala>;
