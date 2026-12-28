/**
 * Valores compartidos del servicio mensual (servidor y cliente).
 *
 * Viven aquí y no en `src/server/bienestar` porque los formularios del cliente los
 * necesitan (regla 6: un componente cliente solo importa TIPOS de `consultas`).
 */
import { cartaCumplida } from "@/lib/correos-patrocinador";

/** `YYYY-MM`, el formato de `registro_servicio.mes` y de las tablas de 0173. */
export const MES_SERVICIO = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Lo que se admite como evidencia: fotos y PDF. Lo vuelve a comprobar el servidor.
 * WebP entra porque es lo que muchos teléfonos Android guardan al compartir.
 */
export const TIPOS_EVIDENCIA = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

export const MAXIMO_EVIDENCIA = 10 * 1024 * 1024;

export type EstadoEvidencia = "pendiente" | "aprobada" | "rechazada";

export type EvidenciaServicio = {
  id: string;
  estudiante_id: string;
  mes: string;
  archivo_tipo: string;
  descripcion: string | null;
  estado: EstadoEvidencia;
  motivo: string | null;
  creado_en: string;
  revisado_en: string | null;
  /** Firmado en el servidor y con caducidad: el bucket `documentos` es privado. */
  url: string | null;
};

/** Lo que se configura de un mes. `reunion_fecha` ya viene resuelta: la elegida o el último domingo; `null` = no hay. */
export type FechasDelMes = {
  mes: string;
  reunion_fecha: string | null;
  reunion_hora: string | null;
  reunion_lugar: string | null;
  sin_reunion: boolean;
  descripcion: string | null;
  flyer: string | null;
  flyer_alt: string | null;
  servicio_limite: string | null;
};

/** Una reunión que se celebra, del mes que cuenta (`mes`) aunque su fecha caiga en el siguiente. */
export type ReunionMensual = {
  mes: string;
  fecha: string;
  hora: string | null;
  lugar: string | null;
  descripcion: string | null;
  flyer: string | null;
  flyer_alt: string | null;
};

/** `situacion_reunion_mensual` (0243). Una falta solo existe si la reunión ya se celebró. */
export type SituacionReunion = "sin_reunion" | "por_celebrar" | "celebrada";

export const MAXIMO_REUNION = { lugar: 200, descripcion: 600, alt: 200 } as const;

/** La reunión de un mes puede pasar al siguiente («a principio de mes»), no más lejos. */
export function fechaValidaParaMes(mes: string, fecha: string): boolean {
  const [a, m] = mes.split("-").map(Number);
  const siguiente = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  const real = new Date(`${fecha}T00:00:00Z`);

  return !Number.isNaN(real.getTime()) && real.toISOString().slice(0, 10) === fecha && [mes, siguiente].includes(fecha.slice(0, 7));
}

/** Lo que lleva el QR: un código al azar con una marca para no confundirlo con el de un activo del inventario. */
const MARCA_PASE = "GEREUNION:";

export const textoDelPase = (codigo: string) => MARCA_PASE + codigo;
export const codigoDelPase = (texto: string): string | null => (texto.startsWith(MARCA_PASE) && /^[\w-]{20,64}$/.test(texto.slice(MARCA_PASE.length)) ? texto.slice(MARCA_PASE.length) : null);

/** La reunión suele ser el último domingo del mes. Es la misma regla que `fecha_reunion_mensual` en la base; aquí solo propone la fecha en el formulario. */
export function ultimoDomingo(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0));

  return `${mes}-${String(ultimo.getUTCDate() - ultimo.getUTCDay()).padStart(2, "0")}`;
}

export const esImagen = (tipo: string) => tipo.startsWith("image/");

export const TIPOS_EXCUSA = ["servicio", "reunion"] as const;
export type TipoExcusa = (typeof TIPOS_EXCUSA)[number];
export const MAXIMO_EXCUSA = 500;

export type ExcusaMensual = {
  id: string;
  estudiante_id: string;
  estudiante: string;
  mes: string;
  tipo: TipoExcusa;
  motivo: string;
  estado: "pendiente" | "aprobada" | "rechazada";
  respuesta: string | null;
  creada_en: string;
};

type Marcas = { hizo_servicio: boolean; asistio_reunion: boolean; servicio_excusado: boolean; reunion_excusada: boolean };

/**
 * La única regla de «cumplió» del portal: lo hizo o está excusado. La usan la planilla, los reportes y los avisos,
 * para que nadie salga incumplido en una pantalla y excusado en otra.
 */
export const estadoServicio = (m: Marcas | null | undefined): "cumplio" | "excusado" | "pendiente" => (m?.hizo_servicio ? "cumplio" : m?.servicio_excusado ? "excusado" : "pendiente");

export type EstadoReunion = "cumplio" | "excusado" | "pendiente" | "programada" | "no_aplica";

/** `pendiente` es una falta: la reunión ya pasó y ni fue ni se excusó. Antes de celebrarse no se le debe a nadie. */
export const estadoReunion = (m: Marcas | null | undefined, situacion: SituacionReunion): EstadoReunion =>
  m?.asistio_reunion ? "cumplio" : situacion === "sin_reunion" ? "no_aplica" : m?.reunion_excusada ? "excusado" : situacion === "por_celebrar" ? "programada" : "pendiente";

/** Servicio, reunión y carta (quien no tiene patrocinador no debe carta). */
export const cumpleElMes = (f: Marcas & { correo: string; reunion_situacion: SituacionReunion }): boolean =>
  estadoServicio(f) !== "pendiente" && estadoReunion(f, f.reunion_situacion) !== "pendiente" && (cartaCumplida(f.correo) || f.correo === "no_aplica");
