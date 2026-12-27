/**
 * Cuándo empieza y cuándo termina una frase, a partir del volumen del micrófono (sin navegador, para probarlo solo).
 *
 * El respaldo del dictado grababa tramos fijos de 20 s, y la conversación no notaba que la persona había callado
 * (27 dic 2026). Cortar en la pausa hace que cada frase se transcriba en cuanto se termina de decir, sin partir palabras.
 */
export type AjustesFrase = {
  /** Silencio que da la frase por terminada. */
  silencioMs: number;
  /** Lo más que dura una frase sin pausa. */
  maximoMs: number;
  /** Sin nadie hablando, cada cuánto se suelta lo grabado para no mandar silencio. */
  vacioMs: number;
};

export type Corte = "frase" | "vacio" | null;

/** Menos voz que esto es un golpe o una tos: no se transcribe. */
const MINIMO_VOZ_MS = 200;
const VOLUMEN_MINIMO = 0.008;

export function detectorDeFrases({ silencioMs, maximoMs, vacioMs }: AjustesFrase) {
  // El ruido de fondo (abanico, calle) cambia de una casa a otra: se aprende de los ratos más callados.
  let ruido = 0.004;
  let duracion = 0;
  let voz = 0;
  let callado = 0;

  return {
    /** `volumen` (0–1) de los últimos `ms`. `null`: no se puede medir, y se corta solo por tiempo. */
    medir(volumen: number | null, ms: number): Corte {
      duracion += ms;
      const habla = volumen === null || volumen > Math.max(VOLUMEN_MINIMO, ruido * 2.5);

      if (volumen !== null) ruido = volumen < ruido ? ruido * 0.8 + volumen * 0.2 : Math.min(0.03, ruido * (1 + 0.0002 * ms));
      if (habla) {
        voz += ms;
        callado = 0;
      } else callado += ms;

      if (voz >= MINIMO_VOZ_MS && (callado >= silencioMs || duracion >= maximoMs)) return "frase";
      if (voz < MINIMO_VOZ_MS && duracion >= vacioMs && callado > 0) return "vacio";

      return null;
    },
    hayVoz: () => voz >= MINIMO_VOZ_MS,
    hablando: () => voz >= MINIMO_VOZ_MS && callado < silencioMs / 2,
    reiniciar() {
      duracion = 0;
      voz = 0;
      callado = 0;
    },
  };
}

/** Lo transcrito en el orden en que se dijo, aunque una frase corta termine de transcribirse antes que la anterior. */
export function colaEnOrden(entregar: (texto: string) => void) {
  const listas = new Map<number, string>();
  let siguiente = 0;
  let puestos = 0;

  return {
    turno: () => puestos++,
    poner(turno: number, texto: string) {
      listas.set(turno, texto);
      while (listas.has(siguiente)) {
        const listo = listas.get(siguiente)!.trim();

        listas.delete(siguiente);
        siguiente += 1;
        if (listo) entregar(listo);
      }
    },
  };
}
