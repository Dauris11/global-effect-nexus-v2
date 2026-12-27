import { detectorDeFrases, type AjustesFrase } from "@/lib/deteccion-voz";

/** Cada cuánto se mira el volumen. */
const PASO_MS = 60;
/** Mientras una frase sigue, cada cuánto se transcribe lo que va para que se vea en pantalla. */
const PARCIAL_MS = 3_000;
/** Voz comprimida: el audio pesa poco y sube rápido aun con mala señal, que es donde más tardaba. */
const BITS_POR_SEGUNDO = 24_000;

export type FrasesGrabadas = {
  /** Deja de grabar. Lo dicho y aún sin mandar sale por `alFrase` antes de resolverse. */
  parar: () => Promise<void>;
};

/** Graba el micrófono y entrega cada frase al hacer una pausa. No apaga el micrófono: eso es de quien lo abrió. */
export function grabarFrases(
  flujo: MediaStream,
  ajustes: AjustesFrase,
  alFrase: (audio: Blob) => void,
  opciones: { alParcial?: (audio: Blob) => void; alVacio?: () => void } = {},
): FrasesGrabadas {
  const detector = detectorDeFrases(ajustes);
  const contexto = typeof AudioContext === "undefined" ? null : new AudioContext();
  const analizador = contexto?.createAnalyser() ?? null;
  const muestras = new Float32Array(1024);

  if (contexto && analizador) {
    analizador.fftSize = 1024;
    contexto.createMediaStreamSource(flujo).connect(analizador);
    void contexto.resume().catch(() => {});
  }

  const volumen = () => {
    if (!analizador || contexto?.state !== "running") return null;
    analizador.getFloatTimeDomainData(muestras);
    let suma = 0;

    for (const m of muestras) suma += m * m;

    return Math.sqrt(suma / muestras.length);
  };

  const nueva = () => {
    const trozos: Blob[] = [];
    const g = new MediaRecorder(flujo, { audioBitsPerSecond: BITS_POR_SEGUNDO });
    const audio = () => new Blob(trozos, { type: g.mimeType || "audio/webm" });
    let parcial = false;

    g.ondataavailable = (e) => {
      if (e.data.size) trozos.push(e.data);
      if (parcial && g.state === "recording") opciones.alParcial?.(audio());
      parcial = false;
    };
    g.start();

    return {
      pedirParcial() {
        if (g.state !== "recording") return;
        parcial = true;
        g.requestData();
      },
      cerrar: (entregar: boolean) =>
        new Promise<void>((listo) => {
          const fin = () => {
            if (entregar) alFrase(audio());
            listo();
          };

          if (g.state === "inactive") return fin();
          g.onstop = fin;
          g.stop();
        }),
    };
  };

  let actual = nueva();
  let antes = performance.now();
  let desdeParcial = 0;
  const reloj = setInterval(() => {
    const ahora = performance.now();
    const ms = ahora - antes;

    antes = ahora;
    desdeParcial += ms;
    const corte = detector.medir(volumen(), ms);

    if (corte) {
      const terminada = actual;

      // La siguiente empieza antes de cerrar esta: entre una y otra no se pierde nada de lo que se diga.
      actual = nueva();
      detector.reiniciar();
      desdeParcial = 0;
      void terminada.cerrar(corte === "frase");
      if (corte === "vacio") opciones.alVacio?.();
    } else if (opciones.alParcial && desdeParcial >= PARCIAL_MS && detector.hablando()) {
      desdeParcial = 0;
      actual.pedirParcial();
    }
  }, PASO_MS);

  let parada: Promise<void> | null = null;

  return {
    parar() {
      parada ??= (async () => {
        clearInterval(reloj);
        await actual.cerrar(detector.hayVoz());
        await contexto?.close().catch(() => {});
      })();

      return parada;
    },
  };
}

/** Manda un audio a transcribir. `null` si falló. */
export async function transcribirAudio(audio: Blob, idioma: "es" | "en"): Promise<string | null> {
  const datos = new FormData();

  datos.set("audio", new File([audio], "voz.webm", { type: audio.type || "audio/webm" }));
  datos.set("idioma", idioma);
  try {
    const respuesta = await fetch("/api/ia/transcribir", { method: "POST", body: datos });
    const { texto } = (await respuesta.json().catch(() => ({}))) as { texto?: string };

    return respuesta.ok ? (texto ?? "").trim() : null;
  } catch {
    return null;
  }
}
