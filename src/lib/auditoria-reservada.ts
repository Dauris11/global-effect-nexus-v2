/**
 * Entidades de `audit_log` cuyo detalle (`datos`) no sale de la base en ningún visor.
 *
 * · Clínicas: del antiguo departamento de psicología (0030). El registro es append-only y conserva esas filas.
 * · Contables (26 dic 2026): llevan montos, y los visores los abren administración y el developer, que no ven
 *   contabilidad. Quién, qué y cuándo sí se enseña; el detalle lo tiene el contable en la bitácora de su módulo.
 */
export const ENTIDADES_CLINICAS = ["cita_psicologia", "nota_psicologica", "perfil_psicologico"] as const;

export const ENTIDADES_CONTABLES = [
  "estudiante_material_costo",
  "estudiante_transporte_costo",
  "fondo_pasaje",
  "presupuesto",
  "presupuesto_general",
  "presupuesto_tipo",
  "servicio_plan",
  "transporte_carga_combustible",
] as const;

export const ENTIDADES_RESERVADAS: string[] = [...ENTIDADES_CLINICAS, ...ENTIDADES_CONTABLES];

/**
 * Montos que viajan dentro del detalle de entidades que NO son contables (una beca, una solicitud, un lugar de pasaje).
 * De esas filas solo se quita la cifra: el resto del detalle lo necesita quien revisa el registro. Una acción nueva que
 * apunte dinero en `audit_log` usa una de estas claves o la añade aquí.
 */
export const CLAVES_DE_DINERO: string[] = ["monto", "monto_entregado", "montoTotal", "montos", "tope"];

/**
 * El detalle (`datos`) sin sus montos, como expresión SQL. `columna` y `parametro` los escribe el código, nunca una
 * petición; `parametro` es el marcador donde va `CLAVES_DE_DINERO`. Restar claves a un JSON que no es objeto da error.
 */
export const detalleSinDinero = (columna: string, parametro: string) =>
  `CASE WHEN jsonb_typeof(${columna}) = 'object' THEN ${columna} - ${parametro}::text[] ELSE ${columna} END`;
