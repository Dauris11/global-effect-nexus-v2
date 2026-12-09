"use client";

/**
 * La voz de Elly generada en el propio dispositivo (Piper en un worker, ver
 * `public/voz/elly-voz-worker.js`). Gratis, sin servidor y sin que el texto salga
 * del navegador. Un solo worker para toda la página: la voz pesa ~60 MB y se carga
 * una vez; queda en la caché del navegador para las visitas siguientes.
 */

/**
 * Voces de Piper. Revisión fijada para que un cambio en el repositorio no cambie la
 * voz sin querer. Datos de entrenamiento con uso comercial: claude (es_MX, Apache-2.0)
 * y kristin (en_US, dominio público de LibriVox). Para una voz propia entrenada,
 * basta cambiar estas dos URL.
 */
const BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/7e394cbe8861b97c4b4bccbae60f2ce57dcd916f";
const VOCES = {
  es: `${BASE}/es/es_MX/claude/high/es_MX-claude-high.onnx`,
  en: `${BASE}/en/en_US/kristin/medium/en_US-kristin-medium.onnx`,
} as const;

type Idioma = keyof typeof VOCES;
type Estado = "sin_cargar" | "cargando" | "lista" | "fallo" | "lenta";

/**
 * Segundos de audio por segundo de cálculo por debajo de los cuales el dispositivo no
 * da abasto: habría silencios entre frases. Entonces se usa la voz del sistema.
 */
const RAPIDEZ_MINIMA = 1.2;

type Mensaje =
  | { tipo: "progreso"; idioma: Idioma; cargado: number; total: number }
  | { tipo: "listo"; idioma: Idioma }
  | { tipo: "audio"; id: number; wav: ArrayBuffer; rapidez: number }
  | { tipo: "error"; id?: number; idioma?: Idioma; mensaje: string };

let worker: Worker | null = null;
let idiomaCargado: Idioma | null = null;
let estado: Estado = "sin_cargar";
let siguienteId = 1;
const pendientes = new Map<number, { resolver: (url: string) => void; rechazar: (e: Error) => void }>();

/** WebAssembly, workers y Cache Storage: sin los tres no hay voz local. */
export function puedeVozLocal(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Worker === "function" &&
    typeof WebAssembly === "object" &&
    "caches" in window
  );
}

function obtenerWorker(): Worker {
  if (worker) return worker;

  worker = new Worker("/voz/elly-voz-worker.js");
  worker.onmessage = ({ data }: MessageEvent<Mensaje>) => {
    if (data.tipo === "listo" && data.idioma === idiomaCargado) estado = "lista";

    if (data.tipo === "audio") {
      // Frases muy cortas miden mal (el arranque pesa más que el cálculo): solo se juzga con una de verdad.
      if (data.rapidez < RAPIDEZ_MINIMA && data.wav.byteLength > 44 + 2 * 16000) estado = "lenta";
      pendientes.get(data.id)?.resolver(URL.createObjectURL(new Blob([data.wav], { type: "audio/wav" })));
      pendientes.delete(data.id);
    }

    if (data.tipo === "error") {
      if (data.id !== undefined) {
        pendientes.get(data.id)?.rechazar(new Error(data.mensaje));
        pendientes.delete(data.id);
      } else if (data.idioma === idiomaCargado) {
        estado = "fallo";
      }
    }
  };

  return worker;
}

/**
 * Empieza a cargar la voz del idioma (o no hace nada si ya está). La primera vez
 * descarga el modelo; mientras tanto, Elly habla con la voz del sistema.
 */
export function prepararVozLocal(idioma: Idioma): void {
  if (!puedeVozLocal()) return;
  if (idiomaCargado === idioma && estado !== "fallo") return;
  // Un dispositivo lento no mejora en la misma visita: se queda con la voz del sistema.
  if (estado === "lenta") return;

  idiomaCargado = idioma;
  estado = "cargando";
  obtenerWorker().postMessage({ tipo: "preparar", idioma, modelo: VOCES[idioma], config: `${VOCES[idioma]}.json` });
}

/** ¿Ya puede hablar con la voz de Elly en este idioma, sin esperar descargas? */
export function vozLocalLista(idioma: Idioma): boolean {
  return idiomaCargado === idioma && estado === "lista";
}

/** Un trozo de texto → URL de un WAV. Rechaza si el worker falla o se corta. */
export function sintetizarLocal(texto: string, senal: AbortSignal): Promise<string> {
  return new Promise((resolver, rechazar) => {
    if (senal.aborted) return rechazar(new Error("cortado"));

    const id = siguienteId++;

    pendientes.set(id, { resolver, rechazar });
    senal.addEventListener("abort", () => {
      // Si aún esperaba turno en el worker, ni se calcula; si ya corría, su audio se descarta.
      if (pendientes.delete(id)) {
        worker?.postMessage({ tipo: "cancelar", id });
        rechazar(new Error("cortado"));
      }
    });
    obtenerWorker().postMessage({ tipo: "hablar", id, texto });
  });
}
