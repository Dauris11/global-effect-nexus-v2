/**
 * Entidades de `audit_log` cuyo detalle (`datos`) no sale de la base en ningún visor.
 *
 * · Clínicas: del antiguo departamento de psicología (0030). El registro es append-only y conserva esas filas.
 * · Contables (26 dic 2026): llevan montos, y los visores los abren administración y el developer, que no ven
 *   contabilidad. Quién, qué y cuándo sí se enseña; el detalle lo tiene el contable en la bitácora de su módulo.
 */
export const ENTIDADES_CLINICAS = ["cita_psicologia", "nota_psicologica", "perfil_psicologico"] as const;

export const ENTIDADES_CONTABLES = [
  "fondo_pasaje",
  "presupuesto",
  "presupuesto_general",
  "presupuesto_tipo",
  "transporte_carga_combustible",
] as const;

export const ENTIDADES_RESERVADAS: string[] = [...ENTIDADES_CLINICAS, ...ENTIDADES_CONTABLES];
