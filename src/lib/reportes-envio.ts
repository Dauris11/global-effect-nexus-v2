/** Envío programado de reportes: lo que comparten la pantalla y el servidor. */

/** Los que saben armarse sin pantalla. La clave es la del catálogo de exportaciones sin el prefijo `reporte-`. */
export const REPORTES_ENVIABLES = ["estudiantes", "academico", "g360", "materias", "patrocinadores", "operaciones", "solicitudes", "inventario", "habitudes", "equipo", "ia"] as const;
export type ReporteEnviable = (typeof REPORTES_ENVIABLES)[number];

export const FRECUENCIAS_ENVIO = ["diario", "semanal", "mensual"] as const;
export type FrecuenciaEnvio = (typeof FRECUENCIAS_ENVIO)[number];

export const FORMATOS_ENVIO = ["pdf", "xlsx"] as const;
export type FormatoEnvio = (typeof FORMATOS_ENVIO)[number];

export type EnvioProgramado = {
  id: string;
  usuario_id: string;
  persona: string;
  reporte: ReporteEnviable;
  formato: FormatoEnvio;
  frecuencia: FrecuenciaEnvio;
  proximo: string;
  ultimo_en: string | null;
  ultimo_estado: "enviado" | "sin_permiso" | "error" | null;
};
