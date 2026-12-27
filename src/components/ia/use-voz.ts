"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeConnection } from "@elevenlabs/client";

import { urlDeAudio } from "@/components/ia/audio-en-flujo";
import { grabarFrases, transcribirAudio, type FrasesGrabadas } from "@/components/ia/grabar-frases";
import { colaEnOrden } from "@/lib/deteccion-voz";
import { RITMO_VOZ, elegirVoz, idiomaDeVoz, limpiarParaVoz, primerTrozoCorto, pronunciarParaVoz, trocearParaVoz } from "@/lib/voz";

/**
 * Voz de Elly AI en el navegador: dictar (voz → texto) y hablar (texto → voz).
 *
 * El dictado va por la Web Speech API. Hablar usa la voz propia de Elly
 * (`/api/ia/voz`) y, si no la hay, la del navegador. Cada pieza
 * descubre su soporte en un efecto y no al renderizar: en el servidor `window`
 * no existe y un valor distinto en cliente y servidor rompe la hidratación.
 *
 * Aviso para la política de datos: lo que se dicta lo procesa el servicio de
 * voz del navegador (en Chrome, el de Google). El texto resultante entra al chat
 * como cualquier otra pregunta, con las mismas revisiones.
 */

// ── Tipos mínimos de SpeechRecognition (no están en lib.dom de TypeScript) ─────

type ResultadoVoz = { isFinal: boolean; 0: { transcript: string } };

interface EventoReconocimiento extends Event {
  /** Primer resultado que cambió en este evento (en modo continuo, los anteriores ya son definitivos). */
  resultIndex: number;
  results: { length: number; [i: number]: ResultadoVoz };
}

interface Reconocimiento extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  /** Chrome 135+ acepta la pista que tiene que oír; los demás ignoran el argumento y abren el micrófono. */
  start: (pista?: MediaStreamTrack) => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: EventoReconocimiento) => void) | null;
  onerror: ((e: Event & { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type ConstructorReconocimiento = new () => Reconocimiento;

function constructor(): ConstructorReconocimiento | null {
  if (typeof window === "undefined") return null;

  const w = window as unknown as {
    SpeechRecognition?: ConstructorReconocimiento;
    webkitSpeechRecognition?: ConstructorReconocimiento;
  };

  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// ── Transcripción continua (entrevista) ─────────────────────────────────────────

function empezar(r: Reconocimiento, pista?: () => MediaStreamTrack | null) {
  const oir = pista?.();

  if (oir?.readyState === "live") r.start(oir);
  else r.start();
}

/** Errores tras los que volver a encender el reconocimiento solo repite el fallo (y hace parpadear el micrófono). */
const ERRORES_FATALES = new Set(["not-allowed", "service-not-allowed", "network", "audio-capture", "language-not-supported"]);

/** Entrevista: una pausa corta cierra la frase, y una muy larga se corta para que el texto no se haga esperar. */
const FRASE_ENTREVISTA = { silencioMs: 600, maximoMs: 10_000, vacioMs: 4_000 };

/** Dictar o conversar: más paciencia, porque callar un segundo MANDA lo dicho. */
const FRASE_DICTADO = { silencioMs: 1_100, maximoMs: 60_000, vacioMs: 8_000 };

const AUDIO_MICROFONO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as const;

/** El servidor ya dijo que no hay transcripción en vivo: no se vuelve a preguntar en la visita (cada pregunta retrasa el micrófono). */
let sinPaseEnVivo = false;

/**
 * Escucha larga para la entrevista de ingreso: modo continuo y, como Chrome corta solo tras un silencio o un
 * minuto, se vuelve a enganchar mientras no se pause. Acumula lo definitivo en `texto` y deja lo que se está
 * oyendo en `parcial`. `setTexto` deja corregir a mano lo transcrito.
 *
 * Por qué el micrófono «parpadeaba» (20 dic 2026): en Vivaldi, Brave o Arc la API existe pero el servicio de Google
 * no, y `start()` falla al instante con «network»; `onend` lo volvía a encender, fallaba otra vez… sin fin, y cada
 * vuelta pedía el micrófono de nuevo. Ahora un error fatal no se reengancha. Como red de seguridad, tres cortes
 * seguidos en menos de 2 s sin oír nada también paran.
 *
 * Sin el servicio del navegador («network»), la entrevista se transcribe EN VIVO con ElevenLabs Scribe v2 Realtime
 * (21 dic 2026): el texto llega mientras se habla, no cada 20 s. Solo si eso no está disponible (sin clave, sin cupo)
 * se graba frase a frase (se corta en las pausas) y las transcribe `/api/ia/transcribir`.
 *
 * `pista` (sala nativa): oye el micrófono de la LLAMADA, que ya viene sin eco. Con el micrófono abierto aparte, lo que
 * dicen los demás por el altavoz se transcribiría como dicho por esta persona.
 */
export function useTranscripcion(idioma: "es" | "en", pista?: () => MediaStreamTrack | null) {
  const [soporta, setSoporta] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [texto, setTexto] = useState("");
  const [parcial, setParcial] = useState("");
  const [error, setError] = useState<ErrorDictado>(null);
  const motor = useRef<Reconocimiento | null>(null);
  // La intención de la persona: si el navegador corta y esto sigue en `true`, se vuelve a empezar.
  const quiere = useRef(false);
  const cortesRapidos = useRef({ n: 0, desde: 0 });
  // Respaldo por grabación: el flujo del micrófono se pide UNA vez y se graba en tramos sobre él.
  const porGrabacion = useRef(false);
  const flujo = useRef<MediaStream | null>(null);
  const grabadora = useRef<FrasesGrabadas | null>(null);
  /** El dictado del navegador entrega su última frase un instante después de pararlo. */
  const [cerrando, setCerrando] = useState(false);
  /** Frases dichas que aún se están transcribiendo: hasta que llegue a 0, al texto le falta el final. */
  const [pendientes, setPendientes] = useState(0);
  const conexion = useRef<RealtimeConnection | null>(null);
  const reconexiones = useRef(0);

  const soltarMicrofono = useCallback(() => {
    const c = conexion.current;

    conexion.current = null;
    c?.close();
    const g = grabadora.current;
    const abierto = flujo.current;

    grabadora.current = null;
    flujo.current = null;
    // El micrófono se apaga después de cerrar la última frase, o se perdería su final.
    void (g?.parar() ?? Promise.resolve()).finally(() => abierto?.getTracks().forEach((p) => p.stop()));
  }, []);

  useEffect(() => {
    // Soporte del navegador: solo se puede saber en el cliente.
    porGrabacion.current = constructor() === null || sessionStorage.getItem("elly.dictado") === "grabar";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoporta(constructor() !== null || (typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)));

    return () => {
      quiere.current = false;
      motor.current?.abort();
      soltarMicrofono();
    };
  }, [soltarMicrofono]);

  const grabarPorFrases = useCallback(
    (abierto: MediaStream) => {
      const cola = colaEnOrden((frase) => setTexto((t) => (t ? `${t} ${frase}` : frase)));
      let turnoParcial = 0;
      let enCurso = false;

      grabadora.current = grabarFrases(
        abierto,
        FRASE_ENTREVISTA,
        async (audio) => {
          const turno = cola.turno();

          // Lo que se iba viendo de esta frase deja de valer cuando llega la definitiva.
          turnoParcial += 1;
          setPendientes((n) => n + 1);
          // Un segundo intento: una frase perdida en una entrevista no se puede volver a pedir.
          const oido = (await transcribirAudio(audio, idioma)) ?? (await transcribirAudio(audio, idioma));

          if (oido === null) setError("otro");
          cola.poner(turno, oido ?? "");
          setPendientes((n) => n - 1);
          setParcial("");
        },
        {
          alParcial: async (audio) => {
            if (enCurso) return;
            enCurso = true;
            const mio = turnoParcial;
            const oido = await transcribirAudio(audio, idioma);

            enCurso = false;
            if (oido && mio === turnoParcial) setParcial(oido);
          },
        },
      );
    },
    [idioma],
  );

  const grabar = useCallback(async () => {
    try {
      const deLlamada = pista?.();

      // De la llamada se oye una copia: al pausar se apaga la copia y no el micrófono de la reunión.
      flujo.current ??= deLlamada?.readyState === "live" ? new MediaStream([deLlamada.clone()]) : await navigator.mediaDevices.getUserMedia({ audio: AUDIO_MICROFONO });
    } catch (e) {
      // NotAllowedError: lo negó el navegador o macOS (Ajustes del Sistema › Privacidad y seguridad › Micrófono).
      quiere.current = false;
      setEscuchando(false);
      setError(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "permiso" : "otro");

      return;
    }
    if (!quiere.current) return soltarMicrofono();
    setEscuchando(true);
    grabarPorFrases(flujo.current);
  }, [grabarPorFrases, pista, soltarMicrofono]);

  // Para reabrir desde el propio `onclose` de la conexión sin que la función se cite a sí misma.
  const enVivoRef = useRef<() => Promise<boolean>>(async () => false);

  /** En vivo con ElevenLabs: devuelve `false` si no se pudo abrir (y entonces se graba por tramos). */
  const enVivo = useCallback(async (): Promise<boolean> => {
    if (sinPaseEnVivo) return false;
    const r = await fetch("/api/ia/transcribir/pase", { method: "POST" }).catch(() => null);

    if (r?.status === 503) sinPaseEnVivo = true;
    const { token } = ((await r?.json().catch(() => ({}))) ?? {}) as { token?: string };

    if (!r?.ok || !token || !quiere.current) return false;
    // Import dinámico: el cliente de ElevenLabs solo se descarga en los navegadores que lo necesitan.
    const { Scribe, RealtimeEvents, CommitStrategy } = await import("@elevenlabs/client");
    const c = Scribe.connect({
      token,
      modelId: "scribe_v2_realtime",
      languageCode: idioma,
      commitStrategy: CommitStrategy.VAD,
      // Procesador copiado del paquete (`@elevenlabs/client/worklets`) al propio sitio: la CSP no permite `blob:`.
      // Al actualizar `@elevenlabs/client`, volver a copiarlo.
      microphone: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, workletPaths: { scribeAudioProcessor: "/vendor/elevenlabs/scribe-audio-processor.js" } },
    });
    const anadir = (frase: string) => {
      const limpia = frase.trim();

      if (limpia) setTexto((t) => (t ? `${t} ${limpia}` : limpia));
    };

    conexion.current = c;
    c.on(RealtimeEvents.SESSION_STARTED, () => {
      reconexiones.current = 0;
      setEscuchando(true);
    });
    c.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (d) => setParcial(d.text ?? ""));
    c.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (d) => {
      anadir(d.text ?? "");
      setParcial("");
    });
    c.on(RealtimeEvents.ERROR, (e) => {
      const texto = String((e as { error?: unknown; message?: unknown })?.error ?? (e as { message?: unknown })?.message ?? e);

      setError(/permission|notallowed|denied/i.test(texto) ? "permiso" : "otro");
      if (/permission|notallowed|denied/i.test(texto)) quiere.current = false;
    });
    c.on(RealtimeEvents.CLOSE, () => {
      if (conexion.current !== c) return;
      conexion.current = null;
      // Un corte del servidor (límite de sesión, red) con la entrevista en marcha: se reabre con un pase nuevo.
      setParcial((p) => {
        anadir(p);

        return "";
      });
      if (quiere.current && reconexiones.current < 3) {
        reconexiones.current += 1;
        void enVivoRef.current();

        return;
      }
      setEscuchando(false);
    });

    return true;
  }, [idioma]);

  useEffect(() => {
    enVivoRef.current = enVivo;
  });

  const sinServicioDelNavegador = useCallback(async () => {
    if (!(await enVivo()) && quiere.current) await grabar();
  }, [enVivo, grabar]);

  const arrancar = useCallback(() => {
    const Clase = constructor();

    if (!Clase || porGrabacion.current) {
      void sinServicioDelNavegador();

      return;
    }

    const r = new Clase();

    r.continuous = true;
    r.interimResults = true;
    r.lang = idiomaDeVoz(idioma);
    r.onresult = (e) => {
      cortesRapidos.current.n = 0;
      let enCurso = "";

      for (let i = e.resultIndex; i < e.results.length; i++) {
        const frase = e.results[i][0].transcript.trim();

        if (!frase) continue;
        if (e.results[i].isFinal) setTexto((t) => (t ? `${t} ${frase}` : frase));
        else enCurso += `${frase} `;
      }
      setParcial(enCurso.trim());
    };
    r.onerror = (e) => {
      const tipo = e.error ?? "";

      if (!ERRORES_FATALES.has(tipo)) {
        if (tipo !== "no-speech" && tipo !== "aborted") setError("otro");

        return;
      }
      quiere.current = false;
      if (tipo === "network") {
        // El navegador no tiene el servicio de voz: se graba y se transcribe aparte, y se recuerda para la sesión.
        r.onend = null;
        porGrabacion.current = true;
        sessionStorage.setItem("elly.dictado", "grabar");
        quiere.current = true;
        void sinServicioDelNavegador();

        return;
      }
      setError(tipo === "not-allowed" || tipo === "service-not-allowed" ? "permiso" : "otro");
    };
    r.onend = () => {
      setParcial("");
      setCerrando(false);
      const c = cortesRapidos.current;
      const ahora = Date.now();

      c.n = ahora - c.desde < 2000 ? c.n + 1 : 1;
      c.desde = ahora;
      if (quiere.current && c.n < 3) {
        try {
          empezar(r, pista);

          return;
        } catch {
          /* el navegador no dejó reengancharlo: se para */
        }
      }
      if (quiere.current) setError("otro");
      quiere.current = false;
      setEscuchando(false);
    };
    motor.current = r;
    cortesRapidos.current = { n: 0, desde: Date.now() };
    try {
      empezar(r, pista);
      setEscuchando(true);
    } catch {
      setEscuchando(false);
    }
  }, [idioma, pista, sinServicioDelNavegador]);

  const iniciar = useCallback(() => {
    setError(null);
    quiere.current = true;
    reconexiones.current = 0;
    // El motor anterior se suelta sin que su `onend` lo vuelva a encender.
    if (motor.current) {
      motor.current.onend = null;
      motor.current.abort();
    }
    arrancar();
  }, [arrancar]);

  const pausar = useCallback(() => {
    if (quiere.current && motor.current && !conexion.current && !grabadora.current) {
      setCerrando(true);
      // Si el navegador ya lo había cortado, su aviso de fin no llega: no se espera más que esto.
      setTimeout(() => setCerrando(false), 2_000);
    }
    quiere.current = false;
    motor.current?.stop();
    // En vivo, lo que se estaba oyendo al pausar se queda en el texto: si no, la última frase se perdería.
    if (conexion.current) {
      setParcial((p) => {
        const limpia = p.trim();

        if (limpia) setTexto((t) => (t ? `${t} ${limpia}` : limpia));

        return "";
      });
    }
    // Con grabación, parar manda el último tramo a transcribir y suelta el micrófono (deja de verse encendido).
    soltarMicrofono();
    setEscuchando(false);
  }, [soltarMicrofono]);

  return { soporta, escuchando, texto, parcial, /** Falta texto por llegar de lo ya dicho. */ transcribiendo: cerrando || pendientes > 0, error, iniciar, pausar, setTexto };
}

// ── Dictado ───────────────────────────────────────────────────────────────────

export type ErrorDictado = "permiso" | "sin_voz" | "otro" | null;

export function useDictado({
  idioma,
  alParcial,
  alFinal,
}: {
  idioma: "es" | "en";
  /** Lo que se va entendiendo mientras la persona habla. */
  alParcial?: (texto: string) => void;
  /** La frase completa, cuando termina. */
  alFinal: (texto: string) => void;
}) {
  const [soporta, setSoporta] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [error, setError] = useState<ErrorDictado>(null);
  const motor = useRef<Reconocimiento | null>(null);
  // Respaldo con grabación: ver `/api/ia/transcribir`. Se queda elegido para la sesión una vez que el dictado del
  // navegador falló por red, para no hacer fallar a la persona en cada intento.
  const grabadora = useRef<{ parar: () => void; soltar: () => void } | null>(null);
  const porGrabacion = useRef(false);

  // Las funciones de quien usa el hook cambian en cada render; el motor guarda
  // la última versión en una referencia para no recrearse con cada una.
  const funciones = useRef({ alParcial, alFinal });

  useEffect(() => {
    funciones.current = { alParcial, alFinal };
  });

  useEffect(() => {
    // Soporte del navegador: solo se puede saber en el cliente.
    porGrabacion.current = constructor() === null || sessionStorage.getItem("elly.dictado") === "grabar";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoporta(constructor() !== null || (typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)));

    return () => {
      motor.current?.abort();
      grabadora.current?.soltar();
    };
  }, []);

  const grabar = useCallback(async () => {
    setError(null);
    let flujo: MediaStream;

    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_MICROFONO });
    } catch (e) {
      // NotAllowedError: lo negó el navegador o macOS (Ajustes del Sistema › Privacidad › Micrófono).
      setError(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "permiso" : "otro");

      return;
    }

    // Se manda solo al callar, como el dictado del navegador: antes había que pulsar el botón o esperar un minuto.
    let terminado = false;
    let oido = false;
    let mostrando = false;
    let frases: FrasesGrabadas | null = null;
    const terminar = async () => {
      if (terminado) return;
      terminado = true;
      grabadora.current = null;
      setEscuchando(false);
      await frases?.parar();
      flujo.getTracks().forEach((pista) => pista.stop());
      if (!oido) setError("sin_voz");
    };

    frases = grabarFrases(
      flujo,
      FRASE_DICTADO,
      async (audio) => {
        // Una sola frase: al parar puede quedar el comienzo de otra, que no se manda.
        if (oido) return;
        oido = true;
        void terminar();
        const texto = await transcribirAudio(audio, idioma);

        if (texto === null) return setError("otro");
        if (!texto) return setError("sin_voz");
        funciones.current.alParcial?.(texto);
        funciones.current.alFinal(texto);
      },
      {
        alParcial: async (audio) => {
          if (mostrando) return;
          mostrando = true;
          const texto = await transcribirAudio(audio, idioma);

          mostrando = false;
          if (texto && !oido) funciones.current.alParcial?.(texto);
        },
        alVacio: () => void terminar(),
      },
    );
    grabadora.current = {
      parar: () => void terminar(),
      // Al salir de la pantalla no queda a quién darle el texto: se corta sin mandarlo.
      soltar: () => {
        oido = true;
        void terminar();
      },
    };
    setEscuchando(true);
  }, [idioma]);

  const iniciar = useCallback(() => {
    const Clase = constructor();

    if (!Clase || porGrabacion.current) {
      void grabar();

      return;
    }

    setError(null);
    motor.current?.abort();

    const reconocimiento = new Clase();

    reconocimiento.continuous = false;
    reconocimiento.interimResults = true;
    reconocimiento.lang = idiomaDeVoz(idioma);

    reconocimiento.onresult = (e) => {
      let texto = "";
      let final = false;

      for (let i = 0; i < e.results.length; i++) {
        texto += e.results[i][0].transcript;
        final ||= e.results[i].isFinal;
      }

      texto = texto.trim();

      if (!texto) return;

      funciones.current.alParcial?.(texto);

      if (final) funciones.current.alFinal(texto);
    };

    reconocimiento.onerror = (e) => {
      setEscuchando(false);

      // «network»: el navegador tiene la API pero no el servicio de Google (Vivaldi, Brave, Arc). Se pasa a grabar.
      if (e.error === "network") {
        porGrabacion.current = true;
        sessionStorage.setItem("elly.dictado", "grabar");
        void grabar();

        return;
      }

      setError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "permiso"
          : e.error === "no-speech"
            ? "sin_voz"
            : "otro",
      );
    };

    reconocimiento.onend = () => setEscuchando(false);

    motor.current = reconocimiento;

    try {
      reconocimiento.start();
      setEscuchando(true);
    } catch {
      setEscuchando(false);
    }
  }, [idioma, grabar]);

  const detener = useCallback(() => {
    // Con grabación, parar es lo que manda el audio a transcribir.
    if (grabadora.current) return grabadora.current.parar();
    motor.current?.stop();
    setEscuchando(false);
  }, []);

  return { soporta, escuchando, error, iniciar, detener };
}

// ── Habla ─────────────────────────────────────────────────────────────────────

/** El servidor dijo que no hay voz propia (o no para esta persona): no se reintenta en la visita. */
class SinVozPropia extends Error {}

/**
 * Un instante de silencio (WAV de 1 muestra). Safari solo deja sonar un `<audio>`
 * tras un toque; la respuesta leída en voz llega después de esperar a la red,
 * fuera de ese toque. Se «despierta» el elemento en el primer toque y luego
 * ya puede sonar solo. Va como `blob:` y no como `data:`: la CSP (`media-src`)
 * solo admite `'self'` y `blob:`.
 */
function silencio(): string {
  const bytes = Uint8Array.from(atob("UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=="), (c) => c.charCodeAt(0));

  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

/** La voz propia no llegó a tiempo: esa lectura sigue con la del navegador. */
class VozLenta extends Error {}

/**
 * Cuánto se espera el primer trozo de ElevenLabs (suele tardar 1–2 s). Si la red o el
 * servicio se atascan, nadie espera callado: esa lectura sigue con la voz del navegador.
 */
const ESPERA_PRIMER_TROZO_MS = 6_000;

async function pedirAudio(texto: string, senal: AbortSignal): Promise<string> {
  const respuesta = await fetch("/api/ia/voz", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto }),
    signal: senal,
  });

  if ([401, 403, 409, 503].includes(respuesta.status)) throw new SinVozPropia();
  if (!respuesta.ok) throw new Error(`voz ${respuesta.status}`);

  return urlDeAudio(respuesta);
}

/**
 * Hablar con la voz de Elly (ElevenLabs, vía `/api/ia/voz`) y, si no está o falla,
 * con la del navegador. Misma forma para quien lo usa: el chat y el widget.
 */
export function useHabla(idioma: "es" | "en") {
  const [soporta, setSoporta] = useState(false);
  const [hablando, setHablando] = useState(false);
  const voz = useRef<SpeechSynthesisVoice | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const despierto = useRef(false);
  /** `null` mientras no se sabe si hay voz propia; `false` deja de pedirla. */
  const vozPropia = useRef<boolean | null>(null);
  const sintesisDespierta = useRef(false);
  /** Cada lectura tiene su turno: una lectura cortada no sigue sonando por detrás. */
  const turno = useRef(0);
  const pedidos = useRef<AbortController[]>([]);
  const soltarAudio = useRef<(() => void) | null>(null);

  const abortarPedidos = useCallback(() => {
    pedidos.current.forEach((c) => c.abort());
    pedidos.current = [];
  }, []);

  const cortar = useCallback(() => {
    turno.current += 1;
    abortarPedidos();
    soltarAudio.current?.();
    audio.current?.pause();

    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [abortarPedidos]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const tieneSintesis = "speechSynthesis" in window;

    audio.current ??= new Audio();
    // Soporte del navegador: solo se puede saber en el cliente.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoporta(tieneSintesis || typeof window.Audio === "function");

    const despertar = () => {
      // iPhone: la voz del navegador solo habla sola si ya habló una vez dentro de un toque.
      if (tieneSintesis && !sintesisDespierta.current) {
        sintesisDespierta.current = true;
        const muda = new SpeechSynthesisUtterance(" ");

        muda.volume = 0;
        window.speechSynthesis.speak(muda);
      }

      const a = audio.current;

      if (!a || despierto.current) return;

      despierto.current = true;
      const url = silencio();

      a.src = url;
      a.play()
        .then(() => a.pause())
        .catch(() => { despierto.current = false; })
        .finally(() => URL.revokeObjectURL(url));
    };

    document.addEventListener("pointerdown", despertar, { capture: true });

    const elegir = () => {
      voz.current = elegirVoz(window.speechSynthesis.getVoices(), idioma);
    };

    if (tieneSintesis) {
      elegir();
      // Las voces del sistema llegan de forma asíncrona en Chrome.
      window.speechSynthesis.addEventListener("voiceschanged", elegir);
    }

    return () => {
      document.removeEventListener("pointerdown", despertar, { capture: true });
      if (tieneSintesis) window.speechSynthesis.removeEventListener("voiceschanged", elegir);
      cortar();
    };
  }, [idioma, cortar]);

  const hablarNavegador = useCallback(
    (trozos: string[], mio: number) => {
      if (!("speechSynthesis" in window) || trozos.length === 0) {
        if (turno.current === mio) setHablando(false);

        return;
      }

      trozos.forEach((trozo, i) => {
        const locucion = new SpeechSynthesisUtterance(trozo);

        locucion.lang = voz.current?.lang ?? idiomaDeVoz(idioma);
        if (voz.current) locucion.voice = voz.current;
        locucion.rate = RITMO_VOZ[idioma];

        if (i === trozos.length - 1) {
          const fin = () => {
            if (turno.current === mio) setHablando(false);
          };

          locucion.onend = fin;
          locucion.onerror = fin;
        }

        window.speechSynthesis.speak(locucion);
      });
    },
    [idioma],
  );

  /** Suena un trozo; termina al acabar o cuando `cortar` lo suelta. */
  const reproducir = useCallback(
    (url: string) =>
      new Promise<void>((resolver, rechazar) => {
        const a = audio.current;

        if (!a) return rechazar(new Error("sin audio"));

        const limpiar = () => {
          a.onended = null;
          a.onerror = null;
          soltarAudio.current = null;
        };

        soltarAudio.current = () => {
          limpiar();
          resolver();
        };
        a.onended = () => {
          limpiar();
          resolver();
        };
        a.onerror = () => {
          limpiar();
          rechazar(new Error("audio"));
        };
        a.src = url;
        // Después de `src`, que lo devuelve a 1. El tono no cambia: solo va más ligera.
        a.preservesPitch = true;
        a.playbackRate = RITMO_VOZ[idioma];
        a.play().catch((e: unknown) => {
          limpiar();
          rechazar(e);
        });
      }),
    [idioma],
  );

  const parar = useCallback(() => {
    cortar();
    setHablando(false);
  }, [cortar]);

  /**
   * Lectura EN FLUJO (dic 2026). Antes Elly esperaba la respuesta ENTERA antes de abrir la boca: en
   * el modo conversación eso sumaba toda la generación, el guardado y la primera síntesis. Ahora la
   * respuesta entra en una cola mientras llega (`agregar`, con el texto acumulado) y la primera frase
   * completa ya se pide y suena; las siguientes se generan mientras suena la anterior. `hablar(texto)`
   * es el mismo motor con la cola cerrada desde el inicio.
   */
  const hablarEnFlujo = useCallback(() => {
    // Pedir otra lectura corta la anterior: no se apilan.
    cortar();

    const mio = turno.current;
    const cola: { trozos: string[]; cerrada: boolean; avisar: (() => void) | null } = { trozos: [], cerrada: false, avisar: null };
    /** Caracteres del texto ya preparado que pasaron a la cola. */
    let consumido = 0;
    let arrancado = false;

    const preparar = (texto: string) => pronunciarParaVoz(limpiarParaVoz(texto), idioma);
    /** El trozo que suena ahora, para pedir el siguiente en cuanto exista y no al acabar este. */
    let sonando = -1;
    let adelantar: (i: number) => void = () => {};
    const empujar = (nuevos: string[]) => {
      if (nuevos.length === 0) return;
      cola.trozos.push(...nuevos);
      if (sonando >= 0) adelantar(sonando + 1);
      cola.avisar?.();
    };

    const esperarTrozo = async (i: number): Promise<boolean> => {
      while (i >= cola.trozos.length && !cola.cerrada) {
        await new Promise<void>((r) => (cola.avisar = r));
        cola.avisar = null;
        if (turno.current !== mio) return false;
      }

      return i < cola.trozos.length;
    };

    /** Sin voz propia o si falla: lo que queda, con la voz del navegador, cuando la respuesta esté completa. */
    const seguirConNavegador = async (desde: number) => {
      while (!cola.cerrada) {
        await new Promise<void>((r) => (cola.avisar = r));
        cola.avisar = null;
        if (turno.current !== mio) return;
      }
      hablarNavegador(cola.trozos.slice(desde), mio);
    };

    const sonar = async () => {
      const promesas = new Map<number, Promise<string>>();
      const pedir = (i: number) => {
        const control = new AbortController();

        pedidos.current.push(control);
        const promesa = pedirAudio(cola.trozos[i], control.signal);

        // Si la lectura se corta antes de esperarlo, su fallo no queda suelto.
        promesa.catch(() => {});
        promesas.set(i, promesa);

        return { promesa, control };
      };

      adelantar = (i) => {
        if (turno.current === mio && i < cola.trozos.length && !promesas.has(i)) pedir(i);
      };

      for (let i = 0; ; i++) {
        if (!(await esperarTrozo(i))) break;
        if (turno.current !== mio) return;

        if (vozPropia.current === false || !audio.current) {
          await seguirConNavegador(i);

          return;
        }

        let espera = promesas.get(i);

        if (!espera) espera = pedir(i).promesa;

        if (i === 0) {
          // Si el primer trozo tarda, se pasa a la voz del navegador antes que dejar a la persona en silencio.
          const primero = espera;
          const controlPrimero = pedidos.current[pedidos.current.length - 1];

          espera = Promise.race([
            primero,
            new Promise<string>((_, rechazar) => window.setTimeout(() => rechazar(new VozLenta()), ESPERA_PRIMER_TROZO_MS)),
          ]);
          void espera.catch((e: unknown) => {
            if (e instanceof VozLenta) {
              void primero.then((tarde) => URL.revokeObjectURL(tarde)).catch(() => {});
              controlPrimero?.abort();
              pedidos.current = pedidos.current.filter((c) => c !== controlPrimero);
            }
          });
        }

        let url: string;

        try {
          url = await espera;
        } catch (error) {
          if (turno.current !== mio) return;
          if (error instanceof SinVozPropia) vozPropia.current = false;

          abortarPedidos();
          await seguirConNavegador(i);

          return;
        }

        if (turno.current !== mio) {
          URL.revokeObjectURL(url);

          return;
        }

        vozPropia.current = true;
        // El siguiente trozo se pide mientras suena el actual: sin silencios entre frases.
        sonando = i;
        adelantar(i + 1);

        try {
          await reproducir(url);
        } catch {
          if (turno.current !== mio) return;

          // El navegador no dejó sonar el audio (p. ej. sin toque previo): sigue la voz del sistema.
          abortarPedidos();
          await seguirConNavegador(i);

          return;
        } finally {
          URL.revokeObjectURL(url);
        }

        if (turno.current !== mio) return;
      }

      if (turno.current === mio) setHablando(false);
    };

    const arrancar = () => {
      if (arrancado || typeof window === "undefined") return;
      arrancado = true;
      setHablando(true);
      void sonar();
    };

    return {
      /** Texto ACUMULADO hasta ahora: entra a la cola hasta la última frase terminada. */
      agregar(acumulado: string) {
        if (cola.cerrada || turno.current !== mio) return;
        const listo = preparar(acumulado);
        const corte = Math.max(listo.lastIndexOf(". "), listo.lastIndexOf("? "), listo.lastIndexOf("! "), listo.lastIndexOf("\n"));

        if (corte < consumido) return;
        const tramo = listo.slice(consumido, corte + 1);

        // La primera frase sale en cuanto existe (es lo único que se espera); después, tramos más largos.
        if (tramo.trim().length < (cola.trozos.length === 0 ? 2 : 60)) return;
        consumido = corte + 1;
        empujar(cola.trozos.length === 0 ? primerTrozoCorto(trocearParaVoz(tramo)) : trocearParaVoz(tramo));
        arrancar();
      },
      /** La respuesta completa: lo que falte entra a la cola y la lectura termina al acabarla. */
      cerrar(final: string) {
        if (cola.cerrada || turno.current !== mio) return;
        const resto = preparar(final).slice(consumido);

        empujar(cola.trozos.length === 0 ? primerTrozoCorto(trocearParaVoz(resto)) : trocearParaVoz(resto));
        cola.cerrada = true;
        cola.avisar?.();
        if (cola.trozos.length === 0) {
          if (!arrancado) setHablando(false);

          return;
        }
        arrancar();
      },
    };
  }, [idioma, cortar, abortarPedidos, hablarNavegador, reproducir]);

  const hablar = useCallback(
    (texto: string) => {
      if (typeof window === "undefined") return;
      hablarEnFlujo().cerrar(texto);
    },
    [hablarEnFlujo],
  );

  return { soporta, hablando, hablar, hablarEnFlujo, parar };
}

// ── Lectura automática ────────────────────────────────────────────────────────

const CLAVE = "elly.modoVoz";

/**
 * «Leer las respuestas en voz alta»: cada respuesta nueva de Elly se lee sola. Se recuerda en el navegador (preferencia de
 * quien lo usa); si el almacenamiento está bloqueado, funciona igual sin recordar.
 */
export function useModoVoz(): [boolean, (valor: boolean) => void] {
  const [activo, setActivo] = useState(false);

  useEffect(() => {
    try {
      // Lectura de una preferencia local: no existe en el servidor.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActivo(window.localStorage.getItem(CLAVE) === "1");
    } catch {
      /* almacenamiento bloqueado: se queda apagado */
    }
  }, []);

  const cambiar = useCallback((valor: boolean) => {
    setActivo(valor);

    try {
      window.localStorage.setItem(CLAVE, valor ? "1" : "0");
    } catch {
      /* sin almacenamiento: no se recuerda */
    }
  }, []);

  return [activo, cambiar];
}
