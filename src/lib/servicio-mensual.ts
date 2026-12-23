/**
 * Valores compartidos del servicio mensual (servidor y cliente).
 *
 * Viven aquí y no en `src/server/bienestar` porque los formularios del cliente los
 * necesitan (regla 6: un componente cliente solo importa TIPOS de `consultas`).
 */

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

export type FechasDelMes = {
  mes: string;
  reunion_fecha: string | null;
  reunion_hora: string | null;
  reunion_lugar: string | null;
  servicio_limite: string | null;
};

/** La reunión suele ser el último domingo del mes: es lo que se propone, y Administración lo cambia si varía. */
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
export const estadoReunion = (m: Marcas | null | undefined): "cumplio" | "excusado" | "pendiente" => (m?.asistio_reunion ? "cumplio" : m?.reunion_excusada ? "excusado" : "pendiente");

/** Servicio, reunión y carta (quien no tiene patrocinador no debe carta). */
export const cumpleElMes = (f: Marcas & { correo: string }): boolean =>
  estadoServicio(f) !== "pendiente" && estadoReunion(f) !== "pendiente" && (f.correo === "cumplio" || f.correo === "no_aplica");
