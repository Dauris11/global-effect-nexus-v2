/** Valores compartidos de las sanciones (servidor y cliente). */

/** Los tres motivos que fijó la Fundación (22 dic 2026). Son los mismos del CHECK de la tabla `sancion` (0224). */
export const MOTIVOS_SANCION = ["calificaciones", "servicio", "contrato"] as const;

export type MotivoSancion = (typeof MOTIVOS_SANCION)[number];

export const MAXIMO_NOTA_SANCION = 1000;

export const esMotivoSancion = (v: string): v is MotivoSancion => (MOTIVOS_SANCION as readonly string[]).includes(v);

export type Sancion = {
  id: string;
  estudiante_id: string;
  estudiante: string;
  motivo: MotivoSancion;
  nota: string;
  creada_en: string;
  creada_por: string | null;
  enterado_en: string | null;
  anulada_en: string | null;
  anulada_motivo: string | null;
  /** Sin cuenta del portal el aviso no le pudo llegar. */
  con_cuenta: boolean;
};

/** Estado que se pinta: anulada manda; después, si el estudiante ya dijo «Enterado». */
export function estadoSancion(s: Pick<Sancion, "anulada_en" | "enterado_en" | "con_cuenta">): "anulada" | "enterado" | "sin_cuenta" | "sin_leer" {
  if (s.anulada_en) return "anulada";
  if (s.enterado_en) return "enterado";

  return s.con_cuenta ? "sin_leer" : "sin_cuenta";
}
