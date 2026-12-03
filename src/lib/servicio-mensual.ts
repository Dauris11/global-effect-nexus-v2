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

export const esImagen = (tipo: string) => tipo.startsWith("image/");
