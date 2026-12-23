"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { MAXIMO_PARTES, PARTE_GRABACION_MS, RECUADROS_POR_PAGINA, type TipoGrabacion } from "@/lib/reuniones";
import { iniciarGrabacionAction, terminarGrabacionAction, type ErrorSala } from "@/server/reuniones/sala-acciones";

import type { Persona } from "./use-sala";

/**
 * Graba la reunión en el navegador de quien dirige: las voces se mezclan y las caras (o la pantalla compartida) se
 * dibujan en un lienzo. Se sube en partes de 20 s, así un cierre inesperado pierde como mucho la última.
 *
 * El ritmo del dibujo lo lleva un Worker: al compartir pantalla esta pestaña queda detrás, y ahí el navegador congela
 * `requestAnimationFrame` y frena los relojes de la página, pero no los de un Worker.
 */

const ANCHO = 960;
const ALTO = 540;
const CUADROS = 12;

const formato = (tipo: TipoGrabacion): string | null =>
  (tipo === "video" ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]).find((m) => MediaRecorder.isTypeSupported(m)) ?? null;

type Motor = {
  id: string;
  grabadora: MediaRecorder;
  audio: AudioContext;
  destino: MediaStreamAudioDestinationNode;
  voces: Map<string, { pista: string; nodo: MediaStreamAudioSourceNode }>;
  videos: Map<string, HTMLVideoElement>;
  ritmo: Worker | null;
  lienzo: HTMLCanvasElement | null;
  cola: Promise<void>;
  partes: Blob[];
};

function dibujar(lienzo: HTMLCanvasElement, personas: Persona[], videos: Map<string, HTMLVideoElement>) {
  const g = lienzo.getContext("2d")!;
  const pantalla = personas.find((p) => p.pantalla);
  // Con mucha gente se dibuja a quien se está viendo, y a quien habla; las voces se graban todas.
  const peso = (p: Persona) => (p.habla ? 2 : 0) + (p.stream && p.cam ? 1 : 0);
  const orden = pantalla ? [pantalla] : personas.length <= RECUADROS_POR_PAGINA ? personas : [...personas].sort((a, b) => peso(b) - peso(a)).slice(0, RECUADROS_POR_PAGINA);
  const columnas = Math.ceil(Math.sqrt(orden.length));
  const filas = Math.ceil(orden.length / columnas);
  const w = ANCHO / columnas;
  const h = ALTO / filas;

  g.fillStyle = "black";
  g.fillRect(0, 0, ANCHO, ALTO);
  g.textBaseline = "middle";
  orden.forEach((p, i) => {
    const x = (i % columnas) * w;
    const y = Math.floor(i / columnas) * h;
    const v = videos.get(p.clave);

    if (v && v.videoWidth > 0 && (p.cam || p.pantalla)) {
      const escala = Math.min(w / v.videoWidth, h / v.videoHeight);

      g.drawImage(v, x + (w - v.videoWidth * escala) / 2, y + (h - v.videoHeight * escala) / 2, v.videoWidth * escala, v.videoHeight * escala);
    }
    g.font = "600 16px sans-serif";
    const ancho = g.measureText(p.nombre).width;

    g.fillStyle = "rgb(0 0 0 / 0.65)";
    g.fillRect(x + 8, y + h - 34, ancho + 16, 26);
    g.fillStyle = "white";
    g.fillText(p.nombre, x + 16, y + h - 21);
  });
}

export function useGrabacion({ reunionId, personas, alCambiar }: { reunionId: string; personas: Persona[]; alCambiar: (graba: boolean) => void }) {
  const [tipo, setTipo] = useState<TipoGrabacion | null>(null);
  const [desde, setDesde] = useState(0);
  const [ocupada, setOcupada] = useState(false);
  const [error, setError] = useState<ErrorSala | "no_soportada" | "subida" | null>(null);
  const [rescate, setRescate] = useState<{ url: string; nombre: string } | null>(null);
  const motor = useRef<Motor | null>(null);
  const gente = useRef(personas);

  /** Enchufa a quien llegó y suelta a quien se fue. */
  const conectar = useCallback(() => {
    const m = motor.current;

    if (!m) return;
    const vivos = new Set(gente.current.map((p) => p.clave));

    for (const [k, v] of m.voces) if (!vivos.has(k)) (v.nodo.disconnect(), m.voces.delete(k));
    for (const k of m.videos.keys()) if (!vivos.has(k)) m.videos.delete(k);
    for (const p of gente.current) {
      const pista = p.voz?.getAudioTracks()[0];
      const antes = m.voces.get(p.clave);

      if (pista && antes?.pista !== pista.id) {
        antes?.nodo.disconnect();
        const nodo = m.audio.createMediaStreamSource(new MediaStream([pista]));

        nodo.connect(m.destino);
        m.voces.set(p.clave, { pista: pista.id, nodo });
      }
      if (m.lienzo && p.stream) {
        const v = m.videos.get(p.clave) ?? Object.assign(document.createElement("video"), { muted: true, playsInline: true });

        m.videos.set(p.clave, v);
        if (v.srcObject !== p.stream) {
          v.srcObject = p.stream;
          void v.play().catch(() => undefined);
        }
      }
    }
  }, []);

  useEffect(() => {
    gente.current = personas;
    conectar();
  }, [personas, conectar]);

  const desmontar = (m: Motor) => {
    m.ritmo?.terminate();
    for (const v of m.videos.values()) v.srcObject = null;
    void m.audio.close().catch(() => undefined);
    motor.current = null;
    setTipo(null);
    alCambiar(false);
  };

  const subir = async (m: Motor, parte: Blob, n: number) => {
    for (let intento = 0; intento < 5; intento++) {
      const r = await fetch(`/api/reuniones/${reunionId}/grabacion?grabacion=${m.id}&n=${n}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: parte }).catch(() => null);

      if (r?.ok) return;
      if (r && r.status < 500) break;
      await new Promise((listo) => setTimeout(listo, 2000 * (intento + 1)));
    }
    throw new Error("subida");
  };

  const detener = useCallback(async () => {
    const m = motor.current;

    if (!m || m.grabadora.state === "inactive") return;
    setOcupada(true);
    await new Promise<void>((listo) => {
      m.grabadora.addEventListener("stop", () => listo(), { once: true });
      m.grabadora.stop();
    });
    try {
      await m.cola;
    } catch {
      // Lo que no se pudo subir no se pierde: se ofrece bajarlo a esta computadora.
      const tipoArchivo = m.grabadora.mimeType.split(";")[0];

      setError("subida");
      setRescate({ url: URL.createObjectURL(new Blob(m.partes, { type: tipoArchivo })), nombre: `reunion.${tipoArchivo.split("/")[1]}` });
    }
    await terminarGrabacionAction(reunionId, m.id).catch(() => undefined);
    desmontar(m);
    setOcupada(false);
    // `desmontar` solo toca refs y estado propio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reunionId]);

  const iniciar = async (cual: TipoGrabacion) => {
    setError(null);
    const mime = typeof MediaRecorder === "undefined" ? null : formato(cual);

    if (!mime) return setError("no_soportada");
    setOcupada(true);
    const r = await iniciarGrabacionAction(reunionId, cual, mime).catch(() => ({ error: "error" as const, id: undefined }));

    setOcupada(false);
    if (!r.id) return setError(r.error ?? "error");
    const audio = new AudioContext();
    const destino = audio.createMediaStreamDestination();
    const lienzo = cual === "video" ? Object.assign(document.createElement("canvas"), { width: ANCHO, height: ALTO }) : null;
    const salida = new MediaStream(destino.stream.getAudioTracks());

    if (lienzo) for (const pista of lienzo.captureStream(CUADROS).getVideoTracks()) salida.addTrack(pista);
    const grabadora = new MediaRecorder(salida, { mimeType: mime, audioBitsPerSecond: 40_000, ...(lienzo && { videoBitsPerSecond: 500_000 }) });
    const m: Motor = { id: r.id, grabadora, audio, destino, voces: new Map(), videos: new Map(), ritmo: null, lienzo, cola: Promise.resolve(), partes: [] };

    motor.current = m;
    conectar();
    if (lienzo) {
      const guion = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${Math.round(1000 / CUADROS)})`], { type: "text/javascript" }));

      m.ritmo = new Worker(guion);
      URL.revokeObjectURL(guion);
      m.ritmo.onmessage = () => dibujar(lienzo, gente.current, m.videos);
      dibujar(lienzo, gente.current, m.videos);
    }
    grabadora.ondataavailable = ({ data }) => {
      if (data.size === 0) return;
      const n = m.partes.push(data) - 1;

      m.cola = m.cola.then(() => subir(m, data, n));
      // Se marca como atendido aquí; quien espera el resultado es `detener`.
      m.cola.catch(() => void detener());
      if (n >= MAXIMO_PARTES - 2) void detener();
    };
    grabadora.start(PARTE_GRABACION_MS);
    setTipo(cual);
    setDesde(Date.now());
    alCambiar(true);
  };

  return { tipo, desde, ocupada, error, rescate, iniciar, detener };
}
