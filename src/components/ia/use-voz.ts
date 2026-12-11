"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { elegirVoz, idiomaDeVoz, limpiarParaVoz, primerTrozoCorto, pronunciarParaVoz, trocearParaVoz } from "@/lib/voz";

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
  results: { length: number; [i: number]: ResultadoVoz };
}

interface Reconocimiento extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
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

  // Las funciones de quien usa el hook cambian en cada render; el motor guarda
  // la última versión en una referencia para no recrearse con cada una.
  const funciones = useRef({ alParcial, alFinal });

  useEffect(() => {
    funciones.current = { alParcial, alFinal };
  });

  useEffect(() => {
    // Soporte del navegador: solo se puede saber en el cliente.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoporta(constructor() !== null);

    return () => motor.current?.abort();
  }, []);

  const iniciar = useCallback(() => {
    const Clase = constructor();

    if (!Clase) return;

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
  }, [idioma]);

  const detener = useCallback(() => {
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
 * tras un toque; la respuesta en modo conversación llega después de esperar a la
 * red, fuera de ese toque. Se «despierta» el elemento en el primer toque y luego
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
 * Cuánto se espera la voz propia si el servidor puede estar apagado (en caliente un trozo tarda 3–6 s). Encender la GPU tarda
 * ~40 s: nadie espera eso callado, así que la lectura sigue con la voz del navegador y el
 * servidor termina de arrancar para las siguientes.
 */
const ESPERA_EN_FRIO_MS = 6_000;
/** Tras una lectura propia, el servidor sigue encendido ~10 min (`VENTANA_ENCENDIDA_VOZ_S`). */
const CALIENTE_MS = 9 * 60_000;

// Entre páginas y pestañas: si Elly habló hace poco en cualquiera, el servidor sigue encendido.
const CLAVE_ULTIMA_VOZ = "elly.ultimaVoz";

function leerUltimaVoz(): number {
  try {
    return Number(window.localStorage.getItem(CLAVE_ULTIMA_VOZ)) || 0;
  } catch {
    return 0;
  }
}

function guardarUltimaVoz(cuando: number) {
  try {
    window.localStorage.setItem(CLAVE_ULTIMA_VOZ, String(cuando));
  } catch {
    /* sin almacenamiento: solo se recuerda en esta página */
  }
}

/** Enciende el servidor de voz sin esperar respuesta, como mucho cada 4 minutos. */
function avisarServidor(ultimo: { current: number }) {
  if (Date.now() - ultimo.current < 240_000) return;

  ultimo.current = Date.now();
  void fetch("/api/ia/voz", { method: "PUT" }).catch(() => {});
}

async function pedirAudio(texto: string, senal: AbortSignal): Promise<string> {
  const respuesta = await fetch("/api/ia/voz", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto }),
    signal: senal,
  });

  if ([401, 403, 503].includes(respuesta.status)) throw new SinVozPropia();
  if (!respuesta.ok) throw new Error(`voz ${respuesta.status}`);

  return URL.createObjectURL(await respuesta.blob());
}

/**
 * Hablar con la voz de Elly (servidor propio) y, si no está o falla, con la del
 * navegador. Misma forma para quien lo usa: chat, widget y conversación por voz.
 */
export function useHabla(idioma: "es" | "en") {
  const [soporta, setSoporta] = useState(false);
  const [hablando, setHablando] = useState(false);
  const voz = useRef<SpeechSynthesisVoice | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const despierto = useRef(false);
  /** `null` mientras no se sabe si hay voz propia; `false` deja de pedirla. */
  const vozPropia = useRef<boolean | null>(null);
  const ultimoDespertar = useRef(0);
  /** Cuándo sonó la última lectura con voz propia: si fue hace poco, el servidor sigue encendido. */
  const ultimaVozPropia = useRef(0);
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
        locucion.rate = 1;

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
        a.play().catch((e: unknown) => {
          limpiar();
          rechazar(e);
        });
      }),
    [],
  );

  const parar = useCallback(() => {
    cortar();
    setHablando(false);
  }, [cortar]);

  const hablar = useCallback(
    (texto: string) => {
      if (typeof window === "undefined") return;

      // Pedir otra lectura corta la anterior: no se apilan.
      cortar();

      const trozos = primerTrozoCorto(trocearParaVoz(pronunciarParaVoz(limpiarParaVoz(texto), idioma)));
      const mio = turno.current;

      if (trozos.length === 0) {
        setHablando(false);

        return;
      }

      setHablando(true);

      if (vozPropia.current === false || !audio.current) {
        hablarNavegador(trozos, mio);

        return;
      }

      const pedir = (i: number) => {
        const control = new AbortController();

        pedidos.current.push(control);
        const promesa = pedirAudio(trozos[i], control.signal);

        // Si la lectura se corta antes de esperarlo, su fallo no queda suelto.
        promesa.catch(() => {});

        return promesa;
      };

      void (async () => {
        // El siguiente trozo se pide mientras suena el actual: sin silencios entre frases.
        let siguiente = pedir(0);
        const caliente = Date.now() - Math.max(ultimaVozPropia.current, leerUltimaVoz()) < CALIENTE_MS;

        if (!caliente) {
          avisarServidor(ultimoDespertar);
          const primero = siguiente;
          const controlPrimero = pedidos.current[pedidos.current.length - 1];

          siguiente = Promise.race([
            primero,
            new Promise<string>((_, rechazar) => window.setTimeout(() => rechazar(new VozLenta()), ESPERA_EN_FRIO_MS)),
          ]);
          // Si llega tarde, su audio sobra (esta lectura ya va con la voz del navegador), pero dice
          // que el servidor ya está encendido: la próxima lectura será con la voz de Elly.
          void primero
            .then((tarde) => {
              ultimaVozPropia.current = Date.now();
              guardarUltimaVoz(ultimaVozPropia.current);
              URL.revokeObjectURL(tarde);
            })
            .catch(() => {});
          // Que el respaldo no la cancele: sigue en segundo plano y de paso enciende el servidor.
          void siguiente.catch((e: unknown) => {
            if (e instanceof VozLenta) pedidos.current = pedidos.current.filter((c) => c !== controlPrimero);
          });
        }

        for (let i = 0; i < trozos.length; i++) {
          let url: string;

          try {
            url = await siguiente;
          } catch (error) {
            if (turno.current !== mio) return;
            if (error instanceof SinVozPropia) vozPropia.current = false;

            abortarPedidos();
            hablarNavegador(trozos.slice(i), mio);

            return;
          }

          if (turno.current !== mio) {
            URL.revokeObjectURL(url);

            return;
          }

          vozPropia.current = true;
          ultimaVozPropia.current = Date.now();
          guardarUltimaVoz(ultimaVozPropia.current);
          if (i + 1 < trozos.length) siguiente = pedir(i + 1);

          try {
            await reproducir(url);
          } catch {
            if (turno.current !== mio) return;

            // El navegador no dejó sonar el audio (p. ej. sin toque previo): sigue la voz del sistema.
            abortarPedidos();
            hablarNavegador(trozos.slice(i), mio);

            return;
          } finally {
            URL.revokeObjectURL(url);
          }

          if (turno.current !== mio) return;
        }

        setHablando(false);
      })();
    },
    [idioma, cortar, abortarPedidos, hablarNavegador, reproducir],
  );

  /**
   * Enciende la voz propia por adelantado (al abrir Elly o la conversación). Como mucho
   * cada 4 minutos: el servidor se apaga tras unos minutos sin uso.
   */
  const despertar = useCallback(() => {
    if (vozPropia.current !== false) avisarServidor(ultimoDespertar);
  }, []);

  return { soporta, hablando, hablar, parar, despertar };
}

// ── Modo conversación por voz ─────────────────────────────────────────────────

const CLAVE = "elly.modoVoz";

/**
 * «Conversación por voz»: lo que se dicta se envía solo al terminar y la
 * respuesta se lee en voz alta. Se recuerda en el navegador (preferencia de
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
