/**
 * Horario de clases de Habitudes: valores que comparten el servidor, el cliente y la prueba
 * contra la base. Nada de aquí lee la hora: «ahora» y «hoy» llegan ya calculados en hora de
 * La Vega (desde SQL), para que la regla 12 de CLAUDE.md no dependa de dónde corre el código.
 */
import type { TandaLiceo } from "@/lib/habitudes";
import { distanciaMetros } from "@/lib/la-vega-geografia";

/**
 * Hasta dónde se considera que el profesor «está en el liceo». 300 m cubre el terreno de un
 * liceo grande más el error típico del GPS de un celular en zona urbana (20–100 m); con menos,
 * un profesor dentro del aula salía «fuera» por el rebote de la señal entre paredes.
 */
export const RADIO_EN_LICEO_M = 300;

/**
 * Minutos antes del inicio en que ya se puede marcar la clase: el profesor llega antes y
 * prepara el aula. Después del fin se puede seguir marcando todo el día (subir fotos al
 * salir), y la distancia dirá si lo hizo desde el liceo.
 */
export const MINUTOS_ANTES_PARA_MARCAR = 30;

/** Días ISO (lunes = 1 … domingo = 7), el mismo número que `EXTRACT(ISODOW …)` en SQL. */
export const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 7] as const;
export type DiaSemana = (typeof DIAS_SEMANA)[number];

export interface BloqueHorario {
  id: string;
  profesor_id: string;
  liceo_id: string;
  liceo_nombre: string;
  dia_semana: DiaSemana;
  /** `HH:MM` */
  hora_inicio: string;
  /** `HH:MM` */
  hora_fin: string;
}

export interface PeriodoSinClases {
  id: string;
  /** `null`: vale para todos los profesores (lo pone la dirección). */
  profesor_id: string | null;
  desde: string;
  hasta: string;
  motivo: string | null;
}

/** Estado de un bloque del día, tal como lo ve la dirección. Sus etiquetas viven en `estados.*`. */
export type EstadoBloque =
  | "en_liceo"
  | "fuera_del_liceo"
  | "marcada_sin_ubicacion"
  | "ubicacion_sin_comprobar"
  | "sin_marcar"
  | "sin_clases"
  | "proxima";

export interface BloqueDelDia extends BloqueHorario {
  profesor_nombre: string;
  /** Hay un período sin clases que cubre el día. */
  sin_clases: boolean;
  motivo_sin_clases: string | null;
  evidencia_id: string | null;
  en_liceo: boolean | null;
  distancia_m: number | null;
  /** Dónde estaba el profesor al marcar y dónde está el liceo, para el mapa. */
  latitud: number | null;
  longitud: number | null;
  liceo_latitud: number | null;
  liceo_longitud: number | null;
  /** `HH:MM` en hora de La Vega de la marca. */
  hora_marca: string | null;
  fotos: number;
}

/**
 * Estado de un bloque. `ahora` es `HH:MM` en La Vega; las horas comparan bien como texto
 * porque siempre llevan dos dígitos.
 */
export function estadoDeBloque(
  b: Pick<BloqueDelDia, "sin_clases" | "evidencia_id" | "en_liceo" | "distancia_m" | "hora_inicio">,
  ahora: string,
): EstadoBloque {
  if (b.sin_clases) return "sin_clases";
  if (b.evidencia_id) {
    return b.en_liceo === null ? "marcada_sin_ubicacion" : estadoDeUbicacion(b);
  }

  return ahora < b.hora_inicio ? "proxima" : "sin_marcar";
}

/** Suma minutos a un `HH:MM` sin pasar de medianoche ni bajar de 00:00. */
export function sumarMinutos(hora: string, minutos: number): string {
  const [h, m] = hora.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, Math.max(0, h * 60 + m + minutos));

  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** ¿Se puede marcar ya este bloque? Desde un rato antes del inicio hasta que acabe el día. */
export function sePuedeMarcar(b: Pick<BloqueDelDia, "sin_clases" | "hora_inicio">, ahora: string): boolean {
  return !b.sin_clases && ahora >= sumarMinutos(b.hora_inicio, -MINUTOS_ANTES_PARA_MARCAR);
}

/**
 * La tanda que guarda la visita sale de la hora de inicio: la columna es obligatoria y el
 * profesor no tiene por qué elegirla cuando ya dijo a qué hora es su clase.
 */
export function tandaDeHora(horaInicio: string): TandaLiceo {
  if (horaInicio < "12:00") return "matutina";
  if (horaInicio < "18:00") return "vespertina";

  return "nocturna";
}

/**
 * Distancia y «en el liceo» a partir de las coordenadas del liceo. Sin ubicación del liceo o
 * del profesor no se puede afirmar nada: `en_liceo` queda `null`, no `false`.
 */
export function evaluarUbicacion(
  liceo: { lat: number | null; lng: number | null },
  profesor: { lat: number; lng: number } | null,
): { distancia_m: number | null; en_liceo: boolean | null } {
  if (liceo.lat == null || liceo.lng == null) return { distancia_m: null, en_liceo: null };
  // Sin GPS del profesor sí se sabe algo: no demostró estar ahí.
  if (!profesor) return { distancia_m: null, en_liceo: false };
  const distancia = Math.round(distanciaMetros(profesor, { lat: liceo.lat, lng: liceo.lng }));

  return { distancia_m: distancia, en_liceo: distancia <= RADIO_EN_LICEO_M };
}

/**
 * Lo que se puede afirmar de una evidencia ya guardada. «Fuera» solo con una distancia medida: quien no compartió su
 * ubicación, registró otro día o visitó un liceo sin punto en el mapa no estaba fuera, simplemente no se sabe.
 */
export type EstadoUbicacion = "en_liceo" | "fuera_del_liceo" | "ubicacion_sin_comprobar";

export function estadoDeUbicacion(e: { en_liceo?: boolean | null; distancia_m?: number | null }): EstadoUbicacion {
  if (e.en_liceo === true) return "en_liceo";

  return e.en_liceo === false && e.distancia_m != null ? "fuera_del_liceo" : "ubicacion_sin_comprobar";
}

/** La posición que manda un formulario. Las dos coordenadas o ninguna: con una sola no hay punto. */
export function posicionDe(datos: FormData): { lat: number; lng: number } | null {
  const leer = (campo: string, limite: number) => {
    const valor = String(datos.get(campo) ?? "").trim();
    const n = Number(valor);

    return valor && Number.isFinite(n) && Math.abs(n) <= limite ? n : null;
  };
  const lat = leer("latitud", 90);
  const lng = leer("longitud", 180);

  return lat !== null && lng !== null ? { lat, lng } : null;
}

/** `HH:MM` válido de 00:00 a 23:59. */
export const HORA_VALIDA = /^([01]\d|2[0-3]):[0-5]\d$/;
